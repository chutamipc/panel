"use strict";
/* Lo que comparten las pruebas: donde esta cada cosa, datos inventados y el contador
   de aciertos. "Hoy toca" se calcula con el codigo de Rutina, asi que hace falta una
   copia de ese repo al lado de este (../rutina) o su ruta en la variable RUTINA. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const RAIZ = path.join(__dirname, ".."), RUTINA = path.resolve(process.env.RUTINA || path.join(RAIZ, "../rutina"));
if (!fs.existsSync(path.join(RUTINA, "js/plan.js"))) {
  console.error("Falta Rutina en " + RUTINA + ".\nClonala al lado de este repo (git clone https://github.com/chutamipc/rutina) o di donde esta: RUTINA=/ruta node pruebas/panel.js");
  process.exit(2);
}

/* plan.js y datos.js sin navegador, con la fecha y los datos que se pidan. */
function motor(fecha, datos) {
  const c = { console, URLSearchParams, location: { search: "?fecha=" + fecha }, document: {}, aviso() {},
    localStorage: { getItem: k => (k === "rutina-v1" && datos ? JSON.stringify(datos) : null), setItem() {}, removeItem() {} } };
  c.window = c; vm.createContext(c);
  for (const f of ["plan.js", "datos.js"]) vm.runInContext(fs.readFileSync(path.join(RUTINA, "js", f), "utf8"), c, { filename: f });
  return x => vm.runInContext(x, c);
}
const sumar = (s, n) => { const [a, m, d] = s.split("-").map(Number), f = new Date(a, m - 1, d + n), p = x => String(x).padStart(2, "0"); return `${f.getFullYear()}-${p(f.getMonth() + 1)}-${p(f.getDate())}`; };

/* Cuatro semanas de registros inventados, hasta la fecha que se pida. */
function semilla(hasta) {
  const PLAN = motor(hasta)("PLAN"), ses = Object.fromEntries(PLAN.sesiones.map(s => [s.id, s])), veces = {};
  const dias = [["2026-11-23", "PA"], ["2026-11-24", "TA"], ["2026-11-26", "HA"], ["2026-11-27", "PB"], ["2026-11-28", "TB"], ["2026-11-30", "PA"], ["2026-12-01", "TA"], ["2026-12-03", "PB"], ["2026-12-05", "TB"],
    ["2026-12-07", "PA"], ["2026-12-08", "TA"], ["2026-12-09", "HA"], ["2026-12-10", "PB"], ["2026-12-12", "TB"], ["2026-12-14", "PA"], ["2026-12-15", "TA"], ["2026-12-16", "HA"], ["2026-12-17", "PB"], ["2026-12-18", "TB"], ["2026-12-19", "HB"], ["2026-12-21", "PA"]];
  const registros = dias.filter(d => d[0] <= hasta).map(([fecha, sesion]) => {
    const ej = {};
    ses[sesion].ej.filter(e => !e.opc).forEach((e, i) => {
      const n = veces[e.id] = (veces[e.id] || 0) + 1, kg = e.pc ? null : 20 + i * 5 + Math.floor((n - 1) / 2) * (e.inc || 2.5);
      ej[e.id] = Array.from({ length: e.s }, (_, k) => ({ kg, reps: Math.max(e.r[0], Math.min(e.r[1], e.r[0] + 1 + (n % 2) * 2 - k)) }));
    });
    return { fecha, sesion, ej, nota: "" };
  });
  const serie = (ini, cada, val, paso) => { const r = []; for (let f = ini, v = val; f <= hasta; f = sumar(f, cada), v -= paso) r.push([f, Math.round(v * 10) / 10]); return r; };
  const diario = {}; let x = 7; const azar = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (let f = "2026-11-23"; f <= hasta; f = sumar(f, 1)) diario[f] = { creatina: azar() > .15, proteina: azar() > .3, sinjugo: azar() > .3, cafe: azar() > .5, pantalla: azar() > .5, agua: azar() > .1, sueno: 4 + Math.floor(azar() * 5) };
  return { version: 1, registros, borradores: {}, pesos: serie("2026-11-23", 2, 80, .15).map(([fecha, kg]) => ({ fecha, kg })), cinturas: serie("2026-11-23", 7, 90, .5).map(([fecha, cm]) => ({ fecha, cm })),
    medidas: [{ fecha: "2026-11-28", peso: 80, cintura: 90, cuello: 38, pecho: 100, brazoCon: 36, muslo: 56, pantorrilla: 36, muneca: 17, tobillo: 22, estatura: 175 }],
    diario, semanal: {}, metas: {}, ajustes: { ultimoRespaldo: hasta }, pendientes: [] };
}

let bien = 0; const mal = [];
function prueba(nombre, ok, detalle) { if (ok) bien++; else { mal.push(nombre); console.log("  FALLA  " + nombre + (detalle === undefined ? "" : "\n         " + (typeof detalle === "string" ? detalle : JSON.stringify(detalle)))); } }
function cierre(titulo) { console.log(`${titulo}: ${bien} bien, ${mal.length} mal`); process.exitCode = mal.length ? 1 : 0; }

module.exports = { RAIZ, RUTINA, semilla, prueba, cierre };
