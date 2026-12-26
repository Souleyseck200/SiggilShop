import type { ReactNode } from "react";
import { ArrowLeft } from "@phosphor-icons/react";
import { go } from "../lib/navigation";
import { useLocale } from "../i18n";

export function LegalLayout({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  const { locale } = useLocale();
  return (
    <article className="mx-auto min-h-[65dvh] max-w-4xl px-5 pb-12 pt-5 md:px-8 md:pt-10">
      <button type="button" onClick={() => go("")} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-neutral-200 px-4 text-sm text-neutral-700 hover:bg-mist">
        <ArrowLeft size={17} /> {locale === "fr" ? "Retour à la boutique" : "Volver a la tienda"}
      </button>
      <header className="mt-8 border-b border-neutral-200 pb-7 md:mt-12">
        <p className="text-xs uppercase tracking-[.2em] text-neutral-500">{eyebrow}</p>
        <h1 className="mt-3 text-3xl md:text-5xl">{title}</h1>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-neutral-600 md:text-base">{intro}</p>
      </header>
      <div className="legal-copy mt-7 space-y-8">{children}</div>
    </article>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl md:text-2xl">{title}</h2>
      <div className="space-y-3 text-sm leading-7 text-neutral-700 md:text-base">{children}</div>
    </section>
  );
}

export function LegalNotice({ children }: { children: ReactNode }) {
  return <aside className="rounded-2xl bg-mist p-4 text-sm leading-6 text-neutral-700 md:p-5">{children}</aside>;
}
