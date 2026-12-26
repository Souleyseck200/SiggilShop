import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, SignOut } from "@phosphor-icons/react";
import type { Ctx } from "../types/app";
import { Admin } from "../admin";
import { AdminLogin } from "./admin-login";
import { useLocale, LocaleSwitch } from "../i18n";
import { loadAdminCatalog } from "../catalog";
import { Button, Skeleton } from "../components/ui";
import {
  getSession,
  restRequest,
  signOut,
  supabaseConfigured,
} from "../lib/supabase";

type Membership = { role: string; is_active: boolean };
type Access = "checking" | "login" | "denied" | "allowed" | "unconfigured";

export function AdminRoutes(ctx: Ctx & { path: string }) {
  const [access, setAccess] = useState<Access>("checking");
  const [refresh, setRefresh] = useState(0);
  const [role, setRole] = useState("");
  const { t, locale } = useLocale();
  const { replaceCatalog } = ctx;

  useEffect(() => {
    let live = true;
    async function check() {
      if (!supabaseConfigured) {
        if (live) setAccess("unconfigured");
        return;
      }
      try {
        const session = await getSession();
        if (!session) {
          if (live) setAccess("login");
          return;
        }
        let rows = await restRequest<Membership[]>(
          `siggil_admin_memberships?select=role,is_active&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`,
        );
        if (!rows.length) {
          const bootstrapped = await restRequest<boolean>("rpc/siggil_bootstrap_owner", {
            method: "POST",
            body: "{}",
          });
          if (bootstrapped) {
            rows = await restRequest<Membership[]>(
              `siggil_admin_memberships?select=role,is_active&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`,
            );
          }
        }
        if (!rows[0]?.is_active) {
          if (live) setAccess("denied");
          return;
        }
        const catalog = await loadAdminCatalog(locale);
        if (live) {
          setRole(rows[0].role);
          replaceCatalog(catalog);
          setAccess("allowed");
        }
      } catch {
        if (live) setAccess("login");
      }
    }
    void check();
    return () => { live = false; };
  }, [refresh, locale, replaceCatalog]);

  if (access === "allowed") {
    return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }}>
        <Admin {...ctx} role={role} onSignOut={async () => { await signOut(); setAccess("login"); }} />
      </motion.div>
    );
  }
  if (access === "login")
    return <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }}><AdminLogin onAuthenticated={() => setRefresh((value) => value + 1)} /></motion.div>;

  const title = access === "unconfigured"
    ? t("adminNotConfigured")
    : access === "denied"
      ? t("adminDenied")
      : t("loading");
  return (
    <motion.main initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }} className="min-h-[100dvh] bg-mist px-5 py-6">
      <header className="mx-auto flex max-w-4xl items-center justify-between">
        <a href="#/" className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-3 text-sm">
          <ArrowLeft size={18} /> {t("backStore")}
        </a>
        <LocaleSwitch />
      </header>
      <section className="mx-auto mt-[12vh] max-w-lg rounded-[28px] bg-white p-7 shadow-sm">
        {access === "checking" ? (
          <div role="status" aria-label={t("checkingAccess")} className="space-y-4">
            <span className="sr-only">{t("checkingAccess")}</span>
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="mt-7 h-12 w-full rounded-full" />
          </div>
        ) : (
          <>
            <p className="text-xs uppercase tracking-[.2em] text-neutral-500">SIGGIL / Gestion</p>
            <h1 className="mt-2 text-2xl">{title}</h1>
            {access === "denied" && <p className="mt-3 text-sm text-neutral-600">{t("roleDeniedInfo")}</p>}
            {access === "unconfigured" && <p className="mt-3 text-sm text-neutral-600">{t("envMissing")}</p>}
            {access === "denied" && (
              <Button variant="outline" className="mt-5" onClick={async () => { await signOut(); setAccess("login"); }}>
                {t("signOut")}
              </Button>
            )}
          </>
        )}
      </section>
    </motion.main>
  );
}
