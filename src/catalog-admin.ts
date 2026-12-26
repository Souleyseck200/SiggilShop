import type { Product, State } from "./domain";
import type { Locale } from "./i18n";
import { restRequest } from "./lib/supabase";

type IdRow = { id: string; slug: string };
type CategoryRecord = { id: string; slug: string; name_es: string; name_fr: string; description_es: string; description_fr: string; image_path: string | null; image_alt_es: string; image_alt_fr: string; seo_title_es: string; seo_title_fr: string; seo_description_es: string; seo_description_fr: string; is_active: boolean };
type ProductRecord = {
  id: string; slug: string; category_id: string | null; name_es: string; name_fr: string;
  description_es: string; description_fr: string; status: string; published_at: string | null;
};
type VariantRecord = {
  id: string; product_id: string; sku: string; physical_units: number;
  quarantined_units: number; reserved_units: number; allocated_units: number;
  production_quota: number; production_reserved: number; is_active: boolean;
};
type MediaRecord = { id: string; product_id: string; storage_path: string };
type HeroRecord = { id: string; title_es: string; title_fr: string; subtitle_es: string; subtitle_fr: string; image_path: string; cta_es: string; cta_fr: string; product_id: string | null; is_active: boolean; focus_x: number; focus_y: number; content_position: "left" | "center" | "right" };

const safeSlug = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || crypto.randomUUID();

const upsert = <T,>(table: string, conflict: string, values: unknown[]) =>
  restRequest<T[]>(`${table}?on_conflict=${encodeURIComponent(conflict)}&select=*`, {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify(values),
  });

const patchById = (table: string, id: string, body: Record<string, unknown>) =>
  restRequest<unknown>(`${table}?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });

function storagePath(url: string) {
  if (url.startsWith("data:"))
    throw new Error("Une image doit être envoyée au stockage Supabase avant l’enregistrement.");
  const marker = "/storage/v1/object/public/siggil-product-media/";
  const index = url.indexOf(marker);
  return index >= 0 ? decodeURIComponent(url.slice(index + marker.length)) : url;
}

export async function persistCatalog(previous: State, next: State, locale: Locale) {
  const [oldCategories, oldProducts, oldVariants, oldMedia, oldSlides] = await Promise.all([
    restRequest<CategoryRecord[]>("siggil_categories?select=id,slug,name_es,name_fr,description_es,description_fr,image_path,image_alt_es,image_alt_fr,seo_title_es,seo_title_fr,seo_description_es,seo_description_fr,is_active"),
    restRequest<ProductRecord[]>("siggil_products?select=id,slug,category_id,name_es,name_fr,description_es,description_fr,status,published_at"),
    restRequest<VariantRecord[]>("siggil_product_variants?select=id,product_id,sku,physical_units,quarantined_units,reserved_units,allocated_units,production_quota,production_reserved,is_active"),
    restRequest<MediaRecord[]>("siggil_product_media?select=id,product_id,storage_path"),
    restRequest<HeroRecord[]>("siggil_hero_slides?select=id,title_es,title_fr,subtitle_es,subtitle_fr,image_path,cta_es,cta_fr,product_id,is_active,focus_x,focus_y,content_position"),
  ]);
  const priorCategoryByName = new Map(
    oldCategories.flatMap((item) => [[item.name_es, item], [item.name_fr, item]] as const),
  );
  const categoryPayload = next.cats.map((name, index) => {
    const meta = next.categoryMeta?.find((item) => item.nameEs === name || item.nameFr === name);
    const existing = priorCategoryByName.get(name) || oldCategories.find((item) => item.slug === meta?.slug);
    const slug = meta?.slug || existing?.slug || safeSlug(name);
    return {
      slug,
      name_es: meta?.nameEs || (locale === "fr" ? existing?.name_es || name : name),
      name_fr: meta?.nameFr || (locale === "fr" ? name : existing?.name_fr || name),
      description_es: meta?.descriptionEs ?? existing?.description_es ?? "",
      description_fr: meta?.descriptionFr ?? existing?.description_fr ?? "",
      image_path: meta?.image ? storagePath(meta.image) : existing?.image_path || null,
      image_alt_es: meta?.altEs ?? existing?.image_alt_es ?? "",
      image_alt_fr: meta?.altFr ?? existing?.image_alt_fr ?? "",
      seo_title_es: meta?.seoTitleEs ?? existing?.seo_title_es ?? "",
      seo_title_fr: meta?.seoTitleFr ?? existing?.seo_title_fr ?? "",
      seo_description_es: meta?.seoDescriptionEs ?? existing?.seo_description_es ?? "",
      seo_description_fr: meta?.seoDescriptionFr ?? existing?.seo_description_fr ?? "",
      sort_order: index,
      is_active: true,
    };
  });
  const savedCategories = categoryPayload.length
    ? await upsert<CategoryRecord>("siggil_categories", "slug", categoryPayload)
    : [];
  const categoryIdBySlug = new Map(savedCategories.map((item) => [item.slug, item.id]));
  const categoryIdByName = new Map<string, string>();
  for (let index = 0; index < next.cats.length; index++)
    if (categoryPayload[index]) {
      const id = categoryIdBySlug.get(categoryPayload[index].slug);
      if (id) categoryIdByName.set(next.cats[index], id);
    }

  const oldProductBySlug = new Map(oldProducts.map((item) => [item.slug, item]));
  const productPayload = next.products.map((product) => {
    const slug = safeSlug(product.id);
    const old = oldProductBySlug.get(slug);
    const nameEs = product.nameEs || (locale === "fr" ? old?.name_es || product.name : product.name);
    const nameFr = product.nameFr || (locale === "fr" ? product.name : old?.name_fr || product.name);
    const descriptionEs = product.descriptionEs || (locale === "fr" ? old?.description_es || product.description : product.description);
    const descriptionFr = product.descriptionFr || (locale === "fr" ? product.description : old?.description_fr || product.description);
    return {
      slug,
      category_id: categoryIdByName.get(product.category) || old?.category_id || null,
      name_es: nameEs,
      name_fr: nameFr,
      description_es: descriptionEs,
      description_fr: descriptionFr,
      price_cents: product.cost,
      currency: "EUR",
      status: product.active ? "published" : "draft",
      details: product.info,
      published_at: product.active ? old?.published_at || new Date().toISOString() : old?.published_at,
    };
  });
  const savedProducts = productPayload.length
    ? await upsert<ProductRecord>("siggil_products", "slug", productPayload)
    : [];
  const productIdBySlug = new Map(savedProducts.map((item) => [item.slug, item.id]));
  const activeSkuSet = new Set<string>();
  const variantPayload = next.products.flatMap((product) => {
    const productId = productIdBySlug.get(safeSlug(product.id));
    if (!productId) return [];
    return product.variants.map((variant, sortOrder) => {
      activeSkuSet.add(variant.id);
      const existing = oldVariants.find((row) => row.sku === variant.id);
      if (existing && existing.product_id !== productId)
        throw new Error(`La référence ${variant.id} est déjà attribuée à un autre produit.`);
      return {
        product_id: productId,
        sku: variant.id,
        color_es: locale === "fr" ? variant.color : variant.color,
        color_fr: variant.color,
        color_hex: variant.hex,
        size_code: variant.size,
        physical_units: Math.max(0, variant.qty + Number(existing?.quarantined_units || 0) + Number(existing?.reserved_units || 0) + Number(existing?.allocated_units || 0)),
        low_stock_threshold: variant.threshold,
        made_to_order_enabled: variant.made,
        production_days: variant.days,
        production_quota: Math.max(variant.quota, Number(existing?.production_reserved || 0)),
        sort_order: sortOrder,
        is_active: true,
      };
    });
  });
  const savedVariants = variantPayload.length
    ? await upsert<VariantRecord>("siggil_product_variants", "sku", variantPayload)
    : [];
  for (const old of oldVariants)
    if (old.is_active && !activeSkuSet.has(old.sku))
      await patchById("siggil_product_variants", old.id, { is_active: false });
  const variantIdBySku = new Map(savedVariants.map((item) => [item.sku, item.id]));

  const mediaPayload = next.products.flatMap((product) => {
    const productId = productIdBySlug.get(safeSlug(product.id));
    if (!productId) return [];
    const byUrl = new Map(product.variants.map((variant) => [variant.image, variant.id]));
    return product.photos.map((url, sortOrder) => ({
      product_id: productId,
      variant_id: variantIdBySku.get(byUrl.get(url) || "") || null,
      storage_path: storagePath(url),
      role: sortOrder === 0 ? "cover" : "detail",
      alt_es: locale === "es" ? product.name : product.name,
      alt_fr: product.name,
      sort_order: sortOrder,
      is_cover: sortOrder === 0,
    }));
  });
  const retainedMedia = new Set(mediaPayload.map((item) => item.storage_path));
  if (mediaPayload.length) await upsert<MediaRecord>("siggil_product_media", "storage_path", mediaPayload);
  const currentProductIds = new Set(productIdBySlug.values());
  for (const old of oldMedia)
    if (!retainedMedia.has(old.storage_path) && currentProductIds.has(old.product_id))
      await restRequest<unknown>(`siggil_product_media?id=eq.${encodeURIComponent(old.id)}`, { method: "DELETE" });

  const nextSlugs = new Set(next.products.map((product) => safeSlug(product.id)));
  for (const old of oldProducts)
    if (!nextSlugs.has(old.slug) && old.status !== "archived")
      await patchById("siggil_products", old.id, { status: "archived" });
  const nextCategorySlugs = new Set(categoryPayload.map((item) => item.slug));
  for (const old of oldCategories)
    if (old.is_active && !nextCategorySlugs.has(old.slug))
      await patchById("siggil_categories", old.id, { is_active: false });

  const slidePayload = next.heroSlides.map((slide, sortOrder) => {
    const old = oldSlides.find((item) => item.id === slide.id);
    return {
      id: slide.id,
      title_es: slide.titleEs || (locale === "es" ? slide.title : old?.title_es || slide.title),
      title_fr: slide.titleFr || (locale === "fr" ? slide.title : old?.title_fr || slide.title),
      subtitle_es: slide.subtitleEs || (locale === "es" ? slide.subtitle : old?.subtitle_es || slide.subtitle),
      subtitle_fr: slide.subtitleFr || (locale === "fr" ? slide.subtitle : old?.subtitle_fr || slide.subtitle),
      image_path: storagePath(slide.image),
      cta_es: slide.ctaEs || (locale === "es" ? slide.cta : old?.cta_es || slide.cta || "Ver colección"),
      cta_fr: slide.ctaFr || (locale === "fr" ? slide.cta : old?.cta_fr || slide.cta || "Voir la collection"),
      product_id: slide.productId ? productIdBySlug.get(safeSlug(slide.productId)) || old?.product_id || null : null,
      sort_order: sortOrder,
      is_active: slide.active ?? true,
      focus_x: Math.min(100, Math.max(0, Number(slide.focusX ?? old?.focus_x ?? 50))),
      focus_y: Math.min(100, Math.max(0, Number(slide.focusY ?? old?.focus_y ?? 50))),
      content_position: slide.contentPosition || old?.content_position || "left",
    };
  });
  if (slidePayload.length) await upsert<HeroRecord>("siggil_hero_slides", "id", slidePayload);
  const activeSlideIds = new Set(slidePayload.filter((item) => item.is_active).map((item) => item.id));
  for (const old of oldSlides)
    if (old.is_active && !activeSlideIds.has(old.id))
      await patchById("siggil_hero_slides", old.id, { is_active: false });

  if (previous.fee !== next.fee || previous.limit !== next.limit || previous.storefrontLayout !== next.storefrontLayout || previous.storefrontFeaturedProduct !== next.storefrontFeaturedProduct || previous.heroTransition !== next.heroTransition || previous.heroAutoplaySeconds !== next.heroAutoplaySeconds)
    await restRequest<unknown>("siggil_store_settings?singleton=eq.true", {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        shipping_fee_cents: Math.max(0, next.fee),
        free_shipping_from_cents: Math.max(0, next.limit),
        storefront_layout: next.storefrontLayout || "editorial",
        storefront_featured_product_id: next.storefrontFeaturedProduct ? productIdBySlug.get(next.storefrontFeaturedProduct) || null : null,
        hero_transition: next.heroTransition || "cinematic",
        hero_autoplay_seconds: Math.min(60, Math.max(0, Math.trunc(next.heroAutoplaySeconds ?? 8))),
      }),
    });

  return { previousProductCount: previous.products.length, savedProductCount: savedProducts.length };
}
