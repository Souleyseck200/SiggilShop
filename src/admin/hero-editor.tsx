import { useState, type FormEvent } from "react";
import type { Ctx } from "../types/app";
import type { HeroSlide } from "../domain";
import { Button, Field, Sheet } from "../components/ui";
import { uploadPublicImage } from "../lib/supabase";
import { useLocale } from "../i18n";

export function HeroEditor(ctx: Ctx) {
  const { db, save, notify } = ctx;
  const { locale, t } = useLocale();
  const [editing, setEditing] = useState<HeroSlide | null>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12_000_000) {
      notify(t("invalidHeroImage"));
      return;
    }
    setUploading(true);
    try {
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const image = await uploadPublicImage(file, `hero/${crypto.randomUUID()}.${extension}`);
      setEditing((current) => current ? { ...current, image } : current);
    } catch (error) {
      notify(error instanceof Error ? error.message : (locale === "fr" ? "Impossible d’envoyer l’image." : "No se pudo subir la imagen."));
    } finally {
      setUploading(false);
    }
  }

  function update<K extends keyof HeroSlide>(key: K, value: HeroSlide[K]) {
    setEditing((current) => current ? { ...current, [key]: value } : current);
  }

  function saveSlide(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.titleEs?.trim() || !editing.titleFr?.trim() || !editing.image)
      return notify(locale === "fr" ? "Ajoute une image et un titre dans chaque langue." : "Añade una imagen y un título en ambos idiomas.");
    const slide = { ...editing, title: editing.titleEs, subtitle: editing.subtitleEs || "", cta: editing.ctaEs || "Ver colección", active: editing.active ?? true };
    save({ ...db, heroSlides: [slide, ...db.heroSlides.filter((item) => item.id !== slide.id)] });
    setEditing(null);
  }

  return (
    <section className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><h2 className="text-xl">{t("heroTitle")}</h2><p className="text-sm text-neutral-500">{t("heroSubtitle")}</p></div>
        <Button onClick={() => setEditing({ id: crypto.randomUUID(), title: "", subtitle: "", image: "", cta: "Ver colección", titleEs: "", titleFr: "", subtitleEs: "", subtitleFr: "", ctaEs: "Ver colección", ctaFr: "Voir la collection", active: true, sortOrder: db.heroSlides.length })}>{t("addHero")}</Button>
      </div>
      <div className="rail -mx-4 gap-3 px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible">
        {db.heroSlides.map((slide) => <button key={slide.id} type="button" onClick={() => setEditing(structuredClone(slide))} className="w-[82vw] max-w-sm shrink-0 snap-start overflow-hidden rounded-2xl bg-white text-left sm:w-auto sm:max-w-none">
          {slide.image && <img src={slide.image} className="h-40 w-full object-cover" alt="" />}
          <div className="p-4"><b>{slide.titleEs || slide.title}</b><p className="text-sm text-neutral-500">{slide.active ? t("publishedHero") : t("hiddenHero")}</p></div>
        </button>)}
        {!db.heroSlides.length && <p className="rounded-2xl bg-white p-5 text-sm text-neutral-500">{t("noHero")}</p>}
      </div>
      {editing && <Sheet title={t("editHero")} close={() => setEditing(null)}>
        <form className="space-y-4 pb-5" onSubmit={saveSlide}>
          {editing.image && <img src={editing.image} className="h-44 w-full rounded-xl object-cover" alt={t("heroImage")} />}
          <label className="block text-sm font-medium">{t("heroImage")}<input className="field mt-1" type="file" accept="image/webp,image/png,image/jpeg" disabled={uploading} onChange={(event) => void upload(event.target.files?.[0])} /></label>
          <Field title={t("heroTitleEs")} value={editing.titleEs || ""} onChange={(event) => update("titleEs", event.target.value)} required />
          <Field title={t("heroTitleFr")} value={editing.titleFr || ""} onChange={(event) => update("titleFr", event.target.value)} required />
          <Field title={t("heroSubtitleEs")} value={editing.subtitleEs || ""} onChange={(event) => update("subtitleEs", event.target.value)} />
          <Field title={t("heroSubtitleFr")} value={editing.subtitleFr || ""} onChange={(event) => update("subtitleFr", event.target.value)} />
          <Field title={t("heroButtonEs")} value={editing.ctaEs || ""} onChange={(event) => update("ctaEs", event.target.value)} />
          <Field title={t("heroButtonFr")} value={editing.ctaFr || ""} onChange={(event) => update("ctaFr", event.target.value)} />
          <select className="field" aria-label={t("linkedProduct")} value={editing.productId || ""} onChange={(event) => update("productId", event.target.value || undefined)}>
            <option value="">{t("noLinkedProduct")}</option>
            {db.products.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editing.active ?? true} onChange={(event) => update("active", event.target.checked)} />{t("publishHero")}</label>
          <Button className="w-full" disabled={uploading}>{t("saveSupabase")}</Button>
          <Button type="button" variant="danger" className="w-full" onClick={() => { save({ ...db, heroSlides: db.heroSlides.filter((item) => item.id !== editing.id) }); setEditing(null); }}>{t("removeHero")}</Button>
        </form>
      </Sheet>}
    </section>
  );
}
