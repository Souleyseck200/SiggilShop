import { useEffect, useMemo, useState } from "react";
import { CheckCircle, Eye, Package, ShoppingCart, Warning } from "@phosphor-icons/react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { price } from "../components/ui";
import { useLocale } from "../i18n";
import type { Product } from "../domain";
import type { AdminOrder } from "./order-data";
import { restRequest } from "../lib/supabase";

const completedPaymentStatuses = new Set(["paid", "preparing", "packed", "in_transit", "arrived", "delivered"]);

export function DashboardPage({ products, orders, ordersAvailable }: { products: Product[]; orders: AdminOrder[]; ordersAvailable: boolean }) {
  const { locale, t } = useLocale();
  const [days, setDays] = useState(7);
  const [visits, setVisits] = useState<number | null>(null);
  const [visitError, setVisitError] = useState(false);
  useEffect(() => {
    let active = true;
    const since = new Date();
    since.setDate(since.getDate() - 29);
    void restRequest<Array<{ request_count: number }>>(`siggil_site_visits?select=request_count&local_day=gte.${since.toISOString().slice(0, 10)}&limit=5000`)
      .then((rows) => { if (active) { setVisits(rows.reduce((sum, row) => sum + Number(row.request_count || 0), 0)); setVisitError(false); } })
      .catch(() => { if (active) setVisitError(true); })
      ;
    return () => { active = false; };
  }, []);
  const data = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Array.from({ length: days }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - days + 1 + index);
      const next = new Date(date);
      next.setDate(date.getDate() + 1);
      const paid = orders.filter((order) => completedPaymentStatuses.has(order.status) && +new Date(order.createdAt) >= +date && +new Date(order.createdAt) < +next);
      return {
        date: date.toLocaleDateString(locale === "fr" ? "fr-FR" : "es-ES", { day: "numeric", month: "short" }),
        sales: paid.reduce((sum, order) => sum + order.total, 0) / 100,
      };
    });
  }, [days, locale, orders]);
  const paidTotal = data.reduce((sum, item) => sum + item.sales * 100, 0);
  const stats = [
    [t("products"), products.filter((product) => product.active).length, Package],
    [t("orders"), ordersAvailable ? orders.length : "—", ShoppingCart],
    [t("delivered"), ordersAvailable ? orders.filter((order) => order.status === "delivered").length : "—", CheckCircle],
    [t("lowStock"), products.flatMap((product) => product.variants).filter((variant) => variant.qty <= variant.threshold).length, Warning],
    [locale === "fr" ? "Visites · 30 j" : "Visitas · 30 d", visits === null ? visitError ? "—" : "…" : visits, Eye],
  ] as const;
  const demoOrders = orders.filter((order) => order.isDemo).length;

  const top = useMemo(() => {
    const quantities = new Map<string, number>();
    for (const order of orders) {
      if (!completedPaymentStatuses.has(order.status)) continue;
      for (const line of order.lines) quantities.set(line.sku, (quantities.get(line.sku) || 0) + line.quantity);
    }
    return products.map((product) => ({
      product,
      count: product.variants.reduce((sum, variant) => sum + (quantities.get(variant.id) || 0), 0),
    })).sort((a, b) => b.count - a.count).slice(0, 4);
  }, [orders, products]);

  return (
    <div className="space-y-7">
      {demoOrders > 0 && <p className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs leading-5 text-neutral-600">{locale === "fr" ? `${demoOrders} commandes de démonstration alimentent les graphiques et les reçus. Elles portent l'étiquette « Démo » et sont séparables des opérations réelles.` : `${demoOrders} pedidos de demostración alimentan los gráficos y recibos. Llevan la etiqueta « Demo » y se pueden separar de las operaciones reales.`}</p>}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {stats.map(([label, value, Icon]) => (
          <div key={label} className="flex items-center gap-2.5 rounded-2xl bg-[#f7f7f8] p-3 md:gap-4 md:p-5">
            <span className="circle bg-[#eeeef0]"><Icon size={21} weight="fill" /></span>
            <div><small className="text-neutral-600">{label}</small><p className="text-xl font-medium">{value}</p></div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl bg-white p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg">{t("salesReport")}</h2>
            <p className="mt-1 text-sm text-neutral-500">{t("paidOnlyMetrics")}</p>
            <p className="my-5 text-3xl font-medium">{ordersAvailable ? price(Math.round(paidTotal)) : "—"}</p>
          </div>
          <div className="flex gap-1 rounded-full bg-mist p-1">
            {[7, 30, 90].map((period) => <button key={period} type="button" onClick={() => setDays(period)} className={`rounded-full px-3 py-2 text-sm ${days === period ? "bg-white shadow-sm" : "text-neutral-500"}`}>{period} j</button>)}
          </div>
        </div>
        {ordersAvailable ? (
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 14, right: 15, left: 4, bottom: 0 }}>
                <XAxis dataKey="date" axisLine={false} tickLine={false} minTickGap={28} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(value) => price(Math.round(Number(value) * 100))} />
                <Line type="monotone" dataKey="sales" name={t("salesReport")} stroke="#4c7a83" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <p className="rounded-xl bg-mist p-4 text-sm text-neutral-600">{t("salesUnavailable")}</p>}
      </section>

      <section className="rounded-2xl bg-white p-4 md:p-6">
        <h2 className="text-lg">{t("bestSelling")}</h2>
        {top.length ? <div aria-label={t("bestSelling")} className="mt-4 rail -mx-4 gap-3 px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible">
          {top.map(({ product, count }) => <article key={product.id} className="w-[72vw] max-w-sm shrink-0 snap-start rounded-2xl bg-mist p-3 md:w-auto md:max-w-none md:min-w-0">
            {product.photos[0] && <img src={product.photos[0]} alt="" className="aspect-[4/3] w-full rounded-xl bg-white object-contain p-2" />}
            <h3 className="mt-2 truncate text-sm font-medium">{product.name}</h3>
            <p className="text-xs text-neutral-500">{count} {t("unitsSold")}</p>
          </article>)}
        </div> : <p className="mt-3 text-sm text-neutral-500">{ordersAvailable ? t("noSales") : t("salesUnavailable")}</p>}
      </section>
    </div>
  );
}
