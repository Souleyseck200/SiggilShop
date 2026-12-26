import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Skeleton } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type ShipmentRow = {
  id: string;
  order_id: string;
  carrier: string;
  service_name: string;
  external_reference: string | null;
  tracking_number: string | null;
  status: string;
};

export function ShippingPanel({ orderId, notify }: { orderId: string; notify: (message: string) => void }) {
  const { locale, t } = useLocale();
  const [shipment, setShipment] = useState<ShipmentRow | null>(null);
  const [carrier, setCarrier] = useState("");
  const [service, setService] = useState("");
  const [reference, setReference] = useState("");
  const [tracking, setTracking] = useState("");
  const [status, setStatus] = useState("preparing");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    void restRequest<ShipmentRow[]>(`siggil_shipments?select=id,order_id,carrier,service_name,external_reference,tracking_number,status&order_id=eq.${encodeURIComponent(orderId)}&order=created_at.desc&limit=1`).then((rows) => {
      if (!live) return;
      const current = rows[0] || null;
      setShipment(current);
      setCarrier(current?.carrier || "");
      setService(current?.service_name || "");
      setReference(current?.external_reference || "");
      setTracking(current?.tracking_number || "");
      setStatus(current?.status || "preparing");
    }).catch(() => {
      if (live) setError(t("shipmentLoadError"));
    }).finally(() => {
      if (live) setLoading(false);
    });
    return () => { live = false; };
  }, [orderId, refresh, t]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      carrier: carrier.trim(),
      service_name: service.trim(),
      external_reference: reference.trim() || null,
      tracking_number: tracking.trim() || null,
      status,
    };
    try {
      if (shipment) {
        await restRequest<unknown>(`siggil_shipments?id=eq.${encodeURIComponent(shipment.id)}`, {
          method: "PATCH",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(payload),
        });
      } else {
        await restRequest<ShipmentRow[]>("siggil_shipments?select=id,order_id,carrier,service_name,external_reference,tracking_number,status", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ order_id: orderId, ...payload }),
        });
      }
      notify(t("shipmentSaved"));
      setRefresh((value) => value + 1);
    } catch {
      setError(t("shipmentSaveError"));
    } finally {
      setSaving(false);
    }
  }

  const statuses = ["preparing", "packed", "in_transit", "arrived", "delivered", "exception", "returned"];
  const statusLabel: Record<string, string> = {
    preparing: locale === "fr" ? "En préparation" : "Preparando",
    packed: locale === "fr" ? "Emballé" : "Empaquetado",
    in_transit: locale === "fr" ? "En livraison" : "En camino",
    arrived: locale === "fr" ? "Arrivé" : "Llegó",
    delivered: locale === "fr" ? "Livré" : "Entregado",
    exception: locale === "fr" ? "Incident" : "Incidencia",
    returned: locale === "fr" ? "Retourné" : "Devuelto",
  };

  return (
    <section className="space-y-3 rounded-2xl bg-mist p-4">
      <h3 className="font-medium">{t("shipment")}</h3>
      {loading ? <div role="status" aria-label={t("loadingShipment")} className="grid gap-3 sm:grid-cols-2"><span className="sr-only">{t("loadingShipment")}</span><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-11 w-full" /></div> : <form className="space-y-3" onSubmit={save}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field title={t("carrier")} value={carrier} onChange={(event) => setCarrier(event.target.value)} required maxLength={80} />
          <Field title={t("serviceName")} value={service} onChange={(event) => setService(event.target.value)} required maxLength={120} />
          <Field title={t("trackingNumber")} value={tracking} onChange={(event) => setTracking(event.target.value)} maxLength={120} />
          <Field title={t("externalReference")} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={180} />
        </div>
        <label className="block text-sm">{t("shipmentStatus")}
          <select className="field mt-1" value={status} onChange={(event) => setStatus(event.target.value)}>
            {statuses.map((value) => <option key={value} value={value}>{statusLabel[value]}</option>)}
          </select>
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button disabled={saving}>{saving ? t("updating") : t("saveShipment")}</Button>
      </form>}
    </section>
  );
}
