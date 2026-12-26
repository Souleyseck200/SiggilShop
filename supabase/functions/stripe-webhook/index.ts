async function verifySignature(payload: string, header: string, secret: string) {
  const values = header.split(",").map((part) => part.trim().split("=", 2));
  const timestamp = values.find(([key]) => key === "t")?.[1];
  const signatures = values.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !signatures.length || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)));
  const expected = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((signature) => {
    if (signature.length !== expected.length) return false;
    let result = 0;
    for (let i = 0; i < expected.length; i++) result |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
    return result === 0;
  });
}

async function supabase(path: string, init: RequestInit = {}) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("backend_not_configured");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, authorization: `Bearer ${key}`, ...(init.body ? { "content-type": "application/json" } : {}), ...init.headers },
  });
  const text = await response.text();
  let data: unknown;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) throw new Error(typeof data === "object" && data ? String((data as Record<string, unknown>).message || (data as Record<string, unknown>).details || response.status) : String(response.status));
  return data;
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

async function sendReceipt(orderId: string, eventSessionId?: string) {
  const outbox = await supabase(`siggil_email_outbox?select=id,recipient_email,status,attempts&order_id=eq.${encodeURIComponent(orderId)}&purpose=eq.payment_receipt&limit=1`) as Array<{ id: string; recipient_email: string; status: string; attempts: number }>;
  const mail = outbox[0];
  if (!mail || mail.status === "sent") return mail?.status || "not_queued";
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!apiKey || !from) return "pending_provider_configuration";
  try {
    const orders = await supabase(`siggil_orders?select=reference,buyer_name,buyer_email,currency,subtotal_cents,shipping_cents,total_cents,created_at&id=eq.${encodeURIComponent(orderId)}&limit=1`) as Array<{ reference: string; buyer_name: string; buyer_email: string; currency: string; subtotal_cents: number; shipping_cents: number; total_cents: number; created_at: string }>;
    const lines = await supabase(`siggil_order_lines?select=sku_snapshot,product_name_fr_snapshot,product_name_es_snapshot,color_snapshot,size_snapshot,quantity,unit_price_cents,line_total_cents&order_id=eq.${encodeURIComponent(orderId)}&order=id.asc`) as Array<{ sku_snapshot: string; product_name_fr_snapshot: string; product_name_es_snapshot: string; color_snapshot: string; size_snapshot: string; quantity: number; unit_price_cents: number; line_total_cents: number }>;
    const order = orders[0];
    if (!order) throw new Error("order_not_found");
    const euro = (amount: number) => `${(Number(amount) / 100).toFixed(2).replace(".", ",")} €`;
    const rows = lines.map((line) => `<tr><td style="padding:12px 4px;border-bottom:1px solid #ececec">${escapeHtml(line.product_name_fr_snapshot || line.product_name_es_snapshot)}<br><small>${escapeHtml(line.color_snapshot)} · ${escapeHtml(line.size_snapshot)} · ${Number(line.quantity)} unité(s)</small></td><td style="padding:12px 4px;text-align:right;border-bottom:1px solid #ececec">${euro(line.line_total_cents)}</td></tr>`).join("");
    const html = `<div style="margin:0;background:#f5f5f4;padding:28px;font-family:Arial,sans-serif;color:#191919"><div style="max-width:620px;margin:auto;background:#fff;padding:30px;border-radius:18px"><p style="letter-spacing:.18em;font-size:12px">SIGGIL · REÇU</p><h1 style="font-size:26px">Merci ${escapeHtml(order.buyer_name)}</h1><p>Votre paiement pour la commande <b>${escapeHtml(order.reference)}</b> a été confirmé.</p><table style="width:100%;border-collapse:collapse">${rows}<tr><td style="padding-top:16px">Sous-total</td><td style="padding-top:16px;text-align:right">${euro(order.subtotal_cents)}</td></tr><tr><td>Livraison</td><td style="text-align:right">${euro(order.shipping_cents)}</td></tr><tr><td style="padding-top:12px;font-weight:bold">Total payé</td><td style="padding-top:12px;text-align:right;font-weight:bold">${euro(order.total_cents)}</td></tr></table><p style="margin-top:24px;color:#686868;font-size:12px">Conservez ce message comme reçu. Il ne remplace pas une facture fiscale lorsque celle-ci est requise.</p></div></div>`;
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" }, body: JSON.stringify({ from, to: [mail.recipient_email], subject: `Reçu SIGGIL · ${order.reference}`, html, tags: [{ name: "type", value: "order-receipt" }] }) });
    const sent = await response.json();
    if (!response.ok) throw new Error(sent.message || "resend_send_failed");
    await supabase(`siggil_email_outbox?id=eq.${encodeURIComponent(mail.id)}`, { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ status: "sent", provider_reference: sent.id, sent_at: new Date().toISOString(), attempts: Number(mail.attempts) + 1, last_error: null }) });
    return "sent";
  } catch (error) {
    await supabase(`siggil_email_outbox?id=eq.${encodeURIComponent(mail.id)}`, { method: "PATCH", headers: { prefer: "return=minimal" }, body: JSON.stringify({ status: "failed", attempts: Number(mail.attempts) + 1, last_error: String(error).slice(0, 500) }) });
    return "failed";
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const payload = await request.text();
  const signature = request.headers.get("stripe-signature") || "";
  const signingSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  if (!signingSecret || !(await verifySignature(payload, signature, signingSecret))) return new Response("Invalid signature", { status: 400 });
  try {
    const event = JSON.parse(payload);
    if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return new Response(JSON.stringify({ received: true, ignored: true }), { headers: { "content-type": "application/json" } });
    const session = event.data?.object;
    if (!session?.id || (session.payment_status !== "paid" && event.type === "checkout.session.completed")) return new Response(JSON.stringify({ received: true, pending: true }), { headers: { "content-type": "application/json" } });
    const result = await supabase("rpc/siggil_confirm_stripe_payment", {
      method: "POST",
      body: JSON.stringify({ p_event_id: event.id, p_event_type: event.type, p_session_id: session.id, p_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "" }),
    }) as { order_id?: string; duplicate?: boolean; reference?: string };
    const orderId = result.order_id || session.metadata?.order_id;
    const receiptStatus = orderId ? await sendReceipt(orderId, session.id) : "not_queued";
    return new Response(JSON.stringify({ received: true, paymentProcessed: true, orderReference: result.reference || session.metadata?.order_reference || null, receiptStatus }), { headers: { "content-type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { "content-type": "application/json" } });
  }
});
