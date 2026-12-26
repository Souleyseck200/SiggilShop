import { useState } from "react";
import { Eye, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { availability, uid, type Product } from "../domain";
import { Button, IconBtn, price, Sheet } from "../components/ui";
import { sku } from "../seed";
import { Editor } from "./product-editor";
import { useLocale } from "../i18n";

export function ProductsPage(ctx: Ctx) {
  const { db, save } = ctx;
  const { locale, t } = useLocale();
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [query, setQuery] = useState("");
  const matches = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());

  return (
    <>
      <div className="flex flex-wrap justify-between gap-3">
        <input
          type="search"
          aria-label={t("searchProduct")}
          placeholder={t("searchProduct")}
          className="min-h-11 w-full rounded-full border border-neutral-200 px-4 py-2 sm:w-auto"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          disabled={!db.cats.length}
          onClick={() => setEditing({
            id: uid(), name: "", nameEs: "", nameFr: "", cost: 0,
            category: db.cats[0], description: "", descriptionEs: "", descriptionFr: "",
            active: false, info: {}, photos: [], variants: [sku(uid().slice(0, 5).toUpperCase())],
          })}
          className="min-h-11 w-full sm:w-auto"
        >
          <Plus /> {t("newProduct")}
        </Button>
      </div>
      {db.products.filter((product) => matches([product.name, product.category, ...product.variants.map((variant) => variant.id)].join(" "))).map((product) => (
        <article key={product.id} className="min-w-0 overflow-hidden rounded-2xl border border-neutral-100 bg-white p-3 shadow-sm sm:p-4">
          <div aria-label={t("gallery")} className="rail -mx-3 gap-2 px-3 pb-1 sm:-mx-4 sm:px-4">
            {product.photos.map((photo, index) => <img key={`${product.id}-${index}`} className="aspect-square w-[72vw] max-w-56 shrink-0 snap-start rounded-xl bg-mist object-contain p-2" src={photo} alt={`${product.name} ${index + 1}`} />)}
            {!product.photos.length && <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-mist text-sm text-neutral-500">{t("gallery")}</div>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <h2>{product.name}</h2>
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{product.publicCode || "—"}</p>
              <p className="text-sm">{product.category} · {price(product.cost)} · {product.active ? t("publishedLabel") : t("hiddenLabel")}</p>
            </div>
            <div>
              <IconBtn title={t("editProduct")} onClick={() => setEditing(structuredClone(product))}><PencilSimple size={20} /></IconBtn>
              <IconBtn
                title={t("toggleProduct")}
                onClick={() => save({ ...db, products: db.products.map((item) => item.id === product.id ? { ...item, active: !item.active } : item) })}
              >
                <Eye size={21} />
              </IconBtn>
              <IconBtn title={t("deleteProduct")} onClick={() => setDeleting(product)}><Trash size={21} /></IconBtn>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            {product.variants.map((variant) => (
              <button
                key={variant.id}
                onClick={() => setEditing(structuredClone(product))}
                className={`rounded-full px-3 py-2 text-xs ${availability(variant).max ? "bg-mist" : "bg-red-50 text-danger"}`}
              >
                {variant.color} {variant.size} · {variant.qty || (variant.made ? `${locale === "fr" ? "Atelier" : "Taller"} ${variant.days} ${locale === "fr" ? "j" : "d"}` : "Épuisé")}
              </button>
            ))}
          </div>
        </article>
      ))}
      {!db.products.length && <p className="rounded-2xl bg-white p-6 text-center text-sm text-neutral-500">{t("noProductsAdmin")}</p>}
      {editing && <Editor {...ctx} item={editing} close={() => setEditing(null)} />}
      {deleting && (
        <Sheet title={t("archiveQuestion")} close={() => setDeleting(null)}>
          <p>{deleting.name} · {t("archiveInfo")}</p>
          <Button className="my-4" variant="danger" onClick={() => {
            save({ ...db, products: db.products.filter((product) => product.id !== deleting.id) });
            setDeleting(null);
          }}>{t("confirmArchive")}</Button>
        </Sheet>
      )}
    </>
  );
}
