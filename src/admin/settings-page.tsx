import { useEffect, useState, type FormEvent } from "react";
import { CreditCard, GlobeHemisphereWest, Package, ShieldCheck, Truck } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { Button, Field, price } from "../components/ui";
import { restRequest } from "../lib/supabase";
import { useLocale } from "../i18n";

type StoreRow = { store_name: string; support_phone: string; checkout_enabled: boolean; payment_provider: string; locale_default: string };

export function SettingsPage(ctx: Ctx) {
  const { db, save, notify } = ctx;
  const { locale, t } = useLocale();
  const fr = locale === "fr";
  const [storeName, setStoreName] = useState("SIGGIL");
  const [supportPhone, setSupportPhone] = useState("");
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void restRequest<StoreRow[]>("siggil_store_settings?select=store_name,support_phone,checkout_enabled,payment_provider,locale_default&singleton=eq.true&limit=1")
      .then((rows) => {
        if (!active || !rows[0]) return;
        setStoreName(rows[0].store_name || "SIGGIL");
        setSupportPhone(rows[0].support_phone || "");
        setCheckoutEnabled(rows[0].checkout_enabled);
      })
      .catch(() => notify(fr ? "Les réglages n'ont pas pu être chargés." : "No se pudieron cargar los ajustes."))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fr]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const fee = Math.round(Number(form.get("fee")) * 100);
    const limit = Math.round(Number(form.get("limit")) * 100);
    if (!Number.isFinite(fee) || fee < 0 || !Number.isFinite(limit) || limit < 0)
      return notify(fr ? "Vérifie les montants de livraison." : "Revisa los importes de envío.");
    setSaving(true);
    try {
      const result = save({ ...db, fee, limit });
      if (!result) throw new Error(fr ? "Les réglages n'ont pas été enregistrés." : "No se guardaron los ajustes.");
      await restRequest("siggil_store_settings?singleton=eq.true", {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ store_name: String(form.get("store_name") || "SIGGIL").trim(), support_phone: String(form.get("support_phone") || "").trim(), updated_at: new Date().toISOString() }),
      });
      notify(fr ? "Les réglages de la boutique sont enregistrés." : "Los ajustes de la tienda están guardados.");
    } catch (error) {
      notify(error instanceof Error ? error.message : (fr ? "Échec de l'enregistrement." : "No se pudo guardar."));
    } finally {
      setSaving(false);
    }
  }

  return <div className="space-y-5">
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(300px,.8fr)]">
      <section className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6">
        <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-neutral-500">{fr ? "Informations boutique" : "Datos de tienda"}</p><h2 className="mt-1 text-lg">{fr ? "Identité et livraison" : "Identidad y envíos"}</h2></div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field title={fr ? "Nom affiché" : "Nombre visible"} name="store_name" value={storeName} onChange={(event) => setStoreName(event.target.value)} required maxLength={80} />
          <Field title={fr ? "Téléphone de contact" : "Teléfono de contacto"} name="support_phone" type="tel" value={supportPhone} onChange={(event) => setSupportPhone(event.target.value)} placeholder="+34 …" maxLength={40} />
          <Field title={fr ? "Forfait de livraison (€)" : "Tarifa de envío (€)"} type="number" min={0} step=".01" defaultValue={db.fee / 100} name="fee" required />
          <Field title={fr ? "Livraison offerte à partir de (€)" : "Envío gratis desde (€)"} type="number" min={0} step=".01" defaultValue={db.limit / 100} name="limit" required />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-neutral-100 pt-4">
          <Button disabled={saving || loading}>{saving ? (fr ? "Enregistrement…" : "Guardando…") : t("save")}</Button>
          <p className="text-xs text-neutral-500">{fr ? "Le tarif et le seuil sont utilisés dans le panier public." : "La tarifa y el umbral se utilizan en la cesta pública."}</p>
        </div>
      </section>
      <aside className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6">
        <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-mist"><Truck size={20} /></span><div><p className="text-xs text-neutral-500">{fr ? "Règle actuellement publiée" : "Regla publicada actualmente"}</p><h2 className="text-base">{db.limit > 0 ? (fr ? `Livraison offerte dès ${price(db.limit)}` : `Envío gratis desde ${price(db.limit)}`) : (fr ? "Seuil non défini" : "Umbral sin configurar")}</h2></div></div>
        <div className="grid grid-cols-2 gap-2"><div className="rounded-xl bg-mist p-3"><small className="text-neutral-500">{fr ? "Tarif" : "Tarifa"}</small><b className="mt-1 block">{price(db.fee)}</b></div><div className="rounded-xl bg-mist p-3"><small className="text-neutral-500">{fr ? "Offert dès" : "Gratis desde"}</small><b className="mt-1 block">{db.limit > 0 ? price(db.limit) : "—"}</b></div></div>
        <p className="text-xs leading-5 text-neutral-500">{fr ? "Le tarif s'applique sous le seuil. La livraison est à 0 € à partir du seuil défini." : "La tarifa se aplica por debajo del umbral. El envío cuesta 0 € al superar el importe configurado."}</p>
      </aside>

      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mist"><CreditCard size={20} /></span><div className="min-w-0"><h2 className="text-base">{fr ? "Paiement en ligne" : "Pago en línea"}</h2><p className="mt-1 text-sm text-neutral-600">{checkoutEnabled ? (fr ? "Le paiement en ligne est activé." : "El pago en línea está activado.") : (fr ? "Le paiement reste désactivé tant que Stripe, les liens hébergés et le retour serveur ne sont pas configurés." : "El pago permanece desactivado hasta configurar Stripe, los enlaces alojados y la confirmación del servidor.")}</p></div></div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-neutral-200 p-3 text-xs"><ShieldCheck size={17} className="shrink-0" /><span>{fr ? "Aucun paiement ni remboursement fictif ne déclenche un transfert d'argent." : "Ningún pago ni reembolso de muestra inicia una transferencia de dinero."}</span><span className="ml-auto rounded-full bg-mist px-2 py-1 font-medium">{checkoutEnabled ? (fr ? "Actif" : "Activo") : (fr ? "Désactivé" : "Desactivado")}</span></div>
      </section>
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6">
        <div className="flex items-start gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-mist"><GlobeHemisphereWest size={20} /></span><div><h2 className="text-base">{fr ? "Langues et zone" : "Idiomas y zona"}</h2><p className="mt-1 text-sm text-neutral-600">{fr ? "La boutique publie les contenus français et espagnols, avec l'Espagne comme zone d'expédition initiale." : "La tienda publica contenido en francés y español, con España como zona de envío inicial."}</p></div></div>
        <div className="mt-4 flex flex-wrap gap-2"><span className="rounded-full bg-mist px-3 py-1.5 text-xs">🇫🇷 Français</span><span className="rounded-full bg-mist px-3 py-1.5 text-xs">🇪🇸 Español</span><span className="rounded-full bg-mist px-3 py-1.5 text-xs"><Package size={13} className="mr-1 inline" />{fr ? "Expédition Espagne" : "Envío desde España"}</span></div>
      </section>
    </form>
  </div>;
}
