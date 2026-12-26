"use strict";
/* Utilidades: crear elementos, formatos, fechas y copias en el navegador.
   Los elementos se crean con h() y s(), nunca como texto HTML: asi un texto que
   venga de la base o de GitHub no puede convertirse en codigo. */
/* La version sale de la direccion con la que index.html carga este archivo (?v=). */
const VERSION_PANEL = document.currentScript ? new URL(document.currentScript.src).searchParams.get("v") || "0" : "0";

/* Repos que siempre se muestran: los de las apps y los que se agregaron en accesos.js. */
const reposFijos = () => ACCESOS.apps.map(a => a.repo).concat(ACCESOS.repos);

const $ = (sel, raiz) => (raiz || document).querySelector(sel);
const $$ = (sel, raiz) => [...(raiz || document).querySelectorAll(sel)];
const NS_SVG = "http://www.w3.org/2000/svg";

function llenar(el, atributos, hijos) {
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "style") el.style.cssText = v;          /* por CSSOM: la CSP no permite el atributo style */
    else if (k === "href" && !enlaceSeguro(v)) continue;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const hijo of hijos.flat(4)) {
    if (hijo === null || hijo === undefined || hijo === false) continue;
    el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
  }
  return el;
}
const h = (etiqueta, atributos, ...hijos) => llenar(document.createElement(etiqueta), atributos, hijos);
const s = (etiqueta, atributos, ...hijos) => llenar(document.createElementNS(NS_SVG, etiqueta), atributos, hijos);
const poner = (el, ...hijos) => { el.replaceChildren(); return llenar(el, null, hijos); };
const icono = (nombre, clase) => s("svg", { class: "ico" + (nombre[0] === "m" ? " relleno" : "") + (clase ? " " + clase : ""), "aria-hidden": "true", focusable: "false" }, s("use", { href: "#" + nombre }));

/* Solo http, https, correo y direcciones de esta misma pagina. Nunca javascript: ni data:. */
function enlaceSeguro(url) {
  try { return ["http:", "https:", "mailto:"].includes(new URL(url, "https://base.invalid/").protocol); }
  catch (e) { return false; }
}

/* ---------- Formatos ---------- */
const hayValor = v => v !== null && v !== undefined && !Number.isNaN(v);
const num = (v, d) => hayValor(v) && isFinite(v) ? Number(v).toLocaleString("es-EC", { maximumFractionDigits: d || 0 }) : "–";
const plural = (n, uno, varios) => num(n) + " " + (n === 1 ? uno : varios);
const signo = v => (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v));
function pesoDe(bytes) { return bytes < 1024 ? num(bytes) + " B" : bytes < 1048576 ? num(bytes / 1024, bytes < 10240 ? 1 : 0) + " KB" : num(bytes / 1048576, 1) + " MB"; }
const espera = ms => new Promise(listo => setTimeout(listo, ms));
/* Sin tildes ni mayusculas, para buscar. */
const llano = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/* ---------- Fechas: siempre la hora de Ecuador ---------- */
const ZONA = "America/Guayaquil";
/* Lo que hay que sumarle al reloj de este equipo para tener la hora real. La dice el servidor de las paginas (estado.js). */
const reloj = { desfase: 0 };
const ahoraReal = () => Date.now() + reloj.desfase;
function haceCuanto(cuando, ahora) {
  const t = cuando instanceof Date ? cuando.getTime() : typeof cuando === "number" ? cuando : Date.parse(cuando);
  if (!isFinite(t)) return "";
  const min = Math.floor(((ahora || ahoraReal()) - t) / 60000), horas = Math.floor(min / 60), dias = Math.floor(horas / 24);
  if (min < 1) return "hace un momento";
  if (min < 60) return "hace " + min + " min";
  if (horas < 24) return "hace " + horas + " h";
  if (dias < 30) return "hace " + dias + (dias === 1 ? " día" : " días");
  const meses = Math.floor(dias / 30.4);
  if (meses < 12) return meses <= 1 ? "hace un mes" : "hace " + meses + " meses";
  const anios = Math.floor(dias / 365.25);
  return anios <= 1 ? "hace un año" : "hace " + anios + " años";
}
const fechaHora = cuando => new Date(cuando).toLocaleString("es-EC", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(/\./g, "");
/* Hora decimal en Ecuador (18.5 = 18:30). Ecuador continental no cambia de hora: siempre UTC-5. */
const horaEcuador = ahora => ((ahora || ahoraReal()) / 3600000 + 19) % 24;

/* ---------- Copias en el navegador (solo claves propias, con el prefijo "panel-") ---------- */
function leerCopia(clave) { try { return JSON.parse(localStorage.getItem(clave)); } catch (e) { return null; } }
function guardarCopia(clave, valor) { try { localStorage.setItem(clave, JSON.stringify(valor)); return true; } catch (e) { return false; } }
