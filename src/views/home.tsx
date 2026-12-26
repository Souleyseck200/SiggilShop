import type { ReactNode } from "react";
import { ArrowCircleRight } from "@phosphor-icons/react";
import { Button, price } from "../components/ui";
import type { Locale } from "../i18n";
import type { Product, State } from "../domain";
import { Campaign } from "./campaign";

export function HomeView({ db, list, sale, hot, locale, open, browse, card, footer }: {
  db: State;
  list: Product[];
  sale: Product[];
  hot: boolean;
  locale: Locale;
  open: (product: Product) => void;
  browse: (category?: string) => void;
  card: (product: Product) => ReactNode;
  footer: ReactNode;
}) {
  const layout = db.storefrontLayout || "editorial";
  const feature = list.find((product) => product.id === db.storefrontFeaturedProduct) || list[0];
  const gridProducts = ["gallery", "archive", "minimal", "essentials"].includes(layout);
  const categoryGrid = layout === "archive";
  const categoriesBeforeHero = layout === "campaign";
  const featureBeforeProducts = ["drop", "lookbook", "split"].includes(layout);
  const hideFeature = ["gallery", "archive", "essentials", "minimal"].includes(layout);
  const text = locale === "fr"
    ? { popular: "Les plus vus", new: "Nouveautés", all: "Tout voir", feature: "Pièce à découvrir", drop: "Sélection du drop" }
    : { popular: "Más vistos", new: "Novedades", all: "Ver todo", feature: "Pieza destacada", drop: "Selección del drop" };

  const categorySection = <section aria-label={locale === "fr" ? "Catégories" : "Categorías"} className={categoryGrid ? "grid grid-cols-2 gap-1.5 bg-[#eee] p-1.5 sm:grid-cols-3 lg:grid-cols-5" : "space-y-1.5 bg-[#eee] p-1.5"}>
    <div className={categoryGrid ? "contents" : "rail gap-1.5"}>
      {db.cats.map((category) => {
        const product = list.find((item) => item.category === category);
        const meta = db.categoryMeta?.find((item) => item.nameFr === category || item.nameEs === category);
        const image = meta?.image || product?.photos[0];
        return <button key={category} onClick={() => browse(category)} className={categoryGrid ? "group relative aspect-[4/5] min-w-0 overflow-hidden rounded-sm bg-white text-left" : "flex h-20 min-w-[156px] flex-none items-center justify-center gap-2.5 rounded-sm bg-white px-3.5 text-[15px] md:flex-1"}>
          {categoryGrid && image && <img src={image} alt={meta?.altFr || meta?.altEs || ""} className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />}
          {categoryGrid && <span className="absolute inset-x-0 bottom-0 bg-white/95 px-3 py-3 text-sm font-bold">{category}</span>}
          {!categoryGrid && image && <img alt="" className="size-[52px] shrink-0 object-contain" src={image} />}
          {!categoryGrid && category}
        </button>;
      })}
    </div>
  </section>;

  const spotlight = feature && !hideFeature ? <button className={`group flex w-full flex-col overflow-hidden bg-white text-left ${layout === "split" ? "md:grid md:grid-cols-[minmax(0,1fr)_minmax(18rem,.8fr)]" : "md:grid md:grid-cols-[minmax(0,1fr)_minmax(15rem,24rem)]"}`} onClick={() => open(feature)} aria-label={`${text.all} - ${feature.name}`}>
    <span className={`${layout === "drop" ? "h-[27rem] md:h-[38rem]" : "h-[21rem] md:h-[32rem]"} flex items-center justify-center overflow-hidden bg-white`}>
      <img className="h-full w-full object-contain p-2 transition-transform duration-700 ease-out group-hover:scale-[1.035]" src={feature.photos[0]} alt={feature.name} />
    </span>
    <span className="flex min-h-24 items-center justify-between gap-4 border-t border-neutral-100 px-4 py-4 md:min-h-0 md:flex-col md:items-start md:justify-center md:border-l md:border-t-0 md:px-7">
      <span className="min-w-0"><span className="block text-xs uppercase tracking-[.16em] text-neutral-500">{layout === "drop" ? text.drop : text.feature}</span><span className="mt-2 block text-lg font-bold leading-tight md:text-3xl">{feature.name}</span><span className="mt-1 block text-sm text-neutral-600 md:text-base">{price(feature.cost)}</span></span>
      <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-mist text-ink transition-transform duration-300 group-hover:translate-x-1 md:mt-5" aria-hidden="true"><ArrowCircleRight weight="fill" size={36} /></span>
    </span>
  </button> : null;

  return <>
    {categoriesBeforeHero && categorySection}
    <Campaign slides={db.heroSlides} list={list} open={open} shop={() => browse()} />
    {featureBeforeProducts && spotlight}
    {!categoriesBeforeHero && categorySection}
    <section className="space-y-1.5 bg-[#eee] p-1.5" aria-label={hot ? text.popular : text.new}>
      <div className={gridProducts ? "grid grid-cols-2 gap-1 bg-white md:grid-cols-3 lg:grid-cols-4" : "rail gap-1.5"}>
        <div className={gridProducts ? "col-span-2 flex items-center justify-between bg-white p-3 md:col-span-3 lg:col-span-4" : "flex w-[34vw] shrink-0 flex-col items-start justify-between bg-white p-3 md:w-1/5"}>
          <h2 className="text-lg md:text-2xl">{hot ? text.popular : text.new}</h2>
          <Button className="min-h-9 px-3 text-xs" onClick={() => browse()}>{text.all} <ArrowCircleRight size={18} weight="fill" /></Button>
        </div>
        {sale.map((product) => <div key={product.id} className={gridProducts ? "min-w-0" : `shrink-0 ${layout === "runway" ? "w-[68vw] md:w-[29%]" : "w-[40vw] md:w-[21%] lg:w-[18%]"}`}>{card(product)}</div>)}
      </div>
    </section>
    {!featureBeforeProducts && spotlight}
    {footer}
  </>;
}
