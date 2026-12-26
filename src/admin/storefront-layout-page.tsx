import { useState } from "react";
import { Check, Shuffle, Storefront } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import type { StorefrontLayout } from "../domain";
import { Button } from "../components/ui";
import { useLocale } from "../i18n";

const choices: Array<{ id: StorefrontLayout; fr: string; es: string; noteFr: string; noteEs: string; shape: string }> = [
  { id: "editorial", fr: "Éditorial", es: "Editorial", noteFr: "Grand visuel, catégories visibles et sélection de produits.", noteEs: "Imagen principal, categorías visibles y productos seleccionados.", shape: "grid-cols-[.65fr_1.35fr]" },
  { id: "gallery", fr: "Galerie", es: "Galería", noteFr: "Plus d'espace pour parcourir les images du catalogue.", noteEs: "Más espacio para explorar las imágenes del catálogo.", shape: "grid-cols-3" },
  { id: "drop", fr: "Drop", es: "Lanzamiento", noteFr: "Une collection et son produit principal prennent le premier plan.", noteEs: "Una colección y su producto principal ocupan el primer plano.", shape: "grid-cols-[1.4fr_.6fr]" },
  { id: "lookbook", fr: "Lookbook", es: "Lookbook", noteFr: "Une composition éditoriale centrée sur les silhouettes.", noteEs: "Una composición editorial centrada en los looks.", shape: "grid-cols-[.7fr_1fr_.7fr]" },
  { id: "archive", fr: "Archive", es: "Archivo", noteFr: "Grille dense pour parcourir les références rapidement.", noteEs: "Cuadrícula compacta para explorar referencias rápidamente.", shape: "grid-cols-4" },
  { id: "runway", fr: "Runway", es: "Runway", noteFr: "Produits larges en défilement horizontal.", noteEs: "Productos grandes en desplazamiento horizontal.", shape: "grid-cols-[1fr_1fr]" },
  { id: "collection", fr: "Collection", es: "Colección", noteFr: "La collection active est mise en avant avant le catalogue.", noteEs: "La colección activa aparece antes del catálogo.", shape: "grid-cols-[1.2fr_.8fr]" },
  { id: "campaign", fr: "Campaign", es: "Campaña", noteFr: "Accent sur le visuel et les pièces de campagne.", noteEs: "Énfasis en la imagen y las prendas de campaña.", shape: "grid-cols-[.8fr_1.2fr]" },
  { id: "essentials", fr: "Essentials", es: "Essentials", noteFr: "Grille régulière pour les pièces permanentes.", noteEs: "Cuadrícula regular para las prendas permanentes.", shape: "grid-cols-3" },
  { id: "carousel", fr: "Carousel", es: "Carrusel", noteFr: "Une rangée de produits glissable sur mobile.", noteEs: "Una fila de productos deslizable en móvil.", shape: "grid-cols-[1fr_1fr_1fr]" },
  { id: "split", fr: "Split", es: "Split", noteFr: "Présentation partagée entre texte et produits.", noteEs: "Presentación dividida entre texto y productos.", shape: "grid-cols-[1fr_1fr]" },
  { id: "minimal", fr: "Minimal", es: "Minimal", noteFr: "Priorité aux articles avec peu d'ornements.", noteEs: "Prioridad a los artículos con pocos elementos decorativos.", shape: "grid-cols-2" },
];

export function StorefrontLayoutPage({ db, save, notify }: Ctx) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [selected, setSelected] = useState<StorefrontLayout>(db.storefrontLayout || "editorial");
  const [featured, setFeatured] = useState(db.storefrontFeaturedProduct || "");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  function publish() {
    setBusy(true);
    const accepted = save({ ...db, storefrontLayout: selected, storefrontFeaturedProduct: featured || undefined });
    setBusy(false);
    if (!accepted) return;
    setSaved(true);
    notify(fr ? "La mise en page a été enregistrée." : "El diseño se ha guardado.");
  }

  return <section className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">{fr ? "Mise en page de la boutique" : "Diseño de la tienda"}</h2><p className="mt-1 max-w-2xl text-sm text-neutral-500">{fr ? "Choisis l'organisation du catalogue. Les couleurs et composants SIGGIL restent identiques." : "Elige la organización del catálogo. Los colores y componentes SIGGIL se mantienen."}</p></div><Button type="button" variant="outline" onClick={() => { setSelected(choices[Math.floor(Math.random() * choices.length)].id); setSaved(false); }}><Shuffle size={16} />{fr ? "Sélectionner au hasard" : "Elegir al azar"}</Button></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{choices.map((choice) => <button type="button" key={choice.id} onClick={() => { setSelected(choice.id); setSaved(false); }} aria-pressed={selected === choice.id} className={`rounded-2xl border bg-white p-4 text-left transition ${selected === choice.id ? "border-ink ring-1 ring-ink" : "border-neutral-200 hover:border-neutral-400"}`}>
      <span className="flex items-center justify-between"><b>{fr ? choice.fr : choice.es}</b>{selected === choice.id && <Check size={18} weight="bold" />}</span>
      <span className={`my-4 grid h-24 gap-1.5 rounded-xl bg-mist p-2 ${choice.shape}`}>{Array.from({ length: choice.id === "archive" ? 4 : choice.id === "gallery" || choice.id === "essentials" ? 3 : 2 }, (_, index) => <span key={index} className={`rounded-md bg-white ${index === 0 ? "bg-neutral-200" : ""}`} />)}</span>
      <span className="text-xs leading-5 text-neutral-500">{fr ? choice.noteFr : choice.noteEs}</span>
    </button>)}</div>
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><div className="flex items-start gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-mist"><Storefront size={19} /></span><div className="min-w-0 flex-1"><h3 className="text-base">{fr ? "Produit à la une" : "Producto destacado"}</h3><p className="mt-1 text-xs text-neutral-500">{fr ? "Ce produit est transmis à la vitrine lorsqu'elle utilise un layout qui le met en avant." : "Este producto se utiliza en la tienda cuando el diseño lo destaca."}</p><select className="field mt-3" value={featured} onChange={(event) => { setFeatured(event.target.value); setSaved(false); }}><option value="">{fr ? "Sélection automatique" : "Selección automática"}</option>{db.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}</select></div></div></div>
    <div className="flex flex-wrap items-center gap-3"><Button type="button" onClick={publish} disabled={busy}>{fr ? "Publier la mise en page" : "Publicar diseño"}</Button>{saved && <span role="status" className="text-xs text-neutral-500">{fr ? "Enregistré dans Supabase" : "Guardado en Supabase"}</span>}</div>
  </section>;
}
