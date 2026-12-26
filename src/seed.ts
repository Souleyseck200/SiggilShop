import type { State, SKU } from "./domain";
import logo from "./assets/logo.webp";

export { logo };

export function sku(
  id: string,
  color = "Negro",
  hex = "#191919",
  size = "M",
  qty = 0,
): SKU {
  return {
    id,
    color,
    hex,
    size,
    qty,
    threshold: 2,
    made: false,
    days: 0,
    quota: 0,
  };
}

export const seed: State = {
  cats: [],
  products: [],
  heroSlides: [],
  fee: 0,
  limit: 0,
  bag: [],
  favs: [],
  orders: [],
  views: {},
  consent: null,
};
