const M = window.MACRO;
const RANGOS = [["1A", 1], ["5A", 5], ["10A", 10], ["25A", 25], ["Todo", 0]];
let rango = 10, pais = "G001", EFECTOS;
const $ = id => document.getElementById(id);

function corte(serie) {
  if (!rango) return serie;
  const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - rango);
  const f = d.toISOString().slice(0, 10);
  return serie.filter(p => p[0] >= f);
}
/* Variación de reservas; descarta países sin dato reciente o sin dato inicial. */
function cambioOro(o, fin, meses) {
  const u = o.s.at(-1);
  if (ms(fin) - ms(u[0]) > 200 * 864e5) return null;
  const d = new Date(ms(fin)); d.setUTCMonth(d.getUTCMonth() - meses);
  const f = d.toISOString().slice(0, 10), ini = o.s.findLast(p => p[0] <= f);
  if (!ini || ms(f) - ms(ini[0]) > 200 * 864e5) return null;
  return { n: o.n, d: u[1] - ini[1] };
}

/* Buscador de país: sin distinguir tildes ni mayúsculas y con otros nombres habituales. */
const ALIAS = { USA: "eeuu ee.uu. usa america norteamerica", NLD: "holanda", GBR: "inglaterra gran bretaña uk", CZE: "republica checa", KOR: "corea", EZB: "bce", BIS: "bpi", IMF: "fondo monetario internacional", ARE: "eau dubai", QAT: "qatar", BLR: "belarus", G001: "total mundial", HKG: "hong kong" };
const plano = t => t.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").toLowerCase().trim();
function buscarPais(texto) {
  const q = plano(texto);
  if (!q) return [];
  return Object.entries(M.oro.paises).map(([c, o]) => {
    const n = plano(o.n), todo = " " + n + " " + plano(ALIAS[c] || "");
    return { c, n: o.n, p: n.startsWith(q) ? 0 : todo.includes(" " + q) ? 1 : 2 };
  }).filter(x => x.p < 2).sort((x, y) => x.p - y.p || x.n.localeCompare(y.n, "es")).slice(0, 6);
}
function buscador() {
  const inp = el("input", { id: "buscapais", type: "text", placeholder: "Escribe un país", "aria-label": "Escribe un país", autocomplete: "off", autocorrect: "off", spellcheck: "false", enterkeyhint: "search" });
  const lista = el("div", { class: "sug", "aria-live": "polite" }), caja = el("div", { class: "busca" }, inp, lista);
  lista.hidden = true;
  const elegir = c => { pais = c; dibujar(); };
  inp.oninput = () => {
    const r = buscarPais(inp.value);
    lista.replaceChildren(...r.map(x => { const b = el("button", { type: "button" }, x.n); b.onclick = () => elegir(x.c); return b; }));
    if (!r.length) lista.append(el("p", { class: "muted" }, "No hay datos de ese país."));
    lista.hidden = !inp.value.trim();
  };
  inp.onfocus = () => { if (inp.value.trim()) inp.oninput(); };
  inp.onkeydown = e => { if (e.key === "Enter") { const r = buscarPais(inp.value); if (r.length) elegir(r[0].c); } };
  caja.onkeydown = e => { if (e.key === "Escape") { lista.hidden = true; inp.focus(); lista.hidden = true; } };
  caja.addEventListener("focusout", e => { if (e.relatedTarget && !caja.contains(e.relatedTarget)) lista.hidden = true; });
  return caja;
}

/* Botón que abre una guía rápida; sigue abierta al cambiar de periodo. */
const guiasAbiertas = new Set();
function guia(id, puntos) {
  const b = el("button", { class: "mini", type: "button", "aria-controls": "guia-" + id }, "¿Qué indica?");
  const g = el("ul", { class: "guia", id: "guia-" + id }, ...puntos.map(([t, d]) => el("li", {}, el("b", {}, t + ": "), d)));
  const poner = () => { g.hidden = !guiasAbiertas.has(id); b.setAttribute("aria-expanded", !g.hidden); };
  b.onclick = () => { guiasAbiertas.delete(id) || guiasAbiertas.add(id); poner(); };
  poner();
  return el("div", { class: "guiacaja" }, b, g);
}

/* PER que deja por debajo esa parte de su historia; mismos cortes (20 y 80 %) que analizar(). */
function perEn(p) {
  const v = M.valor.per.map(x => x[1]).sort((a, b) => a - b);
  return num(v[Math.floor(p * v.length)], 0);
}

/* Efecto actual en lenguaje sencillo; "id" es la clave que devuelve ahora(). */
function efecto(id) {
  const [s, texto] = EFECTOS[id];
  return el("div", { class: "ahora" },
    el("p", { class: "cab" }, el("b", {}, "Ahora mismo"), s === null ? null : el("span", { class: s > 0 ? "fav" : s < 0 ? "con" : "" }, SENAL[s] + (s ? " de la bolsa" : " para la bolsa"))),
    el("p", {}, texto));
}

/* Antelación orientativa con la que cada dato suele avisar de una caída. */
const ANTELACION = {
  per: "con años de antelación, sin decir cuándo",
  infl: "con 1 a 3 años de antelación",
  tipos: "con 1 a 3 años de antelación",
  curva: "con 1 a 2 años de antelación o cuando empieza a caer",
  dos: "con 9 meses a 2 años de antelación",
  credito: "con semanas o pocos meses de antelación",
  paro: "casi sin antelación"
};

/* Avisos destacados a petición del usuario; "bl" va en blanco (negro en modo claro). */
const TICK = { curva: "tick", per: "tick", tipos: "tick bl", infl: "tick bl" };
const DETONANTE = ["dos", "infl"]; // las dos partes de «Tu señal»
const NORMAL_TITULO = { infl: "(1,5 a 2,5)" };

function tarjeta({ id, titulo, sub, series, op, expl, extra, ancha }) {
  const caja = el("div"), det = el("details", {}, el("summary", {}, "Ver los datos en tabla"));
  det.addEventListener("toggle", () => { if (det.open && det.children.length < 2) det.append(tabla(series, op)); });
  const c = el("article", { class: "card" + (ancha ? " wide" : "") },
    el("div", { class: "cardhead" }, el("div", {}, el("h2", {}, titulo, TICK[id] ? el("span", { class: TICK[id], role: "img", "aria-label": "Aviso destacado" }, " ✓") : null, NORMAL_TITULO[id] ? el("span", { class: "rango" }, " " + NORMAL_TITULO[id]) : null, ANTELACION[id] ? el("span", { class: "antes" }, ` Avisa (en caídas${["curva", "per"].includes(id) ? " fuertes" : ""}) ${ANTELACION[id]}`) : null, DETONANTE.includes(id) ? el("span", { class: "deton" }, " Combinación → detonante" + (id === "infl" ? " (la media de los últimos 3 meses sube frente a los 3 anteriores: floja, de 0,1 a 0,2; clara, más de 0,2)" : "")) : null), el("p", { class: "muted sub" }, sub)), extra),
    series.length > 1 ? el("div", { class: "legend" }, ...series.map(s => el("span", {}, el("span", { class: "key", style: "border-color:" + s.color }), s.nombre))) : null,
    caja, efecto(id), el("p", { class: "expl" }, expl), det);
  c.pintar = () => lineas(caja, series, { ...op, etiqueta: titulo });
  return c;
}

function ranking() {
  const inst = ["G001", "IMF", "BIS", "EZB"];
  const todos = Object.entries(M.oro.paises).filter(([c]) => !inst.includes(c)).map(([c, o]) => ({ c, n: o.n, v: o.s.at(-1)[1], f: o.s.at(-1)[0] })).sort((a, b) => b.v - a.v);
  const top = todos.slice(0, 20), max = top[0].v, bars = el("div", { class: "bars" });
  for (const p of top) {
    const viejo = ms(M.oro.fin) - ms(p.f) > 200 * 864e5;
    const b = el("button", { class: "bar", "aria-pressed": p.c === pais }, el("span", {}, p.n), el("span", { class: "track" }, el("i", { style: `width:calc((100% - 76px)*${p.v / max})` }), el("em", {}, num(p.v, 0) + " t" + (viejo ? " *" : ""))));
    b.onclick = () => { pais = pais === p.c ? "G001" : p.c; dibujar(); tarjetas.at(-1).scrollIntoView({ block: "center" }); };
    bars.append(b);
  }
  const t = el("table", {}, el("thead", {}, el("tr", {}, ...["País", "Toneladas", "Dato de"].map(x => el("th", {}, x)))), el("tbody", {}, ...todos.map(p => el("tr", {}, el("td", {}, p.n), el("td", {}, num(p.v)), el("td", {}, fecha(p.f))))));
  return el("article", { class: "card" }, el("h2", {}, "Quién tiene el oro"), el("p", { class: "muted sub" }, "Reservas oficiales, toneladas. Pulsa un país para ver su historia."), bars,
    el("p", { class: "muted", style: "margin-top:8px" }, "* Dato con más de medio año de antigüedad. La fecha de cada país está en la tabla."),
    el("details", {}, el("summary", {}, `Ver los ${todos.length} países`), el("div", { class: "tabla", tabindex: 0 }, t)));
}

function flujos() {
  const ini = "2000-01-01", maxM = Math.floor((ms(M.oro.fin) - ms(ini)) / 2629800000);
  const meses = Math.min(rango ? rango * 12 : 999, maxM);
  const l = Object.entries(M.oro.paises).filter(([c]) => !["G001", "IMF", "BIS", "EZB"].includes(c)).map(([, o]) => cambioOro(o, M.oro.fin, meses)).filter(x => x && Math.abs(x.d) >= .5).sort((a, b) => b.d - a.d);
  const pos = l.filter(x => x.d > 0).slice(0, 10), neg = l.filter(x => x.d < 0).slice(-10), max = Math.max(1, ...[...pos, ...neg].map(x => Math.abs(x.d)));
  const bars = el("div", { class: "bars div" });
  for (const x of [...pos, ...neg]) {
    const i = el("i", { style: `width:calc((100% - 66px)*${Math.abs(x.d) / max})` }), e = el("em", {}, (x.d > 0 ? "+" : "−") + num(Math.abs(x.d), Math.abs(x.d) < 10 ? 1 : 0) + " t");
    bars.append(el("div", { class: "bar" }, el("span", {}, x.n), el("span", { class: "track" }, x.d < 0 ? el("span", { class: "l" }, e, i) : el("span", { class: "l" }), x.d > 0 ? el("span", { class: "r" }, i, e) : el("span", { class: "r" }))));
  }
  return el("article", { class: "card" }, el("h2", {}, "Quién compra y quién vende oro"), el("p", { class: "muted sub" }, `Cambio en toneladas desde ${meses === maxM ? "2000" : "hace " + (rango === 1 ? "un año" : rango + " años")}. Hasta 10 mayores subidas y bajadas.`), bars,
    el("p", { class: "expl" }, "Solo aparecen países con datos recientes en el FMI. Algunos, como Rusia, publican con mucho retraso, y puede haber compras que no se declaran."));
}

/* Fuentes que responden pero ya no publican nada nuevo. El plazo (en días) es
   holgado: cuenta la frecuencia de cada dato y su retraso normal. Se compara con
   la última descarga, no con hoy, para no culpar a la fuente si es la app la que
   lleva días sin actualizarse. */
function fuentesParadas(m) {
  const u = s => s.at(-1)[0], ref = Date.parse(m.actualizado);
  return [
    ["tipos", "tipos de interés", m.tipos.fecha, 10],
    ["tipos", "tipo efectivo de la Fed", u(m.tipos.serie), 45],
    ["fed", "balance de la Fed", u(m.fed.serie), 21],
    ["deuda", "deuda de EE. UU.", u(m.deuda.serie), 14],
    ["ipc_us", "inflación de EE. UU.", u(m.ipc_us.serie), 110],
    ["ipc_eu", "inflación de la eurozona", u(m.ipc_eu.EA), 110],
    ["ipc_eu", "inflación de España", u(m.ipc_eu.ES), 110],
    ["oro", "oro mundial", u(m.oro.paises.G001.s), 180],
    ["precio_oro", "precio del oro", u(m.precio_oro.serie), 110],
    ["valor", "PER", u(m.valor.per), 220],
    ["valor", "beneficios empresariales", u(m.valor.benef), 220],
    ["bono", "bono a 10 años", u(m.bono.diez), 14],
    ["bono", "curva de tipos", u(m.bono.curva), 14],
    ["dos", "bono a 2 años", u(m.dos.bono), 14],
    ["paro", "paro de EE. UU.", u(m.paro.serie), 110],
    ["credito", "prima de crédito", u(m.credito.serie), 14],
    ["vix", "VIX", u(m.vix.serie), 14],
    ["dolar", "dólar", u(m.dolar.serie), 21]
  ].filter(([id, , f, max]) => !m.fallos?.includes(id) && ref - ms(f) > max * 864e5)
    .map(([, n, f]) => ({ n, f }));
}

let tarjetas = [];
function dibujar() {
  $("rangos").replaceChildren(...RANGOS.map(([t, v]) => { const b = el("button", { "aria-pressed": v === rango }, t); b.onclick = () => { rango = v; dibujar(); }; return b; }));
  const sel = el("select", { "aria-label": "País" });
  for (const [c, o] of Object.entries(M.oro.paises).sort((a, b) => (b[0] === "G001") - (a[0] === "G001") || a[1].n.localeCompare(b[1].n, "es"))) { const op = el("option", { value: c }, o.n); op.selected = c === pais; sel.append(op); }
  sel.onchange = () => { pais = sel.value; dibujar(); };
  const o = M.oro.paises[pais];
  const una = (id, titulo, sub, nombre, datos, op, expl, extra) => tarjeta({ id, titulo, sub, series: [{ nombre, color: "var(--s1)", datos: corte(datos) }], op, expl, extra });
  const bolsa = [
    una("per", `Valoración: PER de las empresas de EE. UU. (neutro: ${perEn(.5)}; normal: de ${perEn(.2)} a ${perEn(.8)})`, "Valor en bolsa dividido entre beneficios anuales. Dato trimestral.", "PER", M.valor.per, { unidad: "", dec: 1, cero: true }, "Dice cuántos años de beneficios se pagan por las empresas: cuanto más alto, más cara está la bolsa. Se calcula con cuentas oficiales de las empresas no financieras, así que no coincide con el PER del S&P 500. El neutro es el valor central desde 1947; por encima del tramo normal está cara y por debajo, barata."),
    una("benef", "Beneficios de las empresas de EE. UU.", "Después de impuestos, billones de dólares al año. Dato trimestral.", "Beneficios", M.valor.benef, { unidad: " bill. $", dec: 2, cero: true }, "A largo plazo la bolsa sigue a los beneficios. Si la bolsa sube y ellos no, lo que sube es el precio que se paga por lo mismo."),
    una("diez", "Bono de EE. UU. a 10 años", "Interés, %. Dato diario, mostrado por semanas.", "Bono a 10 años", M.bono.diez, { unidad: " %", dec: 2, dia: true, cero: true }, "Es la referencia mundial para valorar casi todo. Cuando paga mucho, compite con las acciones y encarece hipotecas y deuda."),
    una("curva", "Curva de tipos: 10 años menos 2 años", "(Suele reflejar lo que va a pasar antes que la tensión del crédito). Diferencia en puntos. Dato diario, mostrado por semanas.", "Curva", M.bono.curva, { unidad: " pt", dec: 2, dia: true, cero: true }, "Lo normal es que esté por encima de cero. Por debajo se dice que está invertida: ha precedido a la mayoría de las recesiones, aunque a veces avisa con mucha antelación o falla.", guia("curva", [["Amplio", "se espera crecimiento"], ["Plano", "dudas"], ["Inverso", "caída"]])),
    una("paro", "Paro en EE. UU.", "Porcentaje de la población activa. Dato mensual.", "Paro", M.paro.serie, { unidad: " %", dec: 1, cero: true, hueco: 45 }, "Junto con la inflación, es lo que guía a la Fed. Suele bajar despacio y subir deprisa: un repunte de medio punto ha coincidido casi siempre con una recesión."),
    una("credito", "Tensión del crédito", "Interés extra de las empresas Baa frente al bono a 10 años, en puntos. Dato diario, mostrado por semanas.", "Prima de crédito", M.credito.serie, { unidad: " pt", dec: 2, dia: true, cero: true }, "Es lo que se exige de más por prestar a empresas solventes pero con algo de riesgo. Si se dispara, los inversores temen impagos."),
    una("vix", "Miedo del mercado (VIX)", "Índice. Dato diario, mostrado por semanas.", "VIX", M.vix.serie, { unidad: "", dec: 1, dia: true, cero: true }, "Mide los vaivenes que se esperan en la bolsa de EE. UU. Por debajo de 16 hay calma; por encima de 25, nervios. Mucha calma también puede ser exceso de confianza."),
    una("dolar", "Fuerza del dólar", "Frente a las monedas de sus socios comerciales, enero de 2006 = 100. Dato diario, mostrado por semanas.", "Dólar", M.dolar.serie, { unidad: "", dec: 1, dia: true }, "Un dólar fuerte aprieta a quien debe dólares y resta valor a lo que las empresas de EE. UU. ganan fuera. La escala no empieza en cero.")
  ];
  const base = [
    tarjeta({ id: "tipos", titulo: "Tipos de interés en EE. UU. (política monetaria)", sub: el("span", {}, "Tipo efectivo de la Fed, %. Media mensual y último dato diario. ", el("span", { class: "antes" }, "(Lo normal: 3 %, de 2,5 a 4 %)")), series: [{ nombre: "Tipo efectivo", color: "var(--s1)", datos: corte(M.tipos.serie) }], op: { unidad: " %", dec: 2, cero: true }, expl: "Es el precio del dinero. Cuando sube, se encarecen hipotecas y créditos y se enfría la economía. Cuando baja, ocurre lo contrario." }),
    tarjeta({ id: "infl", titulo: "Inflación: EE. UU., eurozona y España", sub: "Subida de precios en un año, %. Dato mensual.", series: [{ nombre: "EE. UU.", color: "var(--s1)", datos: corte(M.ipc_us.serie) }, { nombre: "Eurozona", color: "var(--s2)", datos: corte(M.ipc_eu.EA) }, { nombre: "España", color: "var(--s3)", datos: corte(M.ipc_eu.ES) }], op: { unidad: " %", dec: 1, hueco: 45, cero: true }, expl: "La Fed y el BCE buscan un 2 %. EE. UU. usa su IPC y Europa el índice armonizado, así que no son idénticos. EE. UU. no publicó el IPC de octubre de 2025, así que la línea se corta ahí y un año después." }),
    tarjeta({ id: "dos", ancha: true, titulo: "Hacia dónde van los tipos: bono a 2 años y Fed", sub: "(Suele avisar antes de que la Fed mueva los tipos). Interés, %. Dato diario, mostrado por semanas.", series: [{ nombre: "Bono a 2 años", color: "var(--s1)", datos: corte(M.dos.bono) }, { nombre: "Tipo de la Fed", color: "var(--s2)", datos: corte(M.dos.fed) }], op: { unidad: " %", dec: 2, dia: true, cero: true },
      extra: guia("dos", [["Bono por encima de la Fed", "se esperan subidas de tipos; sin aviso de caídas"], ["Casi juntos", "sin grandes cambios"], ["Bono por debajo de la Fed", "se esperan bajadas; aviso de caídas"]]), expl: "El bono a 2 años refleja lo que los inversores creen que hará la Fed en los próximos dos años. No siempre aciertan: a veces esperan cambios que llegan tarde o no llegan." }),
    tarjeta({ id: "fed", titulo: "Inyección de liquidez: balance de la Fed", sub: "Billones de dólares (millones de millones). Dato semanal.", series: [{ nombre: "Balance de la Fed", color: "var(--s1)", datos: corte(M.fed.serie) }], op: { unidad: " bill. $", dec: 2, dia: true, cero: true }, expl: "Aquí se ve la inyección de verdad. Cuando la Fed compra deuda crea dinero y la línea sube. Cuando deja que venza, lo retira y la línea baja." }),
    tarjeta({ id: "deuda", titulo: "Emisión de deuda de EE. UU.", sub: "Deuda pública total, billones de dólares. Dato diario, mostrado por semanas.", series: [{ nombre: "Deuda total", color: "var(--s1)", datos: corte(M.deuda.serie) }], op: { unidad: " bill. $", dec: 2, dia: true, cero: true }, expl: "Emitir deuda no crea dinero por sí solo: el Estado lo toma de los inversores y lo gasta. Se convierte en liquidez nueva cuando la Fed compra esa deuda, por eso conviene mirar los dos gráficos juntos." }),
    tarjeta({ id: "oro", ancha: true, titulo: "Oro en reservas oficiales: " + o.n, sub: "Toneladas. Dato trimestral y último mes publicado, desde 2000.", series: [{ nombre: o.n, color: "var(--s1)", datos: corte(o.s) }], op: { unidad: " t", dec: 1 }, extra: el("div", { class: "elige" }, buscador(), sel), expl: "Es el oro de bancos centrales y organismos, no el de particulares ni joyería. El total mundial incluye al FMI y otras instituciones. La escala no empieza en cero, para que se aprecien los cambios." })
  ];
  const oroG = base.pop(), grupo = t => el("h2", { class: "grupo" }, t);
  tarjetas = [...base, ...bolsa, oroG];
  $("graficos").replaceChildren(grupo("Dinero, precios y deuda"), ...base, grupo("Lo que mueve la bolsa"), ...bolsa, grupo("Oro"), oroG, ranking(), flujos());
  tarjetas.forEach(t => t.pintar());
}

/* Plan de compras del usuario. Pasa a conservador si las señales 1 y 3 se han encendido en los dos últimos años. */
const PLAN = [["Cae más del 10 %", "un 20 % del dinero al mes, 3 veces, hasta llegar al −20 %"], ["Cae un 30 %", "otro 20 %"], ["Cae un 39 %", "el último 20 %"]];
function estrategia(u1, u3) {
  const d = new Date(M.dos.bono.at(-1)[0].slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 24);
  const lim = d.toISOString().slice(0, 7), r1 = !!u1 && u1 >= lim, r3 = !!u3 && u3 >= lim, cons = r1 && r3;
  const est = (n, ok, u) => `señal ${n} ${ok ? "sí" : "no"}${u ? ` (última vez: ${fecha(u + "-01")})` : ""}`;
  document.querySelector(".estrategia")?.remove();
  $("kpis").after(el("section", { class: "senal estrategia" + (cons ? " on" : ""), "aria-label": "Estrategia de caídas" },
    el("p", { class: "cab" }, el("b", {}, "Estrategia de caídas"), el("b", { class: "luz" }, cons ? "● Mucho más conservador" : "○ Normal")),
    el("ul", {}, ...PLAN.map(([c, q]) => el("li", {}, el("b", {}, c + ": "), q + "."))),
    el("p", { class: cons ? "aviso" : "" }, el("b", {}, "Si se encienden las señales 1 y 3: "), "mucho más conservador. Meter menos al principio y guardar más para el 30 % y el 39 %."),
    el("p", { class: "muted" }, `En los 2 últimos años: ${est(1, r1, u1)}, ${est(3, r3, u3)}. Las caídas se cuentan desde el máximo de la bolsa.`)));
}

function senal() {
  const s = senalEn(M, M.dos.bono.at(-1)[0].slice(0, 7)), u = ultimaSenal(M);
  const c = M.bono.curva.at(-1)[1], inv = M.bono.curva.filter(p => p[1] < 0).at(-1);
  const fila = (ok, t, d) => el("li", { class: ok ? "si" : "" }, el("b", {}, (ok ? "✓ " : "✗ ") + t), " " + d);
  const caja = (titulo, on, filas, nota, fuerza = "") => el("section", { class: "senal" + (on ? " on" : ""), "aria-label": titulo },
    el("p", { class: "cab" }, el("b", {}, titulo), el("b", { class: "luz" }, on ? "● Encendida" + fuerza : "○ Apagada")),
    el("ul", {}, ...filas), el("p", { class: "muted" }, nota));
  document.querySelectorAll(".senales").forEach(e => e.remove());
  const t = senal3En(M, M.bono.diez.at(-1)[0].slice(0, 7)), ut = ultimaSenal(M, senal3En);
  const pone = (ok, d) => (ok ? "Se cumple: " : "No se cumple: ") + d;
  $("kpis").after(el("div", { class: "senales" },
    caja("Tu señal 1: inflación y bono a 2 años", s.on, [
      fila(s.infl, "La inflación de EE. UU. se acelera.", `${s.infl ? "Se cumple" : "No se cumple"}: ${conSigno(s.dInfl, 2)} puntos${s.clara ? " (clara, más de 0,2)" : s.infl ? " (floja, entre 0,1 y 0,2)" : ", y hace falta más de 0,1"}.`),
      fila(s.bono, "El bono a 2 años paga menos que la Fed.", s.bono ? `Se cumple: paga ${num(-s.dif, 2)} puntos menos.` : `No se cumple: paga ${num(Math.abs(s.dif), 2)} puntos ${s.dif < 0 ? "menos, y hacen falta más de 0,25" : "más"}.`)],
      "Se enciende cuando coinciden las dos." + (u && !s.on ? ` Última vez: ${fecha(u + "-01")}.` : "") + " No garantiza una caída.", s.clara ? " (clara)" : " (floja)"),
    caja("Tu señal 2: curva de tipos (10 años menos 2 años)", c < 0, [
      fila(c < 0, "La curva está invertida (por debajo de 0).", (c < 0 ? "Se cumple: está en " : "No se cumple: está en ") + conSigno(c, 2) + ".")],
      "Se enciende cuando baja de 0." + (inv && c >= 0 ? ` Última vez: ${fecha(inv[0])}.` : "") + " Aunque se apague, el riesgo puede seguir unos 2 años. No garantiza una caída.")),
    el("div", { class: "senales" },
    caja("Tu señal 3: inflación y bono a 10 años", t.on, [
      fila(t.alza > 1, "La inflación de EE. UU. es más de 1 punto más alta que hace un año.", pone(t.alza > 1, `${num(t.hoy)} % frente a ${num(t.antes)} % (${conSigno(t.alza, 1)}).`)),
      fila(t.dInfl > .1, "La inflación de EE. UU. se acelera.", pone(t.dInfl > .1, `${conSigno(t.dInfl, 2)} puntos${t.dInfl > .2 ? " (clara, más de 0,2)" : t.dInfl > .1 ? " (floja, entre 0,1 y 0,2)" : ", y hace falta más de 0,1"}.`)),
      fila(t.d10 > .5, "El bono a 10 años paga más de 0,5 puntos más que hace un año.", pone(t.d10 > .5, `${conSigno(t.d10, 2)} puntos.`))],
      "Se enciende cuando coinciden las tres." + (ut && !t.on ? ` Última vez: ${fecha(ut + "-01")}.` : "") + " Es de apoyo, menos fiable que la señal 1. No garantiza una caída.")));
  estrategia(u, ut);
}

function kpis() {
  const u = s => s.at(-1), k = (n, v, d) => el("div", { class: "kpi" }, el("span", {}, n), el("b", {}, v), el("span", {}, d));
  const w = M.oro.paises.G001.s, [b, a] = M.tipos.rango;
  $("kpis").replaceChildren(
    k("Tipos de la Fed", `${num(b, 2)}–${num(a, 2)} %`, fecha(M.tipos.fecha, 1)),
    k("Inflación EE. UU.", num(u(M.ipc_us.serie)[1]) + " %", fecha(u(M.ipc_us.serie)[0])),
    k("Inflación eurozona", num(u(M.ipc_eu.EA)[1]) + " %", fecha(u(M.ipc_eu.EA)[0])),
    k("Inflación España", num(u(M.ipc_eu.ES)[1]) + " %", fecha(u(M.ipc_eu.ES)[0])),
    k("Deuda de EE. UU.", num(u(M.deuda.serie)[1]) + " bill. $", fecha(u(M.deuda.serie)[0], 1)),
    k("Oro oficial mundial", num(u(w)[1], 0) + " t", fecha(u(w)[0])),
    k("Bono a 10 años", num(u(M.bono.diez)[1], 2) + " %", fecha(u(M.bono.diez)[0], 1)),
    k("Curva (10 − 2 años)", conSigno(u(M.bono.curva)[1], 2) + " pt", fecha(u(M.bono.curva)[0], 1)),
    k("Paro EE. UU.", num(u(M.paro.serie)[1]) + " %", fecha(u(M.paro.serie)[0])),
    k("PER empresas EE. UU.", num(u(M.valor.per)[1]), fecha(u(M.valor.per)[0])),
    k("Prima de crédito", num(u(M.credito.serie)[1], 2) + " pt", fecha(u(M.credito.serie)[0], 1)),
    k("Miedo (VIX)", num(u(M.vix.serie)[1]), fecha(u(M.vix.serie)[0], 1)));
}

if (!M) {
  $("aviso").hidden = false; $("aviso").textContent = "No se han podido cargar los datos. Comprueba la conexión y recarga la página."; $("generar").disabled = true;
} else {
  const act = new Date(M.actualizado), horas = (Date.now() - act) / 36e5;
  $("estado").textContent = "Datos comprobados el " + act.toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const N = { tipos: "tipos de interés", fed: "balance de la Fed", deuda: "deuda", ipc_us: "inflación de EE. UU.", ipc_eu: "inflación europea", oro: "oro", precio_oro: "precio del oro", valor: "beneficios y PER", bono: "bono a 10 años y curva", dos: "bono a 2 años", paro: "paro", credito: "prima de crédito", vix: "VIX", dolar: "dólar" }, av = [];
  if (horas > 72) av.push(`Los datos llevan ${Math.floor(horas / 24)} días sin actualizarse.`);
  if (M.fallos?.length) av.push("En la última actualización no respondió la fuente de: " + M.fallos.map(f => N[f]).join(", ") + ". Se muestra el dato anterior.");
  const paradas = fuentesParadas(M);
  if (paradas.length) av.push("Sin datos nuevos desde hace más de lo normal: " + paradas.map(p => `${p.n} (último dato: ${fecha(p.f)})`).join(", ") + ". Puede ser un retraso o que la fuente haya cambiado de dirección; si dura, hay que revisar scripts/actualizar.py.");
  if (av.length) { $("aviso").hidden = false; $("aviso").textContent = av.join(" "); }
  EFECTOS = ahora(analizar(M));
  kpis(); senal(); dibujar();
  $("generar").onclick = () => { const p = $("panorama"); pintarPanorama(p, M); p.hidden = false; p.focus({ preventScroll: true }); p.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
  let ancho = innerWidth, espera;
  addEventListener("resize", () => { if (innerWidth === ancho) return; ancho = innerWidth; clearTimeout(espera); espera = setTimeout(() => tarjetas.forEach(t => t.pintar()), 120); });
  addEventListener("scroll", () => { $("tip").hidden = true; }, { passive: true });
  const abierta = Date.now(); // si la app se queda abierta en el móvil, recarga al volver
  document.addEventListener("visibilitychange", () => { if (!document.hidden && navigator.onLine && Date.now() - abierta > 6 * 36e5) location.reload(); });
}
try { if (location.protocol.startsWith("http")) navigator.serviceWorker?.register("sw.js").catch(() => {}); } catch { /* sin modo sin conexión */ }
