"use strict";
/* Que toca hoy en Rutina, calculado con el mismo codigo de la app (plan.js y
   datos.js), en un hilo aparte: asi sus funciones no se mezclan con las del
   panel y el resultado siempre es igual al que ves al abrir Rutina.
   Solo lee. Recibe { local, borradores, registros }:
     local       lo que la app guardo en este equipo (texto de "rutina-v1")
     borradores  lo anotado sin guardar (texto de "rutina-borradores")
     registros   sesiones de esta semana leidas de la nube, si hay sesion iniciada
   Responde { ok, sesiones, hoy, semana, hechas, fase } o { ok: false }. */
var CARPETA_RUTINA = "/rutina/js/";

self.onmessage = function (ev) {
  var e = ev.data || {}, local = null;
  try { local = e.local ? JSON.parse(e.local) : null; } catch (x) { local = null; }
  if (e.registros) {
    /* La nube manda en la semana actual; lo de semanas anteriores no hace falta aqui. */
    local = local || {};
    local.registros = (local.registros || []).filter(function (r) { return r && r.fecha < e.desde; }).concat(e.registros);
    /* Lo que se anoto sin internet y aun no sube cuenta igual, como en la app. */
    (local.pendientes || []).forEach(function (op) {
      var f = op.t === "reg" ? op.reg.fecha : op.t === "regDel" ? op.f : null, ses = op.t === "reg" ? op.reg.sesion : op.ses;
      if (!f) return;
      local.registros = local.registros.filter(function (r) { return !(r.fecha === f && r.sesion === ses); });
      if (op.t === "reg") local.registros.push(op.reg);
    });
  }
  var guardado = { "rutina-v1": local ? JSON.stringify(local) : null, "rutina-borradores": e.borradores || null };
  self.localStorage = { getItem: function (k) { return guardado[k] || null; }, setItem: function () {}, removeItem: function () {} };
  try {
    self.importScripts(CARPETA_RUTINA + "plan.js", CARPETA_RUTINA + "datos.js");
    self.postMessage(resumir(!!local));
  } catch (x) { self.postMessage({ ok: false, error: String(x && x.message || x) }); }
};

/* PLAN, hoy, sugerir, sesion, faseDe... vienen de plan.js y datos.js. */
function resumir(hay) {
  var s = hoy(), sug = sugerir(s), fase = faseDe(s), id = sug.hechaHoy || sug.siguiente, x = id ? sesion(id) : null;
  var bor = x ? borradorDe(s, x.id) : null, anotadas = bor && borradorUtil(bor) ? seriesDe(bor.ej) : 0;
  return {
    ok: true, hay: hay, fecha: s,
    sesiones: PLAN.sesiones.map(function (y) { return { id: y.id, nombre: y.nombre, corto: y.corto, tipo: y.cal }; }),
    hoy: {
      estado: sug.hechaHoy ? "hecha" : sug.descanso ? "descanso" : !sug.siguiente ? "completa" : anotadas ? "a-medias" : "toca",
      nombre: x ? x.nombre : null, tipo: x ? x.cal : "neutro", minutos: x ? x.min : null, anotadas: anotadas,
      series: x ? sumaDe(x.ej.filter(function (y) { return !y.opc; }), "s") : 0
    },
    semana: ORDEN.map(function (k) {
      var y = sesion(k);
      return { id: k, corto: y.corto, tipo: y.cal, estado: sug.hechas[k] ? "hecha" : !sug.hechaHoy && k === sug.siguiente ? "hoy" : sug.salta.indexOf(k) >= 0 ? "salta" : "pendiente" };
    }),
    hechas: Object.keys(sug.hechas).length, meta: PLAN.diasMeta,
    fase: { nombre: fase.nombre, quedan: fase.hasta < "2099" ? diasEntre(s, fase.hasta) + 1 : null }
  };
}
