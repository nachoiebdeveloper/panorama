"""Descarga los datos oficiales y genera data/data.js (lo que lee la app).

Solo usa la biblioteca estándar de Python. Si una fuente falla, se conserva
el último dato bueno de esa fuente y la app avisa de ello.
"""
import csv, io, json, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "data" / "data.js"
PREFIJO = "window.MACRO="
ONZAS_POR_TONELADA = 32150.7466


def bajar(url):
    for intento in range(3):
        try:
            # Con el identificador estándar de Python: FRED deja colgados otros.
            with urllib.request.urlopen(url, timeout=40) as r:
                return r.read().decode("utf-8")
        except Exception:
            if intento == 2:
                raise
            time.sleep(2 * (intento + 1))


def fred(serie):
    filas = list(csv.reader(io.StringIO(bajar(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={serie}"))))
    if filas[0][-1] != serie:
        raise ValueError(f"FRED no ha devuelto la serie {serie}")
    return [(f[0], float(f[1])) for f in filas[1:] if len(f) == 2 and f[1] not in ("", ".")]


def tipos():
    mensual = fred("FEDFUNDS")
    diario = fred("DFF")[-1]
    if diario[0][:7] > mensual[-1][0][:7]:
        mensual.append(diario)
    alto, bajo = fred("DFEDTARU")[-1], fred("DFEDTARL")[-1]
    return {"serie": mensual, "rango": [bajo[1], alto[1]], "fecha": alto[0]}


def balance_fed():
    # Millones de dólares -> billones (españoles: 10^12)
    return {"serie": [(f, round(v / 1e6, 4)) for f, v in fred("WALCL")]}


def deuda():
    d = json.loads(bajar(
        "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny"
        "?fields=record_date,tot_pub_debt_out_amt&sort=record_date&page%5Bsize%5D=10000&filter=record_date:gte:1993-04-01"))
    if d["meta"]["total-pages"] > 1:  # dentro de unos años habrá más de 10.000 días
        for p in range(2, d["meta"]["total-pages"] + 1):
            d["data"] += json.loads(bajar(
                "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny"
                "?fields=record_date,tot_pub_debt_out_amt&sort=record_date&page%5Bsize%5D=10000"
                f"&page%5Bnumber%5D={p}&filter=record_date:gte:1993-04-01"))["data"]
    dias = [(x["record_date"], float(x["tot_pub_debt_out_amt"]) / 1e12)
            for x in d["data"] if x["tot_pub_debt_out_amt"] not in ("null", None, "")]
    semanal = {}
    for f, v in dias:  # último dato de cada semana
        semanal[datetime.strptime(f, "%Y-%m-%d").isocalendar()[:2]] = (f, round(v, 4))
    recientes = sorted(semanal.values())
    antiguos = [(f, round(v / 1e6, 4)) for f, v in a_cierre(fred("GFDEBTN"))]
    return {"serie": [x for x in antiguos if x[0] < recientes[0][0]] + recientes}


def inflacion_eeuu():
    ipc = {f[:7]: v for f, v in fred("CPIAUCNS")}
    serie = []
    for mes in sorted(ipc):
        antes = f"{int(mes[:4]) - 1}{mes[4:]}"
        if antes in ipc:
            serie.append((mes + "-01", round((ipc[mes] / ipc[antes] - 1) * 100, 1)))
    return {"serie": serie}


def inflacion_europa():
    d = json.loads(bajar(
        "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr"
        "?format=JSON&coicop18=TOTAL&unit=RCH_A&geo=ES&geo=EA"))
    meses = d["dimension"]["time"]["category"]["index"]
    zonas = d["dimension"]["geo"]["category"]["index"]
    out = {}
    for z, i in zonas.items():
        out[z] = [(m + "-01", d["value"][str(i * len(meses) + j)])
                  for m, j in sorted(meses.items()) if str(i * len(meses) + j) in d["value"]]
    if not out.get("ES") or not out.get("EA"):
        raise ValueError("Eurostat no ha devuelto España y la eurozona")
    return out


def oro():
    xml = bajar("https://api.imf.org/external/sdmx/2.1/data/IL/*.RGV_REVS.FTO.M?startPeriod=2000")
    nombres = json.loads((RAIZ / "scripts" / "paises.json").read_text(encoding="utf-8"))
    crudo = {}
    for attrs, cuerpo in re.findall(r"<Series ([^>]*)>(.*?)</Series>", xml, re.S):
        cod = re.search(r'COUNTRY="([^"]+)"', attrs)[1]
        obs = {}
        for o in re.findall(r"<Obs [^>]*>", cuerpo):
            t, v = re.search(r'TIME_PERIOD="(\d{4})-M(\d\d)"', o), re.search(r'OBS_VALUE="([^"]+)"', o)
            if t and v and v[1] != "NaN":
                obs[f"{t[1]}-{t[2]}-01"] = float(v[1]) / ONZAS_POR_TONELADA
        if obs:
            crudo[cod] = obs
    if "USA" not in crudo or "G001" not in crudo:
        raise ValueError("El FMI no ha devuelto los datos esperados")
    fin = max(max(o) for o in crudo.values())
    paises = {}
    for cod, obs in crudo.items():
        if cod != "G001" and cod not in nombres:
            continue  # agregados regionales del FMI
        if max(obs.values()) < 1:
            continue
        ult = max(obs)
        # Trimestral + último dato: basta para el gráfico y pesa poco.
        serie = [(f, round(v, 1)) for f, v in sorted(obs.items()) if f[5:7] in ("03", "06", "09", "12") or f in (ult, "2000-01-01")]
        paises[cod] = {"n": "Mundo" if cod == "G001" else nombres[cod], "s": serie}
    return {"fin": fin, "paises": paises}


def precio_oro():
    """Precio medio mensual del oro, dólares por onza (FMI, precios de materias primas)."""
    xml = bajar("https://api.imf.org/external/sdmx/2.1/data/IMF.RES,PCPS/G001.PGOLD.USD.M?startPeriod=1960")
    serie = []
    for o in re.findall(r"<Obs [^>]*>", xml):
        t, v = re.search(r'TIME_PERIOD="(\d{4})-M(\d\d)"', o), re.search(r'OBS_VALUE="([^"]+)"', o)
        if t and v and v[1] != "NaN":
            serie.append((f"{t[1]}-{t[2]}-01", round(float(v[1]), 1)))
    if len(serie) < 120:
        raise ValueError("El FMI no ha devuelto el precio del oro")
    return {"serie": sorted(serie)}


def por_semanas(serie):
    """Último dato de cada semana: basta para el gráfico y pesa poco."""
    semanas = {}
    for f, v in serie:
        semanas[datetime.strptime(f, "%Y-%m-%d").isocalendar()[:2]] = (f, v)
    return sorted(semanas.values())


# FRED fecha cada trimestre en su primer día; se muestra el de su cierre.
CIERRE = {"01": "03-31", "04": "06-30", "07": "09-30", "10": "12-31"}


def a_cierre(serie):
    return [(f"{f[:4]}-{CIERRE[f[5:7]]}", v) for f, v in serie]


def valoracion():
    """Beneficios y PER de las empresas no financieras de EE. UU.

    PER = valor de mercado de sus acciones (Fed, cuentas financieras) dividido
    entre sus beneficios anuales después de impuestos (contabilidad nacional).
    """
    valor = dict(a_cierre(fred("NCBEILQ027S")))    # millones de dólares
    benef = a_cierre(fred("NFCPATAX"))             # miles de millones, ritmo anual
    per = [(f, round(valor[f] / 1000 / b, 1)) for f, b in benef if f in valor and b > 0]
    return {"per": per, "benef": [(f, round(b / 1000, 4)) for f, b in benef]}


def bono():
    return {"diez": por_semanas(fred("DGS10")), "curva": por_semanas(fred("T10Y2Y"))}


def dos_frente_a_fed():
    """Bono a 2 años y tipo efectivo de la Fed en las mismas fechas. Del tipo se
    toma la mediana de 7 días, para quitar saltos sueltos de un solo día."""
    dos, dff = por_semanas(fred("DGS2")), fred("DFF")
    pos = {f: i for i, (f, _) in enumerate(dff)}
    fed = [(f, round(median(v for _, v in dff[max(0, pos[f] - 6):pos[f] + 1]), 2)) for f, _ in dos if f in pos]
    return {"bono": dos, "fed": fed}


def paro():
    return {"serie": fred("UNRATE")}


def credito():
    return {"serie": por_semanas(fred("BAA10Y"))}


def miedo():
    return {"serie": por_semanas(fred("VIXCLS"))}


def dolar():
    return {"serie": [(f, round(v, 2)) for f, v in por_semanas(fred("DTWEXBGS"))]}


FUENTES = {"tipos": tipos, "fed": balance_fed, "deuda": deuda,
           "ipc_us": inflacion_eeuu, "ipc_eu": inflacion_europa, "oro": oro, "precio_oro": precio_oro,
           "valor": valoracion, "bono": bono, "dos": dos_frente_a_fed, "paro": paro, "credito": credito,
           "vix": miedo, "dolar": dolar}


def leer_guardado():
    if not SALIDA.exists():
        return {}
    return json.loads(SALIDA.read_text(encoding="utf-8")[len(PREFIJO):].rstrip(";\n"))


def main():
    anterior = leer_guardado()
    datos = {n: anterior[n] for n in FUENTES if n in anterior}
    fallos = []
    with ThreadPoolExecutor(len(FUENTES)) as grupo:
        tareas = {n: grupo.submit(f) for n, f in FUENTES.items()}
    for nombre, tarea in tareas.items():
        try:
            datos[nombre] = tarea.result()
            print("OK   ", nombre)
        except Exception as e:
            fallos.append(nombre)
            print("FALLO", nombre, "-", e, file=sys.stderr)
    if any(n not in datos for n in FUENTES):
        sys.exit("Faltan datos y no hay copia anterior: no se escribe nada.")
    if len(fallos) == len(FUENTES):
        sys.exit("No se ha podido descargar ninguna fuente (¿hay conexión?). Se mantienen los datos anteriores.")
    datos["actualizado"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    datos["fallos"] = fallos
    temporal = SALIDA.with_suffix(".tmp")
    SALIDA.parent.mkdir(exist_ok=True)
    temporal.write_text(PREFIJO + json.dumps(datos, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    temporal.replace(SALIDA)


if __name__ == "__main__":
    main()
