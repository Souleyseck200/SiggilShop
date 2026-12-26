import { useMemo, useState } from "react";
import { ArrowRight, EnvelopeSimple, MagnifyingGlass } from "@phosphor-icons/react";
import { Button, Sheet, Skeleton, price } from "../components/ui";
import { useLocale } from "../i18n";
import type { AdminOrder, OrderStatus } from "./order-data";
import { allowedNextStatuses } from "./order-data";
import { ShippingPanel } from "./shipping-panel";
import { invokeFunction } from "../lib/supabase";

type Props = {
  orders: AdminOrder[];
  loading: boolean;
  error: string;
  canManage: boolean;
  deliveriesOnly?: boolean;
  updatingId: string;
  onAdvance: (order: AdminOrder, next: OrderStatus) => void;
  notify: (message: string) => void;
};

const statusKeys: Record<OrderStatus, string> = {
  awaiting_payment: "orderAwaitingPayment",
  paid: "paid",
  review: "review",
  preparing: "preparing",
  packed: "packed",
  in_transit: "in_transit",
  arrived: "arrived",
  delivered: "delivered_status",
  cancelled: "cancelled",
  returned: "returned",
};

const statusStyle: Record<OrderStatus, string> = {
  awaiting_payment: "bg-neutral-100 text-neutral-700",
  paid: "bg-emerald-50 text-emerald-800",
  review: "bg-amber-50 text-amber-800",
  preparing: "bg-sky-50 text-sky-800",
  packed: "bg-indigo-50 text-indigo-800",
  in_transit: "bg-blue-50 text-blue-800",
  arrived: "bg-violet-50 text-violet-800",
  delivered: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-red-50 text-red-800",
  returned: "bg-orange-50 text-orange-800",
};

function OrderLoadingSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      <span className="sr-only">{label}</span>
      <div className="grid gap-3 md:hidden">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="rounded-2xl border border-neutral-100 bg-white p-4">
            <div className="flex justify-between gap-4">
              <div className="flex-1 space-y-2"><Skeleton className="h-4 w-28" /><Skeleton className="h-3 w-40" /></div>
              <Skeleton className="h-6 w-20 rounded-full" />
            </div>
            <div className="mt-5 flex justify-between border-t border-neutral-100 pt-3"><Skeleton className="h-4 w-24" /><Skeleton className="h-5 w-16" /></div>
            <Skeleton className="mt-4 h-11 w-full rounded-full" />
          </div>
        ))}
      </div>
      <div className="hidden rounded-2xl bg-white p-4 md:block">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="grid grid-cols-6 items-center gap-4 border-b border-neutral-100 py-4 last:border-0">
            {Array.from({ length: 6 }, (_, column) => <Skeleton key={column} className={column === 5 ? "h-9 w-24 justify-self-end" : "h-4 w-full"} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrderManagementPage({
  orders,
  loading,
  error,
  canManage,
  deliveriesOnly = false,
  updatingId,
  onAdvance,
  notify,
}: Props) {
  const { locale, t } = useLocale();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [receiptSendingId, setReceiptSendingId] = useState("");
  const visible = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(locale);
    return orders.filter((order) => {
      const inDeliveryQueue = !deliveriesOnly || ["packed", "in_transit", "arrived", "delivered"].includes(order.status);
      const matchesStatus = status === "all" || order.status === status;
      const haystack = [order.reference, order.buyerName, order.buyerPhone, ...order.lines.map((line) => locale === "fr" && line.nameFr ? line.nameFr : line.nameEs)].join(" ").toLocaleLowerCase(locale);
      return inDeliveryQueue && matchesStatus && haystack.includes(normalized);
    });
  }, [deliveriesOnly, locale, orders, query, status]);
  const selectedOrder = selected ? orders.find((order) => order.id === selected.id) || selected : null;
  async function resendReceipt(order: AdminOrder) {
    setReceiptSendingId(order.id);
    try {
      await invokeFunction<{ status: string }>("dispatch-order-email", { orderId: order.id });
      notify(locale === "fr" ? "Reçu envoyé par e-mail." : "Recibo enviado por email.");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : (locale === "fr" ? "Envoi du reçu impossible." : "No se pudo enviar el recibo."));
    } finally {
      setReceiptSendingId("");
    }
  }

  const title = deliveriesOnly ? t("deliveries") : t("adminOrderTitle");
  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">{title}</h2>
        <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border border-neutral-200 px-3 md:max-w-sm">
          <MagnifyingGlass size={18} aria-hidden="true" />
          <input type="search" className="min-w-0 flex-1 py-2 outline-none" placeholder={t("searchOrders")} value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <select aria-label={t("status")} className="rounded-xl bg-mist px-3 py-2" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">{t("allStatuses")}</option>
          {Object.keys(statusKeys).map((key) => <option key={key} value={key}>{t(statusKeys[key as OrderStatus])}</option>)}
        </select>
      </div>

      {loading && <OrderLoadingSkeleton label={t("loadingOrders")} />}
      {error && <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-danger">{error}</p>}
      {!loading && !error && visible.length === 0 && <p className="rounded-2xl bg-white p-6 text-center text-sm text-neutral-500">{orders.length ? t("noResults") : t("noOrders")}</p>}

      {!loading && !error && visible.length > 0 && (
        <>
          <div className="grid gap-3 md:hidden">
            {visible.map((order) => (
              <article key={order.id} className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><button className="font-semibold underline-offset-4 hover:underline" onClick={() => setSelected(order)}>{order.reference}</button>{order.isDemo && <span className="rounded-full bg-mist px-2 py-0.5 text-[9px] uppercase tracking-wide text-neutral-500">{locale === "fr" ? "Démo" : "Demo"}</span>}</div>
                    <p className="mt-1 truncate text-sm text-neutral-600">{order.buyerName}</p>
                  </div>
                  <span className={"shrink-0 rounded-full px-2.5 py-1 text-xs " + statusStyle[order.status]}>{t(statusKeys[order.status])}</span>
                </div>
                <div className="mt-4 flex items-end justify-between gap-3 border-t border-neutral-100 pt-3">
                  <div><p className="text-xs text-neutral-500">{new Date(order.createdAt).toLocaleDateString(locale === "fr" ? "fr-FR" : "es-ES", { day: "2-digit", month: "short", year: "numeric" })}</p><p className="mt-1 text-xs text-neutral-500">{order.buyerPhone}</p></div>
                  <strong>{price(order.total)}</strong>
                </div>
                <Button variant="outline" className="mt-4 min-h-11 w-full justify-center" onClick={() => setSelected(order)}>{t("orderDetail")} <ArrowRight size={16} /></Button>
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-2xl bg-white md:block">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="text-neutral-500">
              <tr>
                <th className="p-3 font-normal">{t("orderNumber")}</th>
                <th className="p-3 font-normal">{t("customer")}</th>
                <th className="p-3 font-normal">{t("date")}</th>
                <th className="p-3 font-normal">{t("amount")}</th>
                <th className="p-3 font-normal">{t("status")}</th>
                <th className="p-3 font-normal"><span className="sr-only">{t("orderDetail")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((order) => (
                <tr key={order.id} className="border-t border-neutral-100">
                  <td className="p-3"><button className="font-medium underline-offset-4 hover:underline" onClick={() => setSelected(order)}>{order.reference}</button>{order.isDemo && <span className="ml-2 rounded-full bg-mist px-2 py-0.5 text-[9px] uppercase tracking-wide text-neutral-500">{locale === "fr" ? "Démo" : "Demo"}</span>}</td>
                  <td className="p-3"><div className="font-medium">{order.buyerName}</div><div className="text-xs text-neutral-500">{order.buyerPhone}</div></td>
                  <td className="p-3">{new Date(order.createdAt).toLocaleDateString(locale === "fr" ? "fr-FR" : "es-ES", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td className="p-3">{price(order.total)}</td>
                  <td className="p-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs ${statusStyle[order.status]}`}>{t(statusKeys[order.status])}</span></td>
                  <td className="p-3 text-right"><Button variant="outline" className="min-h-9 px-3" onClick={() => setSelected(order)}>{t("orderDetail")} <ArrowRight size={16} /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      {selectedOrder && (
        <Sheet title={`${t("orderDetail")} · ${selectedOrder.reference}`} close={() => setSelected(null)}>
          <div className="space-y-5 pb-6">
            <div className="flex items-center justify-between gap-3">
              <span className={`rounded-full px-3 py-1.5 text-sm ${statusStyle[selectedOrder.status]}`}>{t(statusKeys[selectedOrder.status])}</span>
              <time className="text-xs text-neutral-500">{new Date(selectedOrder.createdAt).toLocaleString(locale === "fr" ? "fr-FR" : "es-ES")}</time>
            </div>
            <section className="rounded-2xl bg-mist p-4 text-sm">
              <h3 className="font-medium">{t("customerName")}</h3>
              <p className="mt-2">{selectedOrder.buyerName}</p>
              {selectedOrder.buyerEmail && <a className="mt-1 block underline" href={`mailto:${selectedOrder.buyerEmail}`}>{selectedOrder.buyerEmail}</a>}
              <a className="mt-1 inline-block underline" href={`tel:${selectedOrder.buyerPhone}`}>{selectedOrder.buyerPhone}</a>
              <h3 className="mt-4 font-medium">{t("address")}</h3>
              <p className="mt-2">{Object.values(selectedOrder.address).filter((value) => typeof value === "string" || typeof value === "number").join(", ") || "—"}</p>
            </section>
            {canManage && selectedOrder.buyerEmail && !selectedOrder.isDemo && ["paid", "preparing", "packed", "in_transit", "arrived", "delivered", "review"].includes(selectedOrder.status) && <Button type="button" variant="outline" className="w-full" disabled={receiptSendingId === selectedOrder.id} onClick={() => void resendReceipt(selectedOrder)}><EnvelopeSimple size={18} />{receiptSendingId === selectedOrder.id ? (locale === "fr" ? "Envoi en cours…" : "Enviando…") : (locale === "fr" ? "Renvoyer le reçu par e-mail" : "Reenviar el recibo por email")}</Button>}
            <section>
              <h3 className="mb-3 font-medium">{t("items")}</h3>
              <div className="divide-y divide-neutral-100">
                {selectedOrder.lines.map((line) => (
                  <div key={line.id} className="flex items-start gap-3 py-3 text-sm">
                    <div className="min-w-0 flex-1"><p className="font-medium">{locale === "fr" && line.nameFr ? line.nameFr : line.nameEs}</p><p className="text-xs text-neutral-500">{line.sku} · {line.color} · {t("size")} {line.size} · {line.quantity} × {price(line.unitPrice)}</p>{line.supplyMode === "atelier" && line.promisedDate && <p className="mt-1 text-xs text-neutral-500">{t("atelier")} · {new Date(line.promisedDate).toLocaleDateString(locale === "fr" ? "fr-FR" : "es-ES")}</p>}</div>
                    <b>{price(line.lineTotal)}</b>
                  </div>
                ))}
              </div>
              <dl className="mt-3 space-y-2 border-t border-neutral-200 pt-3 text-sm">
                <div className="flex justify-between"><dt>{t("subtotal")}</dt><dd>{price(selectedOrder.subtotal)}</dd></div>
                {selectedOrder.discount > 0 && <div className="flex justify-between"><dt>{t("discount")}</dt><dd>−{price(selectedOrder.discount)}</dd></div>}
                <div className="flex justify-between"><dt>{t("delivery")}</dt><dd>{price(selectedOrder.shipping)}</dd></div>
                <div className="flex justify-between text-base font-semibold"><dt>{t("total")}</dt><dd>{price(selectedOrder.total)}</dd></div>
              </dl>
            </section>
            {canManage && <ShippingPanel orderId={selectedOrder.id} notify={notify} />}
            {canManage && allowedNextStatuses(selectedOrder.status).length > 0 && (
              <Button className="w-full" disabled={updatingId === selectedOrder.id} onClick={() => onAdvance(selectedOrder, allowedNextStatuses(selectedOrder.status)[0])}>
                {updatingId === selectedOrder.id ? t("updating") : `${t("updateStatus")} · ${t(statusKeys[allowedNextStatuses(selectedOrder.status)[0]])}`}
              </Button>
            )}
            {!canManage && <p className="rounded-xl bg-mist p-3 text-sm text-neutral-600">{t("roleReadOnly")}</p>}
            {canManage && allowedNextStatuses(selectedOrder.status).length === 0 && <p className="text-sm text-neutral-500">{t("orderStatusNoChange")}</p>}
          </div>
        </Sheet>
      )}
    </section>
  );
}
