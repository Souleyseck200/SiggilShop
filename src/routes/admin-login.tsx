import { useState, type FormEvent } from "react";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { Button, Field } from "../components/ui";
import { LocaleSwitch, useLocale } from "../i18n";
import { ownerAuthEmail } from "../lib/store-contact";
import {
  getSession,
  restRequest,
  signIn,
  signUp,
  takeAuthCallbackError,
} from "../lib/supabase";
import logo from "../assets/logo.webp";

export function AdminLogin({ onAuthenticated }: { onAuthenticated: () => void }) {
  const { t } = useLocale();
  const [email, setEmail] = useState(ownerAuthEmail);
  const [password, setPassword] = useState("");
  const [passwordAgain, setPasswordAgain] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(takeAuthCallbackError);
  const [notice, setNotice] = useState("");

  async function completeAuthentication() {
    const session = await getSession();
    if (!session) throw new Error(t("sessionExpired"));
    const memberships = await restRequest<Array<{ is_active: boolean }>>(
      `siggil_admin_memberships?select=is_active&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`,
    );
    if (memberships[0]?.is_active) return onAuthenticated();
    if (memberships.length) throw new Error(t("roleDisabled"));
    await restRequest<boolean>("rpc/siggil_bootstrap_owner", {
      method: "POST",
      body: "{}",
    });
    onAuthenticated();
  }

  async function begin(event: FormEvent) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    const normalizedEmail = email.trim();
    try {
      if (creating) {
        if (normalizedEmail.toLowerCase() !== ownerAuthEmail)
          throw new Error(t("ownerOnlyEmail"));
        if (password !== passwordAgain || password.length < 12)
          throw new Error(t("weakPassword"));
        const created = await signUp(normalizedEmail, password);
        if (!created.verifiedImmediately) {
          setNotice(t("ownerSignupNotice"));
          setCreating(false);
          return;
        }
      }
      await signIn(normalizedEmail, password);
      await completeAuthentication();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : t("loginFailed");
      setError(/email_address_invalid|email address .* is invalid/i.test(message) ? t("ownerEmailInvalid") : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[100dvh] bg-mist px-4 py-6 md:px-8">
      <header className="mx-auto flex max-w-6xl items-center justify-between">
        <a href="#/" className="inline-flex items-center gap-3" aria-label={t("backStore")}>
          <ArrowLeft size={20} />
          <img src={logo} className="h-10 w-14 object-contain brightness-0" alt="SIGGIL" />
        </a>
        <LocaleSwitch />
      </header>
      <div className="mx-auto grid min-h-[calc(100dvh-100px)] max-w-6xl items-center gap-8 py-8 lg:grid-cols-[1.15fr_.85fr]">
        <motion.section
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          className="hidden overflow-hidden rounded-[32px] bg-white p-8 md:block lg:min-h-[520px]"
        >
          <p className="text-xs uppercase tracking-[.24em] text-neutral-500">SIGGIL / Gestion</p>
          <h1 className="mt-5 max-w-xl text-5xl leading-[.98]">{t("loginBrandHeadline")}</h1>
          <p className="mt-4 max-w-md text-neutral-600">{t("loginBrandDescription")}</p>
          <motion.img
            src={logo}
            alt=""
            className="mt-10 w-44 opacity-10"
            animate={{ rotate: [-7, 2, -7], x: [0, 12, 0] }}
            transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.section>
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="mx-auto w-full max-w-md rounded-[28px] bg-white p-6 shadow-[0_20px_70px_#0000000d] md:p-8"
        >
          <div className="mb-7 flex items-center gap-3">
            <span className="circle bg-mist"><ShieldCheck size={23} /></span>
            <div>
              <p className="text-xs uppercase tracking-[.18em] text-neutral-500">SIGGIL / Admin</p>
              <h2 className="text-2xl">{t("adminLogin")}</h2>
            </div>
          </div>
          <form className="space-y-4" onSubmit={begin}>
              <Field
                title={t("email")}
                type="email"
                value={email}
                autoComplete="username"
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <Field
                title={t("password")}
                type="password"
                value={password}
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              {creating && (
                <Field
                  title={t("confirmPassword")}
                  type="password"
                  value={passwordAgain}
                  autoComplete="new-password"
                  onChange={(event) => setPasswordAgain(event.target.value)}
                  minLength={12}
                  required
                />
              )}
              <Button className="w-full" disabled={busy}>
                {busy ? "…" : creating ? "Créer le compte propriétaire" : t("continue")}
              </Button>
              <button
                type="button"
                className="block w-full py-2 text-sm underline"
                onClick={() => { setCreating((value) => !value); setError(""); setNotice(""); }}
              >
                {creating ? "J’ai déjà un compte" : "Créer le premier compte propriétaire"}
              </button>
          </form>
          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-danger">{error}</p>}
          {notice && <p role="status" className="mt-4 rounded-xl bg-mist p-3 text-sm">{notice}</p>}
          <p className="mt-6 text-center text-xs text-neutral-500">{t("passwordOnlyAdmin")}</p>
        </motion.section>
      </div>
    </main>
  );
}
