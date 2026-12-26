import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, MotionConfig, AnimatePresence, useReducedMotion } from "motion/react";
import { House, Heart, ShoppingBag, User, MagnifyingGlass, ArrowLeft } from "@phosphor-icons/react";
import { Button, Sheet, IconBtn, price, CatalogSkeleton } from "./components/ui";
import { seed, logo } from "./seed";
import { availability, resolve, quote, type State, type Product, type Item, type SKU } from "./domain";
import { AdminRoutes } from "./routes/admin-routes";
import { loadAdminCatalog, loadPublicCatalog } from "./catalog";
import type { PublicCatalog } from "./catalog";
import { persistCatalog } from "./catalog-admin";
import { loadPopularProducts, recordProductClick, recordProductView, recordSiteVisit } from "./lib/analytics";
import { LocaleProvider, LocaleSwitch, useLocale } from "./i18n";
import { go, copy, privateAdminRoute } from "./lib/navigation";
import { HomeView, ExploreView, ProductView, Cart, Checkout, FavoritesView, CustomerOrdersView, TrackingUnavailableView, PaymentReturnView, ShippingConditionsView, PrivacyView, ReturnsView } from "./views";
import { SiteFooter } from "./components/site-footer";
import { consumeAuthCallback, hasAuthCallbackFragment } from "./lib/supabase";
export { go, copy } from "./lib/navigation";
import "./base.css";
const storage = "siggil-storefront-v1";
const read = (): State => {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) || "null");
    return { ...seed, bag: saved?.bag || [], favs: saved?.favs || [], consent: saved?.consent ?? null };
  } catch {
    return { ...seed };
  }
};
const readDirectCheckoutItems = (): Item[] | null => {
  try {
    const saved = JSON.parse(sessionStorage.getItem("siggil.checkout.items") || "null");
    return Array.isArray(saved) ? saved as Item[] : null;
  } catch { return null; }
};
const routeNow = () => {
  const hash = location.hash.slice(1);
  // Supabase email confirmations return access tokens in the URL fragment.
  // Keep the user on the private admin login instead of treating that fragment as a storefront route.
  const authFragment = new URLSearchParams(hash.replace(/^\/+/, ""));
  if (
    authFragment.has("access_token") ||
    authFragment.has("error") ||
    authFragment.has("error_code") ||
    authFragment.get("type") === "signup"
  )
    return [privateAdminRoute];
  return hash.replace(/^\/+/, "").split("/");
};
const base = () => location.href.split("#")[0];
function App() {
  const [db, set] = useState(read),
    [route, path] = useState(routeNow),
    [modal, show] = useState(""),
    [note, say] = useState(""),
    [fly, send] = useState<{ src: string; x: number; y: number } | null>(null);
  const { locale, t } = useLocale();
  const [catalogError, setCatalogError] = useState("");
  const [authCallbackPending, setAuthCallbackPending] = useState(hasAuthCallbackFragment);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [popularSlugs, setPopularSlugs] = useState<string[]>([]);
  const replaceCatalog = useCallback((catalog: PublicCatalog) => {
    set((current) => ({ ...current, cats: catalog.categories, categoryMeta: catalog.categoryMeta, products: catalog.products, heroSlides: catalog.heroSlides, fee: catalog.fee, limit: catalog.freeShippingFrom, storefrontLayout: catalog.storefrontLayout, storefrontFeaturedProduct: catalog.storefrontFeaturedProduct, heroTransition: catalog.heroTransition, heroAutoplaySeconds: catalog.heroAutoplaySeconds }));
  }, []);
  const [screen, id] = route;
  useEffect(() => {
    if (!authCallbackPending) return;
    void consumeAuthCallback().catch(() => {
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/${privateAdminRoute}`);
    }).finally(() => setAuthCallbackPending(false));
  }, [authCallbackPending]);
  useEffect(() => {
    if (screen === privateAdminRoute) return;
    const path = screen ? `/${[screen, id].filter(Boolean).join("/")}` : "/";
    void recordSiteVisit(path);
  }, [screen, id]);
  useEffect(() => {
    if (screen === "producto" && id && db.consent === true) void recordProductView(id);
  }, [screen, id, db.consent]);
  const [direct, quick] = useState<Item[] | null>(readDirectCheckoutItems);
  const completeCheckout = useCallback(() => {
    sessionStorage.removeItem("siggil.last.order.access");
    sessionStorage.removeItem("siggil.checkout.items");
    quick(null);
    set((current) => {
      localStorage.setItem(storage, JSON.stringify({ bag: [], favs: current.favs, consent: current.consent }));
      return { ...current, bag: [] };
    });
  }, []);
  const [q, search] = useState(""),
    [cat, category] = useState(""),
    [size, filter] = useState(""),
    [sort, order] = useState("Últimos"),
    [max, limit] = useState(300),
    [only, stock] = useState(false);
  const timer = useRef(0),
    reduced = useReducedMotion();
  const bagBtn = useRef<HTMLButtonElement>(null);
  const notify = useCallback((t: string) => {
    say(t);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => say(""), 2900);
  }, []);
  function save(d: State) {
    const changedCatalog = JSON.stringify([db.cats, db.products, db.heroSlides, db.fee, db.limit, db.storefrontLayout, db.storefrontFeaturedProduct, db.heroTransition, db.heroAutoplaySeconds]) !== JSON.stringify([d.cats, d.products, d.heroSlides, d.fee, d.limit, d.storefrontLayout, d.storefrontFeaturedProduct, d.heroTransition, d.heroAutoplaySeconds]);
    try {
      localStorage.setItem(storage, JSON.stringify({ bag: d.bag, favs: d.favs, consent: d.consent }));
      set(d);
      if (changedCatalog) {
        void persistCatalog(db, d, locale)
          .then(() => loadAdminCatalog(locale))
          .then(replaceCatalog)
          .then(() => notify("Catalogue enregistré dans Supabase"))
          .catch((error: unknown) => {
            set((current) => ({ ...current, cats: db.cats, products: db.products, heroSlides: db.heroSlides, fee: db.fee, limit: db.limit }));
            notify(error instanceof Error ? error.message : "Enregistrement Supabase impossible.");
          });
      }
      return true;
    } catch {
      notify("No hay espacio local. Reduce el tamaño de las fotos.");
      return false;
    }
  }
  useEffect(() => {
    function sync() {
      const local = read();
      set((current) => ({ ...current, bag: local.bag, favs: local.favs, consent: local.consent }));
    }
    function nav() {say('');
      path(routeNow());
      show("");
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", nav);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hashchange", nav);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    let live = true;
    setCatalogError("");
    setCatalogLoading(true);
    void loadPublicCatalog(locale).then((catalog) => {
      if (!live) return;
      set((current) => ({
        ...current,
        cats: catalog.categories,
        categoryMeta: catalog.categoryMeta,
        products: catalog.products,
        heroSlides: catalog.heroSlides,
        fee: catalog.fee,
        limit: catalog.freeShippingFrom,
        storefrontLayout: catalog.storefrontLayout,
        storefrontFeaturedProduct: catalog.storefrontFeaturedProduct,
        heroTransition: catalog.heroTransition,
        heroAutoplaySeconds: catalog.heroAutoplaySeconds,
      }));
    }).catch((error: unknown) => {
      if (live) setCatalogError(error instanceof Error ? error.message : "Catalogue indisponible.");
    }).finally(() => {
      if (live) setCatalogLoading(false);
    });
    return () => { live = false; };
  }, [locale]);
  useEffect(() => {
    let live = true;
    void loadPopularProducts()
      .then((rows) => {
        if (live) setPopularSlugs(rows.map((row) => row.product_slug));
      })
      .catch(() => {
        if (live) setPopularSlugs([]);
      });
    return () => { live = false; };
  }, []);
  const n = db.bag.reduce((a, b) => a + b.n, 0);
  const list = db.products.filter((p) => p.active);
  const current = list.find((p) => p.id === id);
  const ctx = { db, save, notify, go, replaceCatalog };
  const pop = popularSlugs.flatMap((slug) => {
    const product = list.find((item) => item.id === slug);
    return product ? [product] : [];
  });
  const hot = pop.length > 0;
  const sale = hot ? [...pop, ...list.filter((product) => !popularSlugs.includes(product.id))] : list;
  function gotoCat(c = "") {
    category(c);
    search("");
    filter("");
    limit(300);
    stock(false);
    go("explorar");
  }
  function fav(p: Product) {
    const yes = db.favs.includes(p.id);
    save({
      ...db,
      favs: yes ? db.favs.filter((v) => v !== p.id) : [p.id, ...db.favs],
    });
    notify(yes ? t("removeFavorite") : t("addFavorite"));
  }
  function heart(p: Product) {
    const yes = db.favs.includes(p.id);
    return (
      <IconBtn
        title={yes ? t("removeFavorite") : t("addFavorite")}
        onClick={() => fav(p)}
      >
        <motion.span
          className="relative"
          key={String(yes)}
          animate={
            yes
              ? { scale: [0.8, 1.48, 0.92, 1.12, 1], rotate: [0, -16, 9, 0] }
              : {}
          }
          transition={{ duration: 0.44 }}
        >
          <Heart weight={yes ? "fill" : "regular"} size={23} />
          {yes && (
            <motion.span
              initial={{ opacity: 0.5, scale: 1 }}
              animate={{ opacity: 0, scale: 2 }}
              className="absolute inset-0"
            >
              <Heart size={23} />
            </motion.span>
          )}
        </motion.span>
      </IconBtn>
    );
  }
  function change(bag: Item[]) {
    save({ ...db, bag });
  }
  function add(p: Product, s: SKU, now: boolean, el: HTMLElement) {
    const a = availability(s),
      existing = db.bag.find((i) => i.sku === s.id);
    if (!a.max) return notify(locale === "fr" ? "Indisponible" : "Agotado");
    const item = { sku: s.id, n: 1, unit: p.cost, mode: a.mode, days: a.days };
    if (now) {
      quick([item]);
      go("pago/directo");
      return;
    }
    if (
      existing &&
      (existing.n >= a.max ||
        existing.mode !== a.mode ||
        existing.unit !== p.cost ||
        existing.days !== a.days)
    )
      return notify("Revisa la cantidad y el plazo en tu bolsa.");
    change([
      ...db.bag.filter((i) => i.sku !== s.id),
      { ...item, n: 1 + (existing?.n || 0) },
    ]);
    const r = el.getBoundingClientRect();
    send({ src: s.image || p.photos[0], x: r.x + r.width / 2, y: r.y });
    notify(locale === "fr" ? "Ajouté au panier" : "Añadido al carrito");
    setTimeout(() => send(null), 780);
  }
  function open(p: Product) {
    if (db.consent === true) void recordProductClick(p.id);
    go("producto/" + p.id);
  }
  const navs = [
    ["", House, t("home")],
    ["bolsa", ShoppingBag, t("bag")],
    ["favoritos", Heart, t("favorites")],
    ["pedidos", User, t("orders")],
  ] as const;
  const navigation = (
    <nav className="fixed safe z-30 bottom-2 left-1/2 -translate-x-1/2 md:hidden">
      <div className="rounded-full p-1.5 flex gap-3 bg-white/95 shadow-[0_5px_30px_#0002] backdrop-blur-lg">
        {navs.map(([r, I, t]) => (
          <button
            key={r}
            aria-label={t}
            onClick={() => go(r)}
            className={
              "circle relative " +
              (screen === r ? "bg-ink text-white" : "text-neutral-500")
            }
          >
            <I size={22} weight={screen === r ? "fill" : "regular"} />
            {r === "bolsa" && n > 0 && (
              <b className="absolute -top-1 right-0 text-xs">{n}</b>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
  const header = (
    <header
      className={
        "flex items-center justify-between px-4 md:px-[4%] h-[72px] z-20 top-0 inset-x-0 " +
        (!screen ? "absolute text-white" : "bg-white sticky")
      }
    >
      <button aria-label="SIGGIL" onClick={() => go("")}>
        <motion.span
          aria-hidden="true"
          className="relative block h-[52px] w-[68px]"
          style={{ perspective: 720, transformStyle: "preserve-3d" }}
          animate={{ rotateY: 360 }}
          transition={{ duration: 5, ease: "linear", repeat: Infinity, repeatDelay: 0 }}
        >
          <img
            src={logo}
            alt=""
            className="absolute inset-0 h-full w-full object-contain"
            style={{ transform: "translateZ(-3px) translate(1px, 1px)", filter: "brightness(0) opacity(.25)" }}
          />
          <motion.img
            src={logo}
            alt=""
            className="absolute inset-0 h-full w-full object-contain"
            style={{
              transform: "translateZ(3px)",
              filter: screen
                ? "brightness(0) drop-shadow(1px 1px 0 rgba(25,25,25,.32)) drop-shadow(2px 2px 0 rgba(25,25,25,.18))"
                : "drop-shadow(1px 1px 0 rgba(25,25,25,.55)) drop-shadow(2px 2px 0 rgba(25,25,25,.28))",
            }}
          />
        </motion.span>
      </button>
      <div className="hidden lg:flex items-center gap-6 overflow-x-auto max-w-[60%] text-sm font-medium">
        <button onClick={() => gotoCat()}>{t("shop")}</button>
        {db.cats.map((c) => (
          <button key={c} onClick={() => gotoCat(c)}>
            {c}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-ink">
        <LocaleSwitch />
        <IconBtn
          onClick={() => {
            gotoCat();
            setTimeout(
              () =>
                document.querySelector<HTMLInputElement>("#buscar")?.focus(),
              150,
            );
          }}
          title={t("search")}
        >
          <MagnifyingGlass size={21} />
        </IconBtn>
        <div className="hidden md:flex gap-2">
          <IconBtn title={t("favorites")} onClick={() => go("favoritos")}>
            <Heart size={22} />
          </IconBtn>
          <IconBtn title={t("orders")} onClick={() => go("pedidos")}>
            <User size={22} />
          </IconBtn>
        </div>
        <button
          ref={bagBtn}
          aria-label={t("bag") + " " + n}
          onClick={() => go("bolsa")}
          className="rounded-full h-11 inline-flex gap-1.5 px-3.5 items-center bg-white/85 backdrop-blur"
        >
          <ShoppingBag size={22} />
          <b className="font-medium">{n}</b>
        </button>
      </div>
    </header>
  );
  function card(p: Product) {
    return (
      <article key={p.id} className="relative bg-white min-w-0 snap-start h-full">
        <button onClick={() => open(p)} className="w-full text-left group">
          <div className="overflow-hidden bg-[#fafafa]">
            <img
              loading="lazy"
              alt={p.name}
              src={p.photos[0]}
              className="aspect-square object-contain w-full group-hover:scale-105 transition duration-300 mix-blend-multiply"
            />
          </div>
          <div className="flex flex-wrap gap-x-3 justify-between px-3 py-3 text-sm">
            <div className="min-w-0">
              <h3 className="font-medium tracking-normal">{p.name}</h3>
              <div>{price(p.cost)}</div>
            </div>
            <small className="text-neutral-500">
              {!p.variants.some((s) => s.qty)
                ? p.variants.some((s) => availability(s).max)
                  ? "Bajo pedido"
                  : "Agotado"
                : p.variants[0].size + " – " + p.variants.at(-1)?.size}
            </small>
          </div>
        </button>
        <div className="absolute top-1 right-1">{heart(p)}</div>
      </article>
    );
  }
  function cards(ps: Product[]) {
    return ps.length ? (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1 bg-white">
        {ps.map(card)}
      </div>
    ) : (
      <div className="text-center p-10 space-y-5">
        <p>{t("noProducts")}</p>
        <Button onClick={() => gotoCat()}>{t("seeStore")}</Button>
      </div>
    );
  }
  const foot = <SiteFooter />;
  const matched = list
    .filter(
      (p) =>
        (!cat || cat === p.category) &&
        (
          p.name +
          " " +
          p.category +
          " " +
          p.variants.map((s) => s.color).join(" ")
        )
          .toLowerCase()
          .includes(q.toLowerCase()) &&
        p.cost <= max * 100 &&
        p.variants.some(
          (s) => (!size || size === s.size) && (!only || s.qty > 0),
        ),
    )
    .sort((a, b) =>
      sort === "Últimos"
        ? 0
        : sort === "Menor precio"
          ? a.cost - b.cost
          : b.cost - a.cost,
    );
  let body;
  const sub = (title: string) => (
    <div className="flex items-center gap-2 py-4">
      <IconBtn title={t("backStore")} onClick={() => go("")}>
        <ArrowLeft size={21} />
      </IconBtn>
      <h1 className="text-2xl">{title}</h1>
    </div>
  );
  if (!screen)
    body = <HomeView db={db} list={list} sale={sale} hot={hot} locale={locale} open={open} browse={gotoCat} card={card} footer={foot} />;
  else if (screen === "explorar")
    body = <ExploreView db={db} list={list} matched={matched} category={cat} setCategory={category} query={q} setQuery={search} size={size} onlyAvailable={only} max={max} locale={locale} open={open} cards={cards} showFilters={() => show("filtros")} footer={foot} />;
  else if (screen === "producto" && current)
    body = (
      <ProductView
        {...{ p: current, db, save, notify, open, heart, add, show, card }}
      />
    );
  else if (screen === "favoritos")
    body = <FavoritesView products={list.filter((product) => db.favs.includes(product.id))} cards={cards} footer={foot} />;
  else if (screen === "bolsa")
    body = (
      <Cart
        {...ctx}
        change={change}
        checkout={() => {
          quick(null);
          go("pago");
        }}
      />
    );
  else if (screen === "pago")
    body = (
      <Checkout
        db={db}
        items={id === "directo" ? direct || [] : db.bag}
      />
    );
  else if (screen === "gracias")
    body = <PaymentReturnView onPaid={completeCheckout} />;
  else if (screen === privateAdminRoute) body = <AdminRoutes {...ctx} path={route.slice(1).join("/") || "overview/dashboard"} />;
  else if (screen === "livraison") body = <><ShippingConditionsView />{foot}</>;
  else if (screen === "confidentialite") body = <><PrivacyView consent={db.consent} onConsent={(value) => save({ ...db, consent: value })} />{foot}</>;
  else if (screen === "retours") body = <><ReturnsView />{foot}</>;
  else if (screen === "seguimiento")
    body = <TrackingUnavailableView browse={() => gotoCat()} />;
  else if (screen === "pedidos")
    body = <><CustomerOrdersView browse={() => gotoCat()} />{foot}</>;
    else
    body = (
      <div>
        {sub(t("unavailablePage"))}
        {foot}
      </div>
    );
  const catalogDependent = ["", "explorar", "producto", "favoritos", "bolsa", "pago"].includes(screen);
  const displayedBody = authCallbackPending
    ? <CatalogSkeleton label={locale === "fr" ? "Confirmation du compte…" : "Confirmando la cuenta…"} />
    : catalogLoading && catalogDependent
    ? <CatalogSkeleton label={t("loading")} />
    : body;
  return (
    <>
      {!["producto", privateAdminRoute, "gracias", "pago", "bolsa"].includes(screen) &&
        header}
      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={screen === privateAdminRoute ? privateAdminRoute : route.join("/")}
          initial={{ opacity: 0, y: 18, rotateX: -2, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, rotateX: 2, scale: 0.99 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformPerspective: 1200, transformOrigin: "50% 0%" }}
        >
          {catalogError && screen !== privateAdminRoute && (
            <p role="status" className="mx-auto max-w-6xl px-4 py-3 text-sm text-neutral-600">
              {t("catalogUnavailable")}
            </p>
          )}
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={catalogLoading && catalogDependent ? "catalog-loading" : "catalog-ready"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              {displayedBody}
            </motion.div>
          </AnimatePresence>
        </motion.main>
      </AnimatePresence>
      {["", "explorar", "favoritos", "pedidos"].includes(screen) && navigation}
      {fly && !reduced && (
        <motion.img
          src={fly.src}
          className="pointer-events-none fixed z-50 size-20 rounded-full bg-white p-2 object-contain shadow-md"
          initial={{ left: fly.x, top: fly.y, opacity: 1 }}
          animate={{
            left: innerWidth - 75,
            top: 12,
            scale: 0.25,
            rotate: 18,
            opacity: 0,
          }}
          transition={{ duration: 0.75 }}
        />
      )}
      <AnimatePresence>
        {note && (
          <motion.div
            key={note}
            role="status"
            className="fixed z-[70] top-5 left-1/2 -translate-x-1/2 shadow-xl bg-ink text-white py-3 px-5 rounded-3xl text-center w-max max-w-[92vw] pointer-events-none"
            initial={{ y: -18, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {note}
          </motion.div>
        )}
      </AnimatePresence>
      {modal === "filtros" && (
        <Sheet title={t("filters")} close={() => show("")}>
          <div className="grid gap-4">
            <select className="field" value={sort} onChange={(event) => order(event.target.value)}>
              <option value="Ultimos">{t("sortLatest")}</option>
              <option value="Menor precio">{t("sortPriceLow")}</option>
              <option value="Mayor precio">{t("sortPriceHigh")}</option>
            </select>
            <select className="field" value={size} onChange={(event) => filter(event.target.value)}>
              <option value="">{t("allSizes")}</option>
              {Array.from(new Set(list.flatMap((product) => product.variants.map((variant) => variant.size)))).map((value) => <option key={value}>{value}</option>)}
            </select>
            <label>{t("maxPrice")} · {max}
              <input className="w-full accent-black" type="range" max={300} value={max} onChange={(event) => limit(+event.target.value)} />
            </label>
            <label><input type="checkbox" checked={only} onChange={() => stock(!only)} /> {t("immediateStock")}</label>
            <Button onClick={() => show("")}>{t("showProducts")} · {matched.length}</Button>
            <Button variant="secondary" onClick={() => { gotoCat(); order("Ultimos"); show(""); }}>{t("reset")}</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <LocaleProvider>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </LocaleProvider>,
);

