"use strict";
/* La paleta de cada hora en Cuenca. Aqui el dia dura casi lo mismo todo el año
   (amanece cerca de las 6:07 y anochece cerca de las 18:25), asi que basta con fijar horas clave
   y mezclar entre ellas. Cada momento dice como se ve el cielo Y de que color es el vidrio.
   g: degradado del cielo, del horizonte al cenit.  e: a que altura va cada tono.
   claro: vidrio claro con tinta oscura (true) o vidrio ahumado con tinta clara (false). */
const Momentos = (() => {
  const M = {
    noche: {
      objeto: [.8, .92],
      claro: false,
      g: ["#4b5d86", "#304874", "#1d315c", "#121f45", "#0a1533", "#060c20"], e: [0, .1, .26, .5, .78, 1],
      luz: ["#c4d7ff", .34], ambA: ["#30497e", .34], ambB: ["#2c3a60", .26], bruma: "#354b74",
      halo: ["#6d8fd0", .055], halo2: ["#cfe0ff", .3], disco: ["#f4f7ff", 1], radio: 21, estrellas: 1,
      montes: ["#2d4169", "#223457", "#182646", "#101a34"], roce: ["#9db8ee", .16],
      cupula: ["#7f9fd0", "#3b5688", "#1c2d52"], muro: ["#4a5474", "#202b49"], techos: ["#1c2a4a", "#141f3a", "#0b1328"], ventana: "#ffc978", encendidas: .2,
      tinta: "#eef3ff", tinta2: "#c3d0ea", cieloTinta: "#f2f6ff", cieloTinta2: "#cdd9f0",
      tinte: ["#6f8cc4", .42], velo: ["#0d1a3a", .16], tope: .42, canto: "#a9c8ff", lampo: ["#dbe7ff", .95], sombra: "4, 9, 26",
    },
    alba: {
      objeto: [.88, .95],
      claro: false,
      g: ["#f0b089", "#d78c95", "#8d79b1", "#4d5f9e", "#2c4079", "#1a2a58"], e: [0, .09, .24, .48, .76, 1],
      luz: ["#ffb08c", .75], ambA: ["#6d7cc4", .42], ambB: ["#8a6a9e", .36], bruma: "#c98f95",
      halo: ["#ff9f78", .16], halo2: ["#ffd9b0", .3], disco: ["#fff0d8", 0], radio: 24, estrellas: .25,
      montes: ["#7a6c96", "#5a5684", "#3d4470", "#272f54"], roce: ["#ffb795", .3],
      cupula: ["#c9a2b4", "#6a6fa6", "#363f70"], muro: ["#a98598", "#4a4870"], techos: ["#4c4c78", "#333a63", "#1e2546"], ventana: "#ffc978", encendidas: .16,
      tinta: "#fff4ee", tinta2: "#e4d3e2", cieloTinta: "#fff6f0", cieloTinta2: "#ebdbea",
      tinte: ["#a59ad0", .34], velo: ["#262447", .12], tope: .45, canto: "#ffd9c8", lampo: ["#ffd9bd", 1], sombra: "18, 16, 48",
    },
    amanecer: {
      objeto: [1, 1],
      claro: true,
      g: ["#ffe3b4", "#ffd0b6", "#f5c0c8", "#cfbbe2", "#a9b9ea", "#8fa8e2"], e: [0, .09, .22, .45, .74, 1],
      luz: ["#ffc49c", 1.75], ambA: ["#b9c2f4", .8], ambB: ["#c9abd8", .66], bruma: "#ffdcc2",
      halo: ["#ffb487", .2], halo2: ["#ffe7bd", .55], disco: ["#fff4d6", 2.4], radio: 27, estrellas: 0,
      montes: ["#c6a9c4", "#a58fb8", "#8379a8", "#666495"], roce: ["#ffd2a8", .55],
      cupula: ["#ffe0cf", "#9fa9dc", "#6a74b4"], muro: ["#ffd9c6", "#a58aa8"], techos: ["#9a88b0", "#7f7aa6", "#625f92"], ventana: "#ffe0a0", encendidas: .03,
      tinta: "#271a40", tinta2: "#4b3a66", cieloTinta: "#271a40", cieloTinta2: "#43345f",
      tinte: ["#fff1ee", .2], velo: ["#fff6f4", .34], tope: .785, canto: "#ffe9dc", lampo: ["#fff1d6", 1.15], sombra: "78, 52, 110",
    },
    manana: {
      objeto: [1, 1],
      claro: true,
      g: ["#fbeed6", "#d6e4ee", "#a2c9ec", "#699fdd", "#3a78c6", "#2562b0"], e: [0, .1, .26, .5, .78, 1],
      luz: ["#fff0d2", 1.6], ambA: ["#92bcea", .66], ambB: ["#8aa2cc", .56], bruma: "#f1e8da",
      halo: ["#ffe2b0", .12], halo2: ["#fff2d0", .3], disco: ["#ffffff", 2], radio: 26, estrellas: 0,
      montes: ["#a9bfd8", "#86a3c6", "#6787b0", "#4d6d98"], roce: ["#fff0d0", .5],
      cupula: ["#dcedf6", "#86b2d8", "#4f7fae"], muro: ["#f3dcc6", "#a8958f"], techos: ["#a3a5ba", "#938798", "#636079"], ventana: "#ffffff", encendidas: 0,
      tinta: "#0c1c36", tinta2: "#2b3f60", cieloTinta: "#ffffff", cieloTinta2: "#eaf3ff",
      tinte: ["#f4fbff", .15], velo: ["#f5faff", .32], tope: .765, canto: "#d8f3ea", lampo: ["#fffdf2", 1.15], sombra: "14, 38, 84",
    },
    dia: {
      objeto: [1, 1],
      claro: true,
      g: ["#dbedf4", "#acd2ed", "#6daae0", "#3a82ce", "#1c64b6", "#134f96"], e: [0, .1, .26, .5, .78, 1],
      luz: ["#fff4e2", 1.55], ambA: ["#86b4e6", .62], ambB: ["#6f93bd", .56], bruma: "#d3e6f1",
      halo: ["#ffffff", 0], halo2: ["#ffffff", 0], disco: ["#ffffff", 0], radio: 26, estrellas: 0,
      montes: ["#8fb1cf", "#6b94ba", "#4c78a1", "#365f87"], roce: ["#ffffff", .32],
      cupula: ["#cfe9f7", "#69a6d3", "#356f9f"], muro: ["#efd9c4", "#9c8a86"], techos: ["#93a1b6", "#857f92", "#565872"], ventana: "#ffffff", encendidas: 0,
      tinta: "#0a1a33", tinta2: "#28405f", cieloTinta: "#ffffff", cieloTinta2: "#e9f3ff",
      tinte: ["#eefaff", .12], velo: ["#f4faff", .3], tope: .76, canto: "#c9f0e2", lampo: ["#ffffff", 1.2], sombra: "8, 34, 82",
    },
    tarde: {
      objeto: [1, 1],
      claro: true,
      g: ["#ffe6b6", "#f6dbbd", "#c0c8de", "#7fa5d9", "#4678c1", "#2b5ca8"], e: [0, .09, .24, .48, .77, 1],
      luz: ["#ffdba4", 1.75], ambA: ["#93b2e4", .62], ambB: ["#a08fb8", .54], bruma: "#f8dfc0",
      halo: ["#ffcf8f", .2], halo2: ["#ffecc0", .5], disco: ["#fff6de", 2.4], radio: 27, estrellas: 0,
      montes: ["#b3a8bd", "#8f8fb0", "#6d769d", "#505f87"], roce: ["#ffdfa6", .7],
      cupula: ["#ffe9cc", "#7fa3cf", "#486fa0"], muro: ["#ffdfbc", "#9c8389"], techos: ["#8b86a4", "#716f94", "#545a80"], ventana: "#ffe9b8", encendidas: .03,
      tinta: "#14182f", tinta2: "#363b5c", cieloTinta: "#ffffff", cieloTinta2: "#eef4ff",
      tinte: ["#fff6e8", .16], velo: ["#fff9f0", .32], tope: .775, canto: "#fbeccb", lampo: ["#fff0cd", 1.2], sombra: "40, 40, 86",
    },
    atardecer: {
      objeto: [.95, 1],
      claro: false,
      g: ["#ffcb78", "#ff9d54", "#ea6850", "#a4487a", "#573a85", "#292b62"], e: [0, .09, .24, .46, .74, 1],
      luz: ["#ff9a5c", 1.95], ambA: ["#8f86d6", .5], ambB: ["#a45590", .42], bruma: "#ffae6b",
      halo: ["#ff8a3c", .3], halo2: ["#ffd08a", .72], disco: ["#fff0bf", 2.6], radio: 29, estrellas: 0,
      montes: ["#a8506a", "#7c3d68", "#54305e", "#35224a"], roce: ["#ffc07a", .9],
      cupula: ["#ffb27c", "#7a4f86", "#3c2b5e"], muro: ["#ff9e6c", "#553056"], techos: ["#5c3260", "#41284f", "#291b3b"], ventana: "#ffd58a", encendidas: .08,
      tinta: "#fff4e8", tinta2: "#fbe6e4", cieloTinta: "#fff6ec", cieloTinta2: "#f5dfe6",
      tinte: ["#b487b4", .30], velo: ["#4b1f63", .27], tope: .435, canto: "#ffcf9a", lampo: ["#ffd79a", 1.25], sombra: "30, 10, 40",
    },
    crepusculo: {
      objeto: [.86, .95],
      claro: false,
      g: ["#ef8d62", "#ba6178", "#715191", "#3f4487", "#232f66", "#131c44"], e: [0, .08, .22, .46, .75, 1],
      luz: ["#d98a9c", .6], ambA: ["#5a68b0", .42], ambB: ["#7a4f86", .34], bruma: "#a8617c",
      halo: ["#ff7d5c", .14], halo2: ["#ffb98a", .22], disco: ["#ffffff", 0], radio: 26, estrellas: .45,
      montes: ["#5c4778", "#45396a", "#302c56", "#1e1f40"], roce: ["#ff9d8a", .3],
      cupula: ["#a97f9e", "#4d4d86", "#292d58"], muro: ["#8d6480", "#362f56"], techos: ["#3b335f", "#282850", "#171a36"], ventana: "#ffc978", encendidas: .2,
      tinta: "#f7f1fb", tinta2: "#d9cde4", cieloTinta: "#fbf4fb", cieloTinta2: "#e2d6ea",
      tinte: ["#9287bf", .36], velo: ["#1c1b40", .13], tope: .45, canto: "#f0c2d2", lampo: ["#f7cfd6", 1], sombra: "12, 10, 36",
    },
  };
  /* que momento va a cada hora */
  const RELOJ = [[0, "noche"], [4.95, "noche"], [5.6, "alba"], [6.2, "amanecer"], [7.4, "manana"], [9.6, "dia"], [15.4, "dia"], [17.1, "tarde"], [18.2, "atardecer"], [18.85, "crepusculo"], [19.7, "noche"], [24, "noche"]];

  /* --- color --- */
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const aLin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const aSrgb = v => { v = Math.min(1, Math.max(0, v)); return v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055; };
  const lin = h => hex(h).map(aLin);
  const oklab = ([r, g, b]) => { const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
  const deOklab = ([L, a, b]) => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(v => Math.max(0, v)); };
  const mezclaLin = (a, b, t) => { const p = oklab(a), q = oklab(b); return deOklab(p.map((v, i) => v + (q[i] - v) * t)); };
  const css = l => "#" + l.map(v => Math.round(aSrgb(v) * 255).toString(16).padStart(2, "0")).join("");
  const lum = l => .2126 * l[0] + .7152 * l[1] + .0722 * l[2];

  /* convierte un momento a numeros y mezcla dos */
  const num = v => typeof v === "string" ? (v[0] === "#" ? { c: lin(v) } : v.split(",").map(Number)) : Array.isArray(v) ? v.map(num) : v;
  const LISTOS = Object.fromEntries(Object.entries(M).map(([k, m]) => [k, Object.fromEntries(Object.entries(m).map(([p, v]) => [p, num(v)]))]));
  const mezcla = (a, b, t) => a && a.c ? { c: mezclaLin(a.c, b.c, t) } : Array.isArray(a) ? a.map((v, i) => mezcla(v, b[i], t)) : typeof a === "number" ? a + (b - a) * t : (t < .5 ? a : b);

  function en(hora) {
    hora = ((hora % 24) + 24) % 24; let i = 0; while (i < RELOJ.length - 2 && RELOJ[i + 1][0] <= hora) i++;
    const [h0, n0] = RELOJ[i], [h1, n1] = RELOJ[i + 1]; let t = (hora - h0) / (h1 - h0 || 1); t = t * t * (3 - 2 * t);
    const A = LISTOS[n0], B = LISTOS[n1]; const r = {}; for (const k in A) r[k] = mezcla(A[k], B[k], t);
    /* la tinta no se mezcla a medias: o el vidrio es claro o es ahumado */
    const D = t < .5 ? A : B; for (const k of ["claro", "tinta", "tinta2", "cieloTinta", "cieloTinta2", "tinte", "velo", "tope"]) r[k] = D[k];
    r.nombre = t < .5 ? n0 : n1; return r;
  }
  return { en, lin, css, lum, mezclaLin, aSrgb, aLin, hex };
})();
