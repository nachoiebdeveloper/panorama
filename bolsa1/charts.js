/* Gráficos SVG propios, sin librerías externas. */
const NS = "http://www.w3.org/2000/svg";
const num = (v, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const conSigno = (v, d = 1) => { const t = num(Math.abs(v), d); return (/[1-9]/.test(t) ? (v > 0 ? "+" : "−") : "") + t; };
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
const fecha = (f, dia) => (dia ? +f.slice(8) + " " : "") + MES[+f.slice(5, 7) - 1] + " " + f.slice(0, 4);
const ms = f => Date.parse(f + "T00:00:00Z");

function el(tag, attrs = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const k in attrs) k === "class" ? (e.className = attrs[k]) : e.setAttribute(k, attrs[k]);
  e.append(...hijos.filter(h => h != null).map(h => typeof h === "string" ? h.replace(/(\d) (%|bill\.|pt?\b|t\b)/g, "$1\u00a0$2") : h));
  return e;
}
function svg(tag, attrs = {}, texto) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (texto != null) e.textContent = texto;
  return e;
}
function pasos(min, max, n) {
  const bruto = (max - min) / n || 1, p = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= bruto);
  const out = [];
  for (let i = Math.floor(min / paso + 1e-9); i <= Math.ceil(max / paso - 1e-9); i++) out.push(i * paso);
  return { out, dec: Math.max(0, Math.min(3, Math.ceil(-Math.log10(paso) - 1e-9) + (String(paso / p) === "2.5" ? 1 : 0))) };
}
const tip = () => document.getElementById("tip");

/* series: [{nombre, color, datos:[[fecha, valor]]}] */
function lineas(cont, series, { unidad = "", dec = 1, dia = false, cero = false, hueco = 0, etiqueta = "" }) {
  const W = Math.max(280, cont.clientWidth), H = W < 520 ? 220 : 260;
  const pts = series.flatMap(s => s.datos);
  if (!pts.length) { cont.replaceChildren(el("p", { class: "muted" }, "No hay datos en este periodo.")); return; }
  const vs = pts.map(p => p[1]), ts = pts.map(p => ms(p[0]));
  let t0 = Math.min(...ts), t1 = Math.max(...ts); if (t0 === t1) t0 -= 864e5;
  let lo = Math.min(...vs), hi = Math.max(...vs);
  if (cero) lo = Math.min(0, lo);
  if (lo === hi) { lo -= 1; hi += 1; }
  const y = pasos(lo, hi, 4); lo = y.out[0]; hi = y.out.at(-1);
  const L = 14 + Math.max(...y.out.map(v => num(v, y.dec).length)) * 7, R = 14, T = 12, B = 26;
  const X = t => L + (t - t0) / (t1 - t0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const s = svg("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, height: H, role: "img", tabindex: 0, "aria-label": etiqueta + ". Usa las flechas para recorrer los datos." });
  for (const v of y.out) {
    s.append(svg("line", { class: Math.abs(v) < 1e-9 ? "z" : "g", x1: L, x2: W - R, y1: Y(v), y2: Y(v) }),
      svg("text", { x: L - 8, y: Y(v) + 4, "text-anchor": "end" }, num(v, y.dec)));
  }
  const anios = (t1 - t0) / 31557600000, a0 = new Date(t0).getUTCFullYear(), a1 = new Date(t1).getUTCFullYear();
  if (anios < 2.2) {
    const cada = anios > 1.2 ? 6 : 3;
    for (let a = a0; a <= a1; a++) for (let m = 0; m < 12; m += cada) {
      const t = Date.UTC(a, m, 1);
      if (t >= t0 && X(t) > L + 14 && X(t) < W - R - 24) s.append(svg("text", { x: X(t), y: H - 6, "text-anchor": "middle" }, MES[m] + " " + String(a).slice(2)));
    }
  } else {
    const max = Math.floor((W - L - R) / 58), salto = [1, 2, 5, 10, 20, 25, 50].find(k => anios / k <= max) || 50;
    for (let a = Math.ceil(a0 / salto) * salto; a <= a1; a += salto) {
      const t = Date.UTC(a, 0, 1);
      if (t >= t0 && X(t) > L + 10 && X(t) < W - R - 8) s.append(svg("text", { x: X(t), y: H - 6, "text-anchor": "middle" }, a));
    }
  }
  for (const se of series) {
    let d = "", prev = null;
    for (const [f, v] of se.datos) {
      const t = ms(f);
      d += (prev === null || (hueco && t - prev > hueco * 864e5) ? "M" : "L") + X(t).toFixed(1) + " " + Y(v).toFixed(1);
      prev = t;
    }
    s.append(svg("path", { d, fill: "none", stroke: se.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    const u = se.datos.at(-1);
    if (u) s.append(svg("circle", { cx: X(ms(u[0])), cy: Y(u[1]), r: 4, fill: se.color, stroke: "var(--surface)", "stroke-width": 2 }));
  }
  const cruz = svg("line", { class: "z", y1: T, y2: H - B, visibility: "hidden" });
  const marcas = series.map(se => svg("circle", { r: 5, fill: se.color, stroke: "var(--surface)", "stroke-width": 2, visibility: "hidden" }));
  s.append(cruz, ...marcas);
  const fechas = [...new Set(pts.map(p => p[0]))].sort(), idx = series.map(se => new Map(se.datos));
  let sel = fechas.length - 1;
  const mostrar = i => {
    sel = Math.max(0, Math.min(fechas.length - 1, i));
    const f = fechas[sel], x = X(ms(f));
    cruz.setAttribute("x1", x); cruz.setAttribute("x2", x); cruz.setAttribute("visibility", "visible");
    const t = tip(); t.replaceChildren(el("span", { class: "muted" }, fecha(f, dia)));
    series.forEach((se, k) => {
      const v = idx[k].get(f);
      marcas[k].setAttribute("visibility", v == null ? "hidden" : "visible");
      if (v == null) return;
      marcas[k].setAttribute("cx", x); marcas[k].setAttribute("cy", Y(v));
      t.append(el("div", {}, el("span", { class: "key", style: "border-color:" + se.color }), el("b", {}, num(v, dec) + unidad), se.nombre));
    });
    t.hidden = false;
    const r = s.getBoundingClientRect(), px = r.left + x * r.width / W, w = t.offsetWidth;
    t.style.left = Math.max(8, Math.min(innerWidth - w - 8, px + (px + w + 20 > innerWidth ? -w - 12 : 12))) + "px";
    t.style.top = Math.max(8, r.top + 8) + "px";
  };
  const ocultar = () => { tip().hidden = true; cruz.setAttribute("visibility", "hidden"); marcas.forEach(m => m.setAttribute("visibility", "hidden")); };
  const mover = e => {
    const r = s.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (t1 - t0);
    let a = 0, b = fechas.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; ms(fechas[m]) < t ? (a = m) : (b = m); }
    mostrar(Math.abs(ms(fechas[a]) - t) < Math.abs(ms(fechas[b]) - t) ? a : b);
  };
  s.addEventListener("pointermove", mover); s.addEventListener("pointerdown", mover);
  s.addEventListener("pointerleave", ocultar); s.addEventListener("blur", ocultar);
  s.addEventListener("keydown", e => {
    const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (k) { e.preventDefault(); mostrar(sel + k); }
    if (e.key === "Escape") ocultar();
  });
  cont.replaceChildren(s);
}

function tabla(series, { dec = 1, unidad = "", dia = false }) {
  const idx = series.map(s => new Map(s.datos));
  const fs = [...new Set(series.flatMap(s => s.datos.map(d => d[0])))].sort().reverse().slice(0, 400);
  const cuerpo = el("tbody");
  for (const f of fs) cuerpo.append(el("tr", {}, el("td", {}, fecha(f, dia)), ...idx.map(m => el("td", {}, m.has(f) ? num(m.get(f), dec) + unidad : "sin dato"))));
  return el("div", { class: "tabla", tabindex: 0 }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Fecha"), ...series.map(s => el("th", {}, s.nombre)))), cuerpo));
}
