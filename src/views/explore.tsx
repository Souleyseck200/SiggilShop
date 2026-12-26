import type { ReactNode } from "react";
import { ArrowRight, MagnifyingGlass, SlidersHorizontal, Storefront } from "@phosphor-icons/react";
import { Button, IconBtn } from "../components/ui";
import type { Locale } from "../i18n";
import type { Product, State } from "../domain";
import { logo } from "../seed";

export function ExploreView({
  db, list, matched, category, setCategory, query, setQuery, size, onlyAvailable,
  max, locale, open, cards, showFilters, footer,
}: {
  db: State;
  list: Product[];
  matched: Product[];
  category: string;
  setCategory: (category: string) => void;
  query: string;
  setQuery: (query: string) => void;
  size: string;
  onlyAvailable: boolean;
  max: number;
  locale: Locale;
  open: (product: Product) => void;
  cards: (products: Product[]) => ReactNode;
  showFilters: () => void;
  footer: ReactNode;
}) {
  const text = locale === "fr"
    ? { search: "Rechercher des vêtements", all: "Tout", collection: "Collection", buy: "Acheter", show: "Tout voir" }
    : { search: "Buscar prendas", all: "Todo", collection: "Colección", buy: "Comprar", show: "Ver todo" };
  return (
    <div className="mx-auto max-w-6xl px-3">
      <div className="relative my-3">
        <input id="buscar" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.search} className="field rounded-full pl-12 pr-14" />
        <MagnifyingGlass size={22} className="absolute left-4 top-3" />
        <IconBtn title={locale === "fr" ? "Filtres" : "Filtros"} onClick={showFilters} className="absolute right-1 top-0.5 bg-transparent">
          <SlidersHorizontal size={23} />
        </IconBtn>
      </div>
      <div className="rail my-5 gap-5">
        {["", ...db.cats].map((item) => (
          <button key={item} className="flex flex-col items-center gap-2 text-xs font-medium" onClick={() => setCategory(item)}>
            <div className={`flex size-16 items-center justify-center rounded-full ${category === item ? "bg-ink text-white" : "bg-mist"}`}>
              {item ? <img src={list.find((product) => product.category === item)?.photos[0] || logo} className="size-11 rounded-full object-contain" alt="" /> : <Storefront size={27} />}
            </div>
            {item || text.all}
          </button>
        ))}
      </div>
      {!category && !query && !size && !onlyAvailable && max === 300 && matched.length > 1 && (
        <div className="mb-5 grid h-[76vw] max-h-[410px] grid-cols-2 gap-3">
          <button onClick={() => open(matched[0])} className="relative overflow-hidden rounded-2xl bg-mist">
            <img src={matched[0].photos[0]} alt="" className="absolute bottom-0 h-[80%] w-full object-contain mix-blend-multiply" />
            <h2 className="absolute left-4 top-4 text-lg">{matched[0].name}</h2>
          </button>
          <div className="flex flex-col gap-2">
            <button onClick={() => open(matched[1])} className="relative flex-1 overflow-hidden rounded-2xl bg-neutral-800 text-left text-white">
              <img src={matched[1].photos[0]} className="absolute inset-0 h-full w-full object-cover brightness-65" alt="" />
              <h2 className="absolute left-4 top-4 text-2xl">{matched[1].name}</h2>
              <span className="absolute bottom-4 left-4 rounded-full bg-white/90 px-4 py-2 text-sm text-ink">{text.buy}</span>
            </button>
            <Button variant="outline" onClick={() => document.getElementById("todo")?.scrollIntoView()}>{text.show} <ArrowRight /></Button>
          </div>
        </div>
      )}
      <h2 id="todo" className="scroll-mt-20 py-4 text-xl">{category || text.collection} · {matched.length}</h2>
      {cards(matched)}
      {footer}
    </div>
  );
}
