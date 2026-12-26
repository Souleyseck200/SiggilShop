import { useState } from "react";
import { ArrowUp, Plus, Trash } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import type { Product, SKU } from "../domain";
import { availability, uid } from "../domain";
import { Button, Field, IconBtn, Sheet } from "../components/ui";
import { sku } from "../seed";
import { uploadPublicImage } from "../lib/supabase";
import { useLocale } from "../i18n";

const details = [
  "Composición",
  "Gramaje (g/m²)",
  "Corte",
  "Medidas",
  "Cuidados",
  "Tejido y acabado",
  "Origen",
  "Fabricante",
  "Validación comercial",
  "Dirección fabricante",
  "Contacto electrónico",
  "Responsable UE",
  "Seguridad",
  "Colección",
  "Temporada",
  "Técnica de impresión",
  "Peso embalado (g)",
  "Dimensiones",
  "Alt de las fotos",
  "Título SEO",
  "Descripción SEO",
];
export function Editor({
  db,
  save,
  notify,
  item,
  close,
}: Ctx & { item: Product; close: () => void }) {
  const { locale, t } = useLocale();
  const [p, set] = useState(item),
    [busy, wait] = useState(false);
  const patch = (o: Partial<Product>) => set((x) => ({ ...x, ...o }));
  const update = (i: number, o: Partial<SKU>) =>
    patch({
      variants: p.variants.map((s, j) => (j === i ? { ...s, ...o } : s)),
    });
  async function upload(files: FileList | null) {
    if (!files) return;
    wait(true);
    try {
      const images: string[] = [];
      for (const f of Array.from(files)) {
        if (
          !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
          f.size > 12000000
        )
          throw Error();
        const bitmap = await createImageBitmap(f),
          can = document.createElement("canvas"),
          scale = Math.min(1, 940 / Math.max(bitmap.width, bitmap.height));
        can.width = bitmap.width * scale;
        can.height = bitmap.height * scale;
        can.getContext("2d")!.drawImage(bitmap, 0, 0, can.width, can.height);
        bitmap.close();
        const blob = await new Promise<Blob>((resolve, reject) =>
          can.toBlob((value) => value ? resolve(value) : reject(new Error("No se pudo procesar la imagen.")), "image/webp", 0.85),
        );
        const optimized = new File([blob], `${crypto.randomUUID()}.webp`, { type: "image/webp" });
        images.push(await uploadPublicImage(optimized, `products/${crypto.randomUUID()}.webp`));
      }
      set((x) => ({ ...x, photos: [...x.photos, ...images] }));
    } catch {
      notify(t("uploadImageError"));
    } finally {
      wait(false);
    }
  }
  return (
    <Sheet title={item.name || t("newProduct")} close={close}>
      <form
        className="space-y-6 pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          const vs = p.variants;
          const ids = new Set(
            db.products
              .filter((a) => a.id !== p.id)
              .flatMap((a) => a.variants.map((s) => s.id)),
          );
          if (!(p.nameEs || p.name).trim() || !(p.nameFr || p.name).trim() || !p.photos.length || !vs.length || !p.cost)
            return notify(t("requiredProductFields"));
          if (
            new Set(
              vs.map(
                (v) =>
                  v.color.trim().toLowerCase() +
                  "|" +
                  v.size.trim().toUpperCase(),
              ),
            ).size !== vs.length ||
            new Set(vs.map((s) => s.id)).size !== vs.length ||
            vs.some(
              (s) =>
                ids.has(s.id) ||
                !/^[A-Z0-9]{5}$/.test(s.id.trim()) ||
                !s.color.trim() ||
                !s.size.trim(),
            )
          )
            return notify(
              t("duplicateVariants"),
            );
          const requiredCompliance = [
            p.info["Composición"],
            p.info["Medidas"],
            p.info["Cuidados"],
            p.info["Fabricante"],
          ];
          const hasPendingCompliance = requiredCompliance.some(
            (value) =>
              !value?.trim() ||
              /pendiente|à renseigner|a confirmar|por confirmar|to be confirmed/i.test(value),
          );
          if (p.active && (hasPendingCompliance || !vs.some((v) => availability(v).max > 0)))
            return notify(t("productComplianceFields"));
          if (
            save({
              ...db,
              products: [p, ...db.products.filter((a) => a.id !== p.id)],
            })
          ) {
            close();
            notify(t("savedSupabase"));
          }
        }}
      >
        <h3>01 · {t("productIdentity")}</h3>
        <Field
          title={t("nameSpanish")}
          value={p.nameEs ?? p.name}
          required
          onChange={(e) => patch({ name: e.target.value, nameEs: e.target.value })}
        />
        <Field
          title={t("nameFrench")}
          value={p.nameFr ?? ""}
          required
          onChange={(e) => patch({ nameFr: e.target.value })}
        />
        <select
          aria-label={t("categories")}
          className="field"
          value={p.category}
          onChange={(e) => patch({ category: e.target.value })}
        >
          {db.cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Field
          title={t("priceWithTax")}
          type="number"
          min=".01"
          step=".01"
          required
          defaultValue={p.cost / 100}
          onChange={(e) => patch({ cost: Math.round(+e.target.value * 100) })}
        />
        <textarea
          className="field"
          placeholder={t("descSpanish")}
          required
          value={p.descriptionEs ?? p.description}
          onChange={(e) => patch({ description: e.target.value, descriptionEs: e.target.value })}
        />
        <textarea
          className="field"
          placeholder={t("descFrench")}
          required
          value={p.descriptionFr ?? ""}
          onChange={(e) => patch({ descriptionFr: e.target.value })}
        />
        <details>
          <summary className="font-bold cursor-pointer">
            02 · {t("productDetails")}
          </summary>
          <div className="grid gap-3 sm:grid-cols-2 mt-4">
            {details.map((k) => (
              <Field
                key={k}
                title={locale === "fr" ? ({ "Validación comercial": "Validation commerciale", "Composición": "Composition", "Gramaje (g/m²)": "Grammage (g/m²)", "Corte": "Coupe", "Medidas": "Mesures", "Cuidados": "Entretien", "Tejido y acabado": "Tissu et finition", "Origen": "Origine", "Fabricante": "Fabricant", "Dirección fabricante": "Adresse du fabricant", "Contacto electrónico": "Contact électronique", "Responsable UE": "Responsable UE", "Seguridad": "Sécurité", "Colección": "Collection", "Temporada": "Saison", "Técnica de impresión": "Technique d’impression", "Peso embalado (g)": "Poids emballé (g)", "Dimensiones": "Dimensions", "Alt de las fotos": "Texte alternatif des photos", "Título SEO": "Titre SEO", "Descripción SEO": "Description SEO" } as Record<string, string>)[k] || k : k}
                value={p.info[k] || ""}
                onChange={(e) =>
                  patch({ info: { ...p.info, [k]: e.target.value } })
                }
              />
            ))}
          </div>
        </details>
        <h3>03 · {t("gallery")}</h3>
        <input
          type="file"
          className="field"
          accept="image/webp,image/png,image/jpeg"
          multiple
          onChange={(e) => upload(e.target.files)}
        />
        <div className="flex gap-2 flex-wrap">
          {p.photos.map((f, i) => (
            <div key={i}>
              <img
                src={f}
                className="size-24 object-contain"
                alt={"Foto " + (i + 1)}
              />
              <IconBtn
                title={t("coverPhoto")}
                onClick={() =>
                  patch({ photos: [f, ...p.photos.filter((_, j) => j !== i)] })
                }
              >
                <ArrowUp />
              </IconBtn>
              <IconBtn
                title={t("removePhoto")}
                onClick={() =>
                  patch({
                    photos: p.photos.filter((_, j) => j !== i),
                    variants: p.variants.map((v) =>
                      v.image === f ? { ...v, image: undefined } : v,
                    ),
                  })
                }
              >
                <Trash />
              </IconBtn>
            </div>
          ))}
        </div>
        <h3>04 · {t("variantsAvailability")}</h3>
        {p.variants.map((v, i) => (
          <details key={i} className="rounded-xl border border-neutral-200 p-3">
            <summary className="cursor-pointer">
              {v.color} / {v.size} · {v.qty} uds · {availability(v).label}
            </summary>
            <div className="grid grid-cols-2 gap-3 my-4">
              {(
                [
                  "id",
                  "color",
                  "size",
                  "hex",
                  "qty",
                  "threshold",
                  "days",
                  "quota",
                ] as const
              ).map((k, j) => (
                <Field
                  title={
                    [
                      t("sku"), t("color"), t("size"), t("swatch"), t("inventory"), t("lowThreshold"), t("productionDays"), t("workshopQuota"),
                    ][j]
                  }
                  key={k}
                  required
                  maxLength={k === "id" ? 5 : undefined}
                  minLength={k === "id" ? 5 : undefined}
                  type={j > 3 ? "number" : j === 3 ? "color" : "text"}
                  min={k === "days" ? 1 : 0}
                  value={v[k]}
                  readOnly={
                    k === "id" &&
                    db.products.some((x) =>
                      x.variants.some((s) => s.id === v.id),
                    )
                  }
                  onChange={(e) =>
                    update(i, {
                      [k]: j > 3 ? Number(e.target.value) : e.target.value,
                    })
                  }
                />
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={v.made}
                  onChange={(e) => update(i, { made: e.target.checked })}
                />{" "}
                {t("madeToOrder")}
              </label>
              <select
                aria-label={t("gallerySelect")}
                className="field"
                value={p.photos.indexOf(v.image || "")}
                onChange={(e) =>
                  update(i, { image: p.photos[+e.target.value] })
                }
              >
                <option value={-1}>{t("gallerySelect")}</option>
                {p.photos.map((_, j) => (
                  <option key={j} value={j}>
                    Foto {j + 1}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="text-danger"
              onClick={() =>
                patch({ variants: p.variants.filter((_, j) => i !== j) })
              }
            >
              {t("deleteVariant")}
            </button>
          </details>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() =>
             patch({ variants: [...p.variants, sku(uid().slice(0, 5).toUpperCase())] })
          }
        >
          <Plus />
          {t("addVariant")}
        </Button>
        <div className="sticky bottom-0 flex gap-2 items-center justify-between py-4 bg-white">
          <label>
            <input
              type="checkbox"
              checked={p.active}
              onChange={(e) => patch({ active: e.target.checked })}
            />{" "}
            {t("publishedStatus")}
          </label>
          <Button disabled={busy}>{busy ? t("loading") : t("save")}</Button>
        </div>
      </form>
    </Sheet>
  );
}
