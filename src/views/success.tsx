import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle, Clock, LockKey } from "@phosphor-icons/react";
import { Button } from "../components/ui";
import { useLocale } from "../i18n";
import { invokeFunction } from "../lib/supabase";
import { go } from "../lib/navigation";

type CheckoutStatus = { paid: boolean; complete: boolean; reference: string | null };

export function PaymentReturnView({ onPaid }: { onPaid?: () => void }) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [status, setStatus] = useState<"checking" | "paid" | "pending" | "unavailable">("checking");
  const paidCallback = useRef(false);
  const [reference, setReference] = useState(() => sessionStorage.getItem("siggil.last.order.reference") || "");
  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get("checkout_session_id");
    if (!sessionId) { setStatus("unavailable"); return; }
    let active = true;
    void invokeFunction<CheckoutStatus>("checkout-status", { sessionId }).then((result) => {
      if (!active) return;
      if (result.reference) { setReference(result.reference); sessionStorage.setItem("siggil.last.order.reference", result.reference); }
      if (result.paid) { setStatus("paid"); if (!paidCallback.current) { paidCallback.current = true; onPaid?.(); } }
      else setStatus(result.complete ? "pending" : "unavailable");
    }).catch(() => { if (active) setStatus("unavailable"); });
    return () => { active = false; };
  }, [onPaid]);
  const confirmed = status === "paid";
  const pending = status === "pending" || status === "checking";
  return (
    <section className="flex min-h-[75dvh] flex-col items-center justify-center px-5 py-12 text-center">
      <span className="circle bg-mist">{confirmed ? <CheckCircle size={25} /> : pending ? <Clock size={25} /> : <LockKey size={25} />}</span>
      <h1 className="mt-5 text-2xl">{confirmed ? (fr ? "Paiement confirmé" : "Pago confirmado") : pending ? (fr ? "Confirmation du paiement" : "Confirmando el pago") : (fr ? "Statut du paiement indisponible" : "Estado del pago no disponible")}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-neutral-600">{confirmed
        ? (fr ? "La commande est enregistrée. Le reçu sera envoyé à l’adresse fournie dès que le service d’e-mail est configuré." : "El pedido está registrado. El recibo se enviará al correo indicado cuando el servicio de email esté configurado.")
        : pending
          ? (fr ? "Stripe traite encore le retour. Ne relance pas un second paiement. La confirmation et le reçu suivront." : "Stripe todavía está procesando la respuesta. No repitas el pago. La confirmación y el recibo llegarán después.")
          : (fr ? "Le retour Stripe n’a pas pu être vérifié. Consulte ton e-mail avant de tenter un nouveau paiement." : "No se pudo verificar la respuesta de Stripe. Revisa tu email antes de volver a pagar.")}</p>
      {reference && <p className="mt-4 rounded-full bg-mist px-4 py-2 text-sm">{fr ? "Commande" : "Pedido"} <b>{reference}</b></p>}
      <Button className="mt-6" onClick={() => go("")}><ArrowLeft size={17} />{fr ? "Retour à la boutique" : "Volver a la tienda"}</Button>
    </section>
  );
}
