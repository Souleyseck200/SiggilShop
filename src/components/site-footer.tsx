import { ArrowUpRight, Package } from "@phosphor-icons/react";
import { logo } from "../seed";
import { useLocale } from "../i18n";
import { go } from "../lib/navigation";
import { publicSupportEmail } from "../lib/store-contact";

export function SiteFooter() {
  const { locale } = useLocale();
  const fr = locale === "fr";
  const links = [
    { label: fr ? "Livraison et conditions" : "Envíos y condiciones", route: "livraison" },
    { label: fr ? "Retours et remboursements" : "Devoluciones y reembolsos", route: "retours" },
    { label: fr ? "Confidentialité" : "Privacidad", route: "confidentialite" },
  ];

  return (
    <footer className="mt-12 bg-ink px-5 pb-[calc(8rem+env(safe-area-inset-bottom))] pt-9 text-white md:px-10 md:pb-8">
      <div className="mx-auto grid max-w-7xl gap-9 md:grid-cols-[1.3fr_1fr_1fr] md:gap-12">
        <div className="max-w-sm">
          <button type="button" aria-label="SIGGIL, accueil" onClick={() => go("")} className="flex items-center gap-3 text-left">
            <img src={logo} alt="" className="h-14 w-16 object-contain" />
            <span className="text-xl font-bold tracking-[.16em]">SIGGIL</span>
          </button>
          <p className="mt-4 text-sm leading-6 text-white/70">
            {fr
              ? "Le vestiaire SIGGIL, entre streetwear et culture."
              : "El vestuario SIGGIL, entre streetwear y cultura."}
          </p>
        </div>

        <nav aria-label={fr ? "Informations de la boutique" : "Información de la tienda"}>
          <h2 className="text-xs font-medium uppercase tracking-[.18em] text-white/55">
            {fr ? "Informations" : "Información"}
          </h2>
          <ul className="mt-4 space-y-3 text-sm">
            {links.map((link) => (
              <li key={link.route}>
                <button type="button" onClick={() => go(link.route)} className="text-left text-white/85 transition-colors hover:text-white">
                  {link.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-xs font-medium uppercase tracking-[.18em] text-white/55">
            {fr ? "Besoin d’aide ?" : "¿Necesitas ayuda?"}
          </h2>
          <div className="mt-4 space-y-3 text-sm">
            <button type="button" onClick={() => go("seguimiento")} className="inline-flex items-center gap-2 text-white/85 hover:text-white">
              <Package size={18} /> {fr ? "Suivre une commande" : "Seguir un pedido"}
            </button>
            {publicSupportEmail && (
              <a href={`mailto:${publicSupportEmail}`} className="flex w-fit items-center gap-2 text-white/85 hover:text-white">
                {fr ? "Écrire à SIGGIL" : "Escribir a SIGGIL"} <ArrowUpRight size={16} />
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-9 max-w-7xl border-t border-white/15 pt-5">
        <p className="text-xs leading-5 text-white/60">
          {fr
            ? "La boutique est encore en phase de test. Le paiement en ligne et l’acceptation de commandes ne sont pas activés."
            : "La tienda sigue en fase de pruebas. El pago en línea y la aceptación de pedidos no están activados."}
        </p>
        <p className="mt-3 text-[11px] text-white/45">© SIGGIL</p>
      </div>
    </footer>
  );
}
