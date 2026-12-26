const siteOrigin = Deno.env.get("SITE_URL") || "https://siggilshop.vercel.app";
const allowedOrigins = new Set([siteOrigin, "http://localhost:5173", "http://localhost:5174"]);
function json(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": origin || siteOrigin, "access-control-allow-headers": "authorization, apikey, content-type", "access-control-allow-methods": "POST, OPTIONS", vary: "Origin" } });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") return json(204, {}, origin);
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, origin);
  if (!origin || !allowedOrigins.has(origin)) return json(403, { error: "origin_not_allowed" }, origin);
  const secret = Deno.env.get("STRIPE_SECRET_KEY");
  if (!secret) return json(503, { error: "stripe_secret_not_configured" }, origin);
  try {
    const body = await request.json();
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    if (!/^cs_(test_|live_)?[A-Za-z0-9]+$/.test(sessionId)) return json(400, { error: "invalid_session_id" }, origin);
    const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, { headers: { authorization: `Bearer ${secret}` } });
    const session = await response.json();
    if (!response.ok) return json(502, { error: "stripe_status_unavailable" }, origin);
    return json(200, { paid: session.payment_status === "paid", complete: session.status === "complete", reference: session.metadata?.order_reference || session.client_reference_id || null }, origin);
  } catch {
    return json(400, { error: "invalid_status_request" }, origin);
  }
});
