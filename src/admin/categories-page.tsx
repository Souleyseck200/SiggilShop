import { useMemo, useState } from "react";
import { ImageSquare, PencilSimple, Plus, Tag, Trash } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import type { CategoryMeta } from "../domain";
import { uid } from "../domain";
import { Button, Field, IconBtn, Sheet } from "../components/ui";
import { uploadPublicImage } from "../lib/supabase";
import { useLocale } from "../i18n";

const blankCategory = (): CategoryMeta => ({
  slug: "",
  nameEs: "",
  nameFr: "",
  descriptionEs: "",
  descriptionFr: "",
  image: "",
  altEs: "",
  altFr: "",
  seoTitleEs: "",
  seoTitleFr: "",
  seoDescriptionEs: "",
  seoDescriptionFr: "",
  sortOrder: 0,
  active: true,
});

function makeSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || uid();
}

export function CategoriesPage(ctx: Ctx) {
  const { db, save, notify } = ctx;
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [editing, setEditing] = useState<CategoryMeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const categories = useMemo(() => db.cats.map((name, index) => {
    const existing = db.categoryMeta?.find((item) => item.nameFr === name || item.nameEs === name);
    return existing || { ...blankCategory(), slug: makeSlug(name), nameFr: fr ? name : "", nameEs: fr ? "" : name, sortOrder: index };
  }), [db.cats, db.categoryMeta, fr]);
  const visible = categories.filter((category) => `${category.nameFr} ${category.nameEs} ${category.slug}`.toLowerCase().includes(query.trim().toLowerCase()));

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!/^(image\/jpeg|image\/png|image\/webp)$/.test(file.type) || file.size > 12_000_000) {
      notify(fr ? "Choisis une image JPG, PNG ou WebP de moins de 12 Mo." : "Elige una imagen JPG, PNG o WebP de menos de 12 MB.");
      return;
    }
    setBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Image conversion failed")), "image/webp", 0.86));
      const optimized = new File([blob], `${crypto.randomUUID()}.webp`, { type: "image/webp" });
      const image = await uploadPublicImage(optimized, `categories/${crypto.randomUUID()}.webp`);
      setEditing((current) => current ? { ...current, image } : current);
    } catch {
      notify(fr ? "L’image n’a pas pu être envoyée vers Supabase." : "No se pudo subir la imagen a Supabase.");
    } finally {
      setBusy(false);
    }
  }

  function persist(category: CategoryMeta) {
    if (!category.nameEs.trim() || !category.nameFr.trim() || !category.image) {
      notify(fr ? "Renseigne les deux noms et ajoute une image depuis Supabase." : "Completa ambos nombres y añade una imagen desde Supabase.");
      return;
    }
    const previous = editing ? categories.find((item) => item.slug === editing.slug) : undefined;
    const nextCategory = { ...category, slug: category.slug || makeSlug(category.nameEs), sortOrder: previous?.sortOrder ?? db.cats.length, active: true };
    const nextCats = previous
      ? db.cats.map((name) => name === previous.nameFr || name === previous.nameEs ? (fr ? nextCategory.nameFr : nextCategory.nameEs) : name)
      : [...db.cats, fr ? nextCategory.nameFr : nextCategory.nameEs];
    const nextMeta = [...(db.categoryMeta || []).filter((item) => item.slug !== previous?.slug), nextCategory].map((item, index) => ({ ...item, sortOrder: index }));
    if (save({ ...db, cats: nextCats, categoryMeta: nextMeta })) {
      setEditing(null);
      notify(fr ? "Catégorie enregistrée dans Supabase." : "Categoría guardada en Supabase.");
    }
  }

  function remove(category: CategoryMeta) {
    const displayName = fr ? category.nameFr : category.nameEs;
    if (db.products.some((product) => product.category === category.nameFr || product.category === category.nameEs)) {
      notify(fr ? "Cette catégorie est encore utilisée par un produit." : "Esta categoría todavía está asignada a un producto.");
      return;
    }
    if (!window.confirm(fr ? `Désactiver la catégorie « ${displayName} » ?` : `¿Desactivar la categoría « ${displayName} »?`)) return;
    const cats = db.cats.filter((name) => name !== category.nameFr && name !== category.nameEs);
    const categoryMeta = (db.categoryMeta || []).filter((item) => item.slug !== category.slug);
    if (save({ ...db, cats, categoryMeta })) notify(fr ? "Catégorie désactivée." : "Categoría desactivada.");
  }

  return <div className="space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <input type="search" className="field min-h-11 sm:max-w-sm" placeholder={fr ? "Rechercher une catégorie" : "Buscar categoria"} value={query} onChange={(event) => setQuery(event.target.value)} />
      <Button type="button" className="min-h-11 w-full sm:w-auto" onClick={() => setEditing({ ...blankCategory(), slug: "", sortOrder: db.cats.length })}><Plus size={18} />{fr ? "Nouvelle catégorie" : "Nueva categoria"}</Button>
    </div>
    {visible.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visible.map((category) => {
      const name = fr ? category.nameFr || category.nameEs : category.nameEs || category.nameFr;
      const count = db.products.filter((product) => product.category === category.nameFr || product.category === category.nameEs).length;
      return <article key={category.slug} className="overflow-hidden rounded-2xl border border-neutral-100 bg-white shadow-sm">
        <div className="relative aspect-[1.65/1] bg-mist">{category.image ? <img src={category.image} alt={fr ? category.altFr || name : category.altEs || name} className="size-full object-cover" /> : <div className="flex size-full items-center justify-center text-neutral-400"><ImageSquare size={32} /></div>}<span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium">{count} {fr ? "produit(s)" : "producto(s)"}</span></div>
        <div className="flex items-center gap-2 p-3"><div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{name || (fr ? "Sans nom" : "Sin nombre")}</h2><p className="truncate text-xs text-neutral-500">{category.publicCode || "CAT—"} · /{category.slug || "-"}</p></div><IconBtn title={fr ? "Modifier" : "Editar"} onClick={() => setEditing(structuredClone(category))}><PencilSimple size={19} /></IconBtn><IconBtn title={fr ? "Désactiver" : "Desactivar"} onClick={() => remove(category)}><Trash size={19} /></IconBtn></div>
      </article>;
    })}</div> : <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center"><Tag className="mx-auto mb-2 text-neutral-400" size={26} /><p className="text-sm text-neutral-500">{fr ? "Aucune catégorie trouvée." : "No se encontraron categorias."}</p></div>}
    {editing && <Sheet title={editing.nameFr || editing.nameEs || (fr ? "Nouvelle catégorie" : "Nueva categoria")} close={() => !busy && setEditing(null)}>
      <form className="space-y-5 pb-4" onSubmit={(event) => { event.preventDefault(); persist(editing); }}>
        <section className="space-y-3"><h3 className="text-xs font-semibold uppercase tracking-[.15em] text-neutral-500">01 · {fr ? "Identité" : "Identidad"}</h3><div className="grid gap-3 sm:grid-cols-2"><Field title={fr ? "Nom espagnol" : "Nombre en español"} required value={editing.nameEs} onChange={(event) => setEditing({ ...editing, nameEs: event.target.value, slug: editing.slug || makeSlug(event.target.value) })} /><Field title={fr ? "Nom français" : "Nombre en francés"} required value={editing.nameFr} onChange={(event) => setEditing({ ...editing, nameFr: event.target.value, slug: editing.slug || makeSlug(event.target.value) })} /><Field title={fr ? "Identifiant URL" : "Identificador URL"} value={editing.slug} onChange={(event) => setEditing({ ...editing, slug: makeSlug(event.target.value) })} /></div></section>
        <section className="space-y-3"><h3 className="text-xs font-semibold uppercase tracking-[.15em] text-neutral-500">02 · {fr ? "Présentation" : "Presentación"}</h3><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">{fr ? "Description française" : "Descripción francesa"}<textarea className="field mt-1 min-h-24" value={editing.descriptionFr} onChange={(event) => setEditing({ ...editing, descriptionFr: event.target.value })} /></label><label className="block text-sm font-medium">{fr ? "Description espagnole" : "Descripción española"}<textarea className="field mt-1 min-h-24" value={editing.descriptionEs} onChange={(event) => setEditing({ ...editing, descriptionEs: event.target.value })} /></label></div></section>
        <section className="space-y-3"><h3 className="text-xs font-semibold uppercase tracking-[.15em] text-neutral-500">03 · {fr ? "Image de catégorie" : "Imagen de categoria"}</h3><label className="flex min-h-36 cursor-pointer items-center justify-center overflow-hidden rounded-2xl border border-dashed border-neutral-300 bg-mist text-sm text-neutral-600">{editing.image ? <img src={editing.image} alt="" className="max-h-56 w-full object-cover" /> : <span className="flex flex-col items-center gap-2"><ImageSquare size={25} />{busy ? (fr ? "Envoi vers Supabase…" : "Subiendo a Supabase…") : (fr ? "Choisir une image" : "Elegir una imagen")}</span>}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => void upload(event.target.files?.[0])} /></label><div className="grid gap-3 sm:grid-cols-2"><Field title={fr ? "Texte alternatif français" : "Texto alternativo francés"} value={editing.altFr} onChange={(event) => setEditing({ ...editing, altFr: event.target.value })} /><Field title={fr ? "Texte alternatif espagnol" : "Texto alternativo español"} value={editing.altEs} onChange={(event) => setEditing({ ...editing, altEs: event.target.value })} /></div></section>
        <section className="space-y-3"><h3 className="text-xs font-semibold uppercase tracking-[.15em] text-neutral-500">04 · SEO</h3><div className="grid gap-3 sm:grid-cols-2"><Field title={fr ? "Titre SEO français" : "Título SEO francés"} value={editing.seoTitleFr} onChange={(event) => setEditing({ ...editing, seoTitleFr: event.target.value })} /><Field title={fr ? "Titre SEO espagnol" : "Título SEO español"} value={editing.seoTitleEs} onChange={(event) => setEditing({ ...editing, seoTitleEs: event.target.value })} /><label className="block text-sm font-medium">{fr ? "Description SEO française" : "Descripción SEO francesa"}<textarea className="field mt-1 min-h-20" value={editing.seoDescriptionFr} onChange={(event) => setEditing({ ...editing, seoDescriptionFr: event.target.value })} /></label><label className="block text-sm font-medium">{fr ? "Description SEO espagnole" : "Descripción SEO española"}<textarea className="field mt-1 min-h-20" value={editing.seoDescriptionEs} onChange={(event) => setEditing({ ...editing, seoDescriptionEs: event.target.value })} /></label></div></section>
        <Button type="submit" disabled={busy} className="min-h-11 w-full">{fr ? "Enregistrer la catégorie" : "Guardar categoria"}</Button>
      </form>
    </Sheet>}
  </div>;
}
