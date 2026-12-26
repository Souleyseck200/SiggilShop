export type SKU = {
  id: string;
  color: string;
  hex: string;
  size: string;
  qty: number;
  threshold: number;
  made: boolean;
  days: number;
  quota: number;
  image?: string;
};
export type Product = {
  id: string;
  publicCode?: string;
  name: string;
  nameEs?: string;
  nameFr?: string;
  category: string;
  cost: number;
  photos: string[];
  active: boolean;
  description: string;
  descriptionEs?: string;
  descriptionFr?: string;
  variants: SKU[];
  info: Record<string, string>;
};
export type Item = {
  sku: string;
  n: number;
  mode: string;
  unit: number;
  days: number;
};
export type Line = Item & { title: string; detail: string; image: string };
export type Order = {
  id: string;
  token: string;
  key: string;
  time: number;
  lines: Line[];
  fee: number;
  total: number;
  step: number;
  madeReady: boolean;
  times: number[];
  withdraw?: number;
};
export type HeroSlide = {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  cta: string;
  titleEs?: string;
  titleFr?: string;
  subtitleEs?: string;
  subtitleFr?: string;
  ctaEs?: string;
  ctaFr?: string;
  active?: boolean;
  productId?: string;
  sortOrder: number;
  focusX?: number;
  focusY?: number;
  contentPosition?: "left" | "center" | "right";
};
export type CategoryMeta = {
  publicCode?: string;
  slug: string;
  nameEs: string;
  nameFr: string;
  descriptionEs: string;
  descriptionFr: string;
  image: string;
  altEs: string;
  altFr: string;
  seoTitleEs: string;
  seoTitleFr: string;
  seoDescriptionEs: string;
  seoDescriptionFr: string;
  sortOrder: number;
  active: boolean;
};
export type StorefrontLayout = "editorial" | "gallery" | "drop" | "lookbook" | "archive" | "runway" | "collection" | "campaign" | "essentials" | "carousel" | "split" | "minimal";
export type HeroTransition = "cinematic" | "slide" | "crossfade" | "deck";
export type State = {
  cats: string[];
  categoryMeta?: CategoryMeta[];
  products: Product[];
  heroSlides: HeroSlide[];
  storefrontLayout?: StorefrontLayout;
  storefrontFeaturedProduct?: string;
  heroTransition?: HeroTransition;
  heroAutoplaySeconds?: number;
  bag: Item[];
  favs: string[];
  orders: Order[];
  views: Record<string, string[]>;
  consent: boolean | null;
  fee: number;
  limit: number;
};
export const steps = [
  "Pedido confirmado",
  "Preparando",
  "Empaquetado",
  "En camino",
  "Hemos llegado",
  "Entregado",
];
export function availability(s: SKU) {
  const normal = s.qty > 0,
    max = normal ? s.qty : s.made ? s.quota : 0;
  return {
    max,
    mode: normal ? "stock" : max ? "atelier" : "closed",
    days: normal ? 0 : s.days,
    label: normal
      ? s.qty > s.threshold
        ? "En stock"
        : s.qty === 1
          ? "Solo queda 1"
          : "Solo quedan " + s.qty
      : max
        ? "Agotado · Bajo pedido · Preparación en " +
          s.days +
          (s.days === 1 ? " día" : " días")
        : "Agotado",
  };
}
export function resolve(db: State, sku: string) {
  const p = db.products.find((a) => a.variants.some((x) => x.id === sku));
  const s = p?.variants.find((v) => v.id === sku);
  return { p, s };
}
export function quote(db: State, items: Item[]) {
  if (!items.length) throw Error("La bolsa está vacía.");
  const seen = new Set<string>();
  const lines = items.map((i) => {
    const { s, p } = resolve(db, i.sku);
    if (!s || !p?.active)
      throw Error("Un artículo ya no está disponible. Retíralo de la bolsa.");
    const a = availability(s);
    if (
      seen.has(i.sku) ||
      i.n < 1 ||
      !Number.isSafeInteger(i.n) ||
      i.n > a.max ||
      a.days !== i.days ||
      a.mode !== i.mode ||
      p.cost !== i.unit
    )
      throw Error(
        "Ha cambiado la disponibilidad, el plazo o el precio. Revisa la bolsa.",
      );
    seen.add(i.sku);
    return {
      ...i,
      title: p.name,
      detail: s.color + " · " + s.size,
      image: s.image || p.photos[0],
    };
  });
  const subtotal = lines.reduce((a, l) => a + l.n * l.unit, 0),
    fee = subtotal >= db.limit ? 0 : db.fee;
  return { lines, fee, total: subtotal + fee };
}
export function sell(
  db: State,
  items: Item[],
  token: string,
  key: string,
  now = Date.now(),
) {
  if (db.orders.some((o) => o.token === token)) return db;
  const q = quote(db, items);
  const state = structuredClone(db);
  for (const l of q.lines) {
    const s = resolve(state, l.sku).s!;
    if (l.mode === "stock") s.qty -= l.n;
    else s.quota -= l.n;
  }
  state.orders.unshift({
    ...q,
    token,
    key,
    id: "SG-" + token.slice(0, 8).toUpperCase(),
    time: now,
    step: 0,
    times: [now],
    madeReady: !q.lines.some((l) => l.mode === "atelier"),
  });
  state.bag = state.bag.filter((i) => !items.some((l) => l.sku === i.sku));
  return state;
}
export function advance(db: State, id: string, expected: number) {
  const state = structuredClone(db),
    o = state.orders.find((v) => v.id === id);
  if (
    !o ||
    o.step !== expected ||
    expected >= 5 ||
    (expected === 1 && !o.madeReady)
  )
    throw Error("Revisa el estado del pedido.");
  o.step++;
  o.times.push(Date.now());
  return state;
}
export const uid = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
export function ranking(db: State) {
  const now = Date.now(),
    day = (ms: number) =>
      new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
  const today = day(now),
    days = new Set(
      Array.from({ length: 7 }, (_, i) => day(now - 86400000 * i)),
    );
  return db.products
    .filter((p) => p.active && p.variants.some((v) => availability(v).max))
    .map((p) => ({
      p,
      n: (db.views[p.id] || []).filter((d) => days.has(d)).length,
      today: Number(db.views[p.id]?.includes(today) || 0),
    }))
    .sort(
      (a, b) => b.n - a.n || b.today - a.today || a.p.id.localeCompare(b.p.id),
    );
}
