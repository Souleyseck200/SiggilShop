import { useState } from "react";
import { ArrowLeft, ArrowRight, MagnifyingGlass, Minus, Plus, ShoppingBag, Trash } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { availability, quote, resolve, type Item } from "../domain";
import { Button, IconBtn, price } from "../components/ui";
import { useLocale } from "../i18n";
import { go } from "../lib/navigation";

export function Cart({ db, change, checkout }: Ctx & { change: (items: Item[]) => void; checkout: () => void }) {
  const { locale, t } = useLocale();
  const [last, undo] = useState<Item | null>(null);
  let valid = true;
  try { quote(db, db.bag); } catch { valid = false; }
  const availabilityLabel = (mode: string, days: number) => {
    if (mode === "closed") return locale === "fr" ? "Indisponible" : "Agotado";
    if (mode === "atelier") return locale === "fr" ? `Sur commande · ${days} j` : `Bajo pedido · ${days} d`;
    return locale === "fr" ? "En stock" : "En stock";
  };

  return (
    <section className="mx-auto min-h-[100dvh] max-w-2xl bg-mist pb-36">
      <div className="flex items-center justify-between bg-white p-4">
        <IconBtn title={t("home")} onClick={() => go("")}><ArrowLeft size={22} /></IconBtn>
        <h1 className="text-xl">{t("bag")}</h1>
        <IconBtn title={t("shop")} onClick={() => go("explorar")}><MagnifyingGlass size={23} /></IconBtn>
      </div>
      {!db.bag.length && <div className="space-y-6 p-12 text-center"><ShoppingBag size={56} className="mx-auto" /><h2>{locale === "fr" ? "Ton panier est vide." : "Tu bolsa está vacía."}</h2><Button onClick={() => go("explorar")}>{t("seeStore")}</Button></div>}
      {db.bag.map((line) => {
        const { p: product, s: variant } = resolve(db, line.sku);
        const available = variant && availability(variant);
        const ok = Boolean(product?.active && available && available.mode === line.mode && available.max >= line.n && available.days === line.days && product.cost === line.unit);
        const patch = (quantity: number) => {
          if (!available || !product) return;
          change(db.bag.map((item) => item === line ? { ...line, n: quantity, mode: available.mode, days: available.days, unit: product.cost } : item));
        };
        const productImage = variant?.image || product?.photos[0];
        return (
          <article key={line.sku} className="mt-1 bg-white px-3 py-4">
            <div className="flex items-center gap-3">
              <button disabled={!product?.active} onClick={() => product && go("producto/" + product.id)}>
                {productImage && <img className="h-24 w-16 object-contain" alt={product?.name || ""} src={productImage} />}
              </button>
              <div className="min-w-0 flex-1">
                <small>{product?.category}</small><h3>{product?.name || line.sku}</h3>
                <p className="text-sm text-neutral-600">{variant?.color} · {t("size")} {variant?.size}</p>
                <p className="mt-2">{price(line.unit * line.n)}</p>
              </div>
              <div className="text-right">
                <IconBtn title={locale === "fr" ? "Retirer l’article" : "Eliminar artículo"} onClick={() => { undo(line); change(db.bag.filter((item) => item !== line)); }}><Trash size={18} /></IconBtn>
                <div className="flex items-center gap-2">
                  <button className="circle bg-mist" aria-label={locale === "fr" ? "Diminuer la quantité" : "Reducir cantidad"} disabled={line.n === 1 || !ok} onClick={() => patch(line.n - 1)}><Minus /></button>
                  <span aria-live="polite">{line.n}</span>
                  <button aria-label={locale === "fr" ? "Augmenter la quantité" : "Aumentar cantidad"} disabled={!ok || line.n >= (available?.max || 0)} className="circle bg-mist" onClick={() => patch(line.n + 1)}><Plus /></button>
                </div>
              </div>
            </div>
            {!ok ? <div className="p-2 text-danger">{locale === "fr" ? "Vérifie cet article" : "Revisa este artículo"} · {product?.active && available ? availabilityLabel(available.mode, available.days) : locale === "fr" ? "Retiré" : "Retirado"}{product?.active && available?.max ? <button className="ml-2 underline" onClick={() => patch(Math.min(line.n, available.max))}>{locale === "fr" ? "Accepter" : "Aceptar"} {Math.min(line.n, available.max)} × {price(product.cost)}</button> : null}</div> : available && line.days > 0 && <p className="p-2 text-sm">{availabilityLabel(available.mode, available.days)}</p>}
          </article>
        );
      })}
      {last && <button className="p-4 underline" onClick={() => { change([...db.bag, last]); undo(null); }}>{locale === "fr" ? "Annuler la suppression" : "Deshacer eliminación"}</button>}
      {db.bag.length > 0 && <div className="safe fixed inset-x-0 bottom-0 mx-auto flex max-w-2xl items-center justify-between bg-white p-5">
        <div>{t("subtotal")}<p className="text-2xl font-medium">{price(db.bag.reduce((sum, item) => sum + item.unit * item.n, 0))}</p></div>
        <Button disabled={!valid} onClick={checkout}>{locale === "fr" ? "Continuer" : "Continuar"} <ArrowRight /></Button>
      </div>}
    </section>
  );
}
