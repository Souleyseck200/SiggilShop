import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, DownloadSimple, Plus, Wallet } from "@phosphor-icons/react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Ctx } from "../types/app";
import { Button, Field, Sheet, Skeleton, price } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type Kind = "product_sale" | "shipping_income" | "discount" | "payment_fee" | "refund" | "inventory_purchase" | "atelier_cost" | "shipping_cost" | "tax" | "operating_expense" | "other_income" | "adjustment";
type Entry = { id: string; reference: string; kind: Kind; direction: "income" | "expense"; category: string; description: string; amount_cents: number; status: "draft" | "posted" | "void"; source: string; order_id: string | null; occurred_at: string; is_demo: boolean };
const kinds: Kind[] = ["product_sale", "shipping_income", "discount", "payment_fee", "refund", "inventory_purchase", "atelier_cost", "shipping_cost", "tax", "operating_expense", "other_income", "adjustment"];

export function FinancePage({ notify }: Pick<Ctx, "notify">) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void restRequest<Entry[]>("siggil_financial_transactions?select=id,reference,kind,direction,category,description,amount_cents,status,source,order_id,occurred_at,is_demo&order=occurred_at.desc&limit=1000")
      .then((rows) => { if (active) setEntries(rows); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : (fr ? "Les écritures n'ont pas pu être chargées." : "No se pudieron cargar los registros.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fr, refresh]);

  const posted = entries.filter((item) => item.status === "posted");
  const income = posted.filter((item) => item.direction === "income").reduce((sum, item) => sum + Number(item.amount_cents), 0);
  const expense = posted.filter((item) => item.direction === "expense").reduce((sum, item) => sum + Number(item.amount_cents), 0);
  const demoCount = entries.filter((item) => item.is_demo).length;
  const byDay = useMemo(() => {
    const result = new Map<string, { day: string; income: number; expense: number }>();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      result.set(key, { day: d.toLocaleDateString(fr ? "fr-FR" : "es-ES", { day: "2-digit", month: "short" }), income: 0, expense: 0 });
    }
    for (const item of posted) {
      const key = item.occurred_at.slice(0, 10);
      const point = result.get(key);
      if (point) point[item.direction] += Number(item.amount_cents) / 100;
    }
    return [...result.values()];
  }, [fr, posted]);
  const visible = entries.filter((item) => `${item.reference} ${item.category} ${item.description} ${item.kind}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of posted) map.set(item.category, (map.get(item.category) || 0) + (item.direction === "income" ? Number(item.amount_cents) : -Number(item.amount_cents)));
    return [...map.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 8);
  }, [posted]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const amount = Math.round(Number(form.get("amount")) * 100);
    const kind = String(form.get("kind")) as Kind;
    const direction = String(form.get("direction")) as "income" | "expense";
    const category = String(form.get("category") || "").trim();
    const description = String(form.get("description") || "").trim();
    if (!Number.isSafeInteger(amount) || amount < 1 || !category || !description) return notify(fr ? "Complète le type, la catégorie, le motif et le montant." : "Completa tipo, categoría, motivo e importe.");
    setBusy(true);
    try {
      await restRequest("siggil_financial_transactions", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ kind, direction, category, description, amount_cents: amount, source: "manual", occurred_at: new Date(String(form.get("occurred_at") || new Date().toISOString())).toISOString(), status: "posted", idempotency_key: crypto.randomUUID() }) });
      notify(fr ? "Écriture comptable ajoutée." : "Registro contable añadido.");
      setEditing(false); setRefresh((value) => value + 1);
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "L'écriture n'a pas été enregistrée." : "No se pudo guardar el registro.")); }
    finally { setBusy(false); }
  }

  function exportCsv() {
    if (!visible.length) return notify(fr ? "Aucune écriture à exporter." : "No hay registros para exportar.");
    const header = ["reference", "kind", "direction", "category", "description", "amount_cents", "status", "occurred_at"];
    const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const blob = new Blob(["\ufeff" + [header.map(csvCell).join(","), ...visible.map((entry) => header.map((key) => csvCell((entry as unknown as Record<string, unknown>)[key])).join(","))].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "siggil-comptabilite.csv"; anchor.click(); URL.revokeObjectURL(url);
  }

  const labelKind = (kind: Kind) => ({ product_sale: fr ? "Vente produit" : "Venta de producto", shipping_income: fr ? "Livraison facturée" : "Envío cobrado", discount: fr ? "Remise" : "Descuento", payment_fee: fr ? "Frais de paiement" : "Comisión de pago", refund: fr ? "Remboursement" : "Reembolso", inventory_purchase: fr ? "Achats de stock" : "Compra de inventario", atelier_cost: fr ? "Atelier" : "Taller", shipping_cost: fr ? "Transport" : "Transporte", tax: fr ? "Taxes" : "Impuestos", operating_expense: fr ? "Frais d'exploitation" : "Gastos operativos", other_income: fr ? "Autre revenu" : "Otro ingreso", adjustment: fr ? "Ajustement" : "Ajuste" })[kind];

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg">{fr ? "Comptabilité de gestion" : "Contabilidad de gestión"}</h2><p className="mt-1 text-sm text-neutral-500">{fr ? "Recettes, frais, remboursements et achats regroupés par catégorie." : "Ingresos, gastos, reembolsos y compras agrupados por categoría."}</p></div><Button onClick={() => setEditing(true)}><Plus size={17} />{fr ? "Ajouter une écriture" : "Añadir registro"}</Button></div>
    {demoCount > 0 && <p className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-xs leading-5 text-neutral-600">{fr ? `${demoCount} écritures de démonstration sont présentes pour parcourir les rapports. Elles sont isolées et supprimables avant l'ouverture commerciale.` : `${demoCount} registros de demostración permiten recorrer los informes. Se pueden eliminar por separado antes de abrir la tienda.`}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric icon={<ArrowUp size={18} />} label={fr ? "Revenus enregistrés" : "Ingresos registrados"} value={price(income)} /><Metric icon={<ArrowDown size={18} />} label={fr ? "Charges enregistrées" : "Gastos registrados"} value={price(expense)} /><Metric icon={<Wallet size={18} />} label={fr ? "Solde net" : "Balance neta"} value={price(income - expense)} /><Metric icon={<Wallet size={18} />} label={fr ? "Écritures publiées" : "Registros contabilizados"} value={posted.length} /></div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(16rem,.75fr)]"><section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-base">{fr ? "Flux sur 30 jours" : "Flujo de 30 días"}</h3>{loading ? <Skeleton className="mt-4 h-56 w-full" /> : <div className="mt-4 h-56 w-full min-w-0"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={byDay} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e8e8e8" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} minTickGap={25} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><Tooltip formatter={(value) => price(Math.round(Number(value) * 100))} /><Bar dataKey="income" name={fr ? "Revenus" : "Ingresos"} fill="#191919" radius={[4, 4, 0, 0]} /><Bar dataKey="expense" name={fr ? "Charges" : "Gastos"} fill="#b8b8b8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>}</section><section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><h3 className="text-base">{fr ? "Répartition par catégorie" : "Resumen por categoría"}</h3><div className="mt-3 space-y-3">{byCategory.map(([category, amount]) => <div key={category}><div className="flex justify-between gap-3 text-xs"><span className="truncate">{category}</span><b>{price(Math.abs(amount))}</b></div><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-mist"><div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, Math.max(6, Math.abs(amount) / Math.max(1, income, expense) * 100))}%` }} /></div></div>)}{!byCategory.length && !loading && <p className="text-sm text-neutral-500">{fr ? "Aucune écriture publiée." : "No hay registros contabilizados."}</p>}</div></section></div>
    <div className="flex flex-wrap items-center justify-between gap-2"><label className="min-h-10 flex-1 sm:max-w-sm"><input className="field min-h-10" type="search" placeholder={fr ? "Chercher une écriture" : "Buscar un registro"} value={query} onChange={(event) => setQuery(event.target.value)} /></label><Button type="button" variant="outline" onClick={exportCsv}><DownloadSimple size={16} />{fr ? "Exporter CSV" : "Exportar CSV"}</Button></div>
    {error && <p role="alert" className="rounded-xl bg-white p-4 text-sm text-danger">{error}</p>}
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"><div className="hidden grid-cols-[.7fr_1fr_1.2fr_1.5fr_.7fr] gap-3 bg-mist px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-neutral-500 md:grid"><span>{fr ? "Référence" : "Referencia"}</span><span>{fr ? "Type" : "Tipo"}</span><span>{fr ? "Catégorie" : "Categoría"}</span><span>{fr ? "Détail" : "Detalle"}</span><span className="text-right">{fr ? "Montant" : "Importe"}</span></div>{loading ? <div className="space-y-3 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div> : visible.map((entry) => <div key={entry.id} className="grid gap-1 border-t border-neutral-100 px-4 py-3 md:grid-cols-[.7fr_1fr_1.2fr_1.5fr_.7fr] md:items-center md:gap-3"><b className="font-mono text-xs">{entry.reference}</b><span className="text-xs">{labelKind(entry.kind)}</span><span className="truncate text-xs text-neutral-500">{entry.category}</span><span className="truncate text-sm">{entry.description}</span><b className={`text-sm tabular-nums md:text-right ${entry.direction === "expense" ? "text-neutral-600" : ""}`}>{entry.direction === "expense" ? "−" : "+"}{price(Number(entry.amount_cents))}</b></div>)}{!loading && !visible.length && <p className="p-5 text-center text-sm text-neutral-500">{fr ? "Aucune écriture ne correspond." : "No hay registros coincidentes."}</p>}</div>
    {editing && <Sheet title={fr ? "Nouvelle écriture" : "Nuevo registro"} close={() => !busy && setEditing(false)}><form className="space-y-4" onSubmit={(event) => void submit(event)}><div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium">{fr ? "Type" : "Tipo"}<select className="field mt-1" name="kind">{kinds.map((kind) => <option key={kind} value={kind}>{labelKind(kind)}</option>)}</select></label><label className="text-sm font-medium">{fr ? "Sens" : "Movimiento"}<select className="field mt-1" name="direction"><option value="expense">{fr ? "Charge" : "Gasto"}</option><option value="income">{fr ? "Revenu" : "Ingreso"}</option></select></label></div><Field title={fr ? "Catégorie comptable" : "Categoría contable"} name="category" maxLength={80} required /><Field title={fr ? "Libellé" : "Concepto"} name="description" maxLength={500} required /><Field title={fr ? "Montant (€)" : "Importe (€)"} name="amount" type="number" min="0.01" step="0.01" required /><Field title={fr ? "Date" : "Fecha"} name="occurred_at" type="datetime-local" defaultValue={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} required /><Button disabled={busy} className="w-full">{fr ? "Publier l'écriture" : "Contabilizar el registro"}</Button></form></Sheet>}
  </section>;
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><span className="flex size-9 items-center justify-center rounded-xl bg-mist">{icon}</span><small className="mt-3 block text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>;
}
