import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, DownloadSimple, MagnifyingGlass, Printer, WarningCircle } from "@phosphor-icons/react";
import type { AdminOrder } from "./order-data";
import type { Product } from "../domain";
import { Button, Field, price, Sheet, Skeleton } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";
import { downloadReceiptPdf } from "./receipt-document";

type Row = Record<string, unknown>;
type Props = { path: string; orders: AdminOrder[]; products: Product[]; notify: (message: string) => void; role: string };
type ScreenDefinition = { titleFr: string; titleEs: string; descriptionFr: string; descriptionEs: string; table?: string; select?: string; order?: string };

const screens: Record<string, ScreenDefinition> = {
  "sales/returns": { titleFr: "Demandes de retour", titleEs: "Solicitudes de devolución", descriptionFr: "Examine les demandes avant d’approuver, refuser ou recevoir un article.", descriptionEs: "Revisa las solicitudes antes de aprobar, rechazar o recibir una prenda.", table: "siggil_returns", select: "id,order_id,status,reason,requested_at,due_at,decision", order: "requested_at.desc" },
  "operations/inventory": { titleFr: "Stock par variante", titleEs: "Inventario por variante", descriptionFr: "Compare les unités physiques, réservées, affectées et en quarantaine.", descriptionEs: "Compara las unidades físicas, reservadas, asignadas y en cuarentena.", table: "siggil_product_variants", select: "id,product_id,sku,color_fr,color_es,size_code,physical_units,quarantined_units,reserved_units,allocated_units,low_stock_threshold,made_to_order_enabled,production_days,production_quota,production_reserved,is_active,sort_order", order: "sort_order.asc" },
  "operations/atelier": { titleFr: "File de production atelier", titleEs: "Cola de producción del taller", descriptionFr: "Suis les quantités à produire et les dates promises aux clients.", descriptionEs: "Sigue las cantidades por fabricar y las fechas prometidas a los clientes.", table: "siggil_production_orders", select: "id,order_line_id,variant_id,quantity,status,due_date,received_at,created_at,updated_at", order: "due_date.asc" },
  "finance/payments": { titleFr: "Paiements", titleEs: "Pagos", descriptionFr: "Lecture des paiements enregistrés. Stripe reste désactivé jusqu’à la configuration de son compte et de ses webhooks.", descriptionEs: "Consulta los pagos registrados. Stripe seguirá desactivado hasta configurar la cuenta y sus webhooks.", table: "siggil_payments", select: "id,order_id,external_payment_id,amount_cents,currency,status,created_at,updated_at", order: "created_at.desc" },
  "finance/refunds": { titleFr: "Remboursements", titleEs: "Reembolsos", descriptionFr: "Les remboursements seront déclenchés depuis Stripe puis rapprochés avec leur commande.", descriptionEs: "Los reembolsos se iniciarán en Stripe y se conciliarán con su pedido.", table: "siggil_refunds", select: "id,payment_id,return_id,amount_cents,reason,status,external_refund_id,created_at", order: "created_at.desc" },
  "settings/notifications": { titleFr: "Journal des notifications", titleEs: "Registro de notificaciones", descriptionFr: "État des notifications prévues pour chaque commande ou expédition.", descriptionEs: "Estado de las notificaciones previstas para cada pedido o envío.", table: "siggil_notifications", select: "id,order_id,shipment_id,channel,purpose,recipient_masked,status,provider_reference,created_at,sent_at", order: "created_at.desc" },
  "settings/audit": { titleFr: "Journal d’activité admin", titleEs: "Registro de actividad admin", descriptionFr: "Historique des opérations admin lorsque l’action écrit un événement d’audit.", descriptionEs: "Historial de operaciones admin cuando la acción registra un evento de auditoría.", table: "siggil_audit_log", select: "id,actor_id,entity,entity_id,action,reason,created_at", order: "created_at.desc" },
};

const frLabels: Record<string, string> = {
  id: "ID", order_id: "Commande", status: "État", reason: "Motif", requested_at: "Demandé le", due_at: "Échéance", decision: "Décision",
  sku: "Référence", color_fr: "Couleur", color_es: "Couleur ES", size_code: "Taille", physical_units: "Physique", quarantined_units: "Quarantaine", reserved_units: "Réservé", allocated_units: "Affecté", low_stock_threshold: "Seuil bas", made_to_order_enabled: "Atelier", production_days: "Délai atelier", production_quota: "Capacité", production_reserved: "En production", is_active: "Actif", sort_order: "Ordre",
  order_line_id: "Ligne commande", variant_id: "Variante", quantity: "Quantité", due_date: "Date promise", received_at: "Réception", created_at: "Créé le", updated_at: "Modifié le",
  payment_id: "Paiement", return_id: "Retour", amount_cents: "Montant", currency: "Devise", external_payment_id: "Réf. paiement", external_refund_id: "Réf. remboursement",
  shipment_id: "Expédition", channel: "Canal", purpose: "Objet", recipient_masked: "Destinataire masqué", provider_reference: "Réf. prestataire", sent_at: "Envoyé le", user_id: "Compte admin", role: "Rôle", actor_id: "Auteur", entity: "Type d’objet", entity_id: "ID objet", action: "Action",
};
const esLabels: Record<string, string> = {
  id: "ID", order_id: "Pedido", status: "Estado", reason: "Motivo", requested_at: "Solicitado", due_at: "Fecha límite", decision: "Decisión",
  sku: "Referencia", color_es: "Color", size_code: "Talla", physical_units: "Físico", quarantined_units: "Cuarentena", reserved_units: "Reservado", allocated_units: "Asignado", low_stock_threshold: "Umbral", made_to_order_enabled: "Taller", production_days: "Plazo taller", production_quota: "Capacidad", production_reserved: "En producción", is_active: "Activo", sort_order: "Orden",
  order_line_id: "Línea pedido", variant_id: "Variante", quantity: "Cantidad", due_date: "Fecha prometida", received_at: "Recibido", created_at: "Creado", updated_at: "Actualizado",
  payment_id: "Pago", return_id: "Devolución", amount_cents: "Importe", currency: "Moneda", external_payment_id: "Ref. pago", external_refund_id: "Ref. reembolso",
  shipment_id: "Envío", channel: "Canal", purpose: "Motivo", recipient_masked: "Destinatario oculto", provider_reference: "Ref. proveedor", sent_at: "Enviado", user_id: "Cuenta admin", role: "Rol", actor_id: "Autor", entity: "Tipo de objeto", entity_id: "ID objeto", action: "Acción",
};

function format(value: unknown, key: string, fr: boolean) {
  if (value === null || value === undefined || value === "") return "—";
  if (key.endsWith("_at") || key === "due_date") {
    const date = new Date(String(value));
    return Number.isNaN(+date) ? String(value) : date.toLocaleString(fr ? "fr-FR" : "es-ES", { dateStyle: "short", ...(key.endsWith("_at") ? { timeStyle: "short" as const } : {}) });
  }
  if (typeof value === "boolean") return value ? (fr ? "Oui" : "Sí") : (fr ? "Non" : "No");
  if (typeof value === "object") return JSON.stringify(value);
  if (key.endsWith("_cents")) return price(Number(value));
  return String(value);
}

function toCsv(rows: Row[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const cell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  return [headers.map(cell).join(","), ...rows.map((row) => headers.map((header) => cell(row[header])).join(","))].join("\r\n");
}

function PrintReceipt({ order, fr, close }: { order: AdminOrder; fr: boolean; close: () => void }) {
  return <Sheet title={fr ? `Reçu de commande ${order.reference}` : `Recibo del pedido ${order.reference}`} close={close}>
    <div className="receipt-print-content space-y-5 p-1">
      <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4"><div><p className="text-xs uppercase tracking-[.18em] text-neutral-500">SIGGIL</p><h2 className="mt-1 text-xl">{fr ? "Reçu de commande" : "Recibo del pedido"}</h2></div><div className="text-right text-sm"><b>{order.reference}</b><p className="text-neutral-500">{new Date(order.createdAt).toLocaleDateString(fr ? "fr-FR" : "es-ES")}</p></div></div>
      <div className="text-sm"><b>{order.buyerName}</b><p>{order.buyerPhone}</p><p>{Object.values(order.address).filter((value) => typeof value === "string" || typeof value === "number").join(", ")}</p></div>
      <div className="divide-y divide-neutral-200 border-y border-neutral-200">{order.lines.map((line) => <div key={line.id} className="flex justify-between gap-4 py-3 text-sm"><span>{fr && line.nameFr ? line.nameFr : line.nameEs}<small className="block text-neutral-500">{line.sku} · {line.color} · {fr ? "Taille" : "Talla"} {line.size} · {line.quantity} × {price(line.unitPrice)}</small></span><b>{price(line.lineTotal)}</b></div>)}</div>
      <dl className="ml-auto max-w-xs space-y-2 text-sm"><div className="flex justify-between"><dt>{fr ? "Sous-total" : "Subtotal"}</dt><dd>{price(order.subtotal)}</dd></div>{order.discount > 0 && <div className="flex justify-between"><dt>{fr ? "Remise" : "Descuento"}</dt><dd>−{price(order.discount)}</dd></div>}<div className="flex justify-between"><dt>{fr ? "Livraison" : "Envío"}</dt><dd>{price(order.shipping)}</dd></div><div className="flex justify-between border-t border-neutral-200 pt-2 text-base font-bold"><dt>{fr ? "Total" : "Total"}</dt><dd>{price(order.total)}</dd></div></dl>
      <p className="rounded-xl bg-mist p-3 text-xs leading-5 text-neutral-600">{fr ? "Le PDF reprend le détail de commande enregistré. Il s'agit d'un reçu de commande, pas d'une facture fiscale. Les mentions légales du vendeur et le régime de TVA restent à configurer avant toute facturation commerciale." : "El PDF muestra el detalle del pedido guardado. Es un recibo de pedido, no una factura fiscal. Los datos legales del vendedor y el régimen de IVA deben configurarse antes de emitir facturas comerciales."}</p>
      <div className="grid gap-2 sm:grid-cols-2 print:hidden"><Button type="button" onClick={() => void downloadReceiptPdf(order, fr)}><DownloadSimple size={18} />{fr ? "Télécharger le PDF" : "Descargar PDF"}</Button><Button type="button" variant="outline" onClick={() => window.print()}><Printer size={18} />{fr ? "Imprimer" : "Imprimir"}</Button></div>
    </div>
  </Sheet>;
}

export function WorkspacePage({ path, orders, products, notify, role }: Props) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const definition = screens[path];
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);
  const [receiptOrder, setReceiptOrder] = useState<AdminOrder | null>(null);
  const [returnDecision, setReturnDecision] = useState<{ row: Row; status: "approved" | "rejected" } | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const [savingReturn, setSavingReturn] = useState(false);
  const [preset, setPreset] = useState("editorial");

  useEffect(() => {
    let live = true;
    if (!definition?.table) { setRows([]); setLoading(false); return; }
    setLoading(true); setError("");
    void restRequest<Row[]>(`${definition.table}?select=${definition.select}&order=${definition.order}&limit=500`).then((result) => {
      if (live) setRows(result);
    }).catch(() => {
      if (live) setError(fr ? "Les données n’ont pas pu être chargées depuis Supabase." : "No se pudieron cargar los datos desde Supabase.");
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [definition, fr, reload]);

  const title = definition ? (fr ? definition.titleFr : definition.titleEs) : pageTitles[path]?.[fr ? "fr" : "es"] || (fr ? "Espace de gestion" : "Espacio de gestión");
  const description = definition ? (fr ? definition.descriptionFr : definition.descriptionEs) : pageDescriptions[path]?.[fr ? "fr" : "es"] || "";
  const filteredRows = useMemo(() => rows.filter((row) => JSON.stringify(row).toLocaleLowerCase().includes(query.toLocaleLowerCase())), [rows, query]);

  function exportRows(list: Row[]) {
    if (!list.length) { notify(fr ? "Aucune donnée à exporter." : "No hay datos para exportar."); return; }
    const blob = new Blob(["\ufeff" + toCsv(list)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `siggil-${path.replaceAll("/", "-")}.csv`; anchor.click(); URL.revokeObjectURL(url);
  }

  async function submitReturnDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!returnDecision) return;
    const decision = returnReason.trim();
    if (!decision) return notify(fr ? "Ajoute un motif pour tracer la décision." : "Añade un motivo para registrar la decisión.");
    setSavingReturn(true);
    try {
      await restRequest<unknown>(`siggil_returns?id=eq.${encodeURIComponent(String(returnDecision.row.id))}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status: returnDecision.status, decision }),
      });
      notify(fr ? "Décision de retour enregistrée." : "Decisión de devolución guardada.");
      setReturnDecision(null);
      setReturnReason("");
      setReload((value) => value + 1);
    } catch {
      notify(fr ? "La décision n'a pas pu être enregistrée." : "No se pudo guardar la decisión.");
    } finally {
      setSavingReturn(false);
    }
  }

  if (path === "sales/receipts") return <section className="space-y-4">
    <WorkspaceIntro title={title} description={description || (fr ? "Prépare un reçu de commande imprimable." : "Prepara un recibo imprimible del pedido.")} />
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2 rounded-xl bg-mist px-3"><MagnifyingGlass size={17} /><input className="min-h-10 min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={fr ? "Chercher une commande ou un client" : "Buscar pedido o cliente"} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      {orders.filter((order) => `${order.reference} ${order.buyerName}`.toLowerCase().includes(query.toLowerCase())).map((order) => <div key={order.id} className="flex flex-wrap items-center gap-3 border-t border-neutral-100 py-3"><div className="min-w-0 flex-1"><b className="text-sm">{order.reference}</b><p className="text-xs text-neutral-500">{order.buyerName} · {new Date(order.createdAt).toLocaleDateString(fr ? "fr-FR" : "es-ES")}</p></div><b className="text-sm">{price(order.total)}</b><Button variant="outline" className="min-h-9 px-3" onClick={() => setReceiptOrder(order)}><Printer size={16} />{fr ? "Prévisualiser" : "Vista previa"}</Button></div>)}
      {!orders.length && <EmptyData text={fr ? "Aucune commande disponible pour générer un reçu." : "No hay pedidos disponibles para generar un recibo."} />}
    </div>
    {receiptOrder && <PrintReceipt order={receiptOrder} fr={fr} close={() => setReceiptOrder(null)} />}
  </section>;

  if (path === "sales/customers" || path === "customers/list") {
    const grouped = new Map<string, { name: string; phone: string; count: number; total: number; last: string }>();
    for (const order of orders) {
      const key = order.buyerPhone.trim() || order.buyerName.toLowerCase();
      const current = grouped.get(key) || { name: order.buyerName, phone: order.buyerPhone, count: 0, total: 0, last: order.createdAt };
      current.count += 1; current.total += order.total; if (order.createdAt > current.last) current.last = order.createdAt;
      grouped.set(key, current);
    }
    const customers = [...grouped.values()].filter((item) => `${item.name} ${item.phone}`.toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.total - a.total);
    return <section className="space-y-4"><WorkspaceIntro title={title} description={fr ? "Profils agrégés depuis les commandes enregistrées. Aucun fichier client séparé n’existe encore." : "Perfiles agrupados desde los pedidos registrados. Todavía no existe una ficha de cliente independiente."} /><DataToolbar query={query} setQuery={setQuery} exportAction={() => exportRows(customers.map((item) => ({ name: item.name, phone: item.phone, order_count: item.count, total_cents: item.total, last_order: item.last })))} fr={fr} />
      <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"><div className="hidden grid-cols-[1.4fr_1fr_.7fr_.8fr_1fr] gap-3 bg-mist px-4 py-3 text-[10px] font-semibold uppercase tracking-wide text-neutral-500 sm:grid">{(fr ? ["Client", "Téléphone", "Commandes", "Achats", "Dernière commande"] : ["Cliente", "Teléfono", "Pedidos", "Compras", "Último pedido"]).map((item) => <span key={item}>{item}</span>)}</div>{customers.map((item) => <div key={item.phone || item.name} className="grid gap-1 border-t border-neutral-100 px-4 py-3 text-sm sm:grid-cols-[1.4fr_1fr_.7fr_.8fr_1fr] sm:items-center sm:gap-3"><b>{item.name}</b><a className="text-neutral-600 underline" href={`tel:${item.phone}`}>{item.phone || "—"}</a><span>{item.count} {fr ? "commande(s)" : "pedido(s)"}</span><span>{price(item.total)}</span><span className="text-xs text-neutral-500">{new Date(item.last).toLocaleDateString(fr ? "fr-FR" : "es-ES")}</span></div>)}{!customers.length && <EmptyData text={orders.length ? (fr ? "Aucun client ne correspond à cette recherche." : "Ningún cliente coincide con la búsqueda.") : (fr ? "Les profils apparaîtront avec les premières commandes." : "Los perfiles aparecerán con los primeros pedidos.")} />}</div>
    </section>;
  }

  if (path === "finance/reports") {
    const completed = orders.filter((order) => ["paid", "preparing", "packed", "in_transit", "arrived", "delivered"].includes(order.status));
    const gross = completed.reduce((sum, order) => sum + order.subtotal, 0);
    const discounts = completed.reduce((sum, order) => sum + order.discount, 0);
    const shipping = completed.reduce((sum, order) => sum + order.shipping, 0);
    const total = completed.reduce((sum, order) => sum + order.total, 0);
    return <section className="space-y-4"><WorkspaceIntro title={title} description={fr ? "Synthèse issue des commandes marquées payées. Ce relevé n’est pas encore rapproché des versements Stripe." : "Resumen de pedidos marcados como pagados. Este informe aún no se concilia con los abonos de Stripe."} /><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[[fr ? "Sous-total" : "Subtotal", gross], [fr ? "Remises" : "Descuentos", discounts], [fr ? "Livraison" : "Envío", shipping], [fr ? "Total commande" : "Total pedido", total]].map(([label, amount]) => <article key={String(label)} className="rounded-2xl border border-neutral-200 bg-white p-4"><small className="text-neutral-500">{label}</small><b className="mt-2 block text-xl">{price(Number(amount))}</b></article>)}</div><DataToolbar query={query} setQuery={setQuery} exportAction={() => exportRows(completed.map((order) => ({ reference: order.reference, created_at: order.createdAt, status: order.status, subtotal_cents: order.subtotal, discount_cents: order.discount, shipping_cents: order.shipping, total_cents: order.total })))} fr={fr} /><p className="rounded-xl bg-mist p-4 text-xs text-neutral-600">{fr ? "La marge, les frais Stripe, les taxes et les versements nécessitent leurs données comptables dédiées. Les chiffres ci-dessus sont des sommes de commande." : "El margen, las comisiones de Stripe, los impuestos y los abonos requieren datos contables propios. Las cifras anteriores son sumas de pedidos."}</p></section>;
  }

  if (path === "catalog/media") {
    const media = products.flatMap((product) => product.photos.map((url, index) => ({ product: product.name, url, index: index + 1, storage: url.includes("/storage/v1/object/public/siggil-product-media/") ? "Supabase" : "Externe / public" })));
    const localPaths = media.filter((item) => item.url.startsWith("/media/")).length;
    return <section className="space-y-4"><WorkspaceIntro title={title} description={fr ? "Médias liés au catalogue et au bucket public SIGGIL." : "Archivos vinculados al catálogo y al bucket público SIGGIL."} />{localPaths > 0 && <p role="status" className="flex gap-2 rounded-xl border border-neutral-200 bg-white p-4 text-sm"><WarningCircle size={19} className="shrink-0" />{fr ? `${localPaths} image(s) utilisent encore un chemin /media. Elles doivent être transférées dans le bucket Supabase avant la mise en production.` : `${localPaths} imagen(es) todavía usan una ruta /media. Deben migrarse al bucket de Supabase antes de producción.`}</p>}<DataToolbar query={query} setQuery={setQuery} exportAction={() => exportRows(media.filter((item) => `${item.product} ${item.url}`.toLowerCase().includes(query.toLowerCase())).map((item) => item))} fr={fr} /><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{media.filter((item) => `${item.product} ${item.url}`.toLowerCase().includes(query.toLowerCase())).map((item) => <article key={`${item.product}-${item.url}`} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white"><img src={item.url} alt="" className="aspect-[4/3] w-full bg-mist object-contain p-3" /><div className="flex items-center justify-between gap-3 p-3"><span className="min-w-0"><b className="block truncate text-sm">{item.product}</b><small className="text-neutral-500">{item.storage} · {fr ? "Image" : "Imagen"} {item.index}</small></span><a href={item.url} target="_blank" rel="noreferrer" className="rounded-lg p-2 hover:bg-mist" aria-label={fr ? "Ouvrir l’image" : "Abrir imagen"}><ArrowUp size={16} /></a></div></article>)}</div>{!media.length && <EmptyData text={fr ? "Aucune image de produit n’est liée au catalogue." : "No hay imágenes de producto vinculadas al catálogo."} />}</section>;
  }

  if (path === "analytics/geography") return <section className="space-y-4"><WorkspaceIntro title={title} description={fr ? "Les rapports géographiques ne seront montrés que lorsque leur source sera définie." : "Los informes geográficos aparecerán cuando se defina su fuente."} /><div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7"><div className="flex size-11 items-center justify-center rounded-full bg-mist"><WarningCircle size={22} /></div><h2 className="mt-4 text-lg">{fr ? "Pas encore de données géographiques de visite" : "Aún no hay datos geográficos de visitas"}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-600">{fr ? "Les vues produit agrégées existent, mais aucune ville ou région de visite n’est collectée. Une carte devra utiliser des zones approximatives et agrégées, avec une source analytique configurée et des seuils empêchant d’exposer une personne." : "Existen vistas de producto agregadas, pero no se recopila la ciudad o región de cada visita. El mapa deberá usar áreas aproximadas y agregadas, una fuente analítica configurada y límites que eviten identificar a una persona."}</p></div></section>;

  if (!definition) return <section className="rounded-2xl border border-neutral-200 bg-white p-5"><h2 className="text-base">{fr ? "Section introuvable" : "Sección no disponible"}</h2><p className="mt-2 text-sm text-neutral-500">{fr ? "Cette route ne correspond à aucune page de gestion." : "Esta ruta no corresponde a una página de gestión."}</p></section>;

  const displayRows = filteredRows.map((row) => ({ ...row }));
  const columns = definition.select?.split(",") || [];
  return <section className="space-y-4">
    <WorkspaceIntro title={title} description={description} />
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><MetricCard label={fr ? "Enregistrements" : "Registros"} value={loading ? "…" : rows.length} /><MetricCard label={fr ? "Résultats affichés" : "Resultados visibles"} value={loading ? "…" : filteredRows.length} /><MetricCard label={fr ? "Accès admin" : "Acceso admin"} value={role} /><MetricCard label={fr ? "Source" : "Origen"} value="Supabase" /></div>
    <DataToolbar query={query} setQuery={setQuery} exportAction={() => exportRows(displayRows)} fr={fr} />
    {definition.table && <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      {loading && <div className="space-y-3 p-4"><Skeleton className="h-5 w-40" />{Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-10 w-full" />)}</div>}
      {error && !loading && <p role="alert" className="p-4 text-sm text-danger">{error}</p>}
      {!loading && !error && filteredRows.length > 0 && <>
        <div className="space-y-3 p-3 lg:hidden">
          {filteredRows.map((row, index) => <article key={String(row.id || row.user_id || index)} className="rounded-xl border border-neutral-200 bg-white p-3">
            <dl className="space-y-2.5">{columns.map((column) => <div key={column} className="grid grid-cols-[minmax(6rem,.8fr)_minmax(0,1.2fr)] gap-3 border-b border-neutral-100 pb-2 last:border-0 last:pb-0"><dt className="text-[10px] font-medium uppercase tracking-wide text-neutral-500">{(fr ? frLabels : esLabels)[column] || column.replaceAll("_", " ")}</dt><dd className="min-w-0 break-words text-xs">{format(row[column], column, fr)}</dd></div>)}</dl>
            {path === "sales/returns" && <div className="mt-3 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-3"><Button type="button" variant="outline" className="min-h-10 px-2 text-xs" disabled={row.status === "closed" || row.status === "rejected" || savingReturn} onClick={() => { setReturnDecision({ row, status: "approved" }); setReturnReason(""); }}>{fr ? "Approuver" : "Aprobar"}</Button><Button type="button" variant="outline" className="min-h-10 px-2 text-xs" disabled={row.status === "closed" || row.status === "rejected" || savingReturn} onClick={() => { setReturnDecision({ row, status: "rejected" }); setReturnReason(""); }}>{fr ? "Refuser" : "Rechazar"}</Button></div>}
          </article>)}
        </div>
        <div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[760px] text-left text-xs"><thead className="bg-mist text-neutral-600"><tr>{columns.map((column) => <th key={column} className="px-3 py-3 font-semibold">{(fr ? frLabels : esLabels)[column] || column.replaceAll("_", " ")}</th>)}{path === "sales/returns" && <th className="px-3 py-3">{fr ? "Décision" : "Decisión"}</th>}</tr></thead><tbody>{filteredRows.map((row, index) => <tr key={String(row.id || row.user_id || index)} className="border-t border-neutral-100 align-top hover:bg-neutral-50">{columns.map((column) => <td key={column} className="max-w-64 truncate px-3 py-3" title={String(row[column] ?? "")}>{format(row[column], column, fr)}</td>)}{path === "sales/returns" && <td className="px-3 py-2"><div className="flex gap-1"><Button type="button" variant="outline" className="min-h-8 px-2 text-[10px]" disabled={row.status === "closed" || row.status === "rejected" || savingReturn} onClick={() => { setReturnDecision({ row, status: "approved" }); setReturnReason(""); }}>{fr ? "Approuver" : "Aprobar"}</Button><Button type="button" variant="outline" className="min-h-8 px-2 text-[10px]" disabled={row.status === "closed" || row.status === "rejected" || savingReturn} onClick={() => { setReturnDecision({ row, status: "rejected" }); setReturnReason(""); }}>{fr ? "Refuser" : "Rechazar"}</Button></div></td>}</tr>)}</tbody></table></div>
      </>}
      {!loading && !error && !filteredRows.length && <EmptyData text={rows.length ? (fr ? "Aucun résultat pour cette recherche." : "No hay resultados para esta búsqueda.") : (fr ? "Aucun enregistrement pour le moment." : "Todavía no hay registros.")} />}
    </div>}
    {path === "finance/payments" && <p className="rounded-xl border border-neutral-200 bg-white p-4 text-xs text-neutral-600">{fr ? "La création du checkout et la confirmation serveur restent désactivées. Aucun paiement n’est modifiable manuellement ici." : "La creación del checkout y la confirmación en servidor siguen desactivadas. Aquí no se puede modificar manualmente ningún pago."}</p>}
    {path === "finance/refunds" && <p className="rounded-xl border border-neutral-200 bg-white p-4 text-xs text-neutral-600">{fr ? "Le remboursement réel ne sera disponible qu’après intégration Stripe. Les changements de statut ne doivent pas simuler un transfert d’argent." : "El reembolso real solo estará disponible después de integrar Stripe. Cambiar el estado no debe simular una transferencia de dinero."}</p>}
    {returnDecision && <Sheet title={fr ? (returnDecision.status === "approved" ? "Approuver le retour" : "Refuser le retour") : (returnDecision.status === "approved" ? "Aprobar la devolución" : "Rechazar la devolución")} close={() => !savingReturn && setReturnDecision(null)}>
      <form className="space-y-4" onSubmit={(event) => void submitReturnDecision(event)}>
        <div className="rounded-xl bg-mist p-3 text-sm"><b>{fr ? "Demande de retour" : "Solicitud de devolución"}</b><p className="mt-1 text-xs text-neutral-600">{String(returnDecision.row.reason || (fr ? "Motif non précisé" : "Motivo sin indicar"))}</p></div>
        <label className="block text-sm font-medium">{fr ? "Motif de la décision" : "Motivo de la decisión"}<textarea className="field mt-1 min-h-32 resize-y" value={returnReason} onChange={(event) => setReturnReason(event.target.value)} maxLength={500} required /></label>
        <Button className="w-full" disabled={savingReturn}>{savingReturn ? (fr ? "Enregistrement…" : "Guardando…") : (fr ? "Confirmer la décision" : "Confirmar la decisión")}</Button>
      </form>
    </Sheet>}
    {receiptOrder && <PrintReceipt order={receiptOrder} fr={fr} close={() => setReceiptOrder(null)} />}
  </section>;
}

const pageTitles: Record<string, Record<"fr" | "es", string>> = {
  "analytics/overview": { fr: "Performance et conversion", es: "Rendimiento y conversión" },
  "analytics/geography": { fr: "Zones de visite", es: "Zonas de visitas" },
  "catalog/collections": { fr: "Collections et drops", es: "Colecciones y drops" },
  "catalog/media": { fr: "Médiathèque", es: "Biblioteca multimedia" },
  "customers/list": { fr: "Clients", es: "Clientes" },
  "finance/reports": { fr: "Comptabilité", es: "Contabilidad" },
  "sales/receipts": { fr: "Reçus et factures", es: "Recibos y facturas" },
  "storefront/home": { fr: "Contenu de la boutique", es: "Contenido de la tienda" },
  "storefront/layout": { fr: "Mise en page publique", es: "Diseño público" },
  "storefront/discounts": { fr: "Promotions", es: "Promociones" },
  "storefront/legal": { fr: "Pages légales", es: "Páginas legales" },
  "settings/shipping": { fr: "Zones de livraison", es: "Zonas de envío" },
  "settings/notifications": { fr: "Notifications", es: "Notificaciones" },
  "settings/audit": { fr: "Journal d’activité", es: "Registro de actividad" },
  "operations/inventory": { fr: "Stock par variante", es: "Inventario por variante" },
  "operations/atelier": { fr: "Atelier", es: "Taller" },
  "finance/payments": { fr: "Paiements", es: "Pagos" },
  "finance/refunds": { fr: "Remboursements", es: "Reembolsos" },
  "sales/returns": { fr: "Retours", es: "Devoluciones" },
};
const pageDescriptions: Record<string, Record<"fr" | "es", string>> = {
  "analytics/overview": { fr: "Vues, ventes et performance des références du catalogue.", es: "Vistas, ventas y rendimiento de las referencias del catálogo." },
  "analytics/geography": { fr: "Rapport régional agrégé, sans localisation précise de personnes.", es: "Informe regional agregado, sin ubicación precisa de personas." },
  "catalog/collections": { fr: "Prépare les sélections de saison et les drops SIGGIL.", es: "Prepara selecciones de temporada y lanzamientos SIGGIL." },
  "catalog/media": { fr: "État des images associées au catalogue et au stockage Supabase.", es: "Estado de las imágenes asociadas al catálogo y a Supabase." },
  "customers/list": { fr: "Historique de commandes regroupé pour le support client.", es: "Historial de pedidos agrupado para atención al cliente." },
  "finance/reports": { fr: "Ventes de commandes, remises et livraison par période.", es: "Ventas de pedidos, descuentos y envío por período." },
  "sales/receipts": { fr: "Prévisualise un reçu de commande imprimable.", es: "Previsualiza un recibo de pedido imprimible." },
  "storefront/home": { fr: "Modifie les visuels et textes qui apparaissent sur la vitrine.", es: "Edita los elementos visuales y textos de la tienda." },
  "storefront/layout": { fr: "Choisis une organisation de vitrine dans le système visuel SIGGIL.", es: "Elige una estructura de tienda dentro del sistema visual SIGGIL." },
  "storefront/discounts": { fr: "Prépare les conditions promotionnelles côté boutique.", es: "Prepara las condiciones promocionales de la tienda." },
  "storefront/legal": { fr: "Organise les conditions, la livraison et la confidentialité.", es: "Organiza las condiciones, el envío y la privacidad." },
  "settings/shipping": { fr: "Configure les zones, tarifs et délais de livraison.", es: "Configura zonas, tarifas y plazos de envío." },
};

function WorkspaceIntro({ title, description }: { title: string; description: string }) { return <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5"><h2 className="text-base">{title}</h2><p className="mt-1 max-w-3xl text-xs leading-5 text-neutral-500">{description}</p></div>; }
function MetricCard({ label, value }: { label: string; value: string | number }) { return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><small className="text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>; }
function DataToolbar({ query, setQuery, exportAction, fr }: { query: string; setQuery: (value: string) => void; exportAction: () => void; fr: boolean }) { return <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex min-h-10 min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 sm:max-w-sm"><MagnifyingGlass size={16} className="text-neutral-400" /><input className="min-w-0 flex-1 bg-transparent text-xs outline-none" placeholder={fr ? "Rechercher dans les données" : "Buscar en los datos"} value={query} onChange={(event) => setQuery(event.target.value)} /></label><Button type="button" variant="outline" className="min-h-10 px-3 text-xs" onClick={exportAction}><DownloadSimple size={16} />{fr ? "Exporter CSV" : "Exportar CSV"}</Button></div>; }
function EmptyData({ text }: { text: string }) { return <p className="p-5 text-center text-xs text-neutral-500">{text}</p>; }
