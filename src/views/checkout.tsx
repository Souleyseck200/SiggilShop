import { useState, type FormEvent } from "react";
import { ArrowLeft, LockKey } from "@phosphor-icons/react";
import { Button, IconBtn, price } from "../components/ui";
import { quote, type Item, type State } from "../domain";
import { useLocale } from "../i18n";
import { go } from "../lib/navigation";
import { invokeFunction } from "../lib/supabase";

export function Checkout({ db, items }: { db: State; items: Item[] }) {
  const { locale, t } = useLocale();
  const fr = locale === "fr";
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("ES");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [operationKey, setOperationKey] = useState("");
  let summary: ReturnType<typeof quote>;
  try { summary = quote(db, items); } catch {
    return <section className="mx-auto max-w-xl p-6"><p className="rounded-2xl bg-mist p-4 text-sm">{locale === "fr" ? "Un article n’est plus disponible. Vérifie ton panier avant de continuer." : "Un artículo ya no está disponible. Revisa tu bolsa antes de continuar."}</p><Button className="mt-4" onClick={() => go("bolsa")}>{t("bag")}</Button></section>;
  }
  const subtotal = summary.lines.reduce((sum, line) => sum + line.unit * line.n, 0);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const key = operationKey || Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    setOperationKey(key);
    try {
      const result = await invokeFunction<{ checkoutUrl: string; reference: string }>("create-checkout-session", {
        operationKey: key,
        items: summary.lines.map((line) => ({ sku: line.sku, quantity: line.n })),
        buyerName,
        buyerEmail,
        buyerPhone,
        shippingAddress: { address_line1: addressLine, postal_code: postalCode, city, country: country.toUpperCase() },
        termsAccepted,
      });
      if (!result.checkoutUrl) throw new Error(fr ? "Stripe n’a pas renvoyé de lien de paiement." : "Stripe no devolvió un enlace de pago.");
      sessionStorage.setItem("siggil.checkout.items", JSON.stringify(items));
      sessionStorage.setItem("siggil.last.order.reference", result.reference);
      sessionStorage.setItem("siggil.last.order.access", key);
      window.location.assign(result.checkoutUrl);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setError(/stripe_secret_not_configured|checkout_not_configured|checkout_backend_not_configured/i.test(message)
        ? (fr ? "Le paiement en ligne n’est pas encore configuré. Ta commande n’a pas été enregistrée." : "El pago en línea aún no está configurado. El pedido no se ha registrado.")
        : (fr ? `La commande n’a pas été créée. ${message}` : `No se pudo crear el pedido. ${message}`));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mx-auto max-w-xl space-y-5 p-5">
      <div className="flex items-center gap-3"><IconBtn title={t("backStore")} onClick={() => go("bolsa")}><ArrowLeft size={24} /></IconBtn><h1 className="text-2xl">{t("checkout")}</h1></div>
      <div className="flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm"><LockKey size={19} className="mt-0.5 shrink-0" /><div><p className="font-medium">{fr ? "Paiement sécurisé par Stripe" : "Pago seguro con Stripe"}</p><p className="mt-1 text-neutral-600">{fr ? "Le montant et la disponibilité seront recalculés côté serveur avant toute réservation." : "El importe y la disponibilidad se vuelven a comprobar en el servidor antes de reservar."}</p></div></div>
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
      <form className="space-y-3 rounded-2xl bg-white p-4" onSubmit={(event) => void submit(event)}>
        <h2 className="text-lg">{fr ? "Coordonnées de livraison" : "Datos de entrega"}</h2>
        <label className="block text-sm">{fr ? "Nom complet" : "Nombre completo"}<input required minLength={2} maxLength={160} autoComplete="name" className="field mt-1 w-full" value={buyerName} onChange={(event) => setBuyerName(event.target.value)} /></label>
        <label className="block text-sm">Email<input required type="email" maxLength={254} autoComplete="email" className="field mt-1 w-full" value={buyerEmail} onChange={(event) => setBuyerEmail(event.target.value)} /></label>
        <label className="block text-sm">{fr ? "Téléphone" : "Teléfono"}<input required type="tel" minLength={6} maxLength={40} autoComplete="tel" className="field mt-1 w-full" value={buyerPhone} onChange={(event) => setBuyerPhone(event.target.value)} /></label>
        <label className="block text-sm">{fr ? "Adresse" : "Dirección"}<input required minLength={3} maxLength={160} autoComplete="street-address" className="field mt-1 w-full" value={addressLine} onChange={(event) => setAddressLine(event.target.value)} /></label>
        <div className="grid grid-cols-[.7fr_1.3fr] gap-3"><label className="block text-sm">{fr ? "Code postal" : "Código postal"}<input required minLength={2} maxLength={20} autoComplete="postal-code" className="field mt-1 w-full" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} /></label><label className="block text-sm">{fr ? "Ville" : "Ciudad"}<input required minLength={2} maxLength={100} autoComplete="address-level2" className="field mt-1 w-full" value={city} onChange={(event) => setCity(event.target.value)} /></label></div>
        <label className="block text-sm">{fr ? "Pays (code ISO)" : "País (código ISO)"}<input required minLength={2} maxLength={2} autoComplete="country" className="field mt-1 w-full uppercase" value={country} onChange={(event) => setCountry(event.target.value.toUpperCase())} /></label>
        <label className="flex items-start gap-2 py-2 text-xs leading-5 text-neutral-600"><input required type="checkbox" className="mt-1 accent-black" checked={termsAccepted} onChange={(event) => setTermsAccepted(event.target.checked)} /><span>{fr ? <>J’accepte les <a className="underline" href="#/livraison">conditions de vente et de livraison</a>.</> : <>Acepto las <a className="underline" href="#/livraison">condiciones de venta y entrega</a>.</>}</span></label>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-danger">{error}</p>}
        <Button disabled={busy} className="w-full"><LockKey size={18} />{busy ? (fr ? "Préparation du paiement…" : "Preparando el pago…") : (fr ? "Continuer vers le paiement" : "Continuar al pago")}</Button>
      </form>
      <p className="text-center text-xs text-neutral-500">{t("noPersonalData")}</p>
      <button className="block w-full py-2 text-sm underline" onClick={() => go("bolsa")}>{t("backStore")}</button>
    </section>
  );
}
