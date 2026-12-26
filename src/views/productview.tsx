import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { CaretLeft, CaretRight, CaretDown, ShareNetwork, ShoppingBag, ArrowsOut } from "@phosphor-icons/react";
import { Button, Sheet, IconBtn, price } from "../components/ui";
import { ImageLightbox } from "../components/ui/image-lightbox";
import { availability, type Product, type SKU } from "../domain";
import type { Ctx } from "../types/app";
import { go, copy } from "../lib/navigation";
import { recordProductView } from "../lib/analytics";
import { useLocale } from "../i18n";
export function ProductView({
  p,
  db,
  notify,
  open,
  heart,
  add,
  save,
  card,
  show,
}: Pick<Ctx, "db" | "notify" | "save"> & {
  p: Product;
  open: (p: Product) => void;
  heart: (p: Product) => ReactNode;
  card: (p: Product) => ReactNode;
  show: (s: string) => void;
  add: (p: Product, s: SKU, now: boolean, el: HTMLElement) => void;
}) {
  const { locale, t } = useLocale();
  const [color, paint] = useState(p.variants[0].color),
    [size, select] = useState(""),
    [i, choose] = useState(0),
    [tab, change] = useState(0),
    [sheet, on] = useState(""),
    [zoom, enlarge] = useState(false);
  const vs = p.variants.filter((s) => s.color === color),
    v = vs.find((s) => s.size === size);
  const photos = vs[0]?.image
    ? [vs[0].image]
    : p.photos.filter(
        (img, j) =>
          j === 0 ||
          !p.variants.some((s) => s.color !== color && s.image === img),
      );
  const publicInfoLabels: Record<string, string> = {
    "Composici\u00f3n": locale === "fr" ? "Composition" : "Composici\u00f3n",
    "Gramaje (g/m\u00b2)": locale === "fr" ? "Grammage (g/m\u00b2)" : "Gramaje (g/m\u00b2)",
    Corte: locale === "fr" ? "Coupe" : "Corte",
    Cuidados: locale === "fr" ? "Entretien" : "Cuidados",
    "Tejido y acabado": locale === "fr" ? "Tissu et finition" : "Tejido y acabado",
    Origen: locale === "fr" ? "Origine" : "Origen",
    "Colecci\u00f3n": locale === "fr" ? "Collection" : "Colecci\u00f3n",
    Temporada: locale === "fr" ? "Saison" : "Temporada",
    "T\u00e9cnica de impresi\u00f3n": locale === "fr" ? "Technique d'impression" : "T\u00e9cnica de impresi\u00f3n",
  };
  const safePublicValue = (value: string | undefined) => {
    const text = value?.trim() || "";
    return text && !/(?:\bTEST\b|fictif|ficticia|d(?:\u00e9|e)monstration|demostraci(?:\u00f3|o)n|example\.invalid|donn(?:\u00e9|e)es de test)/i.test(text) ? text : "";
  };
  const publicInfo = Object.fromEntries(
    Object.entries(p.info).filter(
      ([key, value]) => key in publicInfoLabels && !!safePublicValue(value),
    ),
  );
  const publicDetails = Object.entries(publicInfo).map(([key, value]) => [
    publicInfoLabels[key],
    value,
  ] as const);
  const move = (d: number) => choose((i + d + photos.length) % photos.length);
  const state = v && availability(v),
    start = useRef(0);
  const availabilityText = state
    ? state.mode === "closed"
      ? (locale === "fr" ? "Indisponible" : "Agotado")
      : state.mode === "atelier"
        ? (locale === "fr" ? `Sur commande · ${state.days} j` : `Bajo pedido · ${state.days} d`)
        : (locale === "fr" ? "En stock" : "En stock")
    : null;
  useEffect(() => {
    if (!db.consent) return;
    const t = setTimeout(() => {
      if (document.hidden) return;
      void recordProductView(p.id);
    }, 3000);
    return () => clearTimeout(t);
  }, [p.id, db.consent]);
  const pick = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span>{color}</span>
        <div className="flex">
          {Array.from(new Set(p.variants.map((s) => s.color))).map((t) => (
            <button
              key={t}
              title={t}
              aria-label={t}
              onClick={() => {
                paint(t);
                choose(0);
                select("");
              }}
              className="circle"
            >
              <span
                className={
                  "size-6 border border-black/10 rounded-full " +
                  (color === t ? "ring-1 ring-offset-2" : "")
                }
                style={{
                  background: p.variants.find((s) => s.color === t)!.hex,
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between">
        <b>{t("size")}</b>
        <button className="underline text-xs" onClick={() => on("guia")}>
          {locale === "fr" ? "Guide des tailles" : "Guía de tallas"}
        </button>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {vs.map((s) => (
          <button
            className={
              "min-w-11 h-11 px-3 rounded-full " +
              (size === s.size ? "bg-ink text-white" : "bg-mist") +
              (!availability(s).max ? " line-through text-neutral-500" : "")
            }
            key={s.id}
            onClick={() => select(s.size)}
          >
            {s.size}
          </button>
        ))}
      </div>
      <p
        aria-live="polite"
        className={"text-sm " + (state?.mode === "closed" ? "text-danger" : "")}
      >
        {availabilityText || (locale === "fr" ? "Choisis une taille pour vérifier la disponibilité." : "Selecciona una talla para ver la disponibilidad.")}
      </p>
    </div>
  );
  const act = (now = false) => (
    <Button
      disabled={!!state && !state.max}
      className="flex-1"
      onClick={(e) => {
        if (!v) {
          on(now ? "comprar" : "talla");
          return;
        }
        add(p, v, now, e.currentTarget);
        on("");
      }}
    >
      {!state?.max && v
        ? (locale === "fr" ? "Indisponible" : "Agotado")
        : now
          ? (locale === "fr" ? "Acheter maintenant" : "Comprar ahora")
          : state?.mode === "atelier"
            ? (locale === "fr" ? "Commander" : "Pedir al taller")
            : (locale === "fr" ? "Ajouter au panier" : "Añadir a la bolsa")}
    </Button>
  );
  return (
    <>
      <div className="grid md:grid-cols-[57%_43%] max-w-[1450px] mx-auto">
        <div
          className="relative overflow-hidden h-[58svh] min-h-[360px] md:h-[88vh] bg-[#fafafa] flex items-center justify-center touch-pan-y"
          onTouchStart={(e) => (start.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const d = e.changedTouches[0].clientX - start.current;
            if (Math.abs(d) > 42) move(d < 0 ? 1 : -1);
          }}
        >
          {photos.length > 1 &&
            [-1, 1].map((d) => (
              <img
                key={d}
                alt=""
                src={photos[(i + d + photos.length) % photos.length]}
                className={
                  "absolute h-[70%] w-3/5 object-contain opacity-20 mix-blend-multiply " +
                  (d === 1 ? "-right-[39%]" : "-left-[39%]")
                }
              />
            ))}
          <button
            type="button"
            aria-label={locale === "fr" ? "Agrandir l’image du produit" : "Ampliar la imagen del producto"}
            aria-haspopup="dialog"
            onClick={() => enlarge(true)}
            className="h-[85%] max-w-[84%] cursor-zoom-in"
          >
            <motion.img
              key={photos[i]}
              initial={{ scale: 0.96, opacity: 0.55 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              alt={p.name + " " + color}
              src={photos[i]}
              className="h-full w-full object-contain mix-blend-multiply"
            />
          </button>
          <div className="absolute inset-x-3 flex justify-between top-3">
            <IconBtn
              title={t("backStore")}
              onClick={() =>
                document.referrer || history.length > 1
                  ? history.back()
                  : go("")
              }
            >
              <CaretLeft size={21} />
            </IconBtn>
            <div className="flex gap-1">
              <IconBtn
                title={locale === "fr" ? "Partager" : "Compartir"}
                onClick={async () => {
                  if (navigator.share && location.protocol !== "file:") {
                    try {
                      await navigator.share({
                        title: p.name,
                        url: location.href,
                      });
                    } catch {}
                  } else if (await copy(location.href))
                    notify(locale === "fr" ? "Lien copié" : "Enlace copiado");
                }}
              >
                <ShareNetwork size={21} />
              </IconBtn>
              {heart(p)}
              <IconBtn title={t("bag")} onClick={() => go("bolsa")}>
                <ShoppingBag size={22} />
              </IconBtn>
            </div>
          </div>
          {photos.length > 1 && (
            <>
              <div className="absolute inset-x-3 flex justify-between pointer-events-none">
                {[-1, 1].map((d) => (
                  <IconBtn
                    key={d}
                    title={d === 1 ? (locale === "fr" ? "Suivant" : "Siguiente") : (locale === "fr" ? "Précédent" : "Anterior")}
                    className="pointer-events-auto shadow-md"
                    onClick={() => move(d)}
                  >
                    {d === 1 ? <CaretRight /> : <CaretLeft />}
                  </IconBtn>
                ))}
              </div>
              <div className="absolute bottom-0 flex">
                {photos.map((f, j) => (
                  <button
                    key={j}
                    aria-label={(locale === "fr" ? "Photo " : "Foto ") + (j + 1)}
                    onClick={() => choose(j)}
                    className="py-5 px-1"
                  >
                    <div
                      className={
                        "w-7 h-1 rounded-full " +
                        (i === j ? "bg-ink" : "bg-neutral-300")
                      }
                    />
                  </button>
                ))}
              </div>
            </>
          )}
          <IconBtn
            title={locale === "fr" ? "Agrandir" : "Ampliar"}
            className="absolute right-3 bottom-3"
            onClick={() => enlarge(true)}
          >
            <ArrowsOut size={18} />
          </IconBtn>
        </div>
        <ImageLightbox
          open={zoom}
          images={photos}
          index={i}
          title={p.name}
          onIndexChange={choose}
          onOpenChange={enlarge}
        />
        <div className="p-5 pb-32 md:p-10 md:pt-14 md:pb-10 space-y-5">
          <div>
            <small className="bg-mist rounded-full py-1 px-2">
              {p.category}
            </small>
            <div className="flex justify-between gap-2 text-xl md:text-3xl mt-3">
              <h1>{p.name}</h1>
              <span className="shrink-0">{price(p.cost)}</span>
            </div>
            <p className="text-neutral-600 text-sm mt-2">{p.description}</p>
            <small className="text-neutral-500">
              {locale === "fr" ? "Taxes incluses · Livraison selon les conditions de la boutique" : "IVA incluido · Entrega según las condiciones de la tienda"}
            </small>
          </div>
          {pick}
          <div className="fixed z-20 md:static bottom-0 inset-x-0 flex safe gap-2 px-4 md:px-0 pt-3 bg-white">
            <Button variant="secondary" onClick={() => on("talla")}>
              {size || (locale === "fr" ? "Choisir une taille" : "Elegir talla")}
              <CaretDown />
            </Button>
            {act()}
          </div>
          <Button
            className="w-full"
            variant="outline"
            onClick={(e) =>
              v ? add(p, v, true, e.currentTarget) : on("comprar")
            }
            disabled={!!v && !state?.max}
          >
            {locale === "fr" ? "Acheter maintenant" : "Comprar ahora"}
          </Button>
          {photos.length > 1 && (
            <div>
              <div className="relative mx-auto w-2/3 h-9 rounded-[50%] border-b border-x border-ink">
                <input
                  className="absolute bottom-[-9px] w-full accent-ink appearance-none h-4 bg-transparent"
                  aria-label={locale === "fr" ? "Angle du vêtement" : "Ángulo de la prenda"}
                  type="range"
                  value={i}
                  max={photos.length - 1}
                  onChange={(e) => choose(+e.target.value)}
                />
              </div>
              <div className="rail justify-center gap-3 mt-6">
                {photos.map((f, j) => (
                  <button
                    key={j}
                    onClick={() => choose(j)}
                    className={
                      "p-1 size-16 rounded-xl " +
                      (j === i ? "ring-1 ring-inset" : "bg-mist")
                    }
                  >
                    <img
                      src={f}
                      alt={(locale === "fr" ? "Vue " : "Vista ") + (j + 1)}
                      className="size-full object-contain mix-blend-multiply"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-between border-b border-neutral-200">
            {(locale === "fr" ? ["Détails", "Coupe", "Entretien"] : ["Detalles", "Corte", "Cuidados"]).map((t, j) => (
              <button
                key={t}
                onClick={() => change(j)}
                className={
                  "py-3 " + (j === tab ? "border-b-2 font-medium" : "")
                }
              >
                {t}
              </button>
            ))}
          </div>
          <div className="text-sm text-neutral-600">
            {tab === 0 ? (
              publicDetails.length ? (
                publicDetails.map(([key, value]) => (
                  <p key={key}>{key}{" \u00b7 "}{value}</p>
                ))
              ) : (
                <p>{locale === "fr" ? "Les d\u00e9tails du v\u00eatement ne sont pas encore renseign\u00e9s." : "Los detalles de la prenda a\u00fan no se han indicado."}</p>
              )
            ) : (
              publicInfo[tab === 1 ? "Corte" : "Cuidados"] ||
              (locale === "fr" ? "Ces informations ne sont pas encore renseign\u00e9es." : "Esta informaci\u00f3n a\u00fan no se ha indicado.")
            )}
          </div>
          <button className="underline" onClick={() => show("legal")}>
            {t("shippingConditions")}
          </button>
        </div>
      </div>
      <section className="max-w-6xl mx-auto pt-6 mb-28">
        <h2 className="px-4 text-xl mb-4">{locale === "fr" ? "Tu pourrais aussi aimer" : "También te puede gustar"}</h2>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {db.products
            .filter((v) => v.active && v.id !== p.id)
            .slice(0, 4)
            .map(card)}
        </div>
      </section>
      {sheet && (
        <Sheet
          title={sheet === "guia" ? (locale === "fr" ? "Guide des tailles" : "Guía de tallas") : (locale === "fr" ? "Choisir une taille" : "Elige tu talla")}
          close={() => on("")}
        >
          {sheet === "guia" ? (
            <div className="pb-4">
              <p>{safePublicValue(p.info.Medidas) || (locale === "fr" ? "Les mesures exactes ne sont pas encore renseign\u00e9es pour ce mod\u00e8le." : "A\u00fan no se han indicado las medidas exactas de este modelo.")}</p>
              <Button className="mt-5 w-full" onClick={() => on("talla")}>
                {locale === "fr" ? "Choisir une taille" : "Elegir talla"}
              </Button>
            </div>
          ) : (
            <>
              {pick}
              <div className="flex mt-6 mb-3">{act(sheet === "comprar")}</div>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
