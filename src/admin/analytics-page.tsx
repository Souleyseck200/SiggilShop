import { useEffect, useMemo, useState } from "react";
import { ChartLineUp, Eye, Package, ShoppingCart, TrendUp, WarningCircle } from "@phosphor-icons/react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Product } from "../domain";
import type { AdminOrder } from "./order-data";
import { Button, Skeleton, price } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type Visit = { local_day: string; page_path: string; request_count: number };
type ProductView = { product_id: string; local_day: string; view_count: number };
type ProductClick = { product_id: string; local_day: string };
const paidStates = new Set(["paid", "preparing", "packed", "in_transit", "arrived", "delivered"]);

export function AnalyticsPage({ orders, products }: { orders: AdminOrder[]; products: Product[] }) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [visits, setVisits] = useState<Visit[]>([]);
  const [productViews, setProductViews] = useState<ProductView[]>([]);
  const [productClicks, setProductClicks] = useState<ProductClick[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);
  const start = useMemo(() => { const date = new Date(); date.setDate(date.getDate() - period + 1); return date.toISOString().slice(0, 10); }, [period]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      restRequest<Visit[]>(`siggil_site_visits?select=local_day,page_path,request_count&local_day=gte.${start}&order=local_day.asc&limit=10000`),
      restRequest<ProductView[]>(`siggil_product_view_counts?select=product_id,local_day,view_count&local_day=gte.${start}&order=local_day.asc&limit=10000`),
      restRequest<ProductClick[]>(`siggil_daily_product_clicks?select=product_id,local_day&local_day=gte.${start}&order=local_day.asc&limit=10000`),
      restRequest<Array<{ id: string; slug: string }>>("siggil_products?select=id,slug&limit=500"),
    ]).then(([visitRows, viewRows, clickRows, catalog]) => {
      if (!active) return;
      const slugById = new Map(catalog.map((item) => [item.id, item.slug]));
      setVisits(visitRows);
      setProductViews(viewRows.map((row) => ({ ...row, product_id: slugById.get(row.product_id) || row.product_id })));
      setProductClicks(clickRows.map((row) => ({ ...row, product_id: slugById.get(row.product_id) || row.product_id })));
    }).catch(() => {
      if (active) { setVisits([]); setProductViews([]); setProductClicks([]); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [start]);

  const daily = useMemo(() => {
    const map = new Map<string, { date: string; visits: number; views: number; clicks: number; orders: number; revenue: number }>();
    const now = new Date();
    for (let i = period - 1; i >= 0; i--) {
      const day = new Date(now); day.setDate(now.getDate() - i);
      const key = day.toISOString().slice(0, 10);
      map.set(key, { date: day.toLocaleDateString(fr ? "fr-FR" : "es-ES", { day: "2-digit", month: "short" }), visits: 0, views: 0, clicks: 0, orders: 0, revenue: 0 });
    }
    for (const row of visits) { const point = map.get(row.local_day); if (point) point.visits += Number(row.request_count); }
    for (const row of productViews) { const point = map.get(row.local_day); if (point) point.views += Number(row.view_count); }
    for (const row of productClicks) { const point = map.get(row.local_day); if (point) point.clicks += 1; }
    for (const order of orders) {
      const point = map.get(order.createdAt.slice(0, 10));
      if (point && !order.isDemo && paidStates.has(order.status)) { point.orders++; point.revenue += order.total / 100; }
    }
    return [...map.values()];
  }, [fr, orders, period, productClicks, productViews, visits]);

  const totals = daily.reduce((result, point) => ({ visits: result.visits + point.visits, views: result.views + point.views, clicks: result.clicks + point.clicks, orders: result.orders + point.orders, revenue: result.revenue + point.revenue }), { visits: 0, views: 0, clicks: 0, orders: 0, revenue: 0 });
  const liveOrders = useMemo(() => orders.filter((order) => !order.isDemo && paidStates.has(order.status)), [orders]);
  const unitsSold = useMemo(() => {
    const sold = new Map<string, number>();
    for (const order of liveOrders) for (const line of order.lines) sold.set(line.sku, (sold.get(line.sku) || 0) + line.quantity);
    return sold;
  }, [liveOrders]);
  const viewsByProduct = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of productViews) counts.set(row.product_id, (counts.get(row.product_id) || 0) + Number(row.view_count));
    return counts;
  }, [productViews]);
  const clicksByProduct = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of productClicks) counts.set(row.product_id, (counts.get(row.product_id) || 0) + 1);
    return counts;
  }, [productClicks]);
  const conversion = totals.visits ? totals.orders / totals.visits * 100 : 0;
  const demoCount = orders.filter((order) => order.isDemo).length;

  const signals = useMemo(() => products.filter((product) => product.active).map((product) => {
    const views = viewsByProduct.get(product.id) || 0;
    const clicks = clicksByProduct.get(product.id) || 0;
    const sold = product.variants.reduce((sum, variant) => sum + (unitsSold.get(variant.id) || 0), 0);
    const stock = product.variants.reduce((sum, variant) => sum + variant.qty, 0);
    const threshold = product.variants.reduce((sum, variant) => sum + variant.threshold, 0);
    let priority = 0;
    let title = "";
    let explanation = "";
    if (sold > 0 && stock <= Math.max(threshold * 2, sold)) {
      priority = 100 + sold;
      title = fr ? "Réapprovisionner" : "Reponer stock";
      explanation = fr ? `${sold} unités vendues sur la période, ${stock} disponibles. Vérifie le réassort ou la capacité atelier.` : `${sold} unidades vendidas en el periodo, ${stock} disponibles. Revisa la reposición o la capacidad del taller.`;
    } else if (clicks >= 3 && sold === 0) {
      priority = 60 + clicks;
      title = fr ? "Améliorer la conversion" : "Mejorar la conversión";
      explanation = fr ? `${clicks} clics produit sans commande payée. Contrôle les visuels, le prix et les tailles disponibles.` : `${clicks} clics en el producto sin pedidos pagados. Revisa imágenes, precio y tallas disponibles.`;
    } else if (views >= 5 && sold > 0 && stock > threshold * 2) {
      priority = 40 + sold;
      title = fr ? "Suivre la demande" : "Vigilar la demanda";
      explanation = fr ? `${views} consultations, ${sold} unités vendues et ${stock} disponibles. Garde le niveau actuel et surveille la tendance.` : `${views} visitas, ${sold} unidades vendidas y ${stock} disponibles. Mantén el nivel actual y vigila la tendencia.`;
    }
    return { product, views, clicks, sold, stock, priority, title, explanation };
  }).filter((item) => item.priority > 0).sort((a, b) => b.priority - a.priority).slice(0, 6), [clicksByProduct, fr, products, unitsSold, viewsByProduct]);

  const topViewed = useMemo(() => products.map((product) => ({ product, count: viewsByProduct.get(product.id) || 0, clicks: clicksByProduct.get(product.id) || 0 })).sort((a, b) => b.count - a.count || b.clicks - a.clicks).slice(0, 8), [clicksByProduct, products, viewsByProduct]);

  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">{fr ? "Performance de la boutique" : "Rendimiento de la tienda"}</h2><p className="mt-1 text-sm text-neutral-500">{fr ? "Trafic par route, intérêt produit avec consentement et commandes payées réelles." : "Tráfico por ruta, interés de producto con consentimiento y pedidos reales pagados."}</p></div><div className="flex gap-1 rounded-full bg-white p-1">{[7, 30, 90].map((value) => <button key={value} type="button" onClick={() => setPeriod(value)} className={`min-h-9 rounded-full px-3 text-xs ${period === value ? "bg-ink text-white" : "text-neutral-600"}`}>{value} {fr ? "jours" : "días"}</button>)}</div></div>
    {demoCount > 0 && <p className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">{fr ? `${demoCount} commandes de démonstration sont exclues des chiffres commerciaux réels.` : `${demoCount} pedidos de demostración están excluidos de las cifras comerciales reales.`}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-5"><Metric icon={<Eye size={18} />} label={fr ? "Visites de routes" : "Visitas de rutas"} value={loading ? "…" : totals.visits} /><Metric icon={<ChartLineUp size={18} />} label={fr ? "Vues produit" : "Vistas de producto"} value={loading ? "…" : totals.views} /><Metric icon={<ShoppingCart size={18} />} label={fr ? "Clics produit" : "Clics de producto"} value={loading ? "…" : totals.clicks} /><Metric icon={<Package size={18} />} label={fr ? "Commandes payées" : "Pedidos pagados"} value={loading ? "…" : totals.orders} /><Metric icon={<TrendUp size={18} />} label={fr ? "Conversion visites → commandes" : "Conversión visitas → pedidos"} value={loading ? "…" : `${conversion.toFixed(1)} %`} /></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(18rem,.8fr)]"><section className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><h3 className="text-base">{fr ? "Trafic et commandes" : "Tráfico y pedidos"}</h3><span className="text-xs text-neutral-500">{fr ? "Derniers" : "Últimos"} {period} {fr ? "jours" : "días"}</span></div>{loading ? <Skeleton className="mt-4 h-64 w-full" /> : <div className="mt-4 h-64 w-full min-w-0"><ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={daily} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e8e8e8" /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><Tooltip /><Line type="monotone" dataKey="visits" name={fr ? "Visites" : "Visitas"} stroke="#191919" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="views" name={fr ? "Vues" : "Vistas"} stroke="#9b9b9b" strokeWidth={1.5} dot={false} /><Line type="monotone" dataKey="clicks" name={fr ? "Clics produit" : "Clics producto"} stroke="#d28c46" strokeWidth={1.5} dot={false} /><Line type="monotone" dataKey="orders" name={fr ? "Commandes payées" : "Pedidos pagados"} stroke="#4c7a83" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}</section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-base">{fr ? "Produits les plus consultés" : "Productos más vistos"}</h3><div className="mt-3 divide-y divide-neutral-100">{topViewed.map(({ product, count, clicks }, index) => <div key={product.id} className="flex items-center gap-3 py-3"><span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-mist text-xs font-semibold">{index + 1}</span><span className="min-w-0 flex-1"><b className="block truncate text-sm">{product.name}</b><small className="text-neutral-500">{product.publicCode || product.id} · {clicks} {fr ? "clics" : "clics"}</small></span><b className="tabular-nums">{count}</b></div>)}{!topViewed.some((item) => item.count > 0 || item.clicks > 0) && <p className="py-4 text-sm text-neutral-500">{fr ? "Les consultations et clics apparaîtront après les premières interactions consenties." : "Las visitas y clics aparecerán tras las primeras interacciones consentidas."}</p>}</div></section></div>
    <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><div className="flex items-start gap-3"><span className="circle bg-mist"><WarningCircle size={19} /></span><div><h3 className="text-base">{fr ? "Recommandations de stock" : "Recomendaciones de stock"}</h3><p className="mt-1 text-xs text-neutral-500">{fr ? "Calculées à partir des commandes payées, des consultations consenties et du stock actuel. Elles ne remplacent pas une validation de production." : "Calculadas con pedidos pagados, consultas consentidas y existencias actuales. No sustituyen la validación de producción."}</p></div></div><div className="mt-3 grid gap-3 md:grid-cols-2">{signals.map((item) => <article key={item.product.id} className="rounded-xl bg-mist p-4"><div className="flex items-start justify-between gap-3"><div><b>{item.product.name}</b><p className="mt-1 text-xs text-neutral-600">{item.title}</p></div><span className="rounded-full bg-white px-2.5 py-1 text-xs">{item.stock} {fr ? "en stock" : "en stock"}</span></div><p className="mt-3 text-sm leading-5 text-neutral-600">{item.explanation}</p></article>)}{!signals.length && <p className="rounded-xl bg-mist p-4 text-sm text-neutral-600">{fr ? "Pas encore assez de données réelles pour une recommandation de stock." : "Todavía no hay suficientes datos reales para recomendar existencias."}</p>}</div></section>
    <p className="rounded-xl bg-white p-3 text-xs leading-5 text-neutral-500">{fr ? `Chiffre d’affaires calculé sur les commandes payées réelles : ${price(Math.round(totals.revenue * 100))}. Les visites comptent les changements de route suivis par l’application, pas les requêtes d’images. Les clics et vues produit respectent le consentement analytique.` : `Ingresos calculados con pedidos reales pagados: ${price(Math.round(totals.revenue * 100))}. Las visitas cuentan cambios de ruta, no solicitudes de imágenes. Los clics y vistas respetan el consentimiento analítico.`}</p>
  </section>;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) { return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><span className="flex size-9 items-center justify-center rounded-xl bg-mist">{icon}</span><small className="mt-3 block text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>; }
