export type SupabaseUser = { id: string; email?: string };
export type SupabaseSession = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: SupabaseUser;
};
const baseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
  | string
  | undefined;
const sessionKey = "siggil.auth.session.v1";
const callbackErrorKey = "siggil.auth.callback.error.v1";
const requestTimeoutMs = 15_000;

export const supabaseConfigured = Boolean(baseUrl && publishableKey);

function requireConfig() {
  if (!baseUrl || !publishableKey)
    throw new Error("La configuration Supabase est absente.");
  return { baseUrl: baseUrl.replace(/\/$/, ""), publishableKey };
}

function readSession(): SupabaseSession | null {
  try {
    return JSON.parse(localStorage.getItem(sessionKey) || "null") as
      | SupabaseSession
      | null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw new Error("La requête Supabase a dépassé le délai.");
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

function writeSession(value: SupabaseSession | null) {
  if (value) localStorage.setItem(sessionKey, JSON.stringify(value));
  else localStorage.removeItem(sessionKey);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const content = await response.text();
  let data: unknown = null;
  try {
    data = content ? JSON.parse(content) : null;
  } catch {
    data = content;
  }
  if (!response.ok) {
    const message =
      (data as { msg?: string; message?: string; error_description?: string })
        ?.msg ||
      (data as { message?: string; error_description?: string })?.message ||
      (data as { error_description?: string })?.error_description ||
      `Erreur Supabase (${response.status}).`;
    throw new Error(message);
  }
  return data as T;
}

async function authRequest<T>(path: string, init: RequestInit = {}) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("content-type", "application/json");
  const session = readSession();
  if (session?.access_token) headers.set("authorization", `Bearer ${session.access_token}`);
  return parseResponse<T>(
    await fetchWithTimeout(`${base}/auth/v1/${path}`, { ...init, headers }),
  );
}

async function refreshSession(session: SupabaseSession) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const response = await fetchWithTimeout(`${base}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  const fresh = await parseResponse<SupabaseSession>(response);
  if (fresh.expires_at === undefined) fresh.expires_at = Math.floor(Date.now() / 1000) + 3600;
  writeSession(fresh);
  return fresh;
}

export async function getSession() {
  let session = readSession();
  if (!session) return null;
  if (session.expires_at && session.expires_at < Math.floor(Date.now() / 1000) + 90) {
    try {
      session = await refreshSession(session);
    } catch {
      writeSession(null);
      return null;
    }
  }
  return session;
}

export async function signIn(email: string, password: string) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const response = await fetchWithTimeout(`${base}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  const session = await parseResponse<SupabaseSession>(response);
  if (session.expires_at === undefined) session.expires_at = Math.floor(Date.now() / 1000) + 3600;
  writeSession(session);
  return session;
}

export async function signUp(email: string, password: string) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const redirect = encodeURIComponent(siteOrigin());
  const response = await fetchWithTimeout(`${base}/auth/v1/signup?redirect_to=${redirect}`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  const result = await parseResponse<Partial<SupabaseSession> & { user?: SupabaseUser }>(response);
  if (result.access_token && result.refresh_token && result.user) {
    const session = result as SupabaseSession;
    if (session.expires_at === undefined) session.expires_at = Math.floor(Date.now() / 1000) + 3600;
    writeSession(session);
    return { verifiedImmediately: true };
  }
  return { verifiedImmediately: false };
}

export async function invokeFunction<T>(name: string, body: unknown): Promise<T> {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const session = await getSession();
  const headers = new Headers({ apikey: key, authorization: `Bearer ${session?.access_token || key}`, "content-type": "application/json" });
  return parseResponse<T>(await fetchWithTimeout(`${base}/functions/v1/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  }));
}

function siteOrigin() {
  const configured = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  if (configured) return new URL(configured).origin;
  if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    return window.location.origin;
  return "https://siggilshop.vercel.app";
}

export function hasAuthCallbackFragment() {
  const fragment = window.location.hash.slice(1).replace(/^\/+/, "");
  const params = new URLSearchParams(fragment);
  return params.has("access_token") || params.has("error") || params.has("error_code");
}

export async function consumeAuthCallback() {
  const fragment = window.location.hash.slice(1).replace(/^\/+/, "");
  const params = new URLSearchParams(fragment);
  const error = params.get("error_description") || params.get("error") || params.get("error_code");
  if (error) {
    sessionStorage.setItem(callbackErrorKey, error.replaceAll("+", " "));
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`);
    return;
  }

  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return;

  const { baseUrl: base, publishableKey: key } = requireConfig();
  const response = await fetchWithTimeout(`${base}/auth/v1/user`, {
    headers: { apikey: key, authorization: `Bearer ${accessToken}` },
  });
  const user = await parseResponse<SupabaseUser>(response);
  const expiresIn = Number(params.get("expires_in") || 3600);
  const session: SupabaseSession = {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at: Number(params.get("expires_at")) || Math.floor(Date.now() / 1000) + expiresIn,
    user,
  };
  writeSession(session);
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/${"sgl7f3c9a2d"}`);
}

export function takeAuthCallbackError() {
  const value = sessionStorage.getItem(callbackErrorKey) || "";
  sessionStorage.removeItem(callbackErrorKey);
  return value;
}

export async function signOut() {
  try {
    if (readSession()) await authRequest("logout", { method: "POST" });
  } finally {
    writeSession(null);
  }
}

export async function restRequest<T>(path: string, init: RequestInit = {}) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  const session = await getSession();
  if (session?.access_token) headers.set("authorization", `Bearer ${session.access_token}`);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  return parseResponse<T>(await fetchWithTimeout(`${base}/rest/v1/${path}`, { ...init, headers }));
}

export async function uploadPublicImage(file: File, path: string) {
  const { baseUrl: base, publishableKey: key } = requireConfig();
  const session = await getSession();
  if (!session) throw new Error("Connecte-toi avant d’envoyer une image.");
  const response = await fetchWithTimeout(
    `${base}/storage/v1/object/siggil-product-media/${path.split("/").map(encodeURIComponent).join("/")}`,
    {
      method: "POST",
      headers: {
        apikey: key,
        authorization: `Bearer ${session.access_token}`,
        "content-type": file.type,
        "x-upsert": "false",
      },
      body: file,
    },
  );
  await parseResponse(response);
  return `${base}/storage/v1/object/public/siggil-product-media/${path.split("/").map(encodeURIComponent).join("/")}`;
}
