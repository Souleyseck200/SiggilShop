import { restRequest } from "../lib/supabase";

export type OrderStatus =
  | "awaiting_payment"
  | "paid"
  | "review"
  | "preparing"
  | "packed"
  | "in_transit"
  | "arrived"
  | "delivered"
  | "cancelled"
  | "returned";

export type AdminOrderLine = {
  id: string;
  sku: string;
  nameEs: string;
  nameFr: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  supplyMode: "stock" | "atelier";
  promisedDate: string | null;
};

export type AdminOrder = {
  id: string;
  reference: string;
  status: OrderStatus;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  address: Record<string, unknown>;
  currency: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  lines: AdminOrderLine[];
  isDemo: boolean;
};

type OrderRow = Omit<AdminOrder, "address" | "subtotal" | "discount" | "shipping" | "total" | "createdAt" | "updatedAt" | "lines" | "buyerName" | "buyerEmail" | "buyerPhone" | "isDemo"> & {
  buyer_name: string;
  buyer_email: string | null;
  buyer_phone: string;
  shipping_address: Record<string, unknown>;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  total_cents: number;
  created_at: string;
  updated_at: string;
  is_demo: boolean;
};

type OrderLineRow = {
  id: string;
  order_id: string;
  sku_snapshot: string;
  product_name_es_snapshot: string;
  product_name_fr_snapshot: string;
  color_snapshot: string;
  size_snapshot: string;
  quantity: number;
  unit_price_cents: number;
  line_total_cents: number;
  supply_mode: "stock" | "atelier";
  promised_date: string | null;
};

export async function loadAdminOrders(): Promise<AdminOrder[]> {
  const rows = await restRequest<OrderRow[]>(
    "siggil_orders?select=id,reference,status,buyer_name,buyer_email,buyer_phone,shipping_address,currency,subtotal_cents,discount_cents,shipping_cents,total_cents,created_at,updated_at,is_demo&order=created_at.desc&limit=500",
  );
  if (!rows.length) return [];

  const ids = rows.map((row) => row.id);
  const lines = await restRequest<OrderLineRow[]>(
    `siggil_order_lines?select=id,order_id,sku_snapshot,product_name_es_snapshot,product_name_fr_snapshot,color_snapshot,size_snapshot,quantity,unit_price_cents,line_total_cents,supply_mode,promised_date&order_id=in.(${ids.join(",")})&order=id.asc&limit=2000`,
  );
  const linesByOrder = new Map<string, AdminOrderLine[]>();
  for (const line of lines) {
    const group = linesByOrder.get(line.order_id) || [];
    group.push({
      id: line.id,
      sku: line.sku_snapshot,
      nameEs: line.product_name_es_snapshot,
      nameFr: line.product_name_fr_snapshot,
      color: line.color_snapshot,
      size: line.size_snapshot,
      quantity: Number(line.quantity),
      unitPrice: Number(line.unit_price_cents),
      lineTotal: Number(line.line_total_cents),
      supplyMode: line.supply_mode,
      promisedDate: line.promised_date,
    });
    linesByOrder.set(line.order_id, group);
  }

  return rows.map((row) => ({
    id: row.id,
    reference: row.reference,
    status: row.status,
    buyerName: row.buyer_name,
    buyerEmail: row.buyer_email || "",
    buyerPhone: row.buyer_phone,
    address: row.shipping_address || {},
    currency: row.currency,
    subtotal: Number(row.subtotal_cents),
    discount: Number(row.discount_cents),
    shipping: Number(row.shipping_cents),
    total: Number(row.total_cents),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lines: linesByOrder.get(row.id) || [],
    isDemo: row.is_demo,
  }));
}

const nextStatus: Partial<Record<OrderStatus, OrderStatus[]>> = {
  paid: ["preparing"],
  preparing: ["packed"],
  packed: ["in_transit"],
  in_transit: ["arrived"],
  arrived: ["delivered"],
};

export function allowedNextStatuses(status: OrderStatus) {
  return nextStatus[status] || [];
}

export async function setAdminOrderStatus(id: string, expected: OrderStatus, status: OrderStatus) {
  if (!allowedNextStatuses(expected).includes(status))
    throw new Error("Cette transition de commande n'est pas autorisée.");
  const rows = await restRequest<Array<{ id: string; status: OrderStatus }>>(
    `siggil_orders?id=eq.${encodeURIComponent(id)}&status=eq.${expected}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status }),
    },
  );
  if (!rows.length) throw new Error("La commande n'a pas été mise à jour.");
  return rows[0];
}

export function isOrderStatus(value: string): value is OrderStatus {
  return [
    "awaiting_payment",
    "paid",
    "review",
    "preparing",
    "packed",
    "in_transit",
    "arrived",
    "delivered",
    "cancelled",
    "returned",
  ].includes(value);
}
