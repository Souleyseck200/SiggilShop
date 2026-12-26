import { ArrowLeft, LockKey } from "@phosphor-icons/react";
import { Button } from "../components/ui";
import { useLocale } from "../i18n";
import { go } from "../lib/navigation";

export function PaymentReturnView() {
  const { locale, t } = useLocale();
  return (
    <section className="flex min-h-[75dvh] flex-col items-center justify-center px-5 py-12 text-center">
      <span className="circle bg-mist"><LockKey size={25} /></span>
      <h1 className="mt-5 text-2xl">{locale === "fr" ? "Statut du paiement non confirmé" : "Estado del pago sin confirmar"}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-neutral-600">{t("paymentReturnPending")}</p>
      <Button className="mt-6" onClick={() => go("")}><ArrowLeft size={17} />{t("backStore")}</Button>
    </section>
  );
}
