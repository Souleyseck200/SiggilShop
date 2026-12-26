import type { State } from "../domain";
import type { PublicCatalog } from "../catalog";
import { go } from "../lib/navigation";

export type Ctx = {
  db: State;
  save: (state: State) => boolean;
  notify: (message: string) => void;
  go: typeof go;
  replaceCatalog: (catalog: PublicCatalog) => void;
};
