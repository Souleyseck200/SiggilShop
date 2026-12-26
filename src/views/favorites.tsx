import type { ReactNode } from "react";
import type { Product } from "../domain";
import { useLocale } from "../i18n";

export function FavoritesView({ products, cards, footer }: { products: Product[]; cards: (products: Product[]) => ReactNode; footer: ReactNode }) {
  const { t } = useLocale();
  return <section className="mx-auto max-w-6xl px-3 py-4"><h1 className="py-4 text-2xl">{t("favorites")}</h1>{products.length ? cards(products) : <p className="rounded-2xl bg-white p-8 text-center text-sm text-neutral-500">{t("favoritesEmpty")}</p>}{footer}</section>;
}
