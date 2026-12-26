import { useEffect, useMemo, useState } from "react";
import { ChartLineUp, Eye, ShoppingCart, TrendUp } from "@phosphor-icons/react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Product } from "../domain";
import type { AdminOrder } from "./order-data";
import { Button, Skeleton, price } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type Visit = { local_day: string; page_path: string; request_count: number };
type ProductView = { product_id: string; local_day: string; view_count: number };
const paidStates = new Set(["paid", "preparing", "packed", "in_transit", "arrived", "delivered"]);

export function AnalyticsPage({ orders, products }: { orders: AdminOrder[]; products: Product[] }) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [visits, setVisits] = useState<Visit[]>([]);
  const [productViews, setProductViews] = useState<ProductView[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);
  const start = useMemo(() => { const date = new Date(); date.setDate(date.getDate() - period + 1); return date.toISOString().slice(0, 10); }, [period]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      restRequest<Visit[]>(`siggil_site_visits?select=local_day,page_path,request_count&local_day=gte.${start}&order=local_day.asc&limit=10000`),
      restRequest<ProductView[]>(`siggil_product_view_counts?select=product_id,local_day,view_count&local_day=gte.${start}&order=local_day.asc&limit=10000`),
      restRequest<Array<{ id: string; slug: string }>>("siggil_products?select=id,slug&limit=500"),
    ]).then(([visitRows, viewRows, catalog]) => { if (active) { const slugById = new Map(catalog.map((item) => [item.id, item.slug])); setVisits(visitRows); setProductViews(viewRows.map((row) => ({ ...row, product_id: slugById.get(row.product_id) || row.product_id }))); } })
      .catch(() => { if (active) { setVisits([]); setProductViews([]); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [start]);

  const daily = useMemo(() => {
    const map = new Map<string, { date: string; visits: number; views: number; orders: number; revenue: number }>();
    const now = new Date();
    for (let i = period - 1; i >= 0; i--) {
      const day = new Date(now); day.setDate(now.getDate() - i);
      const key = day.toISOString().slice(0, 10);
      map.set(key, { date: day.toLocaleDateString(fr ? "fr-FR" : "es-ES", { day: "2-digit", month: "short" }), visits: 0, views: 0, orders: 0, revenue: 0 });
    }
    for (const row of visits) { const point = map.get(row.local_day); if (point) point.visits += Number(row.request_count); }
    for (const row of productViews) { const point = map.get(row.local_day); if (point) point.views += Number(row.view_count); }
    for (const order of orders) { const point = map.get(order.createdAt.slice(0, 10)); if (point && paidStates.has(order.status)) { point.orders++; point.revenue += order.total / 100; } }
    return [...map.values()];
  }, [fr, orders, period, productViews, visits]);
  const totals = daily.reduce((result, point) => ({ visits: result.visits + point.visits, views: result.views + point.views, orders: result.orders + point.orders, revenue: result.revenue + point.revenue }), { visits: 0, views: 0, orders: 0, revenue: 0 });
  const topViewed = useMemo(() => {
    const totalsByProduct = new Map<string, number>();
    for (const row of productViews) totalsByProduct.set(row.product_id, (totalsByProduct.get(row.product_id) || 0) + Number(row.view_count));
    return products.map((product) => ({ product, count: totalsByProduct.get(product.id) || 0 })).sort((a, b) => b.count - a.count).slice(0, 8);
  }, [products, productViews]);
  const conversion = totals.visits ? totals.orders / totals.visits * 100 : 0;
  const demoCount = orders.filter((order) => order.isDemo).length;

  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">{fr ? "Performance de la boutique" : "Rendimiento de la tienda"}</h2><p className="mt-1 text-sm text-neutral-500">{fr ? "Vues de pages comptées par l'application, vues produit agrégées et commandes enregistrées." : "Visitas de páginas contadas por la aplicación, vistas de producto agregadas y pedidos registrados."}</p></div><div className="flex gap-1 rounded-full bg-white p-1">{[7, 30, 90].map((value) => <button key={value} type="button" onClick={() => setPeriod(value)} className={`min-h-9 rounded-full px-3 text-xs ${period === value ? "bg-ink text-white" : "text-neutral-600"}`}>{value} {fr ? "jours" : "días"}</button>)}</div></div>
    {demoCount > 0 && <p className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">{fr ? `${demoCount} commandes de démonstration entrent dans les mesures commerciales. Les visites proviennent des ouvertures de routes suivies par l'application, pas de chaque requête d'image.` : `${demoCount} pedidos de demostración aparecen en las métricas comerciales. Las visitas proceden de rutas abiertas dentro de la aplicación, no de cada solicitud de imagen.`}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric icon={<Eye size={18} />} label={fr ? "Visites de pages" : "Visitas de páginas"} value={loading ? "…" : totals.visits} /><Metric icon={<ChartLineUp size={18} />} label={fr ? "Vues produit" : "Vistas de producto"} value={loading ? "…" : totals.views} /><Metric icon={<ShoppingCart size={18} />} label={fr ? "Commandes payées" : "Pedidos pagados"} value={loading ? "…" : totals.orders} /><Metric icon={<TrendUp size={18} />} label={fr ? "Conversion visites → commandes" : "Conversión visitas → pedidos"} value={loading ? "…" : `${conversion.toFixed(1)} %`} /></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,.8fr)]"><section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><h3 className="text-base">{fr ? "Trafic et commandes" : "Tráfico y pedidos"}</h3><span className="text-xs text-neutral-500">{fr ? "Derniers" : "Últimos"} {period} {fr ? "jours" : "días"}</span></div>{loading ? <Skeleton className="mt-4 h-64 w-full" /> : <div className="mt-4 h-64 w-full min-w-0"><ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={daily} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e8e8e8" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><Tooltip /><Line type="monotone" dataKey="visits" name={fr ? "Visites" : "Visitas"} stroke="#191919" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="views" name={fr ? "Vues produit" : "Vistas de producto"} stroke="#9b9b9b" strokeWidth={1.5} dot={false} /><Line type="monotone" dataKey="orders" name={fr ? "Commandes payées" : "Pedidos pagados"} stroke="#4c7a83" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}</section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-base">{fr ? "Produits les plus consultés" : "Productos más vistos"}</h3><div className="mt-3 divide-y divide-neutral-100">{topViewed.map(({ product, count }, index) => <div key={product.id} className="flex items-center gap-3 py-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mist text-xs font-semibold">{index + 1}</span><span className="min-w-0 flex-1"><b className="block truncate text-sm">{product.name}</b><small className="text-neutral-500">{product.publicCode || product.id}</small></span><b className="tabular-nums">{count}</b></div>)}{!topViewed.some((item) => item.count > 0) && <p className="py-4 text-sm text-neutral-500">{fr ? "Les vues produit apparaîtront après les premières consultations." : "Las vistas aparecerán después de las primeras visitas."}</p>}</div></section></div>
    <p className="rounded-xl bg-white p-3 text-xs leading-5 text-neutral-500">{fr ? `Chiffre d'affaires rapproché des statuts de commande : ${price(Math.round(totals.revenue * 100))}. Les données de localisation ne sont pas collectées.` : `Ingresos calculados desde estados de pedido: ${price(Math.round(totals.revenue * 100))}. No se recopilan datos de ubicación.`}</p>
  </section>;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) { return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><span className="flex size-9 items-center justify-center rounded-xl bg-mist">{icon}</span><small className="mt-3 block text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>; }
