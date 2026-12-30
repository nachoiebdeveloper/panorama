/* Genera la explicación a partir de los datos, con reglas fijas y visibles.
   No usa inteligencia artificial: mismos datos, misma lectura. */
function hace(serie, meses) { // último valor en o antes de N meses atrás
  const d = new Date(ms(serie.at(-1)[0])); d.setUTCMonth(d.getUTCMonth() - meses);
  const f = d.toISOString().slice(0, 10);
  return serie.findLast(p => p[0] <= f) ?? serie[0];
}
const media = a => a.reduce((s, x) => s + x[1], 0) / a.length;
/* Media de los 3 últimos meses frente a los 3 anteriores, según el calendario
   (si falta un mes publicado, se usa la media de los disponibles). */
function tendenciaInfl(serie) {
  const u = serie.at(-1)[0], n = +u.slice(0, 4) * 12 + +u.slice(5, 7);
  const dist = p => n - (+p[0].slice(0, 4) * 12 + +p[0].slice(5, 7));
  return media(serie.filter(p => dist(p) < 3)) - media(serie.filter(p => dist(p) >= 3 && dist(p) < 6));
}
const signo = (v, umbral) => v > umbral ? 1 : v < -umbral ? -1 : 0;
const tope = v => Math.max(-1, Math.min(1, v));
/* Qué porcentaje de su propia historia queda por debajo del valor. */
const percentil = (serie, v) => serie.filter(p => p[1] < v).length / serie.length * 100;
/* Cuánto ha subido el paro (media de 3 datos) desde su mínimo del último año. */
function subidaParo(serie) {
  const m3 = serie.slice(-15).map((_, i, a) => i < 2 ? null : media(a.slice(i - 2, i + 1))).filter(x => x !== null);
  return m3.at(-1) - Math.min(...m3);
}
const SENAL = { 1: "▲ A favor", 0: "● Neutral", "-1": "▼ En contra" };
const FLECHA = { 1: "↑ Sube", 0: "→ Estable", "-1": "↓ Baja" };

function analizar(m) {
  const infl = m.ipc_us.serie.at(-1)[1], dInfl = tendenciaInfl(m.ipc_us.serie);
  const tipo = m.tipos.serie.at(-1)[1], dTipo = tipo - hace(m.tipos.serie, 6)[1];
  const fed = m.fed.serie.at(-1)[1], dFed = (fed / hace(m.fed.serie, 6)[1] - 1) * 100;
  const deuda = m.deuda.serie.at(-1)[1], d12 = deuda - hace(m.deuda.serie, 12)[1], dDeuda = d12 / (deuda - d12) * 100;
  const w = m.oro.paises.G001.s, oro = w.at(-1)[1], dOro = oro - hace(w, 12)[1];
  const ea = m.ipc_eu.EA, es = m.ipc_eu.ES, ult = s => s.at(-1)[1];
  const per = ult(m.valor.per), perPct = percentil(m.valor.per, per);
  const benef = ult(m.valor.benef), dBenef = (benef / hace(m.valor.benef, 12)[1] - 1) * 100;
  const diez = ult(m.bono.diez), dDiez = diez - hace(m.bono.diez, 6)[1], curva = ult(m.bono.curva);
  const dos = ult(m.dos.bono), dDos = dos - ult(m.dos.fed), sDos = signo(dDos, .25);
  const dCurva = curva - hace(m.bono.curva, 6)[1], h24 = hace(m.bono.curva, 24)[0], curvaInv = m.bono.curva.some(p => p[0] >= h24 && p[1] < 0);
  const paro = ult(m.paro.serie), dParo = subidaParo(m.paro.serie);
  const cred = ult(m.credito.serie), dCred = cred - hace(m.credito.serie, 6)[1], credPct = percentil(m.credito.serie, cred);
  const vix = media(m.vix.serie.slice(-4)), dDolar = (ult(m.dolar.serie) / hace(m.dolar.serie, 6)[1] - 1) * 100;
  const po = m.precio_oro.serie, precio = ult(po), maxOro = Math.max(...po.map(p => p[1]));
  return { precio, cOro: (precio / hace(po, 12)[1] - 1) * 100, subeOro5: (precio / hace(po, 60)[1] - 1) * 100, bajoMax: (1 - precio / maxOro) * 100,
    infl, dInfl, sInfl: signo(dInfl, .2), tipo, dTipo, sTipo: signo(dTipo, .15), real: tipo - infl,
    fed, dFed, sFed: signo(dFed, 1), deuda, d12, dDeuda, oro, dOro, sOro: signo(dOro, 50),
    per, perPct, benef, dBenef, sBenef: signo(dBenef, 3), sPer: perPct >= 80 ? -1 : perPct <= 20 ? 1 : 0, rent: 100 / per,
    diez, dDiez, sDiez: signo(dDiez, .3), curva, dCurva, sCurva: signo(dCurva, .2), curvaInv, dos, dDos, sDos, paro, dParo, cred, dCred, sCred: signo(dCred, .3), credPct, vix, dDolar, sDolar: signo(dDolar, 3),
    ea: ea.at(-1)[1], sEa: signo(tendenciaInfl(ea), .2), es: es.at(-1)[1], sEs: signo(tendenciaInfl(es), .2) };
}

function regimen(a) {
  const alta = a.infl >= 3;
  if (a.sTipo > 0) return a.sInfl > 0 || alta
    ? ["La Fed pisa el freno porque la inflación aprieta", "El dinero se encarece para enfriar los precios. Es la fase en la que más suelen sufrir las empresas endeudadas y las que cotizan a precios altos."]
    : ["La Fed sube tipos con la inflación bajo control", "Suele indicar una economía fuerte. El dinero se encarece, pero parte de una posición sana."];
  if (a.sTipo < 0) return alta
    ? ["La Fed abarata el dinero con la inflación todavía alta", "Da oxígeno a la economía y a la bolsa a corto plazo, con el riesgo de que los precios se reaviven."]
    : ["La Fed abarata el dinero", "Con la inflación contenida hay margen para bajar tipos. Suele ayudar a la bolsa, salvo que las bajadas respondan a una recesión."];
  if (a.sInfl > 0 && alta) return ["La inflación sube y la Fed todavía no se mueve", "Si los precios no se calman solos, crece la presión para subir tipos."];
  if (a.sInfl < 0) return ["Los precios se enfrían y la Fed espera", "Si la tendencia sigue, se abre la puerta a bajar tipos."];
  return alta ? ["Compás de espera con la inflación aún alta", "La Fed mantiene los tipos hasta ver que los precios ceden."]
    : ["Equilibrio: precios y tipos estables", "Sin presiones claras. En estas fases pesan más los beneficios de las empresas."];
}

const tension = a => a.sCred > 0 || a.credPct >= 80;
/* Con la Fed recortando en plena tensión, el bono a 2 años queda por encima de
   ella sin que se esperen subidas (pasó en octubre de 2008). */
const dosDudoso = a => a.sDos > 0 && a.sTipo < 0 && tension(a);
function esperaTipos(a) {
  if (dosDudoso(a)) return "El bono a 2 años está por encima del tipo de la Fed, pero con tanta tensión en el crédito ese aviso es poco fiable.";
  return "El bono a 2 años apunta a que " + (a.sDos > 0 ? (a.sTipo > 0 ? "todavía quedan subidas." : "lo próximo serían subidas de tipos.")
    : a.sDos < 0 ? (a.sTipo > 0 ? "la Fed acabará dando marcha atrás y bajando tipos." : a.sTipo < 0 ? "seguirán las bajadas." : "lo próximo serían bajadas de tipos.")
    : "los tipos no cambiarán mucho.");
}

/* Señales ordenadas de la que suele avisar antes a la que avisa después. */
function avisos(a) {
  const pt = (v, d = 2) => num(Math.abs(v), d), paroMal = a.dParo >= .5, pronto = a.curva < 0 || a.curvaInv, tarde = tension(a) || paroMal;
  const pasos = [
    ["Bono a 2 años", "Avisa de los tipos", dosDudoso(a) ? "Poco fiable ahora" : a.sDos > 0 ? "Se esperan subidas" : a.sDos < 0 ? "Se esperan bajadas" : "Sin grandes cambios", false,
      `Paga un ${num(a.dos, 2)} %, ` + (Math.abs(a.dDos) < .005 ? "igual que la Fed." : `${pt(a.dDos)} puntos ${a.dDos > 0 ? "más" : "menos"} que la Fed.`)],
    ["Curva de tipos", "Avisa de la economía", a.curva < 0 ? "Invertida: se teme una caída" : a.curva < .5 ? "Casi plana: dudas" : a.curvaInv ? "Amplia, pero tras invertirse: ojo" : "Amplia: se espera crecimiento", a.curva < 0,
      `Está en ${conSigno(a.curva, 2)} puntos y en seis meses ${a.sCurva > 0 ? "se ha ampliado" : a.sCurva < 0 ? "se ha estrechado" : "apenas ha cambiado"}.` + (a.curva >= 0 && a.curvaInv ? " Estuvo invertida en los dos últimos años, y a veces se amplía justo antes de una recesión o durante ella." : "")],
    ["Tensión del crédito", "Avisa cuando el problema se acerca", tension(a) ? "Hay tensión" : a.credPct <= 50 ? "Sin tensión" : "Nivel intermedio", tension(a),
      `Las empresas pagan ${num(a.cred, 2)} puntos más que el Estado.`],
    ["Paro", "Confirma que ya ha llegado", paroMal ? "Sube con fuerza" : a.dParo > .2 ? "Repunta algo" : "Estable", paroMal,
      `Está en el ${num(a.paro)} %.`]
  ];
  const lectura = pronto && tarde ? "Coinciden los avisos tempranos y los tardíos. Es la combinación más preocupante, y suele verse cerca de una recesión o ya dentro de ella."
    : pronto ? "El aviso temprano se ha encendido, pero el crédito y el paro no lo confirman. Puede ser cuestión de tiempo o una falsa alarma."
    : tarde ? "El crédito o el paro ya muestran problemas sin que la curva avisara antes. Suele pasar con golpes inesperados."
    : a.curva < .5 ? "Ninguna de las señales da la alarma de recesión, pero la curva tiene poco margen: es la primera que conviene mirar."
    : "Ninguna de las señales da la alarma de recesión.";
  return { pasos, lectura };
}

function vientos(a) {
  return [
    ["Tipos de interés", -a.sTipo, a.sTipo > 0 ? "Suben: financiarse cuesta más y los bonos compiten con las acciones." : a.sTipo < 0 ? "Bajan: financiarse es más barato y los bonos atraen menos dinero." : "Sin cambios relevantes en seis meses."],
    ["Inflación EE. UU.", a.sInfl > 0 || a.infl >= 4 ? -1 : a.sInfl < 0 || a.infl <= 2.5 ? 1 : 0, `Está en el ${num(a.infl)} %, frente al objetivo del 2 % que persigue la Fed` + (a.sInfl > 0 ? ", y se acelera: aleja las bajadas de tipos." : a.sInfl < 0 ? (a.infl >= 4 ? ", y se modera, pero sigue demasiado alta." : ", y se modera: da margen para bajar tipos.") : ", sin tendencia clara.")],
    ["Liquidez de la Fed", a.sFed, `El balance varía un ${conSigno(a.dFed)} % en seis meses. ` + (a.sFed > 0 ? "La Fed mete dinero en el sistema." : a.sFed < 0 ? "La Fed retira dinero del sistema." : "Ni mete ni retira dinero de forma apreciable.")],
    ["Deuda pública", a.dDeuda > 5 && a.sFed <= 0 ? -1 : 0, `Crece un ${num(a.dDeuda)} % en un año. ` + (a.sFed <= 0 ? (a.dDeuda > 5 ? "Como la Fed no la absorbe, los inversores tienen que financiarla y ese dinero no va a otros activos." : "Es un ritmo que el mercado suele absorber sin problemas.") : "La Fed absorbe parte, lo que alivia al mercado.")],
    ["Beneficios y PER", tope(a.sBenef + a.sPer), `Los beneficios varían un ${conSigno(a.dBenef)} % en un año. El PER es ${num(a.per)}, más alto que en el ${num(a.perPct, 0)} % de su historia desde 1947: ` + (a.sPer < 0 ? "la bolsa está cara y tiene poco margen para decepciones." : a.sPer > 0 ? "la bolsa está barata para lo que ha sido." : "ni cara ni barata para lo que ha sido.") + (a.sBenef * a.sPer < 0 ? " Una cosa compensa la otra." : "")],
    ["Bono y curva", tope(-a.sDiez + (a.curva < 0 ? -1 : 0)), `El bono a 10 años paga un ${num(a.diez, 2)} % (${conSigno(a.dDiez, 2)} puntos en seis meses). ` + (a.curva < 0 ? "La curva está invertida, una señal que suele anticipar recesiones." : a.curva < .5 ? `La curva es casi plana (${conSigno(a.curva, 2)} puntos): no da la alarma, pero refleja dudas.` : "La curva no está invertida.")],
    ["Bono a 2 años", 0, `Paga un ${num(a.dos, 2)} %, ` + (Math.abs(a.dDos) < .005 ? "igual que la Fed. " : `${num(Math.abs(a.dDos), 2)} puntos ${a.dDos > 0 ? "más" : "menos"} que la Fed. `) + (dosDudoso(a) ? "Con tanta tensión en el crédito, este aviso es poco fiable." : a.sDos > 0 ? "Tiene dos caras: lo malo es que se esperan tipos más altos; lo bueno, que no avisa de recesión." : a.sDos < 0 ? "Tiene dos caras: lo bueno es que se esperan tipos más bajos; lo malo, que suele pasar antes de una recesión." : "No espera grandes cambios.")],
    ["Paro", a.dParo >= .5 ? -1 : a.dParo <= .2 ? 1 : 0, `Está en el ${num(a.paro)} %. ` + (a.dParo >= .5 ? `Ha subido ${num(a.dParo)} puntos desde su mínimo del último año, lo que suele coincidir con recesiones.` : a.dParo <= .2 ? "Está cerca de su mínimo del último año: no hay señal de recesión por este lado." : "Repunta algo desde su mínimo del último año: conviene vigilarlo.")],
    ["Crédito", a.sCred > 0 || a.credPct >= 80 ? -1 : a.credPct <= 50 ? 1 : 0, `Las empresas Baa pagan ${num(a.cred, 2)} puntos más que el Estado (${conSigno(a.dCred, 2)} en seis meses). ` + (a.sCred > 0 || a.credPct >= 80 ? "Los inversores empiezan a temer impagos." : a.credPct <= 50 ? "Es menos de lo habitual: no se ve tensión." : "Es un nivel intermedio.")],
    ["Miedo y dólar", tope((a.vix > 25 ? -1 : a.vix < 16 ? 1 : 0) - a.sDolar), `El VIX ronda ${num(a.vix)} de media en cuatro semanas: ${a.vix > 25 ? "hay nervios" : a.vix < 16 ? "hay calma" : "nivel normal"}. El dólar ` + (a.sDolar > 0 ? "se fortalece, y eso aprieta al resto del mundo." : a.sDolar < 0 ? "se debilita, y eso da aire al resto del mundo." : "apenas cambia en seis meses.")]
  ];
}

/* "Ahora mismo": qué efecto tiene cada dato hoy, sin tecnicismos.
   Devuelve [señal para la bolsa, texto]; usa los mismos umbrales que vientos(). */
function ahora(a) {
  const v = Object.fromEntries(vientos(a).map(x => [x[0], x[1]]));
  const e = (s, sube, igual, baja) => s > 0 ? sube : s < 0 ? baja : igual;
  return {
    tipos: [v["Tipos de interés"], e(a.sTipo,
      "Pedir dinero prestado sale más caro que hace seis meses. Familias y empresas suelen gastar menos, y eso acaba frenando las ventas.",
      "Pedir dinero prestado cuesta casi lo mismo que hace seis meses, así que este factor no cambia el paso de la economía.",
      "Pedir dinero prestado sale más barato que hace seis meses. Eso anima a comprar, invertir y contratar.")],
    // Sin señal propia: los tipos ya cuentan en el total.
    dos: [null, `El bono a 2 años paga un ${num(a.dos, 2)} %, ` + (Math.abs(a.dDos) < .005 ? "lo mismo que" : `${num(Math.abs(a.dDos), 2)} puntos ${a.dDos > 0 ? "más" : "menos"} que`) + " el tipo de la Fed. " + (dosDudoso(a) ? "Con tanta tensión en el crédito, este aviso es poco fiable." : e(a.sDos,
      "El mercado parece esperar que la Fed suba tipos, y eso suele frenar a la bolsa.",
      "El mercado no parece esperar grandes cambios de tipos.",
      "El mercado parece esperar que la Fed baje tipos. Ayuda a la bolsa, salvo que sea porque viene una recesión."))],
    infl: [v["Inflación EE. UU."], `Lo que en EE. UU. costaba 100 hace un año cuesta ahora ${num(100 + a.infl)}; en España, ${num(100 + a.es)}. ` + (v["Inflación EE. UU."] < 0
      ? "Los precios corren demasiado, y por eso la Fed tiene difícil abaratar el dinero." : v["Inflación EE. UU."] > 0
      ? "En EE. UU. la presión afloja, y eso deja a la Fed margen para abaratar el dinero." : "En EE. UU. sigue por encima de lo deseado, sin ir claramente a mejor ni a peor.")],
    fed: [v["Liquidez de la Fed"], e(a.sFed,
      "La Fed está metiendo dinero en el sistema. Parte suele acabar en la bolsa y la empuja hacia arriba.",
      "La Fed ni mete ni saca dinero de forma apreciable. La bolsa no recibe ese empujón extra, pero tampoco se lo quitan.",
      "La Fed está sacando dinero del sistema. Queda menos para comprar acciones y otros activos.")],
    deuda: [v["Deuda pública"], a.d12 <= 0 ? "EE. UU. debe menos que hace un año, algo poco habitual: compite menos por el dinero de los inversores."
      : `EE. UU. debe ${num(a.d12, 1)} billones de dólares más que hace un año. ` + (v["Deuda pública"] < 0
      ? "Para que alguien le preste tanto, compite por el dinero de los inversores, que así ponen menos en otras cosas." : "Por ahora el mercado lo puede absorber sin que se note mucho en la bolsa.")],
    per: [a.sPer, `Quien compra hoy paga unos ${num(a.per, 0)} dólares por cada dólar que las empresas ganan al año. ` + (a.sPer < 0
      ? "Es caro comparado con el pasado: una mala noticia puede hacer más daño." : a.sPer > 0
      ? "Es barato comparado con el pasado: hay más colchón si algo sale mal." : "Es un precio normal comparado con el pasado.")],
    benef: [a.sBenef, e(a.sBenef,
      "Las empresas ganan más que hace un año. Es el mejor apoyo que puede tener la bolsa, porque justifica pagar más por ellas.",
      "Las empresas ganan más o menos lo mismo que hace un año. La bolsa tiene pocos motivos nuevos para subir por este lado.",
      "Las empresas ganan menos que hace un año. Si dura, cuesta justificar el precio de sus acciones.")],
    diez: [a.sDiez ? -a.sDiez : 0, `Prestar dinero a EE. UU. durante diez años da un ${num(a.diez, 1)} % anual. ` + e(a.sDiez,
      "Paga más que hace seis meses, así que hay menos motivos para arriesgarse en bolsa. También encarece las hipotecas.",
      "Paga parecido a hace seis meses, así que no cambia mucho el atractivo de la bolsa.",
      "Paga menos que hace seis meses, así que la bolsa resulta más atractiva en comparación.")],
    curva: [a.curva < 0 ? -1 : 0, a.curva < 0
      ? "Prestar a 2 años paga más que prestar a 10. No es lo normal: los inversores esperan que la economía empeore."
      : a.curva < .5 ? "Prestar a 10 años paga solo un poco más que prestar a 2. No hay alarma, pero el margen es pequeño."
      : "Prestar a 10 años paga más que prestar a 2, como es normal. No hay señal de alarma."],
    paro: [v["Paro"], `De cada 100 personas que trabajan o buscan empleo en EE. UU., unas ${num(a.paro, 0)} no lo encuentran. ` + (v["Paro"] < 0
      ? "Está subiendo deprisa: la gente gasta menos y las empresas venden menos." : v["Paro"] > 0
      ? "El empleo aguanta, y eso ayuda a que la gente siga gastando y las empresas vendiendo." : "Empieza a subir un poco: todavía no es grave, pero conviene mirarlo.")],
    credito: [v["Crédito"], v["Crédito"] < 0
      ? "A las empresas les cuesta más que les presten, porque hay miedo a que alguna no pague. Suele ser mala señal para la bolsa."
      : v["Crédito"] > 0 ? "Los inversores prestan a las empresas con confianza. No se ve miedo a una ola de impagos."
      : "Los inversores prestan a las empresas con cierta cautela, pero sin miedo."],
    vix: [a.vix > 25 ? -1 : a.vix < 16 ? 1 : 0, a.vix > 25
      ? "Hay nervios: son normales las subidas y bajadas bruscas de un día para otro."
      : a.vix < 16 ? "Hay calma: no se esperan grandes sustos. Ojo, porque la calma puede acabar de golpe."
      : "Ambiente normal en el último mes: puede haber días movidos, pero no hay pánico."],
    dolar: [a.sDolar ? -a.sDolar : 0, e(a.sDolar,
      "El dólar se ha encarecido. Las empresas de EE. UU. ganan menos con lo que venden fuera, y para un europeo es más caro comprar en dólares.",
      "El dólar está casi igual que hace seis meses, así que ni ayuda ni estorba.",
      "El dólar se ha abaratado. Las empresas de EE. UU. ganan más con lo que venden fuera, y para un europeo es más barato comprar en dólares.")],
    oro: [null, e(a.sOro,
      "Los bancos centrales guardan más oro que hace un año. Lo hacen para protegerse de la inflación, de las crisis y de depender demasiado del dólar.",
      "Los bancos centrales guardan casi el mismo oro que hace un año.",
      "Los bancos centrales guardan menos oro que hace un año.")]
  };
}

const frases = l => l.filter(([si]) => si).map(([, t]) => t);

/* Importancia de cada dato: 1 mucha, 2 media, 3 poca. Sale de medir, mes a mes
   desde 1976 (o desde que hay datos), cuánto se relacionó con que el paro se
   disparara en los doce meses siguientes (correlación de rangos): 1 = 0,3 o más
   (bono a 2 años frente a la Fed 0,52; paro 0,45; curva 0,36), 2 = de 0,1 a 0,3
   (inflación 0,22; balance de la Fed 0,21; beneficios 0,19; VIX 0,18; dólar
   0,16; tipos 0,14), 3 = menos de 0,1 (PER, crédito y deuda 0,09; bono a 10 años 0,03). */
const NIVEL = { 1: "Muy importantes", 2: "Importantes", 3: "Poco importantes" };
const dato = (n, t) => el("b", { class: "imp" + n }, t);
/* Color del título en las tablas. En la bolsa, la medida de arriba (si la fila une
   dos datos, manda el más importante). En el oro, cuánto se movió cada dato a la vez
   que su precio, en periodos de 12 meses desde 1993 (dólar, desde 2006): dólar -0,53 y deuda 0,50;
   tipos menos inflación -0,17, tipos -0,21 e inflación 0,19; miedo 0,04. Los bancos
   centrales dan -0,14, al revés de lo esperable: no hay una relación clara. */
const PESO_BOLSA = { "Paro": 1, "Bono a 2 años": 1, "Bono y curva": 1, "Tipos de interés": 2, "Inflación EE. UU.": 2, "Liquidez de la Fed": 2, "Beneficios y PER": 2, "Miedo y dólar": 2, "Deuda pública": 3, "Crédito": 3 };
const PESO_ORO = { "Dólar": 1, "Deuda pública": 1, "Tipos menos inflación": 2, "Tipos de interés": 2, "Inflación EE. UU.": 2, "Bancos centrales": 3, "Miedo": 3 };
/* Estimación a favor o en contra. Cada dato lleva su fuerza, de -1 a 1, según lo
   lejos que esté de lo normal (no cuenta igual algo leve que algo extremo).
   Los datos que se mueven juntos van en un mismo bloque, para no contarlos varias
   veces: el bloque es su media ponderada y pesa lo que su dato más importante. */
const VALE = { 1: 3, 2: 2, 3: 1 };
function bloquesBolsa(a) {
  const dos = dosDudoso(a) ? 0 : a.dDos;
  return [
    // Tras invertirse, que la curva se amplíe no es buena señal: como mucho cuenta cero.
    // El bono a 2 años tiene dos caras: por encima de la Fed encarece el dinero, pero no avisa de recesión.
    ["la economía", [[1, 1 - a.dParo / .35], [1, a.curvaInv ? Math.min(0, a.curva - .5) : a.curva - .5], [1, dos]]],
    ["los tipos y la inflación", [[2, -a.dTipo], [2, (2.5 - a.infl) / 2.5 - a.dInfl], [2, -dos], [3, -a.dDiez]]],
    ["las empresas", [[2, a.dBenef / 15], [3, (50 - a.perPct) / 50]]],
    ["el dinero en circulación", [[2, a.dFed / 5], [3, a.sFed > 0 ? 0 : Math.min(0, (5 - a.dDeuda) / 5)]]],
    ["el ánimo del mercado", [[2, (20 - a.vix) / 10], [2, -a.dDolar / 8], [3, (50 - a.credPct) / 50 - Math.max(0, a.dCred)]]]
  ];
}
function bloquesOro(a) {
  return [
    ["el dólar", [[1, -a.dDolar / 8]]],
    ["la deuda pública", [[1, Math.max(0, (a.dDeuda - 5) / 5)]]],
    ["los tipos y la inflación", [[2, (.5 - a.real) / 2], [2, -a.dTipo], [2, a.dInfl]]],
    ["los bancos centrales", [[3, a.dOro / 500]]],
    ["el miedo", [[3, Math.max(0, (a.vix - 20) / 15, tension(a) ? .5 : 0)]]]
  ];
}
function estimar(bloques) {
  const b = bloques.map(([n, l]) => ({ n, peso: Math.max(...l.map(x => VALE[x[0]])),
    f: l.reduce((s, [i, x]) => s + VALE[i] * tope(x), 0) / l.reduce((s, [i]) => s + VALE[i], 0) }));
  const total = b.reduce((s, x) => s + x.peso * x.f, 0) / b.reduce((s, x) => s + x.peso, 0);
  const favor = Math.round((50 + 50 * total) / 5) * 5;
  return { b, favor, contra: 100 - favor };
}
const FUERZA = f => Math.abs(f) < .15 ? "apenas influye" : (Math.abs(f) < .5 ? "algo " : "muy ") + (f > 0 ? "a favor" : "en contra");
function pintarEstimacion(nombre, e, r) {
  const d = e.favor - e.contra;
  return el("div", { class: "estima" },
    el("h3", {}, `${nombre}: ` + (Math.abs(d) <= 10 ? "fuerzas casi igualadas" : d > 0 ? "más a favor que en contra" : "más en contra que a favor")),
    el("p", { class: "cifras" }, el("b", { class: "fav" }, `${e.favor} % a favor`), el("b", { class: "con" }, `${e.contra} % en contra`)),
    el("div", { class: "reparto" }, el("i", { style: `width:${e.favor}%` }), el("i", { style: `width:${e.contra}%` })),
    el("ul", { class: "fuerzas" }, ...[...e.b].sort((x, y) => Math.abs(y.f * y.peso) - Math.abs(x.f * x.peso)).map(x => el("li", {}, el("span", {}, x.n[0].toUpperCase() + x.n.slice(1)), el("b", {}, FUERZA(x.f))))),
    el("p", { class: "real" }, el("b", {}, `Probabilidad de subir en un año: ${num(r.p, 0)} %. `), `Lo normal en cualquier época es un ${num(r.normal, 0)} %.` + (r.malo < -1 ? ` Aun así, en 1 de cada 10 momentos parecidos a hoy cayó un ${num(-r.malo, 0)} % o más.` : "")));
}
const clave = texto => el("p", { class: "muted clave" }, "Color del título: ", dato(1, "verde, muy importante"), "; ", dato(2, "azul, importante"), "; ", dato(3, "morado, poco importante"), ". " + texto);
function importancia(a) {
  const mov = s => s > 0 ? "sube" : s < 0 ? "baja" : "estable";
  return {
    1: [["bono a 2 años", dosDudoso(a) ? "poco fiable ahora" : a.sDos > 0 ? "por encima de la Fed" : a.sDos < 0 ? "por debajo de la Fed" : "igualado con la Fed"], ["paro", a.dParo >= .5 ? "sube con fuerza" : a.dParo > .2 ? "repunta algo" : "estable"], ["curva de tipos", a.curva < 0 ? "invertida" : a.curva < .5 ? "casi plana" : "amplia"]],
    2: [["inflación", mov(a.sInfl)], ["tipos de la Fed", a.sTipo ? mov(a.sTipo) + "n" : "estables"], ["liquidez de la Fed", mov(a.sFed)], ["beneficios", a.sBenef ? mov(a.sBenef) + "n" : "estables"], ["VIX", a.vix > 25 ? "nervios" : a.vix < 16 ? "calma" : "normal"], ["dólar", mov(a.sDolar)]],
    3: [["PER", a.sPer < 0 ? "bolsa cara" : a.sPer > 0 ? "bolsa barata" : "normal"], ["tensión del crédito", tension(a) ? "alta" : a.credPct <= 50 ? "baja" : "media"], ["deuda", a.dDeuda > 5 ? "crece deprisa" : "ritmo normal"], ["bono a 10 años", mov(a.sDiez)]]
  };
}

/* Los tres casos de la economía. Las claves son las de modeloEconomia(). */
function casosEconomia(a) {
  const paroMal = a.dParo >= .5, alta = a.infl > 3, esperaSubidas = a.sDos > 0 && !dosDudoso(a);
  return [
    { id: "calma", t: "Se calma", que: `La inflación ${alta ? `baja del ${num(a.infl)} % al 3 % o menos` : "se queda en el 3 % o menos"} y el paro no se dispara.`,
      var: [["calma.quieta", "La Fed no baja tipos", "Los precios se calman, pero el dinero sigue caro. Mejora lenta."], ["calma.baja", "La Fed baja tipos", "El dinero se abarata sin crisis. Suele ser lo más cómodo para la bolsa."]],
      si: frases([[!paroMal, "el paro aguanta"], [!tension(a), "no hay miedo a impagos"], [a.sInfl < 0, "la inflación ya se modera"], [a.real > 1, "los tipos frenan los precios"], [!alta, "la inflación ya está por debajo del 3 %"]]),
      no: frases([[a.sInfl > 0, "la inflación está subiendo"], [esperaSubidas, "el bono a 2 años espera más subidas de tipos"], [paroMal, "el paro ya sube con fuerza"]]),
      pista: a.sDos < 0 ? "que la inflación baje varios meses seguidos." : "que la inflación baje varios meses seguidos y el bono a 2 años empiece a caer." },
    { id: "alta", t: "Se enquista", que: `La inflación ${alta ? "sigue" : "sube"} por encima del 3 %, sin crisis.`,
      var: [["alta.sube", "La Fed sube más los tipos", "Hipotecas y deuda más caras. Sufren más las empresas caras o endeudadas."], ["alta.quieta", "La Fed no los sube", "Se convive con precios altos. El dinero en efectivo pierde valor."]],
      si: frases([[a.infl > 3, `la inflación está en el ${num(a.infl)} %` + (a.sInfl > 0 ? " y subiendo" : "")], [esperaSubidas, "el mercado espera más subidas de tipos"], [a.real < 0, "los tipos están por debajo de la inflación"]]),
      no: frases([[a.infl <= 3, "la inflación está por debajo del 3 %"], [a.sInfl < 0, "la inflación ya se modera"], [a.sTipo > 0, "la Fed ya está subiendo tipos para frenarla"], [a.real > 1, "los tipos están bien por encima de la inflación"]]),
      pista: "que el próximo dato de inflación vuelva a subir y el bono a 2 años siga por encima de la Fed." },
    { id: "roto", t: "Se rompe algo", que: paroMal ? "El paro, que ya ha subido con fuerza, sigue así: recesión o algo parecido." : "El paro sube medio punto o más: recesión o algo parecido.",
      var: [["roto.clasico", "Con precios calmados", "La Fed puede bajar tipos y meter dinero para ayudar, como en 2008 y 2020."], ["roto.precios", "Con precios altos", "Lo peor de los dos mundos: la Fed tiene difícil ayudar, como en los años 70."]],
      si: frases([[paroMal, "el paro ya sube con fuerza"], [a.curva < 0, "la curva de tipos está invertida"], [a.curva >= 0 && a.curvaInv, "la curva estuvo invertida hace poco"], [a.curva >= 0 && a.curva < .5, "la curva de tipos es casi plana"], [tension(a), "hay tensión en el crédito"], [a.sTipo > 0, "la Fed está subiendo tipos"]]),
      no: frases([[!paroMal && a.dParo <= .2, "el paro está cerca de su mínimo del último año"], [!tension(a), "no hay tensión en el crédito"], [a.sBenef > 0, "las empresas ganan más"]]),
      pista: a.curva < 0 ? "que salte la tensión del crédito y suba el paro." : "que la curva se invierta; después, que salte el crédito y suba el paro." }
  ];
}

/* Lo que hoy empuja al oro, con el mismo formato que vientos(). */
function vientosOro(a) {
  const miedo = tension(a) || a.vix > 25;
  return [
    ["Tipos menos inflación", a.real > 1 ? -1 : a.real < 0 ? 1 : 0, a.real >= 0 ? `El dinero a corto plazo da ${num(a.real)} puntos más que la inflación. ` + (a.real > 1 ? "El oro no paga intereses, así que pierde atractivo." : "Es poco: casi no le hace competencia al oro.") : `El dinero a corto plazo da ${num(-a.real)} puntos menos que la inflación, y eso hace atractivo al oro.`],
    ["Tipos de interés", -a.sTipo, a.sTipo > 0 ? "Suben, y el oro compite con bonos que pagan más." : a.sTipo < 0 ? "Bajan, y los bonos le hacen menos competencia al oro." : "Apenas cambian en seis meses."],
    ["Inflación EE. UU.", a.sInfl, a.sInfl > 0 ? "Va a más, y mucha gente compra oro para protegerse." : a.sInfl < 0 ? "Se modera: hay menos prisa por protegerse." : "Sin tendencia clara."],
    ["Dólar", -a.sDolar, a.sDolar > 0 ? "Sube, y encarece el oro para el resto del mundo." : a.sDolar < 0 ? "Baja, y abarata el oro para el resto del mundo." : "Apenas cambia en seis meses."],
    ["Bancos centrales", a.sOro, a.sOro > 0 ? `Tienen ${num(a.dOro, 0)} toneladas más que hace un año: son compradores.` : a.sOro < 0 ? `Tienen ${num(-a.dOro, 0)} toneladas menos que hace un año: son vendedores.` : "Tienen casi lo mismo que hace un año."],
    ["Deuda pública", a.dDeuda > 5 ? 1 : 0, `La de EE. UU. crece un ${num(a.dDeuda)} % en un año. ` + (a.dDeuda > 5 ? "Hay quien compra oro por desconfianza." : "Es un ritmo normal.")],
    ["Miedo", miedo ? 1 : 0, miedo ? "Hay nervios, y el oro suele hacer de refugio." : "No se ven grandes nervios: el oro no hace ahora de refugio."]
  ];
}
function casosOro(a) {
  const mas = v => frases(v), c = a.cOro;
  return [
    { id: "sube", t: "Sube con fuerza", que: "Gana más de un 10 % en un año.",
      var: [["sube.otros", "Sin que la Fed baje tipos", "Lo empujan la inflación, los bancos centrales o la desconfianza."], ["sube.bajan", "Con la Fed bajando tipos", "Los bonos pagan menos y el oro brilla más. Típico cuando hay miedo."]],
      si: mas([[a.sOro > 0, "los bancos centrales compran"], [a.sInfl > 0, "la inflación va a más"], [a.dDeuda > 5, "la deuda crece deprisa"], [a.real < 0, "el efectivo pierde valor"], [a.sDos < 0, "se esperan bajadas de tipos"], [a.sDolar < 0, "el dólar baja"]]),
      no: mas([[a.sTipo > 0, "los tipos suben"], [a.sDolar > 0, "el dólar está fuerte"], [a.real > 1, "los bonos pagan bien"]]),
      pista: "que el bono a 2 años y el dólar empiecen a caer." },
    { id: "igual", t: "Se mueve poco", que: "Termina el año entre un 10 % más y un 10 % menos.",
      var: [["igual.mas", "Gana un poco", "Las compras pesan algo más que los tipos altos."], ["igual.menos", "Pierde un poco", "Los tipos y el dólar pesan algo más que las compras."]],
      si: mas([[true, "suele ser lo más habitual en la historia"], [vientosOro(a).some(x => x[1] > 0) && vientosOro(a).some(x => x[1] < 0), "hoy hay fuerzas en los dos sentidos"]]),
      no: mas([[Math.abs(c) > 20, `viene de moverse mucho: ${conSigno(c, 0)} % en un año`]]),
      pista: "que ni los tipos ni el dólar cambien de rumbo." },
    { id: "cae", t: "Cae con fuerza", que: "Pierde más de un 10 % en un año.",
      var: [["cae.otros", "Sin más subidas de tipos", "Se deshincha después de haber subido mucho."], ["cae.suben", "Con la Fed subiendo tipos", "Los bonos pagan más y el oro, que no paga nada, pierde interés."]],
      si: mas([[a.sTipo > 0, "los tipos suben"], [a.sDos > 0 && !dosDudoso(a), "se esperan más subidas"], [a.sDolar > 0, "el dólar está fuerte"], [a.subeOro5 > 80, `cuesta un ${num(a.subeOro5, 0)} % más que hace cinco años`]]),
      no: mas([[a.sOro > 0, "los bancos centrales siguen comprando"], [a.sInfl > 0, "la inflación va a más"]]),
      pista: "que los bancos centrales dejen de comprar y el dólar siga subiendo." }
  ];
}

function pintarPanorama(cont, m) {
  const a = analizar(m), [titulo, texto] = regimen(a), v = vientos(a);
  const eB = estimar(bloquesBolsa(a)), eO = estimar(bloquesOro(a));
  const viento = e => e.favor >= 60 ? "Viento a favor" : e.favor <= 40 ? "Viento en contra" : "Señales mixtas", balance = viento(eB);
  const favor = v.filter(x => x[1] > 0).length, contra = v.filter(x => x[1] < 0).length;
  const p1 = a.deuda * 1000 * .01; // miles de millones por cada punto
  const compradores = Object.entries(m.oro.paises).filter(([c]) => !["G001", "IMF", "BIS", "EZB"].includes(c))
    .map(([, o]) => cambioOro(o, m.oro.fin, 12)).filter(Boolean).sort((x, y) => y.d - x.d).filter(x => x.d > 1).slice(0, 3);
  const nodo = (n, val, t, txt, fin) => el("li", fin ? { class: "end" } : {}, el("span", { class: "n" }, n), el("span", { class: "v" }, val), el("span", { class: "t" }, t), txt);
  const cadena = el("ol", { class: "chain" },
    nodo("1. Inflación", num(a.infl) + " %", FLECHA[a.sInfl], "Marca lo que la Fed puede o no puede hacer."),
    nodo("2. Tipos", num(a.tipo, 2) + " %", FLECHA[a.sTipo], a.real >= 0 ? `Superan a la inflación en ${num(a.real)} puntos: ${a.real > 1 ? "frenan" : "frenan poco"}.` : `Están ${num(-a.real)} puntos por debajo de la inflación: el efectivo pierde valor.`),
    nodo("3. Bono a 2 años", num(a.dos, 2) + " %", Math.abs(a.dDos) < .005 ? "Igual que la Fed" : num(Math.abs(a.dDos), 2) + (a.dDos > 0 ? " pt más que la Fed" : " pt menos que la Fed"), dosDudoso(a) ? "Con tanta tensión en el crédito, es poco fiable." : a.sDos > 0 ? "Se adelanta a la Fed: espera subidas." : a.sDos < 0 ? "Se adelanta a la Fed: espera bajadas." : "No espera grandes cambios de la Fed."),
    nodo("4. Liquidez Fed", num(a.fed, 2) + " bill. $", FLECHA[a.sFed], a.sFed > 0 ? "Entra dinero nuevo en el sistema." : a.sFed < 0 ? "Sale dinero del sistema." : "No hay inyección nueva apreciable."),
    nodo("5. Deuda", num(a.deuda, 1) + " bill. $", (a.d12 > 0 ? "↑ +" : "↓ −") + num(Math.abs(a.d12), 1) + " bill. en un año", a.sTipo > 0 ? "Cada renovación sale más cara." : "Hay que colocarla entre inversores o en la Fed."),
    nodo("6. Bono a 10 años", num(a.diez, 2) + " %", FLECHA[a.sDiez], "Traslada todo lo anterior a hipotecas, empresas y bolsa."),
    nodo("7. Curva", conSigno(a.curva, 2) + " pt", a.curva < 0 ? "Invertida" : a.curva < .5 ? "Casi plana" : "Amplia", "Bono a 10 años menos bono a 2: dice si se confía en la economía."),
    nodo("8. Crédito", num(a.cred, 2) + " pt", FLECHA[a.sCred], a.sCred > 0 ? "Prestar a empresas da más miedo que hace seis meses." : "Sin señales nuevas de miedo a impagos."),
    nodo("9. Beneficios", num(a.benef, 2) + " bill. $", FLECHA[a.sBenef], `Variación en un año: ${conSigno(a.dBenef)} %. Es lo que sostiene a la bolsa a largo plazo.`),
    nodo("10. Paro", num(a.paro) + " %", a.dParo >= .5 ? "↑ Sube con fuerza" : a.dParo > .2 ? "↑ Repunta algo" : "→ Cerca de su mínimo anual", "Si sube deprisa, la Fed suele bajar tipos."),
    nodo("11. Oro oficial", num(a.oro, 0) + " t", FLECHA[a.sOro], a.sOro > 0 ? "Los bancos centrales acumulan: buscan depender menos de la deuda y del dólar." : a.sOro < 0 ? "Los bancos centrales reducen reservas." : "Los bancos centrales apenas mueven sus reservas."),
    nodo("12. Bolsa", balance, `${favor} a favor, ${contra} en contra`, "No es una previsión: es lo que empuja hoy.", true));
  const listar = (vs, peso) => { const lista = el("ul", { class: "winds" });
  for (const [n, s, t] of vs) lista.append(el("li", {}, dato(peso[n], n), el("b", { class: s > 0 ? "fav" : s < 0 ? "con" : "" }, SENAL[s > 0 ? 1 : s < 0 ? -1 : 0]), el("span", {}, t)));
  return lista; };
  const av = avisos(a), linea = el("ol", { class: "chain av" });
  for (const [n, para, est, mal, t] of av.pasos) linea.append(el("li", {}, el("span", { class: "n" }, para), el("b", {}, n), el("span", { class: "t" + (mal ? " con" : "") }, est), t));
  const lista2 = l => new Intl.ListFormat("es").format(l);
  const pinta = (casos, r, pr, extra) => el("div", { class: "esc" }, ...casos.map(c => el("article", { class: "caso" },
    el("h4", {}, c.t), el("p", { class: "prob" }, el("b", {}, `${pr(c.id)} %`), " de probabilidad"), el("div", { class: "pista" }, el("i", { style: `width:${pr(c.id)}%` })),
    el("p", {}, c.que),
    el("ul", { class: "vars" }, ...c.var.map(([y, t, d]) => el("li", {}, el("b", {}, t), el("b", { class: "pv" }, pr(y) ? `${pr(y)} %` : "< 5 %"), el("span", {}, d)))),
    el("p", {}, el("b", {}, "Por qué: "), `de los ${r.cerca.length} meses más parecidos a hoy, en ${r.veces(c.id + ".")} pasó esto al año siguiente. En una época cualquiera serían ${num(r.normal(c.id + ".") * r.cerca.length, 0)}.`),
    c.si.length ? el("p", {}, el("b", { class: "fav" }, "Lo apoya: "), lista2(c.si) + ".") : null,
    c.no.length ? el("p", {}, el("b", { class: "con" }, "Lo frena: "), lista2(c.no) + ".") : null,
    extra ? extra(c) : null,
    el("p", {}, el("b", {}, "Primera pista: "), c.pista))));
  const rE = contar(modeloEconomia(m)), rO = contar(modeloOro(m)), cE = casosEconomia(a), cO = casosOro(a);
  const pE = repartir(rE, cE), pO = repartir(rO, cO);
  const valor = m.valor.per.map(([f, x]) => [f, x * (m.valor.benef.find(q => q[0] === f)?.[1] ?? NaN)]).filter(q => q[1] > 0);
  const bolsaTras = c => { const t = trasCaso(rE, valor, c.id + ".", q => (q.x[4] >= .5) === (a.dParo >= .5)); return t && el("p", {}, el("b", {}, "La bolsa en casos así: "), `subió ${num(Math.round(t.suben / 10), 0)} de cada 10 veces, con un cambio típico del ${conSigno(t.mediana, 0)} %` + (t.malo < -1 ? `. En los peores casos cayó un ${num(-t.malo, 0)} % o más.` : ".")); };
  const orden = (cs, pr) => [...cs].sort((x, y) => pr(y.id) - pr(x.id)), oE = orden(cE, pE), oO = orden(cO, pO);
  const vo = vientosOro(a), balO = viento(eO);
  const nO = s => vo.filter(x => Math.sign(x[1]) === s).length, min = t => t[0].toLowerCase() + t.slice(1);
  const mayor = (o, pr) => pr(o[0].id) === pr(o[1].id) ? `Hay empate entre dos casos: ${min(o[0].t)} y ${min(o[1].t)} (${pr(o[0].id)} % cada uno).` : `Lo más probable es que ${{ calma: "se calme", alta: "la inflación se enquiste", roto: "se rompa algo", sube: "suba con fuerza", igual: "se mueva poco", cae: "caiga con fuerza" }[o[0].id]} (${pr(o[0].id)} %)` + (pr(o[0].id) > 50 ? "." : pr(o[0].id) === 50 ? ": tanto como todo lo demás junto." : ", pero sin claridad: es menos probable que todo lo demás junto.");
  const punto = (t, ...d) => el("li", {}, el("b", {}, t + ": "), ...d);
  const FR = { 1: "sube", 0: "está estable", "-1": "baja" };
  cont.replaceChildren(
    el("h2", {}, titulo),
    el("ul", { class: "corto" },
      punto("Los precios", `suben un ${num(a.infl)} % al año en EE. UU.` + (a.sInfl > 0 ? ", y cada vez más deprisa." : a.sInfl < 0 ? ", pero cada vez menos." : ", sin cambios claros.")),
      punto("La Fed", (a.sTipo > 0 ? "está encareciendo el dinero para frenarlos. " : a.sTipo < 0 ? "está abaratando el dinero. " : "mantiene los tipos quietos. ") + esperaTipos(a)),
      punto("La economía", min(avisos(a).lectura)),
      punto("La bolsa", `tiene ${favor} señales a favor y ${contra} en contra: ${min(balance)}.`)),
    el("h3", {}, "Qué empuja hoy a la bolsa"), clave("Mide cuánto ha servido para avisar de una recesión, no si hoy es bueno o malo."), listar(v, PESO_BOLSA),
    el("h3", {}, "Tres cosas que pueden pasar en el próximo año"), pinta(cE, rE, pE, bolsaTras),
    el("h2", { class: "sec" }, "El oro: " + min(balO)),
    el("ul", { class: "corto" },
      punto("El precio", `la onza costó de media unos ${num(a.precio, 0)} dólares en ${fecha(m.precio_oro.serie.at(-1)[0])}, un ${conSigno(a.cOro, 0)} % en un año` + (a.bajoMax >= 3 ? `, y está un ${num(a.bajoMax, 0)} % por debajo de su máximo.` : ", y está cerca de su máximo.")),
      punto("La idea clave", "el oro no paga intereses. Gusta cuando hay miedo, inflación o tipos bajos, y pierde interés cuando los bonos pagan bien."),
      punto("Hoy", `tiene ${nO(1)} señales a favor y ${nO(-1)} en contra.`)),
    el("h3", {}, "Qué empuja hoy al oro"), clave("Mide cuánto se ha movido a la vez que el precio del oro, no si hoy es bueno o malo."), listar(vo, PESO_ORO),
    el("h3", {}, "Tres cosas que pueden pasar con el oro en el próximo año"), pinta(cO, rO, pO),
    el("div", { class: "final" }, el("h2", {}, "Conclusión final"),
      el("div", { class: "estimas" }, pintarEstimacion("Bolsa", eB, subeBolsa(m, valor)), pintarEstimacion("Oro", eO, subeOro(m, rO))),
      el("p", { class: "muted nota" }, el("b", {}, "A favor o en contra: "), "sale de la situación actual, es decir, de cómo están hoy los datos y hacia dónde van, según su importancia y su fuerza. Dice si el ambiente ayuda o estorba, no si va a subir o bajar: la bolsa ha subido a menudo con el ambiente en contra."),
      el("p", { class: "muted nota" }, el("b", {}, "Probabilidad de subir: "), "sale del pasado, de contar qué ocurrió un año después de los momentos más parecidos a hoy, mezclado con toda la historia."),
      el("p", { class: "muted nota" }, el("b", {}, "Hasta dónde fiarse: "), "probado con el pasado, ni este reparto ni esta probabilidad acertaron más que la simple media histórica. No sirve para decidir cuándo comprar o vender."),
      el("p", { class: "muted clave" }, "La importancia indica cuánto ha servido cada dato para avisar de una recesión con un año de antelación, no si hoy es bueno o malo."),
      el("ul", { class: "corto pesos" }, ...Object.entries(importancia(a)).map(([n, l]) => punto(NIVEL[n], l.map(([t, d]) => `${t} (${d})`).join(", ") + "."))),
      el("ul", { class: "corto" },
      punto("Economía", mayor(oE, pE) + ` Después: ${min(oE[1].t)} (${pE(oE[1].id)} %) y ${min(oE[2].t)} (${pE(oE[2].id)} %).`),
      punto("Bolsa", `${min(balance)}. Por su `, "PER", a.sPer < 0 ? " está cara, así que depende de que los " : a.sPer > 0 ? " está barata, y le ayudaría que los " : " tiene un precio normal, y le ayudaría que los ", "beneficios", " sigan creciendo. ", ...(a.rent < a.diez ? ["Además, hoy el ", "bono a 10 años", " da más que los beneficios de las acciones."] : ["Los beneficios de las acciones dan más que el ", "bono a 10 años", "."])),
      punto("Oro", `${min(balO)}. ` + mayor(oO, pO)),
      punto("Qué lo cambiaría todo", ...(a.dParo >= .5 ? ["que el ", "paro", " deje de subir"] : ["que el ", "paro", " empiece a subir deprisa"]), ...(a.curva < 0 ? [", que la ", "curva", " deje de estar invertida"] : a.dParo >= .5 ? [] : [", que la ", "curva", " se invierta"]), ...(a.sDos < 0 ? [", que el ", "bono a 2 años", " vuelva a superar a la Fed"] : [", que el ", "bono a 2 años", " caiga por debajo de la Fed"]), " o que la ", "inflación", " cambie de rumbo.")),
      el("p", { class: "muted" }, "Son probabilidades aproximadas, no certezas. Con el mismo método aplicado a cada mes del pasado, el caso más probable de la economía se cumplió más o menos la mitad de las veces. En el oro no mejora a la simple media histórica, así que tómalo solo como orientación.")),
    el("details", {}, el("summary", {}, "Ver cómo se conecta todo"),
    cadena,
    el("p", { class: "loop" }, el("b", {}, "El círculo que hay que entender: "), `si la inflación obliga a tener tipos altos, el Estado paga más por su deuda. Con ${num(a.deuda, 1)} billones de dólares, cada punto extra de interés acabaría costando unos ${num(p1, 0)} mil millones al año cuando toda la deuda se hubiera renovado. Eso obliga a emitir más deuda, y crece la presión para que la Fed baje tipos o la compre.`),
    el("p", { class: "loop" }, el("b", {}, "La balanza entre bonos y acciones: "), `por cada 100 dólares en acciones, las empresas ganan unos ${num(a.rent)} al año; el bono a 10 años paga ${num(a.diez)}. ` + (a.rent < a.diez ? "Hoy el bono paga más, así que quien compra acciones confía en que los beneficios crezcan. Si decepcionan, el precio tiene más recorrido a la baja." : "Hoy las acciones rinden más que el bono, lo que compensa parte de su riesgo.")),
    el("h3", {}, "Qué avisa antes y qué avisa después"), linea,
    el("p", { class: "loop" }, el("b", {}, "Lo que dicen juntas: "), av.lectura + " Son señales orientativas: a veces fallan o se adelantan mucho."),
    el("h3", {}, "Europa, España y quién compra oro"),
    el("p", { class: "lead" }, `En la eurozona la inflación ${FR[a.sEa]} y está en el ${num(a.ea)} %; en España ${FR[a.sEs]} y está en el ${num(a.es)} %. ` +
      (a.es - a.ea >= .3 ? "España se encarece más rápido que sus socios, y el tipo del BCE es el mismo para todos. " : a.ea - a.es >= .3 ? "España se encarece menos que sus socios. " : "España va en línea con sus socios. ") +
      (compradores.length ? "Los países que más oro han sumado en un año son " + new Intl.ListFormat("es").format(compradores.map(c => `${c.n} (+${num(c.d, 0)} t)`)) + "." : "")),
    el("h3", {}, "Qué vigilar"),
    el("ul", { class: "vig" }, el("li", {}, "El próximo dato de inflación de EE. UU.: si cambia de dirección, cambia todo lo que viene detrás."), el("li", {}, "Las reuniones de la Fed: importa tanto el tipo como lo que anuncie sobre su balance."), el("li", {}, "El bono a 2 años: si se separa del tipo de la Fed, el mercado espera cambios."), el("li", {}, "La curva: si baja de cero, aviso temprano."), el("li", {}, "La tensión del crédito y el paro: avisan más tarde, pero si suben deprisa el problema suele ser real."), el("li", {}, "Los beneficios: con precios altos, la bolsa depende más de que no fallen."), el("li", {}, "Si la deuda crece más deprisa mientras la Fed no compra, el mercado puede exigir más interés."))),
    el("details", {}, el("summary", {}, "Cómo se calcula esta lectura"), el("p", {}, "Son reglas fijas aplicadas a los últimos datos, no una inteligencia artificial. Inflación: media de los 3 últimos meses frente a los 3 anteriores, con cambio si supera 0,2 puntos. Tipos: 6 meses, 0,15 puntos. Balance de la Fed: 6 meses, 1 %. Oro mundial: 12 meses, 50 toneladas. Beneficios: 12 meses, 3 %. PER: caro si supera al 80 % de su historia. Bono: 6 meses, 0,3 puntos, y curva por debajo de cero. Curva: casi plana por debajo de 0,5 puntos. Bono a 2 años: 0,25 puntos de distancia con la Fed; no suma en el resultado, porque los tipos ya cuentan. Paro: medio punto sobre su mínimo del último año. Crédito: 6 meses, 0,3 puntos, o entre el 20 % más alto de su historia. VIX: media de 4 semanas, 16 y 25. Dólar: 6 meses, 3 %. Las nueve señales de la bolsa pesan igual: con tres o más de diferencia se habla de viento a favor o en contra. Es una simplificación: varias señales dependen unas de otras y no incluye geopolítica."),
      el("p", {}, "Probabilidades: se comparan inflación, su tendencia, cambio de tipos, curva y paro de cada mes desde 1976 con los de hoy. Se cuentan los 60 meses más parecidos y se mezclan con la media de toda la historia. En el oro se usan los tipos menos la inflación, el cambio de tipos, la tendencia de la inflación y el cambio del precio en un año, desde 1993. Se redondea de 5 en 5. Muchos meses parecidos pertenecen a las mismas épocas, así que hay menos casos independientes de los que parece."),
      el("p", {}, "Importancia en la economía y la bolsa: mide cuánto se relacionó cada dato con que el paro se disparara en los doce meses siguientes, desde 1976 o desde que existe el dato. La tensión del crédito sale baja porque suele avisar tarde, no porque dé igual. Para la bolsa a un año, ningún dato por sí solo ha avisado bien. En el oro se mide cuánto se movió cada dato a la vez que su precio, desde 1993 o desde que existe el dato; las compras de los bancos centrales salen bajas porque no se ve una relación clara. La importancia solo cuenta en la estimación a favor y en contra de la conclusión; en el recuento de señales todas pesan igual."),
      el("p", {}, "Conclusión final: cada dato tiene una fuerza según lo lejos que esté de lo normal. Los que se mueven juntos forman un bloque, para no contarlos varias veces, y cada bloque pesa lo que su dato más importante (3, 2 o 1). La probabilidad de subir cuenta qué pasó tras los 60 meses más parecidos y la mezcla con toda la historia. Para la bolsa se usa el valor de las empresas no financieras de EE. UU., sin dividendos; para el oro, su precio medio mensual."),
      el("p", {}, "«La bolsa en casos así» usa el valor en bolsa de las empresas no financieras de EE. UU. desde 1976, y solo los meses en los que el paro estaba como hoy (ya subiendo con fuerza o no).")));
}
