import { useEffect, useMemo, useState } from "react";
import { CheckCircle, Clock, Factory, Play, XCircle } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { Button, Skeleton } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type Job = { id: string; order_line_id: string; variant_id: string; quantity: number; status: "queued" | "in_progress" | "ready" | "cancelled"; due_date: string; received_at: string | null; created_at: string; updated_at: string };
type Line = { id: string; order_id: string; sku_snapshot: string; product_name_es_snapshot: string; product_name_fr_snapshot: string; color_snapshot: string; size_snapshot: string };
type Order = { id: string; reference: string };
type Variant = { id: string; sku: string };
type Row = Job & { line?: Line; order?: Order; variant?: Variant };

export function AtelierPage({ notify }: Pick<Ctx, "notify">) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [busyId, setBusyId] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      restRequest<Job[]>("siggil_production_orders?select=id,order_line_id,variant_id,quantity,status,due_date,received_at,created_at,updated_at&order=due_date.asc&limit=500"),
      restRequest<Line[]>("siggil_order_lines?select=id,order_id,sku_snapshot,product_name_es_snapshot,product_name_fr_snapshot,color_snapshot,size_snapshot&limit=1000"),
      restRequest<Order[]>("siggil_orders?select=id,reference&limit=500"),
      restRequest<Variant[]>("siggil_product_variants?select=id,sku&limit=1000"),
    ]).then(([jobs, lines, orders, variants]) => {
      if (!active) return;
      const lineById = new Map(lines.map((line) => [line.id, line]));
      const orderById = new Map(orders.map((order) => [order.id, order]));
      const orderIdByLine = new Map(lines.map((line) => [line.id, line.order_id]));
      const variantById = new Map(variants.map((variant) => [variant.id, variant]));
      setRows(jobs.map((job) => { const line = lineById.get(job.order_line_id); return { ...job, line, order: line ? orderById.get(orderIdByLine.get(line.id) || "") : undefined, variant: variantById.get(job.variant_id) }; }));
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : (fr ? "La file atelier n'a pas pu être chargée." : "No se pudo cargar la cola del taller.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fr, reload]);

  const filtered = useMemo(() => rows.filter((row) => `${row.order?.reference || ""} ${row.variant?.sku || ""} ${row.line?.product_name_fr_snapshot || ""} ${row.line?.product_name_es_snapshot || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [query, rows]);
  const queued = rows.filter((row) => row.status === "queued").length;
  const progress = rows.filter((row) => row.status === "in_progress").length;
  const ready = rows.filter((row) => row.status === "ready").length;
  const overdue = rows.filter((row) => ["queued", "in_progress"].includes(row.status) && row.due_date < new Date().toISOString().slice(0, 10)).length;

  async function setStatus(row: Row, status: "in_progress" | "cancelled") {
    setBusyId(row.id);
    try {
      await restRequest(`siggil_production_orders?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status, updated_at: new Date().toISOString() }) });
      notify(fr ? "L'état de production a été enregistré." : "El estado de producción se ha guardado.");
      setReload((value) => value + 1);
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "L'état n'a pas été enregistré." : "No se pudo guardar el estado.")); }
    finally { setBusyId(""); }
  }

  async function complete(row: Row) {
    setBusyId(row.id);
    try {
      await restRequest("rpc/siggil_admin_complete_production", { method: "POST", body: JSON.stringify({ p_production_order_id: row.id, p_idempotency_key: `atelier-completion-${row.id}` }) });
      notify(fr ? "Production réceptionnée. Le stock physique a été mis à jour." : "Producción recibida. El stock físico se ha actualizado.");
      setReload((value) => value + 1);
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "La réception n'a pas été enregistrée." : "No se pudo registrar la recepción.")); }
    finally { setBusyId(""); }
  }

  async function setDueDate(row: Row, dueDate: string) {
    if (!dueDate || dueDate === row.due_date) return;
    try {
      await restRequest(`siggil_production_orders?id=eq.${encodeURIComponent(row.id)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ due_date: dueDate, updated_at: new Date().toISOString() }) });
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, due_date: dueDate } : item));
      notify(fr ? "Date promise modifiée." : "Fecha prevista actualizada.");
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "La date n'a pas été enregistrée." : "No se pudo guardar la fecha.")); }
  }

  const labelStatus = (status: Job["status"]) => ({ queued: fr ? "À lancer" : "Pendiente", in_progress: fr ? "En cours" : "En curso", ready: fr ? "Réceptionné" : "Recibido", cancelled: fr ? "Annulé" : "Cancelado" })[status];
  return <section className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg">{fr ? "Atelier et production" : "Taller y producción"}</h2><p className="mt-1 text-sm text-neutral-500">{fr ? "L'atelier peut démarrer, replanifier, annuler ou réceptionner chaque ligne de production. La réception met à jour le stock dans une transaction." : "El taller puede iniciar, reprogramar, cancelar o recibir cada línea. La recepción actualiza el inventario en una transacción."}</p></div><label className="min-h-10 min-w-[210px] flex-1 sm:max-w-xs"><input className="field min-h-10" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={fr ? "Commande, produit ou référence" : "Pedido, producto o referencia"} /></label></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label={fr ? "À lancer" : "Pendientes"} value={queued} /><Metric label={fr ? "En cours" : "En curso"} value={progress} /><Metric label={fr ? "Réceptionnés" : "Recibidos"} value={ready} /><Metric label={fr ? "En retard" : "Atrasados"} value={overdue} /></div>
    {error && <p role="alert" className="rounded-xl bg-white p-4 text-sm text-danger">{error}</p>}
    {loading ? <div className="space-y-3">{[0,1,2].map((item) => <Skeleton key={item} className="h-28 rounded-2xl" />)}</div> : <div className="grid gap-3 lg:grid-cols-2">{filtered.map((row) => <article key={row.id} className="rounded-2xl border border-neutral-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-neutral-500">{row.order?.reference || "—"} · {row.variant?.sku || row.line?.sku_snapshot || "—"}</p><h3 className="mt-1 truncate font-medium">{fr ? row.line?.product_name_fr_snapshot : row.line?.product_name_es_snapshot}</h3><p className="mt-1 text-xs text-neutral-500">{row.line?.color_snapshot} · {fr ? "Taille" : "Talla"} {row.line?.size_snapshot} · {row.quantity} {fr ? "pièce(s)" : "unidad(es)"}</p></div><span className="rounded-full bg-mist px-2.5 py-1 text-[10px]">{labelStatus(row.status)}</span></div><div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3"><label className="mr-auto text-xs text-neutral-500">{fr ? "Date promise" : "Fecha prevista"}<input className="field mt-1 min-h-9 w-40 text-xs" type="date" value={row.due_date} onChange={(event) => void setDueDate(row, event.target.value)} disabled={row.status === "ready" || row.status === "cancelled"} /></label>{row.status === "queued" && <Button type="button" variant="outline" className="min-h-9 px-3" disabled={busyId === row.id} onClick={() => void setStatus(row, "in_progress")}><Play size={15} />{fr ? "Démarrer" : "Iniciar"}</Button>}{row.status === "in_progress" && <Button type="button" className="min-h-9 px-3" disabled={busyId === row.id} onClick={() => void complete(row)}><CheckCircle size={15} />{fr ? "Réceptionner" : "Recibir"}</Button>}{["queued", "in_progress"].includes(row.status) && <button type="button" className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-neutral-500 hover:bg-mist" disabled={busyId === row.id} onClick={() => void setStatus(row, "cancelled")}><XCircle size={15} />{fr ? "Annuler" : "Cancelar"}</button>}{row.status === "ready" && <span className="flex items-center gap-1 text-xs text-neutral-500"><Clock size={15} />{row.received_at ? new Date(row.received_at).toLocaleDateString(fr ? "fr-FR" : "es-ES") : fr ? "Réceptionné" : "Recibido"}</span>}</div></article>)}{!filtered.length && <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-7 text-center text-sm text-neutral-500 lg:col-span-2">{rows.length ? (fr ? "Aucun résultat pour cette recherche." : "No hay resultados para esta búsqueda.") : (fr ? "Aucune ligne atelier liée aux commandes." : "No hay líneas de taller vinculadas a pedidos.")}</div>}</div>}
  </section>;
}

function Metric({ label, value }: { label: string; value: number }) { return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><small className="text-neutral-500">{label}</small><b className="mt-1 block text-lg">{value}</b></article>; }
