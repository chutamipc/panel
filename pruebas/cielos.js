"use strict";
/* Rehace los cielos de respaldo del panel (img/cielo-*.webp) con el motor real.
   Usarlo si cambian los colores de js/momentos.js. Tarda unos 20 s por cielo sin tarjeta grafica.
   Uso: node pruebas/cielos.js [nombre:hora[:estado] ...]  Sin nada, los hace todos. */
const TODOS = ["noche:22", "alba:5.6", "amanecer:6.25", "manana:7.4", "dia:12", "tarde:17.1", "atardecer:18.15", "crepusculo:18.85", "aviso:12:aviso", "caido:12:caido"];
const { chromium } = require("playwright"), { dominio, simular } = require("./servicios.js"), { RAIZ } = require("./apoyo.js"), fs = require("fs"), path = require("path");
(async () => { const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] }), srv = await dominio();
  for (const x of process.argv.length > 2 ? process.argv.slice(2) : TODOS) { const [n, h, e] = x.split(":"), cx = await b.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block", reducedMotion: "reduce" }); await simular(cx); const p = await cx.newPage(), t = Date.now();
    await p.goto(`${srv.url}/panel/?webgl=1&hora=${h}${e ? "&estado=" + e : ""}`); await p.waitForFunction(() => document.documentElement.dataset.motor === "gl", null, { timeout: 90000 });
    const d = await p.evaluate(() => document.querySelector("#cielo").toDataURL("image/webp", .8)); const f = path.join(RAIZ, `img/cielo-${n}.webp`); fs.writeFileSync(f, Buffer.from(d.split(",")[1], "base64")); console.log(n, Math.round(fs.statSync(f).size / 1024) + " KB", Math.round((Date.now() - t) / 1000) + " s"); await cx.close(); }
  await b.close(); srv.cerrar(); })().catch(e => { console.log("FALLO", e.message.slice(0, 300)); process.exit(1); });
