/* Probabilidades a un año sacadas de la historia, sin opiniones: busca los meses
   que más se parecen a hoy y cuenta qué pasó en los doce siguientes. */
const PARECIDOS = 60, MEZCLA = 30;
const nMes = f => +f.slice(0, 4) * 12 + +f.slice(5, 7) - 1;
/* Un valor por mes (el último publicado); los huecos repiten el anterior. */
function porMeses(serie) {
  const o = new Map(); let ant = null, n = null;
  for (const [f, v] of serie) {
    const k = nMes(f);
    if (n !== null) for (let i = n + 1; i < k; i++) o.set(i, ant);
    o.set(k, v); ant = v; n = k;
  }
  o.fin = n;
  return o;
}
const en = (o, k) => o.get(Math.min(k, o.fin));
/* Media de 3 meses frente a los 3 anteriores: la misma tendencia que usa el panorama. */
const tendenciaEn = (o, k) => (en(o, k) + en(o, k - 1) + en(o, k - 2) - en(o, k - 3) - en(o, k - 4) - en(o, k - 5)) / 3;
/* Subida del paro (media de 3 meses) desde su mínimo del último año. */
function paroEn(p, k) {
  const m3 = i => (en(p, i) + en(p, i - 1) + en(p, i - 2)) / 3;
  let min = Infinity;
  for (let i = k - 12; i <= k; i++) min = Math.min(min, m3(i));
  return m3(k) - min;
}

/* rasgos(k) → números que describen el mes k; despues(k) → "caso.variante". */
function contar({ desde, hoy, rasgos, despues, mezcla = MEZCLA, hasta = hoy - 12, salto = 0 }) {
  const meses = [];
  for (let k = desde; k <= hasta; k++) if (!salto || Math.abs(k - hoy) > salto) meses.push({ k, x: rasgos(k), y: despues(k) });
  const x0 = rasgos(hoy), esc = x0.map((_, j) => {
    const m = meses.reduce((s, q) => s + q.x[j], 0) / meses.length;
    return Math.sqrt(meses.reduce((s, q) => s + (q.x[j] - m) ** 2, 0) / meses.length) || 1;
  });
  for (const q of meses) q.d = q.x.reduce((s, v, j) => s + ((v - x0[j]) / esc[j]) ** 2, 0);
  const cerca = [...meses].sort((a, b) => a.d - b.d).slice(0, PARECIDOS);
  const cuota = (l, y) => l.filter(q => q.y.startsWith(y)).length / l.length;
  /* Pocos casos engañan: se mezclan con la frecuencia de toda la historia. */
  const p = y => (cuota(cerca, y) * cerca.length + cuota(meses, y) * mezcla) / (cerca.length + mezcla);
  return { p, normal: y => cuota(meses, y), veces: y => cerca.filter(q => q.y.startsWith(y)).length, meses, cerca };
}

function modeloEconomia(m) {
  const I = porMeses(m.ipc_us.serie), T = porMeses(m.tipos.serie), P = porMeses(m.paro.serie), C = porMeses(m.bono.curva);
  return {
    desde: nMes(m.bono.curva[0][0]) + 6, hoy: Math.min(I.fin, P.fin),
    rasgos: k => [en(I, k), tendenciaEn(I, k), en(T, k) - en(T, k - 6), en(C, k), paroEn(P, k)],
    despues: k => {
      let roto = false;
      for (let i = k + 1; i <= k + 12; i++) roto ||= paroEn(P, i) >= .5;
      const alta = en(I, k + 12) > 3, d = en(T, k + 12) - en(T, k);
      return roto ? (alta ? "roto.precios" : "roto.clasico") : alta ? (d > .25 ? "alta.sube" : "alta.quieta") : d < -.25 ? "calma.baja" : "calma.quieta";
    }
  };
}
/* Reparte un total en pasos de 5 para no aparentar una precisión que no hay:
   primero entre los casos y luego, dentro de cada uno, entre sus variantes. */
function enCincos(pesos, total) {
  const s = pesos.reduce((x, y) => x + y, 0) || 1, v = pesos.map(x => x / s * total / 5), n = v.map(Math.floor);
  let faltan = total / 5 - n.reduce((x, y) => x + y, 0);
  for (const i of v.map((_, i) => i).sort((i, j) => (v[j] - n[j]) - (v[i] - n[i]))) if (faltan-- > 0) n[i]++;
  return n.map(x => x * 5);
}
function repartir(r, casos) {
  const o = {}, t = enCincos(casos.map(c => r.p(c.id + ".")), 100);
  casos.forEach((c, i) => {
    o[c.id] = t[i];
    enCincos(c.var.map(x => r.p(x[0])), t[i]).forEach((n, j) => { o[c.var[j][0]] = n; });
  });
  return y => o[y];
}
/* Mediana del cambio de una serie en los doce meses siguientes, por caso.
   "valido" deja fuera los meses que partían de una situación distinta. */
function trasCaso(r, serie, y, valido = () => true) {
  const s = porMeses(serie), c = r.meses.filter(q => valido(q) && q.y.startsWith(y) && s.has(q.k) && s.has(q.k + 12)).map(q => (s.get(q.k + 12) / s.get(q.k) - 1) * 100).sort((a, b) => a - b);
  return c.length < 24 ? null : { mediana: c[c.length >> 1], malo: c[Math.floor(c.length / 10)], suben: c.filter(x => x > 0).length / c.length * 100, n: c.length };
}

function modeloOro(m) {
  const O = porMeses(m.precio_oro.serie), I = porMeses(m.ipc_us.serie), T = porMeses(m.tipos.serie);
  const cambio = (k, n) => (en(O, k) / en(O, k - n) - 1) * 100;
  return {
    mezcla: 60, // en el oro el parecido ayuda poco: pesa más la historia entera
    desde: nMes(m.precio_oro.serie[0][0]) + 12, hoy: Math.min(O.fin, I.fin),
    rasgos: k => [en(T, k) - en(I, k), en(T, k) - en(T, k - 6), tendenciaEn(I, k), cambio(k, 12)],
    despues: k => {
      const c = cambio(k + 12, 12), d = en(T, k + 12) - en(T, k);
      return c > 10 ? (d < -.25 ? "sube.bajan" : "sube.otros") : c < -10 ? (d > .25 ? "cae.suben" : "cae.otros") : c >= 0 ? "igual.mas" : "igual.menos";
    }
  };
}
/* Probabilidad de que la bolsa valga más dentro de un año: los meses más parecidos
   a hoy, mezclados con toda la historia. "hasta" evita usar meses sin desenlace. */
function subeBolsa(m, valor, hoy) {
  const e = modeloEconomia(m), s = porMeses(valor); hoy ??= e.hoy;
  const r = contar({ desde: e.desde, hoy, rasgos: e.rasgos, hasta: Math.min(hoy, s.fin) - 12, mezcla: MEZCLA_BOLSA, despues: k => s.get(k + 12) > s.get(k) ? "si" : "no" });
  return resumen(r, "si", s);
}
// En la bolsa el parecido con otros meses no ayuda a acertar: pesa más la historia.
const MEZCLA_BOLSA = 120;
function subeOro(m, r) {
  const s = porMeses(m.precio_oro.serie), sube = y => r.p(y);
  return { ...resumen(r, "sube.", s), p: (sube("sube.") + sube("igual.mas")) * 100, normal: (r.normal("sube.") + r.normal("igual.mas")) * 100 };
}
function resumen(r, y, s) {
  const c = r.cerca.map(q => (s.get(q.k + 12) / s.get(q.k) - 1) * 100).sort((a, b) => a - b);
  return { p: r.p(y) * 100, normal: r.normal(y) * 100, malo: c[Math.floor(c.length / 10)] };
}
