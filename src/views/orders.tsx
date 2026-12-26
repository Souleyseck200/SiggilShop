import { ArrowRight, Package } from "@phosphor-icons/react";
import { Button } from "../components/ui";
import { useLocale } from "../i18n";

export function CustomerOrdersView({ browse }: { browse: () => void }) {
  const { t } = useLocale();
  return (
    <section className="mx-auto flex min-h-[55dvh] max-w-xl flex-col items-center justify-center px-5 py-14 text-center">
      <span className="circle bg-mist"><Package size={25} /></span>
      <h1 className="mt-5 text-2xl">{t("orders")}</h1>
      <p className="mt-3 max-w-md text-sm leading-6 text-neutral-600">{t("ordersAwaitingCheckout")}</p>
      <p className="mt-2 max-w-md text-xs leading-5 text-neutral-500">{t("noTracking")}</p>
      <Button className="mt-6" onClick={browse}>{t("seeStore")} <ArrowRight size={17} /></Button>
    </section>
  );
}

export function TrackingUnavailableView({ browse }: { browse: () => void }) {
  const { t } = useLocale();
  return (
    <section className="mx-auto flex min-h-[55dvh] max-w-xl flex-col items-center justify-center px-5 py-14 text-center">
      <span className="circle bg-mist"><Package size={25} /></span>
      <h1 className="mt-5 text-2xl">{t("followOrder")}</h1>
      <p className="mt-3 text-sm leading-6 text-neutral-600">{t("noTracking")}</p>
      <Button className="mt-6" onClick={browse}>{t("seeStore")} <ArrowRight size={17} /></Button>
    </section>
  );
}
