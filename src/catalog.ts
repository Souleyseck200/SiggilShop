import type { CategoryMeta, HeroSlide, Product, SKU, StorefrontLayout, HeroTransition } from "./domain";
import { restRequest } from "./lib/supabase";
import type { Locale } from "./i18n";

type CategoryRow = { id: string; public_code: string; slug: string; name_es: string; name_fr: string; description_es: string; description_fr: string; image_path: string | null; image_alt_es: string; image_alt_fr: string; seo_title_es: string; seo_title_fr: string; seo_description_es: string; seo_description_fr: string; sort_order: number; is_active: boolean };
type ProductRow = {
  id: string; public_code: string; slug: string; category_id: string | null; name_es: string; name_fr: string;
  description_es: string; description_fr: string; price_cents: number; status: string;
  details: Record<string, unknown>; published_at: string | null;
};
type VariantRow = {
  id: string; product_id: string; sku: string; color_es: string; color_fr: string;
  color_hex: string; size_code: string; available_units?: number; physical_units?: number;
  quarantined_units?: number; reserved_units?: number; allocated_units?: number;
  low_stock_threshold: number; made_to_order_enabled: boolean; production_days: number;
  production_available?: number; production_quota?: number; production_reserved?: number;
  is_active: boolean; sort_order: number;
};
type MediaRow = {
  id: string; product_id: string; variant_id: string | null; storage_path: string;
  alt_es: string; alt_fr: string; sort_order: number; is_cover: boolean;
};
type HeroRow = {
  id: string; title_es: string; title_fr: string; subtitle_es: string; subtitle_fr: string;
  image_path: string; cta_es: string; cta_fr: string; product_id: string | null; sort_order: number;
  is_active?: boolean;
  focus_x?: number; focus_y?: number; content_position?: "left" | "center" | "right";
};
type SettingsRow = { shipping_fee_cents: number; free_shipping_from_cents: number | null; storefront_layout?: StorefrontLayout; storefront_featured_product_id?: string | null; hero_transition?: HeroTransition; hero_autoplay_seconds?: number };

export type PublicCatalog = {
  categories: string[];
  categoryMeta: CategoryMeta[];
  products: Product[];
  heroSlides: HeroSlide[];
  fee: number;
  freeShippingFrom: number;
  storefrontLayout: StorefrontLayout;
  storefrontFeaturedProduct?: string;
  heroTransition: HeroTransition;
  heroAutoplaySeconds: number;
};

const publicUrl = (path: string) => {
  if (/^https?:\/\//i.test(path) || path.startsWith("data:") || path.startsWith("/")) return path;
  const base = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, "");
  return `${base}/storage/v1/object/public/siggil-product-media/${path.split("/").map(encodeURIComponent).join("/")}`;
};

async function loadCatalog(locale: Locale, admin: boolean): Promise<PublicCatalog> {
  const categoryFilter = admin ? "" : "&is_active=eq.true";
  const productFilter = admin ? "" : "&status=eq.published";
  const heroFilter = admin ? "" : "&is_active=eq.true";
  const variantQuery = admin
    ? "siggil_product_variants?select=id,product_id,sku,color_es,color_fr,color_hex,size_code,physical_units,quarantined_units,reserved_units,allocated_units,low_stock_threshold,made_to_order_enabled,production_days,production_quota,production_reserved,is_active,sort_order&order=sort_order.asc"
    : "siggil_public_variants?select=id,product_id,sku,color_es,color_fr,color_hex,size_code,available_units,low_stock_threshold,made_to_order_enabled,production_days,production_available,is_active,sort_order&is_active=eq.true&order=sort_order.asc";
  const [categories, products, variants, media, slides, settings] = await Promise.all([
    restRequest<CategoryRow[]>(`siggil_categories?select=id,public_code,slug,name_es,name_fr,description_es,description_fr,image_path,image_alt_es,image_alt_fr,seo_title_es,seo_title_fr,seo_description_es,seo_description_fr,sort_order,is_active&order=sort_order.asc${categoryFilter}`),
    restRequest<ProductRow[]>(`siggil_products?select=id,public_code,slug,category_id,name_es,name_fr,description_es,description_fr,price_cents,status,details,published_at&order=published_at.desc${productFilter}`),
    restRequest<VariantRow[]>(variantQuery),
    restRequest<MediaRow[]>("siggil_product_media?select=id,product_id,variant_id,storage_path,alt_es,alt_fr,sort_order,is_cover&order=sort_order.asc"),
    restRequest<HeroRow[]>(`siggil_hero_slides?select=id,title_es,title_fr,subtitle_es,subtitle_fr,image_path,cta_es,cta_fr,product_id,sort_order,is_active,focus_x,focus_y,content_position&order=sort_order.asc${heroFilter}`),
    restRequest<SettingsRow[]>("siggil_store_settings?select=shipping_fee_cents,free_shipping_from_cents,storefront_layout,storefront_featured_product_id,hero_transition,hero_autoplay_seconds&singleton=eq.true&limit=1"),
  ]);
  const categoryNames = new Map(
    categories.map((item) => [item.id, locale === "fr" && item.name_fr ? item.name_fr : item.name_es]),
  );
  const mediaByProduct = new Map<string, MediaRow[]>();
  for (const item of media)
    mediaByProduct.set(item.product_id, [...(mediaByProduct.get(item.product_id) || []), item]);
  const variantsByProduct = new Map<string, VariantRow[]>();
  for (const item of variants)
    variantsByProduct.set(item.product_id, [...(variantsByProduct.get(item.product_id) || []), item]);

  const mappedProducts: Product[] = products.map((row) => {
    const productMedia = (mediaByProduct.get(row.id) || []).sort((a, b) => a.sort_order - b.sort_order);
    const productVariants = (variantsByProduct.get(row.id) || []).filter((variant) => variant.is_active).map((variant): SKU => {
      const available = admin
        ? Math.max(0, Number(variant.physical_units) - Number(variant.quarantined_units) - Number(variant.reserved_units) - Number(variant.allocated_units))
        : Number(variant.available_units);
      const variantMedia = productMedia.find((item) => item.variant_id === variant.id);
      return {
        id: variant.sku,
        color: locale === "fr" && variant.color_fr ? variant.color_fr : variant.color_es,
        hex: variant.color_hex,
        size: variant.size_code,
        qty: available,
        threshold: variant.low_stock_threshold,
        made: variant.made_to_order_enabled,
        days: variant.production_days,
        quota: admin
          ? Math.max(0, Number(variant.production_quota) - Number(variant.production_reserved))
          : Number(variant.production_available),
        image: variantMedia ? publicUrl(variantMedia.storage_path) : undefined,
      };
    });
    const details = Object.fromEntries(
      Object.entries(row.details || {}).map(([key, value]) => [key, String(value)]),
    );
    return {
      id: row.slug,
      publicCode: row.public_code,
      name: locale === "fr" && row.name_fr ? row.name_fr : row.name_es,
      nameEs: row.name_es,
      nameFr: row.name_fr,
      category: categoryNames.get(row.category_id || "") || "",
      cost: Number(row.price_cents),
      photos: productMedia.map((item) => publicUrl(item.storage_path)),
      active: row.status === "published",
      description: locale === "fr" && row.description_fr ? row.description_fr : row.description_es,
      descriptionEs: row.description_es,
      descriptionFr: row.description_fr,
      variants: productVariants,
      info: details,
    };
  });
  const slugByProductId = new Map(products.map((row) => [row.id, row.slug]));
  const heroSlides: HeroSlide[] = slides.map((row) => ({
    id: row.id,
    title: locale === "fr" && row.title_fr ? row.title_fr : row.title_es,
    subtitle: locale === "fr" && row.subtitle_fr ? row.subtitle_fr : row.subtitle_es,
    image: publicUrl(row.image_path),
    cta: locale === "fr" && row.cta_fr ? row.cta_fr : row.cta_es,
    titleEs: row.title_es,
    titleFr: row.title_fr,
    subtitleEs: row.subtitle_es,
    subtitleFr: row.subtitle_fr,
    ctaEs: row.cta_es,
    ctaFr: row.cta_fr,
    active: Boolean(row.is_active ?? true),
    productId: row.product_id ? slugByProductId.get(row.product_id) : undefined,
    sortOrder: row.sort_order,
    focusX: Number(row.focus_x ?? 50),
    focusY: Number(row.focus_y ?? 50),
    contentPosition: row.content_position || "left",
  }));
  const settingsRow = settings[0];
  return {
    categories: categories.map((item) => categoryNames.get(item.id) || item.name_es),
    categoryMeta: categories.map((item) => ({
      publicCode: item.public_code,
      slug: item.slug,
      nameEs: item.name_es,
      nameFr: item.name_fr,
      descriptionEs: item.description_es || "",
      descriptionFr: item.description_fr || "",
      image: item.image_path ? publicUrl(item.image_path) : "",
      altEs: item.image_alt_es || "",
      altFr: item.image_alt_fr || "",
      seoTitleEs: item.seo_title_es || "",
      seoTitleFr: item.seo_title_fr || "",
      seoDescriptionEs: item.seo_description_es || "",
      seoDescriptionFr: item.seo_description_fr || "",
      sortOrder: item.sort_order,
      active: item.is_active,
    })),
    products: mappedProducts,
    heroSlides,
    fee: Number(settingsRow?.shipping_fee_cents ?? 0),
    freeShippingFrom: Number(settingsRow?.free_shipping_from_cents ?? 0),
    storefrontLayout: settingsRow?.storefront_layout || "editorial",
    storefrontFeaturedProduct: settingsRow?.storefront_featured_product_id ? slugByProductId.get(settingsRow.storefront_featured_product_id) : undefined,
    heroTransition: settingsRow?.hero_transition || "cinematic",
    heroAutoplaySeconds: Number(settingsRow?.hero_autoplay_seconds ?? 8),
  };
}

export const loadPublicCatalog = (locale: Locale) => loadCatalog(locale, false);
export const loadAdminCatalog = (locale: Locale) => loadCatalog(locale, true);
