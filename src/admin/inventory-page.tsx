import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Plus, ShoppingCart, WarningCircle } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { Button, Field, Sheet, Skeleton, price } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type VariantRow = {
  id: string;
  product_id: string;
  sku: string;
  color_fr: string;
  color_es: string;
  size_code: string;
  physical_units: number;
  quarantined_units: number;
  reserved_units: number;
  allocated_units: number;
  low_stock_threshold: number;
  made_to_order_enabled: boolean;
  production_days: number;
  production_quota: number;
  production_reserved: number;
  is_active: boolean;
  sort_order: number;
};
type ProductRow = { id: string; name_es: string; name_fr: string; price_cents: number; status: string };
type InventoryRow = VariantRow & { product?: ProductRow };
type Adjustment = { row: InventoryRow; delta: string; reason: string };

export function InventoryPage({ notify }: Pick<Ctx, "notify">) {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [adjustment, setAdjustment] = useState<Adjustment | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saleVariant, setSaleVariant] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      restRequest<VariantRow[]>("siggil_product_variants?select=id,product_id,sku,color_fr,color_es,size_code,physical_units,quarantined_units,reserved_units,allocated_units,low_stock_threshold,made_to_order_enabled,production_days,production_quota,production_reserved,is_active,sort_order&order=sort_order.asc&limit=500"),
      restRequest<ProductRow[]>("siggil_products?select=id,name_es,name_fr,price_cents,status&limit=500"),
    ]).then(([variants, products]) => {
      if (!active) return;
      const byId = new Map(products.map((product) => [product.id, product]));
      setRows(variants.map((variant) => ({ ...variant, product: byId.get(variant.product_id) })));
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : (fr ? "Le stock n'a pas pu être chargé." : "No se pudo cargar el inventario."));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fr, refresh]);

  const available = (row: VariantRow) => Math.max(0, row.physical_units - row.quarantined_units - row.reserved_units - row.allocated_units);
  const low = rows.filter((row) => row.is_active && available(row) <= row.low_stock_threshold).length;
  const totalUnits = rows.reduce((sum, row) => sum + available(row), 0);
  const stockValue = rows.reduce((sum, row) => sum + available(row) * Number(row.product?.price_cents || 0), 0);
  const saleOptions = useMemo(() => rows.filter((row) => row.is_active && row.product?.status === "published" && available(row) > 0), [rows]);

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustment) return;
    const delta = Number(adjustment.delta);
    if (!Number.isInteger(delta) || delta === 0 || !adjustment.reason.trim()) return notify(fr ? "Indique un mouvement entier et son motif." : "Indica un movimiento entero y el motivo.");
    setBusy(true);
    try {
      await restRequest("rpc/siggil_admin_adjust_inventory", { method: "POST", body: JSON.stringify({ p_variant_id: adjustment.row.id, p_delta: delta, p_reason: adjustment.reason.trim(), p_idempotency_key: crypto.randomUUID().replaceAll("-", "") }) });
      notify(fr ? "Mouvement enregistré. Le stock disponible est recalculé." : "Movimiento guardado. El stock disponible se ha recalculado.");
      setAdjustment(null);
      setRefresh((value) => value + 1);
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "Le mouvement n'a pas été enregistré." : "No se pudo guardar el movimiento.")); }
    finally { setBusy(false); }
  }

  async function submitSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantity = Number(form.get("quantity"));
    if (!saleVariant || !Number.isInteger(quantity) || quantity < 1) return notify(fr ? "Choisis une variante et une quantité entière." : "Elige una variante y una cantidad entera.");
    setBusy(true);
    const operationKey = crypto.randomUUID();
    try {
      const result = await restRequest<{ reference: string; total_cents: number }>("rpc/siggil_admin_record_offline_sale", {
        method: "POST",
        body: JSON.stringify({
          p_variant_id: saleVariant,
          p_quantity: quantity,
          p_buyer_name: String(form.get("buyer_name") || "").trim(),
          p_buyer_phone: String(form.get("buyer_phone") || "").trim(),
          p_shipping_address: { channel: "offline", city: String(form.get("city") || "Vente directe").trim(), country: "ES" },
          p_payment_method: String(form.get("payment_method") || "cash"),
          p_operation_key: operationKey,
        }),
      });
      notify(fr ? `Vente ${result.reference} enregistrée · ${price(result.total_cents)}` : `Venta ${result.reference} guardada · ${price(result.total_cents)}`);
      setSaleOpen(false);
      setRefresh((value) => value + 1);
    } catch (reason) { notify(reason instanceof Error ? reason.message : (fr ? "La vente n'a pas été enregistrée." : "No se pudo guardar la venta.")); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg">{fr ? "Stock disponible" : "Stock disponible"}</h2><p className="mt-1 text-sm text-neutral-500">{fr ? "Les unités réservées, affectées et en quarantaine sont exclues des ventes possibles." : "Las unidades reservadas, asignadas y en cuarentena no están disponibles para la venta."}</p></div><Button onClick={() => { setSaleVariant(saleOptions[0]?.id || ""); setSaleOpen(true); }} disabled={!saleOptions.length}><ShoppingCart size={17} />{fr ? "Vente hors ligne" : "Venta fuera de línea"}</Button></div>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Metric label={fr ? "Variantes actives" : "Variantes activas"} value={rows.filter((row) => row.is_active).length} /><Metric label={fr ? "Unités disponibles" : "Unidades disponibles"} value={totalUnits} /><Metric label={fr ? "Valeur catalogue disponible" : "Valor de catálogo disponible"} value={price(stockValue)} /><Metric label={fr ? "Sous le seuil" : "Por debajo del umbral"} value={low} /></div>
    {low > 0 && <p className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-3 text-sm"><WarningCircle size={18} />{fr ? `${low} variante(s) atteignent leur seuil de réassort.` : `${low} variante(s) han alcanzado el umbral de reposición.`}</p>}
    {error && <p role="alert" className="rounded-xl bg-white p-4 text-sm text-danger">{error}</p>}
    <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
      {loading ? <div className="space-y-3 p-4"><Skeleton className="h-6 w-44" />{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div> : <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-mist text-[11px] uppercase tracking-wide text-neutral-500"><tr>{[fr ? "Article" : "Prenda", fr ? "Réf." : "Ref.", fr ? "Couleur / taille" : "Color / talla", fr ? "Physique" : "Físico", fr ? "Réservé" : "Reservado", fr ? "Quarantaine" : "Cuarentena", fr ? "Disponible" : "Disponible", ""].map((label, index) => <th key={index} className="px-3 py-3">{label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-t border-neutral-100"><td className="max-w-64 truncate px-3 py-3 font-medium">{fr ? row.product?.name_fr : row.product?.name_es}</td><td className="px-3 py-3 font-mono text-xs">{row.sku}</td><td className="px-3 py-3">{fr ? row.color_fr : row.color_es} · {row.size_code}</td><td className="px-3 py-3 tabular-nums">{row.physical_units}</td><td className="px-3 py-3 tabular-nums">{row.reserved_units + row.allocated_units}</td><td className="px-3 py-3 tabular-nums">{row.quarantined_units}</td><td className="px-3 py-3 font-semibold tabular-nums">{available(row)}</td><td className="px-3 py-2 text-right"><Button variant="outline" className="min-h-9 px-3" onClick={() => setAdjustment({ row, delta: "", reason: "" })}>{fr ? "Ajuster" : "Ajustar"}</Button></td></tr>)}</tbody></table>{!rows.length && <p className="p-6 text-center text-sm text-neutral-500">{fr ? "Aucune variante active." : "No hay variantes activas."}</p>}</div>}
    </div>
    {adjustment && <Sheet title={fr ? `Mouvement ${adjustment.row.sku}` : `Movimiento ${adjustment.row.sku}`} close={() => !busy && setAdjustment(null)}><form onSubmit={(event) => void submitAdjustment(event)} className="space-y-4"><p className="text-sm text-neutral-600">{fr ? "Un nombre positif ajoute des unités. Un nombre négatif retire des unités vendues, cassées ou comptées." : "Un número positivo añade unidades. Un número negativo descuenta unidades vendidas, dañadas o contabilizadas."}</p><Field title={fr ? "Variation d'unités" : "Cambio de unidades"} name="delta" type="number" step="1" value={adjustment.delta} onChange={(event) => setAdjustment({ ...adjustment, delta: event.target.value })} required /><Field title={fr ? "Motif du mouvement" : "Motivo del movimiento"} name="reason" value={adjustment.reason} onChange={(event) => setAdjustment({ ...adjustment, reason: event.target.value })} maxLength={500} required /><Button disabled={busy} className="w-full">{fr ? "Enregistrer le mouvement" : "Guardar movimiento"}</Button></form></Sheet>}
    {saleOpen && <Sheet title={fr ? "Enregistrer une vente hors ligne" : "Registrar una venta fuera de línea"} close={() => !busy && setSaleOpen(false)}><form onSubmit={(event) => void submitSale(event)} className="space-y-4"><p className="rounded-xl bg-mist p-3 text-xs leading-5 text-neutral-600">{fr ? "Cette vente crée une commande courte, un encaissement manuel et un mouvement de stock dans une seule transaction." : "Esta venta crea un pedido corto, un cobro manual y un movimiento de inventario en una sola transacción."}</p><label className="block text-sm font-medium">{fr ? "Variante disponible" : "Variante disponible"}<select className="field mt-1" value={saleVariant} onChange={(event) => setSaleVariant(event.target.value)} required>{saleOptions.map((row) => <option key={row.id} value={row.id}>{row.sku} · {fr ? row.product?.name_fr : row.product?.name_es} · {row.color_fr} / {row.size_code} · {available(row)} {fr ? "disponible(s)" : "disponible(s)"}</option>)}</select></label><Field title={fr ? "Quantité" : "Cantidad"} type="number" name="quantity" min={1} max={50} step={1} defaultValue={1} required /><Field title={fr ? "Nom du client" : "Nombre del cliente"} name="buyer_name" maxLength={160} required /><Field title={fr ? "Téléphone" : "Teléfono"} name="buyer_phone" type="tel" maxLength={40} required /><Field title={fr ? "Ville" : "Ciudad"} name="city" maxLength={80} /><label className="block text-sm font-medium">{fr ? "Mode d'encaissement" : "Método de cobro"}<select className="field mt-1" name="payment_method"><option value="cash">{fr ? "Espèces" : "Efectivo"}</option><option value="bank_transfer">{fr ? "Virement" : "Transferencia"}</option></select></label><Button disabled={busy} className="w-full"><Plus size={17} />{fr ? "Enregistrer la vente" : "Guardar venta"}</Button></form></Sheet>}
  </section>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <article className="rounded-2xl border border-neutral-200 bg-white p-4"><small className="text-neutral-500">{label}</small><b className="mt-1 block truncate text-lg">{value}</b></article>;
}
