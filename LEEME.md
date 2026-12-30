# Panorama macro

App web con tipos de interés, liquidez, deuda, inflación, oro y los factores que más mueven la bolsa. Funciona en móvil y ordenador, sin claves ni pagos.

## Usarla ya en este ordenador

Doble clic en `Abrir en este ordenador.bat`. Descarga los datos del día y abre la app. Necesita Python.

## Ponerla en internet (móvil + actualización diaria sola)

1. Crea una cuenta en https://github.com si no tienes.
2. Crea un repositorio nuevo, **público**, por ejemplo `panorama`.
3. En el repositorio: **Settings → Pages → Source → GitHub Actions**.
4. Sube **todo** el contenido de esta carpeta a la rama `main`, incluida la carpeta `.github`, que es la que actualiza los datos.
5. En la pestaña **Actions**, espera a que el proceso termine en verde. Si falló, ábrelo y pulsa **Re-run all jobs**.
6. En `https://TU-USUARIO.github.io/panorama/` eliges cuál abrir. Panorama macro está en `…/panorama/macro/` y bolsa1 en `…/panorama/bolsa1/`.

Cualquiera con la dirección puede verla. No contiene datos personales.

**Instalarlas en el móvil:** cada una se instala por separado. Abre primero la que quieras (no la página de elegir). En Android (Chrome): menú ⋮ → *Añadir a pantalla de inicio*. En iPhone (Safari): *Compartir → Añadir a pantalla de inicio*.

## Cada cuánto cambia cada dato

La app lo comprueba todo cada día a las 22:00 de España (GitHub puede retrasarse unos minutos) y otra vez una hora antes o después, según sea invierno o verano. Aun así, cada organismo publica a su ritmo.

| Dato | Fuente | Frecuencia |
|---|---|---|
| Tipos de la Fed | Reserva Federal, vía FRED | Días laborables |
| Deuda de EE. UU. | Tesoro de EE. UU. | Días laborables |
| Balance de la Fed | Reserva Federal, vía FRED | Semanal |
| Inflación EE. UU. | BLS, vía FRED | Mensual |
| Inflación eurozona y España | Eurostat | Mensual |
| Bonos a 2 y 10 años, curva y VIX | Reserva Federal y Cboe, vía FRED | Días laborables |
| Prima de crédito | Moody's, vía FRED | Días laborables |
| Dólar | Reserva Federal, vía FRED | Días laborables, publicado cada semana |
| Paro de EE. UU. | BLS, vía FRED | Mensual |
| Beneficios y PER | Oficina de Análisis Económico y Reserva Federal, vía FRED | Trimestral, con unos tres meses de retraso |
| Oro por países | Fondo Monetario Internacional | Mensual, con retraso |

Si una fuente falla, se conserva su último dato y la app lo avisa.

También avisa si una fuente responde pero deja de publicar datos nuevos. Plazos: tipos 10 días, deuda 14, balance de la Fed 21, inflación y paro 110, oro 180, precio del oro 110, bono, curva, crédito y VIX 14, dólar 21, beneficios y PER 220. Se cambian en `fuentesParadas`, dentro de `app.js`.

## Cómo se calcula el PER

Valor de mercado de las empresas no financieras de EE. UU. (serie `NCBEILQ027S`) dividido entre sus beneficios anuales después de impuestos (`NFCPATAX`). No es el PER del S&P 500: sirve para ver si la bolsa está cara frente a su propia historia.

## Archivos

- `scripts/actualizar.py`: descarga los datos y genera `data/data.js`
- `panorama.js`: reglas de la explicación
- `probabilidades.js`: probabilidades a un año, contando los meses del pasado más parecidos a hoy
- `app.js`, `charts.js`, `app.css`, `index.html`: la app
- `bolsa1`: la versión con la tabla de riesgo de caídas. Usa los mismos datos
- `portada.html`: página para elegir entre las dos apps
- `.github/workflows/actualizar.yml`: actualización diaria y publicación

Información general y educativa. No es asesoramiento financiero.
