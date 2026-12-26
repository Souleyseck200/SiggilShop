import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const render = () => readFileSync(
  new URL("./dist/index.html", import.meta.url),
  "utf8",
).replace("<head>", '<head><meta name="sg-server" content="local">');
type Point = { lat: number; lon: number; accuracy: number; at: number };
type RecordData = {
  id: string;
  step: number;
  times: number[];
  key: string;
  expires: number;
  driver?: Point;
  client?: Point;
};
const map = new Map<string, RecordData>();
const hash = (x: string) => createHash("sha256").update(x).digest("hex");
function clean() {
  for (const [id, p] of map) {
    if (p.expires < Date.now()) {
      map.delete(id);
      continue;
    }
    for (const key of ["driver", "client"] as const)
      if (p[key] && p[key]!.at < Date.now() - 60000) delete p[key];
  }
}
setInterval(clean, 10000).unref();
createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Permissions-Policy",
    "geolocation=(self), camera=(), microphone=()",
  );
  if (req.url === "/" && req.method === "GET") {
    res.setHeader("Content-Type", "text/html;charset=utf-8");
    res.end(render());
    return;
  }
  if (
    req.url !== "/delivery" ||
    req.method !== "POST" ||
    req.headers["content-type"] !== "application/json" ||
    req.headers.origin !== "http://" + req.headers.host
  ) {
    res.writeHead(404).end();
    return;
  }
  try {
    let data = "";
    for await (const chunk of req) {
      data += chunk;
      if (data.length > 2048) throw Error();
    }
    const { token, key, action, id, step, times, point } = JSON.parse(data);
    if (!/^[a-f0-9]{48}$/.test(token)) throw Error();
    clean();
    const code = hash(token);
    let r = map.get(code);
    if (action === "sync") {
      if (
        !/^[a-f0-9]{48}$/.test(key) ||
        !/^(SG-)[A-F0-9]{8}$/.test(id) ||
        !Number.isInteger(step) ||
        step < 0 ||
        step > 5 ||
        !Array.isArray(times) ||
        times.length !== step + 1 ||
        !times.every(Number.isSafeInteger)
      )
        throw Error();
      if (!r) {
        if (map.size >= 500) throw Error();
        r = { id, step, times, key: hash(key), expires: Date.now() + 86400000 };
        map.set(code, r);
      }
      if (
        hash(key) !== r.key ||
        r.id !== id ||
        step < r.step ||
        step > r.step + 1
      )
        throw Error();
      r.step = step;
      r.times = times;
      if (step !== 3) {
        delete r.driver;
        delete r.client;
      }
    }
    if (!r) throw Error();
    const driver = key && hash(key) === r.key;
    if (action === "point") {
      const side = driver ? "driver" : "client";
      if (!point) delete r[side];
      else {
        const { lat, lon, accuracy } = point;
        if (
          r.step !== 3 ||
          ![lat, lon, accuracy].every(Number.isFinite) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180 ||
          accuracy < 0
        )
          throw Error();
        r[side] = { lat, lon, accuracy, at: Date.now() };
      }
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify({
        id: r.id,
        step: r.step,
        times: r.times,
        driver: driver ? undefined : r.driver,
        client: driver ? r.client : undefined,
      }),
    );
  } catch {
    res.writeHead(400).end();
  }
}).listen(Number(process.env.PORT || 4173), "127.0.0.1", () => console.log("SIGGIL · preview local"));

