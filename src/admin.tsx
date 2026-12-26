import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowSquareOut,
  Bell,
  ChartBar,
  ChartLineUp,
  ClipboardText,
  CreditCard,
  Factory,
  GearSix,
  House,
  Image,
  MagnifyingGlass,
  Package,
  PaintBrush,
  Receipt,
  SquaresFour,
  ShoppingCart,
  SidebarSimple,
  SignOut,
  Storefront,
  Tag,
  Truck,
  Users,
  Wallet,
} from "@phosphor-icons/react";
import type { Ctx } from "./types/app";
import { Button } from "./components/ui";
import { logo } from "./seed";
import { CategoriesPage } from "./admin/categories-page";
import { DashboardPage } from "./admin/dashboard-page";
import { AnalyticsPage } from "./admin/analytics-page";
import { AtelierPage } from "./admin/atelier-page";
import { FinancePage } from "./admin/finance-page";
import { HeroEditor } from "./admin/hero-editor";
import { InventoryPage } from "./admin/inventory-page";
import { OrderManagementPage } from "./admin/orders-page";
import { ProductsPage } from "./admin/products-page";
import { SettingsPage } from "./admin/settings-page";
import { StoreManagementPage } from "./admin/store-management-page";
import { StorefrontLayoutPage } from "./admin/storefront-layout-page";
import { MediaLibraryPage } from "./admin/media-library-page";
import { WorkspacePage } from "./admin/workspace-page";
import { loadAdminOrders, setAdminOrderStatus, type AdminOrder, type OrderStatus } from "./admin/order-data";
import { useLocale } from "./i18n";
import { goAdmin } from "./lib/navigation";

type NavigationLink = { path: string; fr: string; es: string; Icon: typeof House };
type NavigationGroup = { id: string; fr: string; es: string; links: NavigationLink[] };
const navigation: NavigationGroup[] = [
  {
    id: "main",
    fr: "Vue d’ensemble",
    es: "Resumen",
    links: [
      { path: "overview/dashboard", fr: "Tableau de bord", es: "Panel de control", Icon: House },
      { path: "analytics/overview", fr: "Analytique", es: "Analítica", Icon: ChartLineUp },
    ],
  },
  {
    id: "sales",
    fr: "Ventes",
    es: "Ventas",
    links: [
      { path: "sales/orders", fr: "Commandes", es: "Pedidos", Icon: ShoppingCart },
      { path: "sales/returns", fr: "Retours", es: "Devoluciones", Icon: ArrowLeft },
      { path: "sales/receipts", fr: "Reçus et factures", es: "Recibos y facturas", Icon: Receipt },
      { path: "customers/list", fr: "Clients", es: "Clientes", Icon: Users },
    ],
  },
  {
    id: "catalog",
    fr: "Catalogue",
    es: "Catálogo",
    links: [
      { path: "catalog/products", fr: "Produits", es: "Productos", Icon: Package },
      { path: "catalog/categories", fr: "Catégories", es: "Categorías", Icon: Tag },
      { path: "catalog/collections", fr: "Collections", es: "Colecciones", Icon: ClipboardText },
      { path: "catalog/media", fr: "Médiathèque", es: "Biblioteca multimedia", Icon: Image },
    ],
  },
  {
    id: "operations",
    fr: "Opérations",
    es: "Operaciones",
    links: [
      { path: "operations/inventory", fr: "Stock", es: "Inventario", Icon: Package },
      { path: "operations/atelier", fr: "Atelier", es: "Taller", Icon: Factory },
      { path: "operations/deliveries", fr: "Livraisons", es: "Entregas", Icon: Truck },
    ],
  },
  {
    id: "finance",
    fr: "Argent",
    es: "Finanzas",
    links: [
      { path: "finance/payments", fr: "Paiements", es: "Pagos", Icon: CreditCard },
      { path: "finance/refunds", fr: "Remboursements", es: "Reembolsos", Icon: ArrowLeft },
      { path: "finance/reports", fr: "Comptabilité", es: "Contabilidad", Icon: Wallet },
    ],
  },
  {
    id: "store",
    fr: "Boutique publique",
    es: "Tienda pública",
    links: [
      { path: "storefront/home", fr: "Contenu et héros", es: "Contenido y portada", Icon: PaintBrush },
      { path: "storefront/layout", fr: "Mise en page", es: "Diseño de tienda", Icon: Storefront },
      { path: "storefront/discounts", fr: "Promotions", es: "Promociones", Icon: Tag },
    ],
  },
  {
    id: "system",
    fr: "Système",
    es: "Sistema",
    links: [
      { path: "settings/notifications", fr: "Notifications", es: "Notificaciones", Icon: Bell },
      { path: "settings/audit", fr: "Journal d’activité", es: "Registro de actividad", Icon: ChartBar },
      { path: "settings/general", fr: "Paramètres", es: "Ajustes", Icon: GearSix },
    ],
  },
];

const legacyPaths: Record<string, string> = {
  resumen: "overview/dashboard",
  pedidos: "sales/orders",
  productos: "catalog/products",
  categorias: "catalog/categories",
  entregas: "operations/deliveries",
  ajustes: "settings/general",
  "settings/team": "settings/general",
  "storefront/legal": "settings/general",
};

function roleAllows(role: string, path: string) {
  if (role === "owner") return true;
  if (role === "catalog") return path.startsWith("overview/") || path.startsWith("analytics/") || path.startsWith("catalog/") || path.startsWith("storefront/");
  if (role === "operations") return path.startsWith("overview/") || path.startsWith("sales/") || path.startsWith("operations/") || path === "customers/list";
  return false;
}

export function Admin(ctx: Ctx & { path: string; role: string; onSignOut: () => void }) {
  const { db, go, notify, path: incomingPath, role, onSignOut } = ctx;
  const { locale } = useLocale();
  const fr = locale === "fr";
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(role !== "catalog");
  const [ordersError, setOrdersError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [reload, setReload] = useState(0);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("siggil.admin.sidebar.collapsed") === "true");
  const [search, setSearch] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState<Record<string, boolean>>({});

  const path = legacyPaths[incomingPath] || (incomingPath.includes("/") ? incomingPath : `overview/${incomingPath || "dashboard"}`);
  const link = navigation.flatMap((group) => group.links).find((item) => item.path === path);
  const section = navigation.find((group) => group.links.some((item) => item.path === path));
  const title = path === "overview/modules"
    ? (fr ? "Modules" : "Módulos")
    : link ? (fr ? link.fr : link.es) : (fr ? "Tableau de bord" : "Panel de control");
  const canReadOrders = role !== "catalog";
  const canManageOrders = role === "owner" || role === "operations";
  const searchableLinks = useMemo(() => navigation.flatMap((group) => group.links).filter((item) => roleAllows(role, item.path)), [role]);
  const matches = search.trim()
    ? searchableLinks.filter((item) => `${item.fr} ${item.es}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    : [];

  useEffect(() => {
    localStorage.setItem("siggil.admin.sidebar.collapsed", String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    let live = true;
    if (!canReadOrders) {
      setOrders([]);
      setLoadingOrders(false);
      setOrdersError("");
      return;
    }
    setLoadingOrders(true);
    setOrdersError("");
    void loadAdminOrders().then((result) => {
      if (live) setOrders(result);
    }).catch(() => {
      if (live) setOrdersError(fr ? "Impossible de charger les commandes." : "No se pudieron cargar los pedidos.");
    }).finally(() => {
      if (live) setLoadingOrders(false);
    });
    return () => { live = false; };
  }, [canReadOrders, reload, fr]);

  async function advanceOrder(order: AdminOrder, status: OrderStatus) {
    setUpdatingId(order.id);
    try {
      await setAdminOrderStatus(order.id, order.status, status);
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status } : item));
      notify(fr ? "Statut de commande mis à jour." : "Estado del pedido actualizado.");
    } catch {
      notify(fr ? "Le statut n’a pas pu être mis à jour." : "No se pudo actualizar el estado.");
    } finally {
      setUpdatingId("");
    }
  }

  function navigate(nextPath: string) {
    goAdmin(nextPath);
    setSearch("");
    setMobileSearchOpen(false);
  }

  function linkClass(active: boolean) {
    return `group flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] transition-colors ${active ? "bg-mist font-semibold text-ink" : "text-neutral-600 hover:bg-mist hover:text-ink"}`;
  }

  const sidebar = (
    <aside className={`flex h-full min-h-0 flex-col border-r border-neutral-200 bg-white transition-[width] duration-300 ${collapsed ? "w-[76px]" : "w-[244px]"}`}>
      <div className={`flex h-[68px] shrink-0 items-center border-b border-neutral-100 ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
        <button type="button" onClick={() => go("")} className={`flex min-w-0 items-center ${collapsed ? "justify-center" : "gap-3"}`} aria-label={fr ? "Retour à la boutique SIGGIL" : "Volver a la tienda SIGGIL"}>
          <img src={logo} alt="" className="admin-brand-logo h-9 w-10 shrink-0 object-contain" />
          {!collapsed && <span className="min-w-0"><b className="block text-sm tracking-[.16em]">SIGGIL</b><small className="block text-[10px] tracking-[.14em] text-neutral-500">{fr ? "GESTION" : "GESTIÓN"}</small></span>}
        </button>
        {!collapsed && <button type="button" onClick={() => setCollapsed(true)} aria-label={fr ? "Réduire la navigation" : "Contraer la navegación"} className="rounded-lg p-2 text-neutral-500 hover:bg-mist"><SidebarSimple size={18} /></button>}
      </div>

      <nav aria-label={fr ? "Navigation admin" : "Navegación admin"} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {collapsed && <button type="button" onClick={() => setCollapsed(false)} aria-label={fr ? "Déployer la navigation" : "Expandir la navegación"} className="mx-auto mb-4 flex size-10 items-center justify-center rounded-xl text-neutral-500 hover:bg-mist"><SidebarSimple size={18} /></button>}
        {navigation.map((group) => {
          const visible = group.links.filter((item) => roleAllows(role, item.path));
          if (!visible.length) return null;
          const expanded = groupsOpen[group.id] ?? true;
          return <div key={group.id} className="mb-5">
            {!collapsed && <button type="button" onClick={() => setGroupsOpen((current) => ({ ...current, [group.id]: !expanded }))} className="mb-1 flex w-full items-center justify-between px-3 py-1 text-[10px] font-semibold uppercase tracking-[.17em] text-neutral-400">
              {fr ? group.fr : group.es}<span aria-hidden="true" className={`transition-transform ${expanded ? "rotate-0" : "-rotate-90"}`}>⌄</span>
            </button>}
            {(expanded || collapsed) && <div className="space-y-1">
              {visible.map((item) => {
                const Icon = item.Icon;
                const active = path === item.path;
                return <button key={item.path} type="button" onClick={() => navigate(item.path)} aria-current={active ? "page" : undefined} title={collapsed ? (fr ? item.fr : item.es) : undefined} className={linkClass(active) + (collapsed ? " justify-center px-0" : "")}>
                  <Icon size={18} weight={active ? "fill" : "regular"} className="shrink-0" />
                  {!collapsed && <span className="truncate">{fr ? item.fr : item.es}</span>}
                  {!collapsed && item.path === "sales/orders" && orders.length > 0 && <span className="ml-auto rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] tabular-nums">{orders.length}</span>}
                </button>;
              })}
            </div>}
          </div>;
        })}
      </nav>

      <div className={`shrink-0 border-t border-neutral-100 p-3 ${collapsed ? "space-y-2" : ""}`}>
        {!collapsed && <div className="mb-2 flex items-center gap-3 rounded-xl bg-mist p-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-white text-xs font-bold">SG</span>
          <span className="min-w-0 flex-1"><b className="block truncate text-xs">SIGGIL</b><small className="block truncate text-[10px] text-neutral-500">{role}</small></span>
        </div>}
        <button type="button" onClick={() => go("")} title={collapsed ? (fr ? "Voir la boutique" : "Ver tienda") : undefined} className={linkClass(false) + (collapsed ? " justify-center px-0" : "")}><Storefront size={18} />{!collapsed && (fr ? "Voir la boutique" : "Ver tienda")}</button>
        <button type="button" onClick={onSignOut} title={collapsed ? (fr ? "Déconnexion" : "Cerrar sesión") : undefined} className={linkClass(false) + (collapsed ? " justify-center px-0" : "")}><SignOut size={18} />{!collapsed && (fr ? "Déconnexion" : "Cerrar sesión")}</button>
      </div>
    </aside>
  );

  const page = (() => {
    switch (path) {
      case "overview/dashboard": return <DashboardPage products={db.products} orders={orders} ordersAvailable={canReadOrders && !ordersError} />;
      case "analytics/overview": return <AnalyticsPage orders={orders} products={db.products} />;
      case "sales/orders": return <OrderManagementPage orders={orders} loading={loadingOrders} error={canReadOrders ? ordersError : (fr ? "Ton rôle ne permet pas de lire les commandes." : "Tu rol no permite leer los pedidos.")} canManage={canManageOrders} updatingId={updatingId} onAdvance={advanceOrder} notify={notify} />;
      case "operations/deliveries": return <OrderManagementPage orders={orders} loading={loadingOrders} error={canReadOrders ? ordersError : (fr ? "Ton rôle ne permet pas de lire les commandes." : "Tu rol no permite leer los pedidos.")} canManage={canManageOrders} deliveriesOnly updatingId={updatingId} onAdvance={advanceOrder} notify={notify} />;
      case "catalog/products": return <ProductsPage {...ctx} />;
      case "catalog/categories": return <CategoriesPage {...ctx} />;
      case "catalog/collections": return <StoreManagementPage path={path} products={db.products} notify={notify} />;
      case "catalog/media": return <MediaLibraryPage {...ctx} />;
      case "operations/inventory": return <InventoryPage notify={notify} />;
      case "operations/atelier": return <AtelierPage notify={notify} />;
      case "finance/reports": return <FinancePage notify={notify} />;
      case "storefront/home": return <HeroEditor {...ctx} />;
      case "storefront/layout": return <StorefrontLayoutPage {...ctx} />;
      case "storefront/discounts": return <StoreManagementPage path={path} products={db.products} notify={notify} />;
      case "settings/general": return <SettingsPage {...ctx} />;
      case "settings/shipping": return <SettingsPage {...ctx} />;
      case "overview/modules": return <ModulesPage fr={fr} role={role} navigate={navigate} />;
      default: return <WorkspacePage {...ctx} path={path} orders={orders} products={db.products} notify={notify} role={role} />;
    }
  })();

  return <div className="min-h-dvh bg-[#f5f5f5] text-[#151922]">
    <div className="hidden min-h-dvh md:flex">
      {sidebar}
      <div className="min-w-0 flex-1">
        <AdminContent title={title} fr={fr} search={search} setSearch={setSearch} matches={matches} navigate={navigate} orders={orders} reload={() => setReload((value) => value + 1)} page={page} />
      </div>
    </div>
    <div className="min-h-dvh md:hidden">
      <header className="sticky top-0 z-40 flex h-16 items-center gap-2 border-b border-neutral-200 bg-white px-3">
        <img src={logo} alt="" className="admin-brand-logo size-9 object-contain" />
        <span className="min-w-0 flex-1"><b className="block truncate text-xs tracking-[.14em]">SIGGIL</b><small className="block truncate text-[10px] text-neutral-500">{title}</small></span>
        <button type="button" onClick={() => setMobileSearchOpen((open) => !open)} aria-label={fr ? "Rechercher une page" : "Buscar una pagina"} aria-expanded={mobileSearchOpen} className={`flex size-10 items-center justify-center rounded-xl ${mobileSearchOpen ? "bg-mist text-ink" : "text-neutral-600"}`}><MagnifyingGlass size={20} /></button>
        <button type="button" onClick={() => navigate("settings/notifications")} aria-label={fr ? "Notifications" : "Notificaciones"} className="flex size-10 items-center justify-center rounded-xl text-neutral-600 hover:bg-mist"><Bell size={20} /></button>
        <button type="button" onClick={onSignOut} aria-label={fr ? "Deconnexion" : "Cerrar sesion"} className="flex size-10 items-center justify-center rounded-xl text-neutral-600 hover:bg-mist"><SignOut size={19} /></button>
      </header>
      {mobileSearchOpen && <div className="sticky top-16 z-30 border-b border-neutral-200 bg-white px-3 py-2">
        <label className="flex h-11 items-center gap-2 rounded-xl border border-neutral-200 px-3"><MagnifyingGlass size={17} className="text-neutral-400" /><input autoFocus className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={fr ? "Rechercher une page ou un outil" : "Buscar una pagina o herramienta"} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {search.trim() && <div className="absolute left-3 right-3 top-[calc(100%-1px)] z-50 overflow-hidden rounded-b-xl border border-t-0 border-neutral-200 bg-white p-1 shadow-lg">{matches.length ? matches.slice(0, 7).map((item) => <button type="button" key={item.path} onClick={() => navigate(item.path)} className="block min-h-11 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-mist">{fr ? item.fr : item.es}</button>) : <p className="px-3 py-3 text-sm text-neutral-500">{fr ? "Aucun resultat" : "Sin resultados"}</p>}</div>}
      </div>}
      {section && <nav aria-label={fr ? `Pages ${section.fr}` : `Paginas ${section.es}`} className={`sticky z-20 flex gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${mobileSearchOpen ? "top-[7.75rem]" : "top-16"}`}>
        {section.links.filter((item) => roleAllows(role, item.path)).map((item) => <button key={item.path} type="button" aria-current={path === item.path ? "page" : undefined} onClick={() => navigate(item.path)} className={`min-h-10 shrink-0 rounded-full px-3 text-xs font-medium transition-colors ${path === item.path ? "bg-ink text-white" : "text-neutral-600 hover:bg-mist"}`}>{fr ? item.fr : item.es}</button>)}
      </nav>}
      <AdminContent title={title} fr={fr} search={search} setSearch={setSearch} matches={matches} navigate={navigate} orders={orders} reload={() => setReload((value) => value + 1)} page={page} mobile />
      <MobileBottomNav path={path} role={role} fr={fr} navigate={navigate} />
    </div>
  </div>;
}

function MobileBottomNav({ path, role, fr, navigate }: { path: string; role: string; fr: boolean; navigate: (path: string) => void }) {
  const entries = [
    { path: "overview/dashboard", label: fr ? "Accueil" : "Inicio", Icon: House },
    { path: "sales/orders", label: fr ? "Commandes" : "Pedidos", Icon: ShoppingCart },
    { path: "catalog/products", label: fr ? "Catalogue" : "Catalogo", Icon: Package },
    { path: "operations/inventory", label: fr ? "Stock" : "Inventario", Icon: Truck },
    { path: "overview/modules", label: fr ? "Modules" : "Modulos", Icon: SquaresFour },
  ].filter((entry) => entry.path === "overview/modules" || roleAllows(role, entry.path));
  const activePath = path === "overview/modules" ? path : entries.find((entry) => path === entry.path || path.startsWith(entry.path.split("/")[0] + "/"))?.path || "overview/modules";
  return createPortal(<nav aria-label={fr ? "Navigation principale" : "Navegacion principal"} className="fixed inset-x-0 bottom-0 z-50 border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
    <div className="mx-auto grid min-h-[64px] max-w-xl px-1" style={{ gridTemplateColumns: `repeat(${entries.length}, minmax(0, 1fr))` }}>
      {entries.map(({ path: destination, label, Icon }) => {
        const active = activePath === destination;
        return <button key={destination} type="button" aria-current={active ? "page" : undefined} onClick={() => navigate(destination)} className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 text-[10px] transition-colors ${active ? "font-semibold text-ink" : "text-neutral-500"}`}>
          <span className={`flex size-8 items-center justify-center rounded-xl ${active ? "bg-mist" : ""}`}><Icon size={20} weight={active ? "fill" : "regular"} /></span>
          <span className="max-w-full truncate">{label}</span>
        </button>;
      })}
    </div>
  </nav>, document.body);
}

function ModulesPage({ fr, role, navigate }: { fr: boolean; role: string; navigate: (path: string) => void }) {
  const groups = navigation.map((group) => ({ ...group, links: group.links.filter((item) => roleAllows(role, item.path)) })).filter((group) => group.links.length);
  return <div className="space-y-4">
    <p className="text-sm text-neutral-600">{fr ? "Chaque espace regroupe ses pages et ses outils." : "Cada espacio reune sus paginas y herramientas."}</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => <section key={group.id} className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[.16em] text-neutral-500">{fr ? group.fr : group.es}</h2>
        <div className="space-y-1">{group.links.map((item) => {
          const Icon = item.Icon;
          return <button key={item.path} type="button" onClick={() => navigate(item.path)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-sm hover:bg-mist"><Icon size={18} className="shrink-0 text-neutral-500" /><span className="min-w-0 flex-1 truncate">{fr ? item.fr : item.es}</span><ArrowSquareOut size={15} className="text-neutral-400" /></button>;
        })}</div>
      </section>)}
    </div>
  </div>;
}

function AdminContent({ title, fr, search, setSearch, matches, navigate, orders, reload, page, mobile = false }: {
  title: string; fr: boolean; search: string; setSearch: (value: string) => void;
  matches: readonly { path: string; fr: string; es: string }[]; navigate: (path: string) => void;
  orders: AdminOrder[]; reload: () => void; page: ReactNode; mobile?: boolean;
}) {
  const hasResults = search.trim().length > 0;
  return <div className="min-w-0">
    <header className={`sticky top-0 z-30 hidden items-center gap-4 border-b border-neutral-200 bg-white/95 px-5 backdrop-blur md:flex ${mobile ? "" : "h-[68px]"}`}>
      <div className="relative max-w-xl flex-1">
        <label className="flex h-10 items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3"><MagnifyingGlass size={17} className="text-neutral-400" /><input className="min-w-0 flex-1 bg-transparent text-sm outline-none" placeholder={fr ? "Rechercher une page ou un outil" : "Buscar una página o herramienta"} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {hasResults && <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-neutral-200 bg-white p-1 shadow-xl">{matches.length ? matches.slice(0, 7).map((item) => <button type="button" key={item.path} onClick={() => navigate(item.path)} className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-mist">{fr ? item.fr : item.es}</button>) : <p className="px-3 py-2 text-sm text-neutral-500">{fr ? "Aucun résultat" : "Sin resultados"}</p>}</div>}
      </div>
      <label className="hidden h-10 items-center rounded-xl border border-neutral-200 px-3 text-xs text-neutral-600 lg:flex">{fr ? "Période" : "Período"}<select className="ml-2 bg-transparent font-medium outline-none"><option>30 {fr ? "jours" : "días"}</option><option>7 {fr ? "jours" : "días"}</option><option>90 {fr ? "jours" : "días"}</option></select></label>
      <button type="button" onClick={() => navigate("settings/notifications")} aria-label={fr ? "Notifications" : "Notificaciones"} className="relative flex size-10 shrink-0 items-center justify-center rounded-xl text-neutral-600 hover:bg-mist"><Bell size={19} /><span className="absolute right-2 top-2 size-1.5 rounded-full bg-ink" /></button>
      <div className="hidden items-center gap-2 rounded-xl bg-mist py-1 pl-1 pr-3 sm:flex"><span className="flex size-8 items-center justify-center rounded-lg bg-white text-[10px] font-bold">SG</span><span><b className="block text-[11px]">SIGGIL</b><small className="block text-[9px] text-neutral-500">{fr ? "Gestion" : "Gestión"}</small></span></div>
    </header>
    <div className={`min-w-0 px-3 py-4 sm:px-5 md:px-7 md:py-6 xl:px-9 ${mobile ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))]" : ""}`}>
      <div className="mb-5 flex items-center justify-between gap-3 md:mb-6">
        <div className="min-w-0"><h1 className="mt-1 truncate text-xl md:text-[26px]">{title}</h1><p className="mt-1 hidden text-xs text-neutral-500 md:block">{fr ? "Gestion SIGGIL · les changements validés alimentent la boutique" : "Gestión SIGGIL · los cambios confirmados actualizan la tienda"}</p></div>
        <Button type="button" variant="outline" className="min-h-9 shrink-0 px-3 text-xs" onClick={reload}><ArrowSquareOut className="mr-1" size={15} />{fr ? "Actualiser" : "Actualizar"}</Button>
      </div>
      <AnimatePresence mode="wait" initial={false}><motion.main key={title} initial={{ opacity: 0, y: 12, filter: "blur(3px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(2px)" }} transition={{ duration: 0.23, ease: [0.22, 1, 0.36, 1] }} className="min-w-0">{page}</motion.main></AnimatePresence>
    </div>
  </div>;
}
