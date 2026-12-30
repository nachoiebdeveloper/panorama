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
    // Desde 1976, en dos años empezó una caída cercana al 20 % o más en el 53 % de los meses con el bono
    // por debajo de la Fed y en el 28 % con él por encima (37 % de media). Por encima solo suma si la Fed
    // no sube tipos: subiéndolos fue un 34 %, y con la bolsa cara, un 58 %.
    dos: [dosDudoso(a) || (a.sDos > 0 && a.sTipo > 0) ? 0 : a.sDos, `El bono a 2 años paga un ${num(a.dos, 2)} %, ` + (Math.abs(a.dDos) < .005 ? "lo mismo que" : `${num(Math.abs(a.dDos), 2)} puntos ${a.dDos > 0 ? "más" : "menos"} que`) + " el tipo de la Fed. " + (dosDudoso(a) ? "Con tanta tensión en el crédito, este aviso es poco fiable." : e(a.sDos,
      "El mercado parece esperar que la Fed suba tipos. El aviso de caídas está apagado: se enciende cuando el bono paga bastante menos que la Fed." + (a.sTipo > 0 ? " No cuenta a favor porque la Fed ya está subiendo tipos." : ""),
      "El mercado no parece esperar grandes cambios de tipos. El aviso de caídas está apagado, pero cerca de encenderse.",
      "Aviso de caídas encendido: el mercado parece esperar que la Fed baje tipos, y eso suele pasar cuando se teme que la economía se frene."))],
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


/* Señal personal del usuario: la inflación de EE. UU. se acelera y, a la vez, el bono a 2 años
   paga bastante menos que la Fed. Mira los datos hasta el final del mes indicado ("2025-10"). */
function senalEn(m, mes) {
  const hasta = s => s.filter(p => p[0] <= mes + "-31"), u = s => hasta(s).at(-1)[1];
  const dInfl = tendenciaInfl(hasta(m.ipc_us.serie)), infl = dInfl > .1, dif = u(m.dos.bono) - u(m.dos.fed);
  return { infl, dInfl, clara: dInfl > .2, dif, bono: dif < -.25, on: infl && dif < -.25 }; // de 0,1 a 0,2: floja; más de 0,2: clara
}
/* Señal 3: la inflación de EE. UU. está más de 1 punto por encima de la de hace un año y se acelera,
   y el bono a 10 años paga más de 0,5 puntos más que hace un año. */
function senal3En(m, mes) {
  const hasta = s => s.filter(p => p[0] <= mes + "-31"), sube = s => +(s.at(-1)[1] - hace(s, 12)[1]).toFixed(2);
  const ipc = hasta(m.ipc_us.serie), s = { alza: sube(ipc), hoy: ipc.at(-1)[1], antes: hace(ipc, 12)[1], dInfl: tendenciaInfl(ipc), d10: sube(hasta(m.bono.diez)) };
  return { ...s, on: s.alza > 1 && s.dInfl > .1 && s.d10 > .5 };
}
function ultimaSenal(m, en = senalEn) { // último mes con la señal encendida
  const d = new Date(m.dos.bono.at(-1)[0].slice(0, 7) + "-01T00:00:00Z"), ini = m.dos.bono[0][0].slice(0, 7);
  for (;;) {
    const mes = d.toISOString().slice(0, 7);
    if (mes <= ini) return null;
    if (en(m, mes).on) return mes;
    d.setUTCMonth(d.getUTCMonth() - 1);
  }
}

/* Avisos de caída. Cada condición sale de los mismos datos y umbrales que el resto de la app. */
const SENALES = {
  cara: ["La bolsa está cara (PER)", a => a.perPct >= 80],
  acelera: ["La inflación se acelera", a => a.sInfl > 0],
  tipos: ["La Fed sube los tipos", a => a.sTipo > 0],
  diez: ["Sube el bono a 10 años", a => a.sDiez > 0],
  plana: ["Curva casi plana o invertida", a => a.curva < .5],
  inv: ["Curva invertida ahora o en los dos últimos años", a => a.curva < 0 || a.curvaInv],
  dos: ["El bono a 2 años paga menos que la Fed", a => a.sDos < 0],
  benef: ["Caen los beneficios", a => a.sBenef < 0]
};
/* "fia": qué pasó en los doce meses siguientes cuando se cumplía todo lo de esa fila,
   de 1978 a 2024. */
/* Escalera: para caer un 35 % hay que pasar antes por el 10 y el 20 %, así que cada
   escalón pide todo lo de los anteriores y algo más, y nunca está más encendido que ellos. */
const CAIDAS = [
  { t: "10 % o más", d: "Corrección (del 10 al 20 %)", ej: "2011, 2018 y 2025", c: ["tipos", "diez", "plana"], fia: ["Media", "56 de cada 100 meses, en 11 épocas distintas"] },
  { t: "20 % o más", d: "Caída fuerte (del 20 al 35 %)", ej: "1987, 2020 y 2022", c: ["cara", "acelera"], fia: ["Baja", "42 de cada 100, pero son solo 12 meses y una única caída (2000)"] },
  { t: "35 % o más", d: "Caída muy fuerte (del 35 al 48 %)", ej: "1968-70 y 1973-74", c: ["inv"], fia: ["Muy baja", "56 de cada 100, pero son solo 9 meses y una única caída (2000)"] },
  { t: "Cerca del 50 % o más", d: "Gran crisis", ej: "2000-02 y 2007-09", c: ["dos", "benef"], fia: ["Sin probar", "nunca se han cumplido las 8 a la vez"] }
];
/* De cada 100 meses con ese número de señales (de las 8), en cuántos empezó en los doce
   siguientes una caída del S&P 500 de al menos 10, 20, 35 y 49 %. Meses de 1978 a 2024. */
const NORMAL = [40, 13, 4, 4];
const HISTORIA = [{ hasta: 2, p: [26, 5, 0, 0] }, { hasta: 4, p: [47, 18, 5, 5] }, { hasta: 8, p: [61, 22, 15, 15] }];
function escalera(a) {
  const total = Object.values(SENALES).filter(s => s[1](a)).length, h = HISTORIA.find(x => total <= x.hasta).p;
  let n = 0, de = 0, parte = 1;
  return { total, filas: CAIDAS.map((c, i) => {
    const l = c.c.map(k => [SENALES[k][0], SENALES[k][1](a)]);
    n += l.filter(x => x[1]).length; de += l.length; parte = Math.min(parte, n / de);
    return { ...c, l, n, de, parte, estado: parte === 1 ? "Encendido" : parte >= .75 ? "Casi encendido" : parte >= .5 ? "A medias" : "Apagado", p: h[i], normal: NORMAL[i] };
  }) };
}
const marca = ([t, si]) => el("li", { class: si ? "hoy" : "" }, (si ? "✓ " : "") + t, si ? el("span", { class: "oculto" }, " (se da hoy)") : null);
function celda(titulo, ...hijos) { const c = el("td", {}, ...hijos); c.dataset.t = titulo; return c; }
function tablaDe(clase, cab, filas) {
  return el("table", { class: "mapa " + clase }, el("thead", {}, el("tr", {}, ...cab.map(t => el("th", { scope: "col" }, t)))), el("tbody", {}, ...filas));
}
/* Solo informa: no cuenta como señal. En verde cuando la Fed retira dinero. */
function datoFed(a) {
  const si = a.sFed < 0;
  return el("div", { class: "datofed" + (si ? " si" : "") }, el("b", {}, (si ? "✓ " : "") + "La Fed retira dinero"), el("span", {}, si ? " (hoy sí)" : " (hoy no)"),
    el("p", {}, "Reduce la inflación, pero a corto plazo deja menos dinero para invertir y por tanto la bolsa tiende a caer. Es solo un dato: no cuenta para el aviso."));
}
function pintarPanorama(cont, m) {
  const a = analizar(m);
  const e = escalera(a);
  const filas = e.filas.map((c, i) => el("tr", {}, el("th", { scope: "row" }, c.t, el("span", {}, `${c.d}. Ejemplos: ${c.ej}`)),
    celda("Qué se tiene que cumplir", i ? el("span", { class: "ademas" }, "Todo lo de arriba y además:") : datoFed(a), el("ul", {}, ...c.l.map(marca))),
    celda("Aviso hoy", el("b", { class: "nivel" }, c.estado), el("span", {}, `Se cumplen ${c.n} de ${c.de}`)),
    celda("Riesgo en un año", el("b", { class: "nivel" }, c.p ? `${c.p} de cada 100` : "Ninguna vez"), el("span", {}, `Lo normal: ${c.normal} de cada 100`)),
    celda("Fiabilidad", el("b", { class: "nivel" }, c.fia[0]), el("span", {}, (i < 3 ? "Con todo cumplido, acertó " : "No se sabe: ") + c.fia[1]))));
  cont.replaceChildren(
    el("h2", {}, "Riesgo de caídas de la bolsa"),
    el("p", { class: "leyenda" }, el("span", { class: "hoy" }, "✓ En verde"), " = se cumple hoy. No quiere decir que sea bueno."),
    tablaDe("caidas", ["Caída del S&P 500", "Qué se tiene que cumplir", "Aviso hoy", "Riesgo en un año", "Fiabilidad"], filas),
    el("p", { class: "muted" }, `Hoy se cumplen ${e.total} de las 8 señales. «Riesgo en un año» cuenta, de cada 100 meses con un número de señales parecido, en cuántos empezó una caída así durante el año siguiente. Cada caída incluye a las mayores, por eso el riesgo nunca sube al bajar por la tabla.`),
    el("p", { class: "muted" }, el("b", {}, "Hasta dónde fiarse: "), "un aviso encendido significa más riesgo de lo normal, no que vaya a caer. Las caídas del 20 % o más son poco frecuentes incluso con muchas señales. Las cifras salen de 1978 a 2024, y ahí solo hay dos caídas del 35 % o más (2000 y 2007), las dos cercanas al 50 %: por eso las dos últimas filas dan lo mismo y son las menos fiables. Las señales se eligieron mirando ese mismo pasado, así que en el futuro seguramente acertarán menos. «Ninguna vez» tampoco significa que sea imposible. También se escapan caídas: antes de las de 2007, 2020 y 2022 se cumplían pocas señales. No avisan de pandemias, guerras ni sustos parecidos."));
}
