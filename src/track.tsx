import { useState, useEffect, useRef } from "react";
import type { Ctx } from "./types/app";
import { copy, go, goAdmin } from "./lib/navigation";
import { steps, advance, resolve, type Order } from "./domain";
import { Button, price } from "./ui";
import { MapPin, Copy, CheckCircle } from "@phosphor-icons/react";
type Point = { lat: number; lon: number; at: number; accuracy: number };
type Parcel = {
  id: string;
  step: number;
  times: number[];
  client?: Point;
  driver?: Point;
};
const network =
  location.protocol !== "file:" &&
  document.querySelector("meta[name=sg-server]") !== null;
async function api(token: string, data: object) {
  const r = await fetch("./delivery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...data }),
  });
  if (!r.ok) throw Error("Seguimiento no disponible.");
  return (await r.json()) as Parcel;
}
export async function publish(o: Order) {
  if (network)
    await api(o.token, {
      action: "sync",
      key: o.key,
      id: o.id,
      step: o.step,
      times: o.times,
    });
}
export function Tracking({
  token,
  admin = false,
  withdraw,
  db,
  save,
  notify,
  go,
}: Ctx & { token: string; admin?: boolean; withdraw: () => void }) {
  const o = db.orders.find((v) => v.token === token);
  const [remote, update] = useState<Parcel>(),
    [active, share] = useState(false),
    [tick, time] = useState(Date.now()),
    [error, fail] = useState("");
  const side = admin ? "driver" : "client",
    other = admin ? "client" : "driver";
  const stage =
    (admin ? o?.step : Math.max(o?.step ?? -1, remote?.step ?? -1)) ?? -1;
  const peer = remote?.[other];
  const ref = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    let valid = true;
    if (network) {
      async function poll() {
        try {
          const d = await api(token, {
            action: "read",
            key: admin ? o?.key : undefined,
          });
          if (valid) {
            update(d);
            fail("");
          }
        } catch {
          if (valid) fail("Sin conexión con el seguimiento.");
        }
      }
      poll();
      const t = setInterval(poll, 4000);
      return () => {
        valid = false;
        clearInterval(t);
      };
    }
    if (typeof BroadcastChannel === "undefined") return;
    const chan = new BroadcastChannel("sg:" + token);
    ref.current = chan;
    chan.onmessage = (e) => {
      if (o) update({ ...o, ...e.data });
    };
    return () => chan.close();
  }, [token, admin, o?.step]);
  useEffect(() => {
    if (stage !== 3 || !active) return;
    if (!navigator.geolocation || !window.isSecureContext) {
      fail("La ubicación requiere un navegador seguro.");
      share(false);
      return;
    }
    let live = true;
    function emit(point: Point | null) {
      if (network)
        api(token, {
          action: "point",
          key: admin ? o?.key : undefined,
          point,
        }).catch(() => fail("No se pudo actualizar la ubicación."));
      else ref.current?.postMessage({ [side]: point });
    }
    const watch = navigator.geolocation.watchPosition(
      (p) => {
        if (live)
          emit({
            lat: +p.coords.latitude.toFixed(4),
            lon: +p.coords.longitude.toFixed(4),
            accuracy: Math.round(p.coords.accuracy),
            at: Date.now(),
          });
      },
      () => {
        share(false);
        fail("Ubicación no disponible. Continúa con tu dirección.");
      },
      { maximumAge: 8000, timeout: 18000 },
    );
    const stop = () => share(false);
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    const t = setTimeout(stop, 900000);
    return () => {
      live = false;
      navigator.geolocation.clearWatch(watch);
      clearTimeout(t);
      document.removeEventListener("visibilitychange", hide);
      emit(null);
    };
  }, [active, stage, token]);
  useEffect(() => {
    const t = setInterval(() => time(Date.now()), 4000);
    return () => clearInterval(t);
  }, []);
  if (!o && !remote)
    return (
      <div className="p-8 text-center">
        {network && !error
          ? "Cargando…"
          : "Enlace no disponible en este dispositivo."}
        <Button className="ml-4" onClick={() => go("")}>
          Inicio
        </Button>
      </div>
    );
  const p = o && o.step >= stage ? o : remote!;
  async function next() {
    if (!o) return;
    try {
      const updated = advance(db, o.id, o.step);
      const entry = updated.orders.find((v) => v.token === token)!;
      await publish(entry);
      if (save(updated)) notify(steps[entry.step]);
    } catch {
      notify("No se pudo actualizar el estado.");
    }
  }
  return (
    <section className="max-w-lg mx-auto space-y-5 py-4 px-3 pb-14">
      {!admin && <h1 className="text-2xl">{p.id}</h1>}
      <small>
        Entrega de prueba ·{" "}
        {network ? "Sesión temporal de seguimiento" : "Solo en este navegador"}
      </small>
      <div className="p-5 bg-mist rounded-2xl" aria-live="polite">
        <h2 className="text-xl mb-4">{steps[stage]}</h2>
        {steps.map((s, i) => (
          <div
            key={s}
            className={
              "flex items-center gap-3 py-2 " +
              (i > stage ? "text-neutral-500" : "font-medium")
            }
          >
            <CheckCircle
              size={23}
              className={i <= stage ? "text-ok" : ""}
              weight={i <= stage ? "fill" : "regular"}
            />
            {s}
            <small className="ml-auto">
              {p.times[i] && new Date(p.times[i]).toLocaleTimeString("es-ES")}
            </small>
          </div>
        ))}
      </div>
      {stage === 4 && (
        <p role="alert" className="text-ok font-bold">
          Tu repartidor ha llegado al punto de entrega.
        </p>
      )}
      {stage === 3 && (
        <div className="space-y-3">
          <p>
            Compartir ubicación es opcional. Solo se mostrará el último punto a{" "}
            {admin ? "tu cliente" : "tu repartidor"} durante el trayecto, hasta
            15 minutos y con esta pantalla activa.
          </p>
          <Button
            variant={active ? "danger" : "outline"}
            onClick={() => share(!active)}
          >
            <MapPin size={20} />
            {active ? "Dejar de compartir" : "Compartir mi ubicación"}
          </Button>
          {peer && tick - peer.at < 60000 ? (
            <div>
              Ubicación de {admin ? "cliente" : "repartidor"} · ±{peer.accuracy}{" "}
              m · {new Date(peer.at).toLocaleTimeString()}
              <p>
                {peer.lat}, {peer.lon}
              </p>
              <button
                className="underline"
                onClick={() => copy(peer.lat + ", " + peer.lon)}
              >
                Copiar coordenadas
              </button>
            </div>
          ) : (
            <p>Sin posición reciente.</p>
          )}
        </div>
      )}
      {error && <p className="text-danger">{error}</p>}
      {o && (
        <>
          {o.lines.map((l) => (
            <div key={l.sku} className="flex gap-3 items-center">
              <img src={l.image} className="size-12 object-contain" alt="" />
              <div className="flex-1">
                {l.title} × {l.n}
                <p>
                  {l.detail} {l.days > 0 ? " · Taller " + l.days + " días" : ""}
                </p>
              </div>
              {price(l.unit * l.n)}
            </div>
          ))}
          <p>Total simulado con envío · {price(o.total)}</p>
          {o.withdraw && (
            <p className="text-danger">
              Desistimiento registrado · {new Date(o.withdraw).toLocaleString()}
            </p>
          )}
          {admin &&
            stage < 5 &&
            !o.withdraw &&
            (stage === 1 && !o.madeReady ? (
              <Button
                onClick={() => {
                  const b = structuredClone(db);
                  b.orders.find((x) => x.id === o.id)!.madeReady = true;
                  for (const l of o.lines)
                    if (l.days) {
                      const v = resolve(b, l.sku).s;
                      if (v) v.quota += l.n;
                    }
                  save(b);
                }}
              >
                Confirmar producción y asignar
              </Button>
            ) : (
              <Button onClick={next}>
                {
                  [
                    "Validar y preparar",
                    "Confirmar embalaje",
                    "Iniciar reparto",
                    "Avisar de llegada",
                    "Confirmar entrega",
                  ][stage]
                }
              </Button>
            ))}
          <Button
            className="w-full"
            variant="outline"
            onClick={async () => {
              try {
                await publish(o);
                if (
                  await copy(
                    location.href.split("#")[0] + "#/seguimiento/" + token,
                  )
                )
                  notify("Enlace de prueba copiado");
              } catch {
                notify("No se pudo generar el enlace");
              }
            }}
          >
            <Copy /> Copiar enlace de seguimiento
          </Button>
        </>
      )}
      {!admin && (
        <>
          <Button onClick={() => window.print()} variant="outline">
            Imprimir estado
          </Button>
          <button className="underline block" onClick={withdraw}>
            Desistir del contrato aquí
          </button>
          {o && (
            <button
              className="underline block"
              onClick={() => goAdmin("pedidos")}
            >
              Ver panel de prueba
            </button>
          )}
        </>
      )}
    </section>
  );
}
