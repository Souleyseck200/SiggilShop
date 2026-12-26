import { ArrowLeft, LockKey } from "@phosphor-icons/react";
import { Button, IconBtn, price } from "../components/ui";
import { quote, type Item, type State } from "../domain";
import { useLocale } from "../i18n";
import { go } from "../lib/navigation";

export function Checkout({ db, items }: { db: State; items: Item[] }) {
  const { locale, t } = useLocale();
  let summary;
  try { summary = quote(db, items); } catch {
    return <section className="mx-auto max-w-xl p-6"><p className="rounded-2xl bg-mist p-4 text-sm">{locale === "fr" ? "Un article n’est plus disponible. Vérifie ton panier avant de continuer." : "Un artículo ya no está disponible. Revisa tu bolsa antes de continuar."}</p><Button className="mt-4" onClick={() => go("bolsa")}>{t("bag")}</Button></section>;
  }
  const subtotal = summary.lines.reduce((sum, line) => sum + line.unit * line.n, 0);
  return (
    <section className="mx-auto max-w-xl space-y-5 p-5">
      <div className="flex items-center gap-3"><IconBtn title={t("backStore")} onClick={() => go("bolsa")}><ArrowLeft size={24} /></IconBtn><h1 className="text-2xl">{t("checkout")}</h1></div>
      <div className="flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm"><LockKey size={19} className="mt-0.5 shrink-0" /><div><p className="font-medium">{t("paymentUnavailable")}</p><p className="mt-1 text-neutral-600">{t("checkoutUnavailable")}</p></div></div>
      <div className="divide-y divide-neutral-100 rounded-2xl bg-white px-4">
        {summary.lines.map((line) => <div key={line.sku} className="flex items-center gap-3 py-3">
          <img className="size-14 object-contain" src={line.image} alt="" />
          <div className="min-w-0 flex-1"><b>{line.title} × {line.n}</b><p className="text-sm text-neutral-500">{line.detail}</p></div>
          <span>{price(line.unit * line.n)}</span>
        </div>)}
      </div>
      <dl className="space-y-2 rounded-2xl bg-white p-4 text-sm">
        <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd>{price(subtotal)}</dd></div>
        <div className="flex justify-between"><dt>{t("delivery")}</dt><dd>{price(summary.fee)}</dd></div>
        <div className="flex justify-between border-t border-neutral-100 pt-3 text-base font-semibold"><dt>{t("total")}</dt><dd>{price(summary.total)}</dd></div>
      </dl>
      <Button disabled className="w-full"><LockKey size={18} />{t("paymentUnavailable")}</Button>
      <p className="text-center text-xs text-neutral-500">{t("noPersonalData")}</p>
      <button className="block w-full py-2 text-sm underline" onClick={() => go("bolsa")}>{t("backStore")}</button>
    </section>
  );
}
