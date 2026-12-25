"use strict";
/* La silueta de la ciudad: tejados bajos y las tres cupulas celestes de la Catedral Nueva.
   Se dibuja una vez por hora en un lienzo aparte. x0: donde caen las cupulas. k: tamaño (px por unidad).
   lado: de donde viene la luz (-1 izquierda, 1 derecha). */
const Ciudad = (() => {
  const azar = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  function dibujar(cv, { W, H, dpr, x0, k, suelo, colores, lado, noche }) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const c = cv.getContext("2d"); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const { cupula: [cLuz, cMedio, cSombra], muro: [mLuz, mSombra], techos: [tLejos, tMedio, tCerca], ventana } = colores;
    const luces = []; const enciende = colores.encendidas;

    /* degradado horizontal de volumen: la cara que mira al sol se aclara */
    const vol = (x, r, a, b, d) => { const g = c.createLinearGradient(x - r, 0, x + r, 0); const q = lado < 0 ? [a, b, d] : [d, b, a]; g.addColorStop(0, q[0]); g.addColorStop(lado < 0 ? .38 : .62, q[1]); g.addColorStop(1, q[2]); return g; };

    /* --- tejados: muchas hileras bajas, de lejos a cerca, cada casa con su muro y su teja --- */
    function hilera(base, alto, ancho, teja, muro, semilla) {
      const r = azar(semilla); let x = -30 - r() * 20;
      while (x < W + 30) {
        const w = ancho * (.62 + r() * .95), h = alto * (.62 + r() * .62), y = base - h, p = h * (.36 + r() * .12), a = Math.max(1, w * .05), t = r() * .26 - .13;
        const T = tono(teja, t), M = tono(muro, t * .7);
        c.fillStyle = M; c.fillRect(x, y + p - .5, w, H - y); c.fillStyle = tono(muro, t * .7 - .16); c.fillRect(lado < 0 ? x + w * .72 : x, y + p - .5, w * .28, H - y);
        c.fillStyle = T; c.beginPath(); if (r() > .3) { const q = .12 + r() * .1; c.moveTo(x - a, y + p); c.lineTo(x + w * q, y); c.lineTo(x + w * (1 - q), y); c.lineTo(x + w + a, y + p); } else { c.moveTo(x - a, y + p); c.lineTo(x + w * .5, y - p * .1); c.lineTo(x + w + a, y + p); } c.closePath(); c.fill();
        c.strokeStyle = tono(teja, t + .2); c.globalAlpha = .55; c.lineWidth = .8; c.beginPath(); c.moveTo(x + w * .16, y + .4); c.lineTo(x + w * .84, y + .4); c.stroke(); c.globalAlpha = 1;
        if (w > 13) for (let i = 0, n = Math.round(w / 9); i < n; i++) { const vx = x + w * (i + .5) / n, vy = y + p + Math.max(3, h * .2); if (r() * (.35 + 1.3 * barrio(vx, y)) < enciende * .8) luces.push([vx, vy, Math.min(1.35, .5 + w * .016), .45 + r() * .55]); else if (w > 20) { c.fillStyle = tono(muro, -.24); c.fillRect(vx - .9, vy - 1.2, 1.8, 2.8); } }
        x += w * (.9 + r() * .08);
      }
    }
    const barrio = (x, y) => .5 + .5 * Math.sin(x * .021 + y * .05) * Math.sin(x * .0083 - y * .03 + 1.3);
    const tono = (h, t) => t >= 0 ? mezclaHex(h, "#ffffff", Math.min(1, t)) : mezclaHex(h, "#0a1226", Math.min(1, -t));
    function tejados(de, a, n, w0, w1, h0, h1, c0, c1, sem) { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, col = mezclaHex(c0, c1, t); hilera(de + (a - de) * t, h0 + (h1 - h0) * t, w0 + (w1 - w0) * t, col, mezclaHex(col, mLuz, .3 - .12 * t), sem + i * 7); } }

    /* --- una cupula; D es su diametro --- */
    function cupula(cx, base, D) {
      const R = D / 2, yT = base - D * .33, yC = yT - D * .055;
      /* tambor */
      c.fillStyle = vol(cx, R * .93, mLuz, mezclaHex(mLuz, mSombra, .5), mSombra); c.fillRect(cx - R * .93, yT, R * 1.86, base - yT + 2);
      for (let a = -75; a <= 75; a += 25) {
        const s = Math.sin(a * Math.PI / 180), q = Math.cos(a * Math.PI / 180), x = cx + R * .9 * s, w = D * .062 * q, h = D * .17, y = yT + D * .07;
        c.fillStyle = noche > .3 ? ventana : mSombra; c.globalAlpha = noche > .3 ? .85 : .75; c.beginPath(); c.moveTo(x - w, y + h); c.lineTo(x - w, y + w); c.arc(x, y + w, Math.max(w, .1), Math.PI, 0); c.lineTo(x + w, y + h); c.fill(); c.globalAlpha = 1;
      }
      /* cornisa */
      c.fillStyle = vol(cx, R, mLuz, mezclaHex(mLuz, mSombra, .35), mSombra); c.fillRect(cx - R, yC, D, D * .055);
      /* casquete apuntado */
      const r0 = R * .95, alto = D * .66; const perfil = t => { /* radio a la altura t (0 base, 1 punta) */ const u = 1 - t; return r0 * Math.pow(1 - Math.pow(t, 2.25), .62) * (1 - .06 * t) + u * 0; };
      c.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40; c.lineTo(cx - perfil(t), yC - alto * t); } for (let i = 40; i >= 0; i--) { const t = i / 40; c.lineTo(cx + perfil(t), yC - alto * t); } c.closePath();
      c.save(); c.clip(); c.fillStyle = vol(cx, r0, cLuz, cMedio, cSombra); c.fillRect(cx - R, yC - alto, D, alto);
      /* nervios y lucarnas */
      c.lineWidth = Math.max(.6, D * .012);
      for (let a = -78; a <= 78; a += 19.5) { const s = Math.sin(a * Math.PI / 180); c.strokeStyle = cLuz; c.globalAlpha = .34; c.beginPath(); for (let i = 0; i <= 24; i++) { const t = i / 24; c.lineTo(cx + perfil(t) * s, yC - alto * t); } c.stroke(); }
      for (let a = -68; a <= 68; a += 19.5) { const s = Math.sin(a * Math.PI / 180), q = Math.cos(a * Math.PI / 180), t = .16; c.globalAlpha = .55; c.fillStyle = cSombra; c.beginPath(); c.ellipse(cx + perfil(t) * s, yC - alto * t, Math.max(.3, D * .021 * q), D * .026, 0, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      /* brillo del lado del sol */
      const bx = cx + lado * r0 * .55, g = c.createRadialGradient(bx, yC - alto * .5, 0, bx, yC - alto * .5, D * .42); g.addColorStop(0, cLuz); g.addColorStop(1, cLuz + "00"); c.globalAlpha = noche > .3 ? .35 : .5; c.fillStyle = g; c.fillRect(cx - R, yC - alto, D, alto); c.restore(); c.globalAlpha = 1;
      /* linterna */
      const yL = yC - alto + D * .01, lw = D * .075, lh = D * .15;
      c.fillStyle = vol(cx, lw, mLuz, mezclaHex(mLuz, mSombra, .4), mSombra); c.fillRect(cx - lw * 1.25, yL - D * .015, lw * 2.5, D * .03); c.fillRect(cx - lw, yL - lh, lw * 2, lh);
      c.fillStyle = noche > .3 ? ventana : cSombra; for (const s of [-.5, 0, .5]) c.fillRect(cx + lw * s * 1.15 - D * .011, yL - lh * .82, D * .022, lh * .6);
      c.fillStyle = vol(cx, lw * 1.1, cLuz, cMedio, cSombra); c.beginPath(); c.ellipse(cx, yL - lh, lw * 1.15, D * .1, 0, Math.PI, 0); c.fill();
      c.strokeStyle = cMedio; c.lineWidth = Math.max(.8, D * .014); const yX = yL - lh - D * .1; c.beginPath(); c.moveTo(cx, yX); c.lineTo(cx, yX - D * .13); c.moveTo(cx - D * .032, yX - D * .085); c.lineTo(cx + D * .032, yX - D * .085); c.stroke();
    }

    /* --- cuerpo de la catedral y torres truncas --- */
    function catedral() {
      const D = 100 * k, yB = suelo + D * .1;
      const cuerpo = (x, w, y) => { c.fillStyle = vol(x + w / 2, w / 2, mezclaHex(mLuz, mSombra, .28), mezclaHex(mLuz, mSombra, .58), mSombra); c.fillRect(x, y, w, H - y); };
      /* torres al fondo a la derecha */
      for (const [dx, w] of [[1.62, .34], [2.06, .34]]) {
        const x = x0 + D * dx, y = yB - D * .86; cuerpo(x, D * w, y); c.fillStyle = mezclaHex(mLuz, mSombra, .3); c.fillRect(x - D * .025, y - D * .03, D * (w + .05), D * .045); c.fillRect(x - D * .02, y + D * .36, D * (w + .04), D * .03);
        for (const px of [0, .5, 1]) { c.fillRect(x + D * w * px - D * .018, y - D * .09, D * .036, D * .07); }
        c.fillStyle = noche > .3 ? ventana : mSombra; c.globalAlpha = .8; for (const q of [.27, .73]) { const ax = x + D * w * q, aw = D * .05; c.beginPath(); c.moveTo(ax - aw, y + D * .3); c.lineTo(ax - aw, y + D * .12); c.arc(ax, y + D * .12, aw, Math.PI, 0); c.lineTo(ax + aw, y + D * .3); c.fill(); } c.globalAlpha = 1;
      }
      cuerpo(x0 - D * 1.62, D * 3.5, yB - D * .13);
      c.fillStyle = tMedio; c.beginPath(); c.moveTo(x0 + D * 1.1, yB - D * .12); c.lineTo(x0 + D * 1.24, yB - D * .3); c.lineTo(x0 + D * 1.72, yB - D * .3); c.lineTo(x0 + D * 1.9, yB - D * .12); c.fill();
      cupula(x0 - D * 1.02, yB - D * .12, D * .93); cupula(x0 + D * 1.02, yB - D * .12, D * .93); cupula(x0, yB - D * .14, D * 1.13);
      c.fillStyle = noche > .3 ? ventana : mSombra; c.globalAlpha = noche > .3 ? .6 : .45;
      for (let i = -7; i <= 7; i++) { const ax = x0 + i * D * .215, aw = D * .035; c.beginPath(); c.moveTo(ax - aw, yB + D * .2); c.lineTo(ax - aw, yB + D * .04); c.arc(ax, yB + D * .04, aw, Math.PI, 0); c.lineTo(ax + aw, yB + D * .2); c.fill(); } c.globalAlpha = 1;
    }

    tejados(suelo - 6 * k, suelo + 16 * k, 3, 13 * k, 19 * k, 8 * k, 12 * k, tLejos, mezclaHex(tLejos, tMedio, .4), 11);
    catedral();
    tejados(suelo + 30 * k, H + 4, 5, 22 * k, 46 * k, 13 * k, 27 * k, mezclaHex(tLejos, tMedio, .7), tCerca, 131);
    for (const [x, y, r, f] of luces) { c.fillStyle = ventana; c.globalAlpha = f; c.fillRect(x - r * .8, y - r, r * 1.6, r * 2.2); c.globalAlpha = f * .13; c.beginPath(); c.arc(x, y, r * 4.2, 0, 7); c.fill(); } c.globalAlpha = 1;
  }

  const h2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mezclaHex = (a, b, t) => { const p = h2(a), q = h2(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, "0")).join(""); };

  /* un rayo ramificado, para el instante del relampago */
  function rayo(cv, W, H, x, y0, y1) {
    cv.width = W; cv.height = H; const c = cv.getContext("2d"), r = azar(9081); c.clearRect(0, 0, W, H); c.lineCap = "round"; c.lineJoin = "round";
    const trazo = (a, b, n, amp, grosor, ramas) => {
      let p = [a, b]; for (let i = 0; i < n; i++) { const q = [p[0]]; for (let j = 0; j < p.length - 1; j++) { const [m, o] = [p[j], p[j + 1]]; q.push([(m[0] + o[0]) / 2 + (r() - .5) * amp, (m[1] + o[1]) / 2 + (r() - .5) * amp * .35], o); } p = q; amp *= .56; }
      for (const [g, al] of [[grosor * 9, .05], [grosor * 4, .12], [grosor, 1]]) { c.globalAlpha = al; c.strokeStyle = "#fff"; c.lineWidth = g; c.beginPath(); p.forEach((v, i) => c[i ? "lineTo" : "moveTo"](v[0], v[1])); c.stroke(); } c.globalAlpha = 1;
      if (ramas) for (let i = 0; i < ramas; i++) { const q = p[Math.floor(p.length * (.18 + r() * .55))], s = r() > .5 ? 1 : -1, l = (y1 - y0) * (.16 + r() * .22); trazo(q, [q[0] + s * l * (.5 + r() * .5), q[1] + l], 4, l * .3, grosor * .45, 0); }
    };
    trazo([x, y0], [x + W * .035, y1], 6, (y1 - y0) * .3, 1.5, 6);
  }
  return { dibujar, rayo };
})();
