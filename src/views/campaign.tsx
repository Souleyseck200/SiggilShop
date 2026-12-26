import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowCircleRight } from "@phosphor-icons/react";
import { Button } from "../components/ui";
import type { Product, HeroSlide } from "../domain";
import { useLocale } from "../i18n";
export function Campaign({
  slides,
  list,
  open,
  shop,
}: {
  slides: HeroSlide[];
  list: Product[];
  open: (p: Product) => void;
  shop: () => void;
}) {
  const { locale } = useLocale();
  const [i, set] = useState(0),
    start = useRef(0);
  const slide = slides[i];
  useEffect(() => {
    if (slides.length < 2) return;
    const timer = window.setInterval(() => set((current) => (current + 1) % slides.length), 8000);
    return () => window.clearInterval(timer);
  }, [slides.length]);
  if (!slide)
    return (
      <section className="relative flex h-[100svh] min-h-[100svh] items-end overflow-hidden bg-neutral-800 px-5 pb-28 text-white md:min-h-[640px] md:px-[6%] md:pb-16">
        <div>
          <p className="text-xs uppercase tracking-[.24em] text-white/70">SIGGIL / Collection</p>
          <h1 className="mt-3 text-[clamp(44px,8vw,105px)] leading-[.94] font-medium tracking-[-.055em]">SIGGIL</h1>
          <p className="mt-3">{locale === "fr" ? "Collection en préparation" : "Colección en preparación"}</p>
          <Button className="mt-5 bg-white text-ink hover:bg-neutral-200 px-4 min-h-10" onClick={shop}>
            {locale === "fr" ? "Voir la collection" : "Ver colección"} <ArrowCircleRight size={21} weight="fill" />
          </Button>
        </div>
      </section>
    );
  const product = list.find((item) => item.id === slide.productId);
  return (
    <section
      className="relative isolate w-full overflow-hidden bg-neutral-800 text-white h-[100svh] min-h-[100svh] md:min-h-[640px]"
      onTouchStart={(e) => (start.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        let d = e.changedTouches[0].clientX - start.current;
        if (Math.abs(d) > 40) set((i + (d < 0 ? 1 : slides.length - 1)) % slides.length);
      }}
    >
      <motion.img
        key={slide.id}
        src={slide.image}
        alt=""
        initial={{ opacity: 0.72, scale: 1.04 }}
        animate={{ opacity: 1, scale: 1.1 }}
        transition={{ duration: 7.8, ease: [0.22, 1, 0.36, 1] }}
        style={{ transformOrigin: "80% 35%" }}
        className={
          "absolute inset-0 block h-full w-full max-w-none object-cover object-[100%_32%] " +
          (i ? "brightness-65" : "")
        }
      />
      <div className="absolute bottom-28 md:bottom-16 left-5 md:left-[6%]">
        <h1 className="whitespace-pre-line text-[clamp(44px,8vw,105px)] leading-[.94] font-medium tracking-[-.055em]">
          {slide.title}
        </h1>
        <p className="mt-3 text-sm md:text-lg">{slide.subtitle}</p>
        <Button
          className="mt-5 bg-white text-ink hover:bg-neutral-200 px-4 min-h-10"
          onClick={() => (product ? open(product) : shop())}
        >
          {slide.cta || (locale === "fr" ? "Découvrir" : "Comprar")} <ArrowCircleRight size={21} weight="fill" />
        </Button>
      </div>
      <button
        onClick={shop}
        className="absolute right-5 md:right-[5%] bottom-28 md:bottom-16 flex items-center gap-2 text-xs text-left"
      >
        <span className="text-xl" aria-hidden="true">✳</span>
        SIGGIL
        <br />
        Collection
      </button>
      <div className="absolute inset-x-0 bottom-28 md:bottom-0 flex justify-center">
        {slides.map((item, a) => (
          <button
            key={item.id}
            className="px-0.5 py-4"
            aria-label={(locale === "fr" ? "Visuel " : "Campaña ") + (a + 1)}
            onClick={() => set(a)}
          >
            <div
              className={
                "h-1 w-8 rounded-full " + (a === i ? "bg-white" : "bg-white/40")
              }
            />
          </button>
        ))}
      </div>
    </section>
  );
}
