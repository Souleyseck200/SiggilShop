import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@phosphor-icons/react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { useLocale } from "../../i18n";

export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <Dialog.Root open onOpenChange={(value) => !value && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/35 z-40" />
        <Dialog.Content aria-describedby={undefined} asChild>
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            className="fixed bottom-0 inset-x-0 mx-auto rounded-t-[28px] sm:rounded-3xl sm:bottom-[10%] safe bg-white px-5 pb-6 max-h-[85dvh] sm:max-h-[80dvh] overflow-auto max-w-xl z-50 shadow-xl"
          >
            <div className="sticky top-0 bg-white z-10 flex items-center justify-between py-3">
              <Dialog.Title className="text-xl">{title}</Dialog.Title>
              <Dialog.Close
                className="circle bg-mist"
                aria-label={locale === "fr" ? "Fermer" : "Cerrar"}
              >
                <X size={20} />
              </Dialog.Close>
            </div>
            {children}
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
