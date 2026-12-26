const siteOrigin = Deno.env.get("SITE_URL") || "https://siggilshop.vercel.app";
const allowedOrigins = new Set([siteOrigin, "http://localhost:5173", "http://localhost:5174"]);

function json(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin || siteOrigin,
      "access-control-allow-headers": "authorization, apikey, content-type",
      "access-control-allow-methods": "POST, OPTIONS",
      "vary": "Origin",
    },
  });
}

async function supabase(path: string, init: RequestInit = {}) {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("checkout_backend_not_configured");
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

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") return json(204, {}, origin);
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (!origin || !allowedOrigins.has(origin)) return json(403, { error: "origin_not_allowed" }, origin);

  const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
  if (!stripeKey) return json(503, { error: "stripe_secret_not_configured" }, origin);
  try {
    const body = await request.json();
    const settings = await supabase("siggil_store_settings?select=checkout_enabled,payment_provider&singleton=eq.true&limit=1") as Array<{ checkout_enabled: boolean; payment_provider: string }>;
    if (!settings[0]?.checkout_enabled || settings[0]?.payment_provider !== "stripe_checkout")
      return json(409, { error: "checkout_not_configured" }, origin);

    await supabase("rpc/siggil_expire_checkout_reservations", { method: "POST", body: "{}" });

    const operationKey = typeof body.operationKey === "string" ? body.operationKey : "";
    if (!/^[0-9a-f]{64}$/.test(operationKey)) return json(400, { error: "invalid_checkout_key" }, origin);
    const created = await supabase("rpc/siggil_public_create_checkout_order", {
      method: "POST",
      body: JSON.stringify({
        p_items: body.items,
        p_buyer_name: body.buyerName,
        p_buyer_email: body.buyerEmail,
        p_buyer_phone: body.buyerPhone,
        p_shipping_address: body.shippingAddress,
        p_terms_version: "siggil-terms-2026-12",
        p_terms_accepted: body.termsAccepted === true,
        p_operation_key: operationKey,
      }),
    }) as { order_id: string; reference: string; total_cents: number; currency: string; lines: Array<{ sku: string; product_name_fr: string; product_name_es: string; quantity: number; unit_price_cents: number }>; replayed: boolean };

    const paymentRows = await supabase(`siggil_payments?select=external_session_id,checkout_url&order_id=eq.${encodeURIComponent(created.order_id)}&limit=1`) as Array<{ external_session_id: string | null; checkout_url: string | null }>;
    if (paymentRows[0]?.checkout_url) return json(200, { checkoutUrl: paymentRows[0].checkout_url, reference: created.reference }, origin);

    const orderRows = await supabase(`siggil_orders?select=buyer_email&id=eq.${encodeURIComponent(created.order_id)}&limit=1`) as Array<{ buyer_email: string }>;
    const lines = Array.isArray(created.lines) ? created.lines : await supabase(`siggil_order_lines?select=sku_snapshot,product_name_fr_snapshot,product_name_es_snapshot,quantity,unit_price_cents&order_id=eq.${encodeURIComponent(created.order_id)}&order=id.asc`) as Array<{ sku_snapshot: string; product_name_fr_snapshot: string; product_name_es_snapshot: string; quantity: number; unit_price_cents: number }>;
    const params = new URLSearchParams();
    params.set("mode", "payment");
    params.set("success_url", `${siteOrigin}/?checkout_session_id={CHECKOUT_SESSION_ID}#/gracias`);
    params.set("cancel_url", `${siteOrigin}/#/pago/directo`);
    params.set("client_reference_id", created.reference);
    params.set("metadata[order_id]", created.order_id);
    params.set("metadata[order_reference]", created.reference);
    params.set("customer_email", orderRows[0]?.buyer_email || String(body.buyerEmail || ""));
    params.set("phone_number_collection[enabled]", "true");
    lines.forEach((line, index) => {
      params.set(`line_items[${index}][quantity]`, String(line.quantity));
      params.set(`line_items[${index}][price_data][currency]`, "eur");
      params.set(`line_items[${index}][price_data][unit_amount]`, String(line.unit_price_cents));
      const sku = "sku" in line ? line.sku : line.sku_snapshot;
      const name = "product_name_fr" in line ? line.product_name_fr || line.product_name_es : line.product_name_fr_snapshot || line.product_name_es_snapshot;
      params.set(`line_items[${index}][price_data][product_data][name]`, `${name || sku} · ${sku}`);
      params.set(`line_items[${index}][price_data][product_data][metadata][sku]`, sku);
    });
    const shippingCents = Number(created.total_cents) - lines.reduce((sum, line) => sum + Number(line.unit_price_cents) * Number(line.quantity), 0);
    if (shippingCents > 0) {
      const index = lines.length;
      params.set(`line_items[${index}][quantity]`, "1");
      params.set(`line_items[${index}][price_data][currency]`, "eur");
      params.set(`line_items[${index}][price_data][unit_amount]`, String(shippingCents));
      params.set(`line_items[${index}][price_data][product_data][name]`, "Livraison SIGGIL");
    }
    const stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { authorization: `Bearer ${stripeKey}`, "content-type": "application/x-www-form-urlencoded", "idempotency-key": operationKey },
      body: params,
    });
    const stripeData = await stripeResponse.json();
    if (!stripeResponse.ok || !stripeData.id || !stripeData.url) {
      return json(502, { error: "stripe_session_creation_failed", detail: stripeData.error?.message || "Stripe n’a pas créé la session." }, origin);
    }
    await supabase(`siggil_payments?order_id=eq.${encodeURIComponent(created.order_id)}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({ external_session_id: stripeData.id, checkout_url: stripeData.url, status: "pending" }),
    });
    return json(200, { checkoutUrl: stripeData.url, reference: created.reference }, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "checkout_failed";
    const checkoutNotConfigured = /checkout_not_configured/.test(message);
    return json(checkoutNotConfigured ? 409 : 400, { error: checkoutNotConfigured ? "checkout_not_configured" : "checkout_failed", message }, origin);
  }
});
