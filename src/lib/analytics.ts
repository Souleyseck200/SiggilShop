import { restRequest } from "./supabase";

type PopularProduct = { product_slug: string; view_count: number };
const visitorKey = "siggil.analytics.visitor.v1";

function getVisitorHash() {
  try {
    const existing = localStorage.getItem(visitorKey);
    if (existing && /^[0-9a-f]{64}$/.test(existing)) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const value = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(visitorKey, value);
    return value;
  } catch {
    return null;
  }
}

export async function recordProductView(productSlug: string) {
  const visitorHash = getVisitorHash();
  if (!visitorHash) return;
  try {
    await restRequest<void>("rpc/siggil_record_product_view", {
      method: "POST",
      body: JSON.stringify({ p_product_slug: productSlug, p_visitor_hash: visitorHash }),
    });
  } catch {
    // Analytics must never interrupt shopping when Supabase is unreachable.
  }
}

export async function recordProductClick(productSlug: string) {
  const visitorHash = getVisitorHash();
  if (!visitorHash) return;
  try {
    await restRequest<void>("rpc/siggil_record_product_click", {
      method: "POST",
      body: JSON.stringify({ p_product_slug: productSlug, p_visitor_hash: visitorHash }),
    });
  } catch {
    // Analytics must never interrupt shopping when Supabase is unreachable.
  }
}

export async function recordSiteVisit(path: string) {
  const safePath = path.startsWith("/") ? path.slice(0, 160) : `/${path}`.slice(0, 160);
  try {
    await restRequest<void>("rpc/siggil_record_site_visit", {
      method: "POST",
      body: JSON.stringify({ p_path: safePath }),
    });
  } catch {
    // The visit counter must not block storefront navigation.
  }
}

export function loadPopularProducts() {
  return restRequest<PopularProduct[]>("rpc/siggil_public_popular_products", {
    method: "POST",
    body: JSON.stringify({ p_limit: 12 }),
  });
}
