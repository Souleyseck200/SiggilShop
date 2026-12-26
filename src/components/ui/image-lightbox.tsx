import { useEffect, useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CaretLeft, CaretRight, X } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useLocale } from "../../i18n";

export function ImageLightbox({
  open,
  images,
  index,
  title,
  onIndexChange,
  onOpenChange,
}: {
  open: boolean;
  images: string[];
  index: number;
  title: string;
  onIndexChange: (index: number) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { locale } = useLocale();
  const touchStart = useRef(0);
  const image = images[index] || images[0];

  useEffect(() => {
    if (!open || images.length < 2) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndexChange((index - 1 + images.length) % images.length);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onIndexChange((index + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [images.length, index, onIndexChange, open]);

  if (!image) return null;

  const move = (direction: number) =>
    onIndexChange((index + direction + images.length) % images.length);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange} modal>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/95" />
        <Dialog.Content aria-describedby={undefined} asChild>
          <motion.div
            initial={{ opacity: 0, scale: 0.97, rotateX: -1.5 }}
            animate={{ opacity: 1, scale: 1, rotateX: 0 }}
            exit={{ opacity: 0, scale: 0.98, rotateX: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformPerspective: 1200, transformOrigin: "50% 50%" }}
            className="fixed inset-0 z-[81] flex items-center justify-center p-3 text-white sm:p-6"
          >
            <Dialog.Title className="sr-only">
              {locale === "fr" ? `Agrandir ${title}` : `Ampliar ${title}`}
            </Dialog.Title>
            <Dialog.Close
              className="circle absolute right-3 top-3 z-10 bg-white text-ink sm:right-6 sm:top-6"
              aria-label={locale === "fr" ? "Fermer l’image" : "Cerrar imagen"}
            >
              <X size={21} />
            </Dialog.Close>
            <div
              className="relative flex h-full w-full items-center justify-center"
              onTouchStart={(event) => {
                touchStart.current = event.touches[0]?.clientX || 0;
              }}
              onTouchEnd={(event) => {
                const distance = (event.changedTouches[0]?.clientX || 0) - touchStart.current;
                if (Math.abs(distance) > 48 && images.length > 1) {
                  move(distance < 0 ? 1 : -1);
                }
              }}
            >
              {images.length > 1 && (
                <button
                  type="button"
                  aria-label={locale === "fr" ? "Photo précédente" : "Foto anterior"}
                  onClick={() => move(-1)}
                className="circle absolute left-1 z-10 bg-white/95 text-ink shadow-lg sm:left-2"
                >
                  <CaretLeft size={23} />
                </button>
              )}
              <motion.img
                key={image}
                src={image}
                alt={title}
                initial={{ opacity: 0, scale: 0.96, rotateY: -7 }}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                style={{ transformPerspective: 1000 }}
                className="max-h-[92vh] w-[94vw] max-w-[min(94vw,1100px)] object-contain"
              />
              {images.length > 1 && (
                <button
                  type="button"
                  aria-label={locale === "fr" ? "Photo suivante" : "Foto siguiente"}
                  onClick={() => move(1)}
                  className="circle absolute right-1 z-10 bg-white/95 text-ink shadow-lg sm:right-2"
                >
                  <CaretRight size={23} />
                </button>
              )}
              {images.length > 1 && (
                <span aria-live="polite" className="absolute bottom-2 left-1/2 -translate-x-1/2 text-sm">
                  {index + 1} / {images.length}
                </span>
              )}
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
