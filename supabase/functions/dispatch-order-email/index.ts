const siteOrigin = Deno.env.get("SITE_URL") || "https://siggilshop.vercel.app";
const allowedOrigins = new Set([siteOrigin, "http://localhost:5173", "http://localhost:5174"]);
function json(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": origin || siteOrigin, "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST, OPTIONS", vary: "Origin" } });
}
async function supabase(path: string, init: RequestInit = {}) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("backend_not_configured");
  const response = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { apikey: key, authorization: `Bearer ${key}`, ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers } });
  const text = await response.text();
  let data: unknown;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(typeof data === "object" && data ? String((data as Record<string, unknown>).message || (data as Record<string, unknown>).details || response.status) : String(response.status));
  return data;
}
function escapeHtml(value: unknown) { return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!); }

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") return json(204, {}, origin);
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (!origin || !allowedOrigins.has(origin)) return json(403, { error: "origin_not_allowed" }, origin);
  const authorization = request.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token.length < 20) return json(401, { error: "authentication_required" }, origin);
  try {
    const base = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authResponse = await fetch(`${base}/auth/v1/user`, { headers: { apikey: serviceKey, authorization: `Bearer ${token}` } });
    if (!authResponse.ok) return json(401, { error: "authentication_required" }, origin);
    const user = await authResponse.json();
    const members = await supabase(`siggil_admin_memberships?select=role,is_active&user_id=eq.${encodeURIComponent(user.id)}&limit=1`) as Array<{ role: string; is_active: boolean }>;
    if (!members[0]?.is_active || !["owner", "finance", "support"].includes(members[0].role)) return json(403, { error: "admin_role_required" }, origin);

    const body = await request.json();
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    if (!/^[0-9a-f-]{36}$/i.test(orderId)) return json(400, { error: "invalid_order_id" }, origin);
    const orders = await supabase(`siggil_orders?select=id,reference,status,buyer_name,buyer_email,currency,subtotal_cents,shipping_cents,total_cents&id=eq.${encodeURIComponent(orderId)}&limit=1`) as Array<{ id: string; reference: string; status: string; buyer_name: string; buyer_email: string | null; currency: string; subtotal_cents: number; shipping_cents: number; total_cents: number }>;
    const order = orders[0];
    if (!order || !order.buyer_email || !["paid", "preparing", "packed", "in_transit", "arrived", "delivered", "review"].includes(order.status)) return json(404, { error: "paid_order_with_email_not_found" }, origin);
    const outbox = await supabase(`siggil_email_outbox?select=id,status,attempts,recipient_email&order_id=eq.${encodeURIComponent(order.id)}&purpose=eq.payment_receipt&limit=1`) as Array<{ id: string; status: string; attempts: number; recipient_email: string }>;
    const mail = outbox[0];
    if (!mail) return json(404, { error: "receipt_not_queued" }, origin);
    if (mail.status === "sent") return json(200, { status: "sent", reference: order.reference }, origin);
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM_EMAIL");
    if (!apiKey || !from) return json(503, { error: "resend_not_configured" }, origin);
    try {
      const lines = await supabase(`siggil_order_lines?select=sku_snapshot,product_name_fr_snapshot,product_name_es_snapshot,color_snapshot,size_snapshot,quantity,line_total_cents&order_id=eq.${encodeURIComponent(order.id)}&order=id.asc`) as Array<{ sku_snapshot: string; product_name_fr_snapshot: string; product_name_es_snapshot: string; color_snapshot: string; size_snapshot: string; quantity: number; line_total_cents: number }>;
      const euro = (amount: number) => `${(Number(amount) / 100).toFixed(2).replace(".", ",")} €`;
      const rows = lines.map((line) => `<tr><td style="padding:12px 4px;border-bottom:1px solid #ececec">${escapeHtml(line.product_name_fr_snapshot || line.product_name_es_snapshot)}<br><small>${escapeHtml(line.color_snapshot)} · ${escapeHtml(line.size_snapshot)} · ${Number(line.quantity)} unité(s)</small></td><td style="padding:12px 4px;text-align:right;border-bottom:1px solid #ececec">${euro(line.line_total_cents)}</td></tr>`).join("");
      const html = `<div style="margin:0;background:#f5f5f4;padding:28px;font-family:Arial,sans-serif;color:#191919"><div style="max-width:620px;margin:auto;background:#fff;padding:30px;border-radius:18px"><p style="letter-spacing:.18em;font-size:12px">SIGGIL · REÇU</p><h1 style="font-size:26px">Merci ${escapeHtml(order.buyer_name)}</h1><p>Votre paiement pour la commande <b>${escapeHtml(order.reference)}</b> a été confirmé.</p><table style="width:100%;border-collapse:collapse">${rows}<tr><td style="padding-top:16px">Sous-total</td><td style="padding-top:16px;text-align:right">${euro(order.subtotal_cents)}</td></tr><tr><td>Livraison</td><td style="text-align:right">${euro(order.shipping_cents)}</td></tr><tr><td style="padding-top:12px;font-weight:bold">Total payé</td><td style="padding-top:12px;text-align:right;font-weight:bold">${euro(order.total_cents)}</td></tr></table><p style="margin-top:24px;color:#686868;font-size:12px">Conservez ce message comme reçu. Il ne remplace pas une facture fiscale lorsque celle-ci est requise.</p></div></div>`;
      const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" }, body: JSON.stringify({ from, to: [mail.recipient_email], subject: `Reçu SIGGIL · ${order.reference}`, html, tags: [{ name: "type", value: "order-receipt" }] }) });
      const sent = await response.json();
      if (!response.ok) throw new Error(sent.message || "resend_send_failed");
      await supabase(`siggil_email_outbox?id=eq.${encodeURIComponent(mail.id)}`, { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ status: "sent", provider_reference: sent.id, sent_at: new Date().toISOString(), attempts: Number(mail.attempts) + 1, last_error: null }) });
      return json(200, { status: "sent", reference: order.reference }, origin);
    } catch (error) {
      await supabase(`siggil_email_outbox?id=eq.${encodeURIComponent(mail.id)}`, { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ status: "failed", attempts: Number(mail.attempts) + 1, last_error: String(error).slice(0, 500) }) });
      return json(502, { error: "receipt_send_failed", message: String(error) }, origin);
    }
  } catch (error) {
    return json(500, { error: "receipt_dispatch_failed", message: String(error) }, origin);
  }
});
