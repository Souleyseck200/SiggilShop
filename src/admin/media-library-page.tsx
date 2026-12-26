import { useEffect, useMemo, useState } from "react";
import { ArrowSquareOut, Image, UploadSimple, WarningCircle } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { Button, Skeleton } from "../components/ui";
import { restRequest, uploadPublicImage } from "../lib/supabase";
import { loadAdminCatalog } from "../catalog";
import { useLocale } from "../i18n";

type MediaRow = { id: string; storage_path: string; alt_fr: string; alt_es: string; product_id: string };
type ImageRow = { id: string; slug: string; name_fr: string; name_es: string; image_path: string | null };
type SlideRow = { id: string; title_fr: string; title_es: string; image_path: string };
type CollectionRow = { id: string; name_fr: string; name_es: string; image_path: string | null };
type Asset = { id: string; title: string; path: string; type: string; update: (path: string) => Promise<unknown> };

const bucketPrefix = "/storage/v1/object/public/siggil-product-media/";
const isLocalMedia = (path: string | null | undefined) => Boolean(path && (/^\/?media\//i.test(path) || path.includes("/media/")));
const publicPath = (path: string) => path.startsWith("/") || /^https?:\/\//i.test(path) ? path : `/${path}`;
const categoryAsset = (slug: string) => {
  const normalized = slug.toLowerCase();
  if (normalized.includes("pantal") || normalized.includes("cargo")) return "cargo.webp";
  if (normalized.includes("acces") || normalized.includes("bonnet")) return "hats.webp";
  if (normalized.includes("punto") || normalized.includes("maille")) return "model.webp";
  if (normalized.includes("sweat") && normalized.endsWith("sss")) return "grey.webp";
  return "front.webp";
};

export function MediaLibraryPage({ notify, replaceCatalog }: Ctx) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [refresh, setRefresh] = useState(0);
  const localCount = useMemo(() => assets.filter((asset) => isLocalMedia(asset.path)).length, [assets]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    Promise.all([
      restRequest<MediaRow[]>("siggil_product_media?select=id,storage_path,alt_fr,alt_es,product_id&order=sort_order.asc&limit=1000"),
      restRequest<ImageRow[]>("siggil_categories?select=id,slug,name_fr,name_es,image_path&order=sort_order.asc&limit=300"),
      restRequest<SlideRow[]>("siggil_hero_slides?select=id,title_fr,title_es,image_path&order=sort_order.asc&limit=100"),
      restRequest<CollectionRow[]>("siggil_collections?select=id,name_fr,name_es,image_path&order=sort_order.asc&limit=300"),
    ]).then(([media, categories, slides, collections]) => {
      if (!live) return;
      const result: Asset[] = [
        ...media.map((row) => ({ id: `media-${row.id}`, title: row.alt_fr || row.alt_es || (fr ? "Image produit" : "Imagen de producto"), path: row.storage_path, type: fr ? "Produit" : "Producto", update: (path: string) => restRequest(`siggil_product_media?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ storage_path: path }) }) })),
        ...categories.map((row) => ({ id: `category-${row.id}`, title: fr ? row.name_fr : row.name_es, path: row.image_path || "", type: fr ? "Catégorie" : "Categoría", update: (path: string) => restRequest(`siggil_categories?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_path: path, updated_at: new Date().toISOString() }) }) })),
        ...slides.map((row) => ({ id: `hero-${row.id}`, title: fr ? row.title_fr : row.title_es, path: row.image_path, type: "Hero", update: (path: string) => restRequest(`siggil_hero_slides?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_path: path, updated_at: new Date().toISOString() }) }) })),
        ...collections.map((row) => ({ id: `collection-${row.id}`, title: fr ? row.name_fr : row.name_es, path: row.image_path || "", type: fr ? "Collection" : "Colección", update: (path: string) => restRequest(`siggil_collections?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_path: path, updated_at: new Date().toISOString() }) }) })),
      ];
      setAssets(result);
    }).catch((error: unknown) => notify(error instanceof Error ? error.message : (fr ? "La médiathèque n'a pas pu être chargée." : "No se pudo cargar la biblioteca multimedia."))).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [fr, notify, refresh]);

  async function migrate() {
    setBusy(true);
    setProgress(fr ? "Lecture des images locales…" : "Leyendo las imágenes locales…");
    const cache = new Map<string, string>();
    const getStoragePath = async (source: string) => {
      const normalized = source.replace(/^\//, "");
      const fileName = normalized.split("/").pop() || "image.webp";
      if (!cache.has(fileName)) {
        const response = await fetch(publicPath(source), { cache: "no-store" });
        if (!response.ok) throw new Error(`${fileName} · HTTP ${response.status}`);
        const blob = await response.blob();
        const type = blob.type || (fileName.endsWith(".png") ? "image/png" : "image/webp");
        const file = new File([blob], fileName, { type });
        const key = `migrated/${Date.now()}-${fileName}`;
        const url = await uploadPublicImage(file, key);
        cache.set(fileName, decodeURIComponent(url.split(bucketPrefix)[1] || key));
      }
      return cache.get(fileName)!;
    };

    try {
      const rows: Asset[] = [];
      let completed = 0;
      for (const asset of assets) {
        if (!isLocalMedia(asset.path)) continue;
        setProgress(fr ? `Transfert ${completed + 1}…` : `Transferencia ${completed + 1}…`);
        const key = await getStoragePath(asset.path);
        await asset.update(key);
        completed++;
      }

      const categories = await restRequest<ImageRow[]>("siggil_categories?select=id,slug,name_fr,name_es,image_path&order=sort_order.asc&limit=300");
      for (const category of categories) {
        if (category.image_path) continue;
        const source = `/media/${categoryAsset(category.slug)}`;
        setProgress(fr ? `Ajout de l'image de ${category.name_fr}…` : `Añadiendo imagen de ${category.name_es}…`);
        const key = await getStoragePath(source);
        await restRequest(`siggil_categories?id=eq.${encodeURIComponent(category.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ image_path: key, updated_at: new Date().toISOString() }) });
        completed++;
      }
      replaceCatalog(await loadAdminCatalog(locale));
      notify(fr ? `${completed} images reliées à Supabase Storage.` : `${completed} imágenes vinculadas a Supabase Storage.`);
      setProgress("");
      setRefresh((value) => value + 1);
    } catch (error) {
      notify(error instanceof Error ? `${fr ? "Transfert interrompu" : "Transferencia interrumpida"} · ${error.message}` : (fr ? "Le transfert a échoué." : "Falló la transferencia."));
    } finally { setBusy(false); }
  }

  const viewAssets = assets.filter((asset) => asset.path);
  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">{fr ? "Médiathèque SIGGIL" : "Biblioteca multimedia SIGGIL"}</h2><p className="mt-1 max-w-2xl text-sm text-neutral-500">{fr ? "Les fichiers de la boutique sont stockés dans le bucket Supabase et référencés par les produits, catégories, collections et visuels d'accueil." : "Los archivos se almacenan en el bucket de Supabase y se vinculan a productos, categorías, colecciones e imágenes de portada."}</p></div><Button type="button" onClick={() => void migrate()} disabled={busy || !localCount}><UploadSimple size={17} />{busy ? (progress || (fr ? "Transfert…" : "Transfiriendo…")) : fr ? `Transférer ${localCount} image(s)` : `Transferir ${localCount} imagen(es)`}</Button></div>
    {localCount > 0 && <p role="status" className="flex items-start gap-2 rounded-xl border border-neutral-200 bg-white p-3 text-xs leading-5 text-neutral-600"><WarningCircle size={17} className="mt-0.5 shrink-0" />{fr ? "Des références /media sont encore présentes. Le bouton copie les fichiers dans Supabase puis remplace les références dans les tables concernées." : "Aún hay rutas /media. El botón copia los archivos a Supabase y actualiza las referencias en las tablas correspondientes."}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label={fr ? "Images référencées" : "Imágenes vinculadas"} value={assets.filter((asset) => asset.path).length} /><Metric label={fr ? "Dans Supabase" : "En Supabase"} value={assets.filter((asset) => asset.path.includes("siggil-product-media") || (!asset.path.startsWith("/") && asset.path && !/^https?:/i.test(asset.path))).length} /><Metric label={fr ? "Chemins locaux" : "Rutas locales"} value={localCount} /><Metric label={fr ? "Fichiers bucket" : "Archivos del bucket"} value="siggil-product-media" /></div>
    {loading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0,1,2].map((index) => <Skeleton key={index} className="h-64 rounded-2xl" />)}</div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{viewAssets.map((asset) => { const url = asset.path.startsWith("/") || /^https?:/i.test(asset.path) ? asset.path : `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/siggil-product-media/${asset.path.split("/").map(encodeURIComponent).join("/")}`; const stored = !isLocalMedia(asset.path); return <article key={asset.id} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"><img src={url} alt={asset.title} className="aspect-[4/3] w-full bg-mist object-contain p-3" /><div className="flex items-center gap-3 p-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mist"><Image size={18} /></span><span className="min-w-0 flex-1"><b className="block truncate text-sm">{asset.title}</b><small className="block truncate text-neutral-500">{asset.type} · {stored ? "Supabase Storage" : "/media"}</small></span><a className="rounded-lg p-2 hover:bg-mist" href={url} target="_blank" rel="noreferrer" aria-label={fr ? "Ouvrir l'image" : "Abrir imagen"}><ArrowSquareOut size={16} /></a></div></article>; })}</div>}
    {!loading && !viewAssets.length && <p className="rounded-2xl border border-dashed border-neutral-300 bg-white p-7 text-center text-sm text-neutral-500">{fr ? "Aucun média lié au catalogue." : "No hay archivos vinculados al catálogo."}</p>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string | number }) { return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><small className="text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>; }
