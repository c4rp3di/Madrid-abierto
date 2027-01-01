# Geodesia y terreno — investigación técnica

**Revisión:** 2027-01-01  
**Base de código:** `main`, Next v0.9.  
**Estado:** conversión EGM08-REDNAP integrada en el runtime del MDT y render de malla PASS en Chromium con WCS simulado; datum vertical del WCS y validación altimétrica con MDT real siguen BLOCKED/NOT RUN.

## 1. Objetivo

Construir una superficie de juego fiable en la que el personaje y los vehículos se apoyen sobre el terreno municipal, sin confundir alturas ortométricas, elipsoidales o cotas relativas de edificios. Cesium trabaja con altura elipsoidal WGS84; el proveedor de terreno del juego debe declarar explícitamente el datum y entregar la altura transformada.

## 2. Modelo geoidal oficial IGN

Fuente: [rejilla EGM08-REDNAP ASCII del IGN](https://datos-geodesia.ign.es/geoide/ascii/EGM08_REDNAP.asc).

Cabecera publicada:
- `NCOLS=841`, `NROWS=541`.
- `XLLCENTER=-9.5`, `YLLCENTER=35`.
- `CELLSIZE=0.01666666` grados (aprox. un minuto).
- `NODATA_VALUE=-999`.
- La primera fila de datos corresponde al norte; las filas avanzan hacia el sur.

El IGN describe EGM08-REDNAP como adaptación de EGM2008 al sistema vertical REDNAP. La documentación oficial explica que se calculó usando señales de nivelación con alturas ortométricas y elipsoidales; publica una precisión absoluta estimada de 3,8 cm sobre puntos de comprobación independientes. Esa cifra caracteriza el modelo geoidal, no la exactitud del MDT municipal ni la del conjunto de la cadena.

Convención que debe conservarse en el código:
- `h = H + N`: altura elipsoidal = altura ortométrica + ondulación geoidal.
- `H = h - N`: altura ortométrica = altura elipsoidal - ondulación geoidal.

No fijar un offset constante para Madrid. La ondulación se interpola en la rejilla oficial para cada posición. La rejilla no cubre puntos fuera de su extensión; en ese caso el proveedor debe fallar de forma explícita y no inventar una altura.

## 3. MDT municipal actualizado

Fuente: [Servicio de mapas del MDT actualizado — Geoportal del Ayuntamiento de Madrid](https://geoportal.madrid.es/IDEAM_WBGEOPORTAL/dataset.iam?id=SPA_28079_SERVICIO_MDT_MOSAICO_ACTUALIZADO).

La ficha municipal consultada indica:
- Datos de vuelos fotogramétricos de verano de 2023 y 2024.
- Mosaico de producción con paso de malla de 10 cm.
- Descarga generalizada de 1 m en COG.
- RMSE en coordenada Z declarado: 0,40 m.
- CRS horizontal: EPSG:25830.
- Licencia indicada: CC BY 4.0.
- Descarga: `https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/ELEVACIONES/ACTUALIZADO/MDT/MOSAICO/MDT_1m.zip`.

La ficha consultada no identifica de forma inequívoca un sistema de referencia vertical para las cotas Z. Por tanto, **no se debe aplicar EGM08-REDNAP al MDT hasta confirmar que sus alturas son ortométricas REDNAP o establecer la transformación correcta**. EPSG:25830 por sí solo define la referencia horizontal y no resuelve el datum vertical.

Los cuatro controles previamente revisados en Hortaleza y Moratalaz dieron MAE muestral aproximado de 0,172 m y RMSE muestral de 0,189 m frente a sus cotas de referencia. La muestra es pequeña, no cubre la ciudad y no autoriza a aplicar un offset medio.

## 4. SIGMA — alturas de edificios

Fuente: [servicio ArcGIS REST EDIFICIOS_ALTURAS del Ayuntamiento](https://sigma.madrid.es/hosted/rest/services/cartografia/EDIFICIOS_ALTURAS/MapServer).

La descripción oficial dice que la altura es estimada como diferencia entre la Z máxima de cada polígono de cambio y la Z mínima de las huellas, y advierte de omisiones de cambios inferiores a la tolerancia cartográfica (menos del 1,5% según la ficha consultada). Es una capa de alturas relativas/cambios, no una fuente independiente de cota del terreno. No usar `Z_HUELLA` como MDT ni sumar `ALTURA` a una cota no validada.

## 5. Código existente y alcance real

En `src/geo/egm08-rednap.js` ya existe:
- Parser ESRI ASCII Grid con cabeceras `xllcenter` o `xllcorner`.
- Interpolación bilineal y control de cobertura/NODATA.
- Conversión ortométrica-elipsoidal en ambos sentidos.
- Conversión puntual que devuelve `null` fuera de la rejilla.

En `tests/egm08-rednap.test.mjs` hay pruebas sintéticas de cabecera, orientación norte-sur, interpolación, NODATA, límites y signo de la transformación. Además, `tests/fixtures/egm08-rednap-madrid-sample.asc`, `egm08-rednap-ifema-sample.asc` y `egm08-rednap-control-847017.asc` contienen ventanas 2×2 extraídas de la rejilla oficial para regresiones puntuales. La rejilla completa 841×541 está versionada en `data/geodesia/EGM08_REDNAP.asc`: `terrain-runtime.js` la lee, valida sus dimensiones y la usa para convertir muestras del MDT etiquetadas como `ORTHOMETRIC_EGM08_REDNAP` a altura elipsoidal. El smoke test integrado confirma el cableado y render ECEF, aunque su respuesta WCS está simulada; esto no demuestra todavía que el WCS real use REDNAP.

GitHub Actions run #93 (`53188723104`), commit `8af990027800cb7b426908241ff192eac4f9e81c`: **77/77 pruebas Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. El run #94 (`53188799164`) también terminó success para la documentación geodésica. Estos resultados no prueban datos COG municipales ni Android.

## 6. Siguiente secuencia obligatoria

1. Obtener y conservar los metadatos XML completos del MDT y de sus ficheros COG; identificar VCS/datum vertical, unidades, nodata y cualquier transformación aplicada.
2. Descargar una muestra real del COG y de las líneas de ruptura; inspeccionar tags GeoTIFF, CRS, escala, nodata y valores, sin asumir el datum por el nombre del producto.
3. La rejilla completa EGM08-REDNAP ya se incorpora al runtime; mantener la verificación de origen, hash y cobertura con el ASC oficial.
4. Confirmar con metadatos/Cartografía el datum vertical del WCS MDT02; hasta entonces no tratar la etiqueta REDNAP como evidencia confirmada.
5. Obtener muestras WCS reales en puntos comunes con edificios I3S y controles independientes; comparar las cotas ya transformadas a WGS84 elipsoidal, sin offset fijo.
6. Mantener el proveedor MDT en EPSG:25830 con datum obligatorio, caché y rechazo de `UNDECLARED`; validar malla y muestreo contra respuestas reales.
7. Diseñar colliders simplificados a partir de huellas 2D municipales enlazadas por `ID_3D`; no usar automáticamente la malla visual I3S ni un raycast privado por frame.

## 7. Estados

| Elemento | Estado | Evidencia / limitación |
|---|---|---|
| Fuente oficial EGM08-REDNAP localizada | PASS | Rejilla ASCII y documentación IGN consultadas |
| Convención `h=H+N` documentada | PASS | Documentación IGN y módulo actual |
| Parser/interpolador EGM08 con pruebas sintéticas | PASS | Suite Node/CI |
| Muestra 2×2 extraída de la rejilla oficial IGN en Puerta del Sol | PASS | Fixture oficial parcial; interpolación reproducible, no valida el archivo completo |
| MDT municipal 1 m identificado | PASS | Ficha y descarga municipal localizadas |
| Datum vertical del MDT | BLOCKED | No queda declarado inequívocamente en ficha consultada |
| Carga de rejilla EGM08 completa (841×541) | PASS (runtime/Chromium) | Archivo completo versionado, dimensiones validadas por `terrain-runtime.js` y usado para la conversión; el WCS del smoke test es simulado |
| Integración EGM08 con runtime de terreno y malla ECEF | PASS parcial (Chromium) | `terrain-runtime.js` carga el ASC completo y `terrain-mesh.js` aplica `h=H+N`; WCS simulado en el smoke test |
| Datum vertical del WCS MDT02 | BLOCKED | El WCS no publica VCS explícito; la etiqueta REDNAP sigue inferida |
| Colliders de edificios y terreno | BLOCKED | La malla visual no constituye colisión; pendiente integrar huellas 2D municipales |
| Jugabilidad Android sobre terreno real | NOT RUN | Sin build integrada de terreno |

## 8. Atribución y licencias

- IGN: atribuir el modelo EGM08-REDNAP al Instituto Geográfico Nacional y conservar referencia a la fuente oficial.
- Ayuntamiento de Madrid: atribuir el MDT y sus derivados al Ayuntamiento de Madrid / Departamento de Cartografía; la ficha consultada indica CC BY 4.0.
- Antes de redistribuir paquetes derivados, verificar las condiciones específicas de cada conjunto de datos y conservar licencia, versión, fecha y procedencia en el manifiesto.


## 9. Revisión ampliada de metadatos y contrato vertical (2027-01-01)

Se consultó también el registro de serie ISO 19115 publicado por el catálogo IDE de la Comunidad de Madrid:
- Identificador: `SPA_28079_SERIE_MDT_MOSAICO_ACTUALIZADO`.
- CRS declarado: EPSG:25830 / ETRS89 UTM30N (referencia horizontal).
- Procedencia: entidades cartográficas restituidas a cota suelo, levantamientos topográficos y líneas de ruptura; generación de TIN, rasterización a COG por cuadrículas de 1 km.
- El mosaico de 10 cm se generaliza a 1 m mediante remuestreo por vecino más próximo.
- El registro consultable no expone un identificador de sistema vertical ni una transformación vertical. La ficha de servicio tampoco lo identifica. El XML bruto y los tags de los COG no pudieron descargarse en este entorno durante esta iteración; por ello la ausencia de datum en los metadatos consultables es un **bloqueo de evidencia**, no una demostración de qué datum se utilizó internamente.

Se incorpora `src/geo/height-datum.js`:
- `ELLIPSOIDAL_WGS84`: pasa la altura sin corrección.
- `ORTHOMETRIC_EGM08_REDNAP`: exige rejilla EGM08-REDNAP, longitud/latitud y aplica `h=H+N`.
- `UNDECLARED`, datum vacío o desconocido: rechazo explícito.
- Fuera de cobertura o NODATA: rechazo explícito.
- EPSG:25830 nunca se acepta como datum vertical.

Se añaden siete pruebas dirigidas en `tests/height-datum.test.mjs`. Las siete pruebas dirigidas del conversor quedaron incluidas en GitHub Actions run #93: **77/77 PASS**, más los dos smoke tests Chromium. La muestra oficial de Puerta del Sol pasó en run #98: **78/78 PASS** y ambos smoke tests. La ampliación a IFEMA tuvo un primer fallo en run #102: el valor esperado se había calculado usando 44° exactos como borde norte, ignorando que `35 + 540 × 0.01666666 = 43.9999964°`; se corrigió el esperado usando los centros de celda declarados. La suite corregida, con Puerta del Sol, IFEMA y el control REDNAP 847017, pasó en run #107 (`53189282142`), commit `5d03227f6871f0dafe5146e647c391fef469558e`: **80/80 PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS. La fixture representa solo tres ventanas 2×2, no la rejilla completa. Los commits del conversor son `9c9178096aaa1503afc57a0e4ff4c8d279250b27` y `8af990027800cb7b426908241ff192eac4f9e81c`; las muestras se añadieron entre `3ba9f14ea251f5f891a7649afe3c34ea59b82db3` y `7ce31d2343118c0d5c421784868daa2d5c1b2e7e`.

### Decisión técnica

No conectar todavía el conversor a `ground-sampler.js`: el módulo define el contrato de conversión y evita alturas ambiguas, pero el MDT municipal no puede etiquetarse como REDNAP hasta verificar su fuente vertical. El proveedor de terreno deberá recibir un datum vertical explícito desde el manifiesto/metadata del paquete, nunca inferirlo del EPSG horizontal.

### Próximas comprobaciones bloqueantes

1. Descargar el ZIP COG y extraer al menos una tesela de Madrid; registrar URL final, tamaño, SHA-256, tags GeoTIFF, CRS, unidades, nodata y valores.
2. Obtener respuesta del Departamento de Cartografía sobre el datum vertical del MDT y la relación de las cotas con REDNAP/Alicante.
3. Obtener/leer el XML bruto ISO del registro de serie y del servicio, no solo el resumen HTML del catálogo.
4. Descargar el ASC oficial IGN completo, verificar cabecera y SHA-256, probar las 454.981 celdas y contrastar varios puntos con interpolación del parser. La fixture actual solo valida cuatro valores del entorno de Puerta del Sol.
5. Ampliar controles independientes por varios distritos y comparar los puntos contra el raster, registrando la referencia vertical de cada control.


### Muestra oficial IGN — Puerta del Sol

La rejilla oficial se abrió directamente desde el servidor del IGN. Se verificaron las cuatro celdas contiguas usadas por la fixture, correspondientes a las filas 214–215 y columnas 347–348 (índices desde cero). Las fixtures conservan sus centros de celda y valores publicados con precisión de milímetro:

| Muestra | Punto de consulta (lon, lat) | Celdas norte | Celdas sur | N bilineal |
|---|---|---|---|---:|
| Puerta del Sol | -3.70379°, 40.41678° | 51.113, 51.111 | 51.114, 51.111 | 51.1116802078 m |
| IFEMA | -3.616°, 40.464° | 51.132, 51.137 | 51.127, 51.132 | 51.1314013618 m |

Las pruebas automatizadas usan tolerancia de 1 micrómetro respecto al resultado calculado a partir de los cuatro valores redondeados de cada ventana. Esto verifica orientación de filas, georreferenciación e interpolación del parser en dos ubicaciones reales; no demuestra la precisión absoluta del geoide en esos puntos ni sustituye la descarga/hash de la rejilla completa. Atribución: IGN, EGM08-REDNAP, CC BY 4.0.


## 10. Inspección del XML ISO 19115 original (2027-01-01, continuación)

Se recuperó el recurso XML enlazado desde el registro IDE de la Comunidad de Madrid:

- URL del XML: https://idem.comunidad.madrid/catalogocartografia/catalogocartografia/api/records/SPA_28079_SERIE_MDT_MOSAICO_ACTUALIZADO/formatters/xml
- Identificador: `SPA_28079_SERIE_MDT_MOSAICO_ACTUALIZADO`.
- Norma: ISO 19115 / ISO19115:2003/Cor 1 2006.
- CRS que figura en el XML: ETRS89 UTM30N / EPSG:25830.
- Extensión declarada: longitud -3.888585 a -3.516245; latitud 40.311410 a 40.645133.
- Procedencia declarada: vuelos de verano de 2023 y 2024, entidades restituidas a cota suelo, entidades de suelo de levantamientos topográficos y líneas de ruptura; generación de TIN, rasterización a COG por cuadrículas de 1 km, compresión Deflate 6 y mosaico a 10 cm y 1 m mediante vecino más próximo.
- El XML extraído no contiene un identificador de sistema vertical, código de datum vertical ni transformación de alturas. No aparecen referencias a REDNAP, Alicante, EGM08 ni EGM96 en el contenido recuperado.
- Contacto indicado por el propio registro: Departamento de Cartografía del Ayuntamiento de Madrid, dptocartografia@madrid.es.
- Recursos: cuadrícula de distribución ZIP, líneas de ruptura ZIP y mosaico COG de 1 m. La ficha de servicio enlaza el ZIP del mosaico; el registro de serie describe la distribución por cuadrículas.

**Conclusión reforzada:** el XML original tampoco permite asignar un datum vertical. La omisión es una limitación documental verificable, no evidencia de que las alturas sean elipsoidales ni ortométricas REDNAP. No habilita ninguna conversión automática. Debe solicitarse confirmación escrita al Departamento de Cartografía y contrastarla con los tags GeoTIFF y los controles de nivelación.

### Estado de la comprobación

| Comprobación | Estado | Evidencia |
|---|---|---|
| Ficha HTML del servicio MDT | PASS | CRS horizontal y descarga COG publicados |
| Registro ISO 19115 consultable | PASS | Registro IDE abierto |
| XML ISO 19115 original recuperado | PASS | Endpoint `/formatters/xml` extraído |
| Búsqueda de VCS/datum vertical en XML | PASS — no declarado | El contenido recuperado no identifica datum vertical ni transformación |
| Descarga e inspección de tags del COG | BLOCKED | No se ha podido obtener el ZIP/COG en este entorno |
| Confirmación oficial del datum por Cartografía | NOT RUN | Contacto identificado; consulta pendiente |
| Integración del MDT en el motor | BLOCKED | No etiquetar ni convertir alturas sin referencia vertical |

### Consulta técnica pendiente al Ayuntamiento

Solicitar que indiquen explícitamente: (1) datum vertical de las cotas Z del MDT 10 cm y del COG 1 m; (2) si están referidas a REDNAP, nivel medio del mar en Alicante, otro datum o alturas elipsoidales; (3) si se aplicó una transformación geoidal y cuál; (4) si las líneas de ruptura y los TIN usan la misma referencia; (5) si pueden facilitar un punto de control con coordenadas ETRS89, cota Z y reseña topográfica/nivelación. No inferir la respuesta a partir del EPSG horizontal.


## 11. Registro ISO del servicio y WMS GetCapabilities (2027-01-01)

Se amplió la comprobación al registro del **servicio** (además del registro de serie):

- XML del servicio: https://idem.comunidad.madrid/catalogocartografia/catalogocartografia/api/records/SPA_28079_SERVICIO_MDT_MOSAICO_ACTUALIZADO/formatters/xml
- Identificador: `SPA_28079_SERVICIO_MDT_MOSAICO_ACTUALIZADO`.
- Fecha de revisión: 2026-03-01; CRS publicado: EPSG:25830.
- El XML del servicio repite el origen fotogramétrico 2023–2024, malla 10 cm, RMSE Z 0,40 m y COG 1 m; no declara VCS/datum vertical ni operación de transformación.

También se leyó el WMS GetCapabilities publicado en:

`https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows?service=WMS&version=1.3.0&request=GetCapabilities`

La capa `MDT_ACTUALIZADO` anuncia los CRS de visualización EPSG:3857, EPSG:25830 y CRS:84. Son referencias horizontales; no aparece un CRS vertical ni una dimensión vertical. El servicio se describe como mapa renderizado (PNG y otros formatos), por lo que su GetCapabilities no aporta los tags internos del GeoTIFF ni acredita el datum de las cotas.

**Resultado acumulado:** ficha de servicio, XML de serie, XML de servicio y WMS GetCapabilities consultados; ninguno de los cuatro recursos declara la referencia vertical. Esta convergencia refuerza que la referencia vertical no está publicada en los metadatos de servicio inspeccionados, pero no permite deducir cuál se usó en origen. El bloqueo sigue vigente hasta disponer de tags de COG o confirmación oficial.


## 12. Consulta numérica WMS en control REDNAP 847017 (2027-01-01)

Se comprobó que el WMS no solo ofrece imágenes: responde a `GetFeatureInfo` para la capa `MDT_ACTUALIZADO` y devuelve el atributo numérico `ALTITUD`.

Consulta realizada:
- Servicio: `https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows`.
- Operación: WMS 1.3.0 `GetFeatureInfo`, `INFO_FORMAT=application/json`.
- Punto consultado: señal IGN REDNAP 847017, lon -3.723435028°, lat 40.437310167°.
- Transformación horizontal WGS84 → ETRS89 / UTM30N: E=438643.273694 m, N=4476547.459954 m.
- Respuesta WMS: `ALTITUD=644.2235717773438` m.
- Reseña de nivelación: H=644.4481 m; diferencia raster − reseña = -0.224528 m (aprox. -22.45 cm).
- RMSE Z declarado por el Ayuntamiento: 0.40 m.

**Interpretación limitada:** la diferencia puntual queda dentro del RMSE publicado y es compatible con una superficie de terreno próxima a la cota ortométrica de la señal. No es una validación independiente del datum: la marca de nivelación puede estar sobre una estructura y no exactamente sobre la superficie del MDT; además, el WMS consulta una celda/píxel y no proporciona tags de GeoTIFF ni VCS. El valor tampoco prueba por sí solo REDNAP. No aplicar offset ni cambiar el estado BLOCKED del datum.

Este resultado permite continuar con una futura batería de controles, siempre que cada punto tenga coordenadas verificadas, descripción física del monumento, cota de referencia, incertidumbre y selección de píxel documentada. La prueba actual es un primer sondeo de disponibilidad y lectura numérica WMS, no un control geodésico aceptado.

| Comprobación | Estado | Evidencia |
|---|---|---|
| WMS GetFeatureInfo devuelve valor numérico | PASS | JSON con atributo `ALTITUD` |
| Consulta en posición de la señal 847017 | PASS | Transformación a EPSG:25830 y respuesta reproducible en la consulta |
| Diferencia respecto a H de reseña | PASS — dentro del RMSE publicado | -0.224528 m frente a RMSE Z 0.40 m |
| Datum vertical del raster identificado | BLOCKED | El WMS no expone VCS/datum |
| Control 847017 aceptado como validación del MDT | NOT RUN | Falta confirmar coincidencia física marca-superficie y exactitud de muestreo |


## 13. Controles adicionales REDNAP en el ramal 847 (2027-01-01)

Se amplió el sondeo WMS a cuatro señales consecutivas del ramal 847 en el entorno de la A-5, usando sus reseñas IGN (coordenadas ETRS89 geográficas y altitud ortométrica) y consultando el centro de la posición transformada a EPSG:25830. Consultas WMS 1.3.0 `GetFeatureInfo`, capa `MDT_ACTUALIZADO`, `INFO_FORMAT=application/json`, ventana local 1 m × 1 m, píxel central I=50/J=50.

| Señal | Coordenadas ETRS89 (lon, lat) | H IGN (m) | MDT ALTITUD (m) | MDT − H (m) | Nota física de reseña |
|---|---|---:|---:|---:|---|
| 847001 | -3.772128250, 40.394083056 | 666.1725 | 666.570007 | +0.397507 | Clavo en bordillo de isleta triangular |
| 847002 | -3.771347278, 40.393773667 | 671.1084 | 670.014526 | -1.093874 | Clavo sobre huella del primer escalón de paso inferior; cota del monumento no representa necesariamente terreno |
| 847003 | -3.768763389, 40.395839639 | 668.3682 | 668.808105 | +0.439905 | Clavo sobre base de piedra alrededor de fuente ornamental |
| 847004 | -3.763620194, 40.399783056 | 658.0732 | 658.167236 | +0.094036 | Clavo en bordillo de hormigón junto a parada de autobús |

Se mantiene además el control 847017 consultado anteriormente:

| Señal | Coordenadas ETRS89 (lon, lat) | H IGN (m) | MDT ALTITUD (m) | MDT − H (m) | Nota |
|---|---|---:|---:|---:|---|
| 847017 | -3.723435028, 40.437310167 | 644.4481 | 644.223572 | -0.224528 | Señal en cruce A-6; coincidencia exacta de marca y superficie raster no verificada |

### Estadística exploratoria

- Las cinco señales: media residual -0.077391 m; RMSE 0.566983 m. El RMSE está dominado por 847002, cuyo monumento está explícitamente en un escalón de paso inferior y no representa el terreno circundante.
- Excluyendo solo 847002 por esa incompatibilidad física documentada: n=4, media +0.176730 m, MAE 0.288994 m, RMSE 0.320462 m; residual mínimo -0.224528 m y máximo +0.439905 m.
- Los cuatro restantes se encuentran dentro de ±0.44 m, comparable al RMSE Z 0.40 m declarado por el Ayuntamiento, pero no son un conjunto de control de terreno limpio: tres marcas están sobre bordillos/base de fuente y la cuarta no tiene comprobación de coincidencia con la superficie raster.
- El resultado es compatible con el orden de precisión publicado, pero **no determina el datum vertical** ni permite aplicar un offset. La muestra está concentrada en un único ramal y varias marcas están sobre elementos construidos.

### Clasificación

| Comprobación | Estado | Evidencia |
|---|---|---|
| Recuperar reseñas IGN 847001–847004 | PASS | Buscador/PDF oficial IGN; coordenadas, H y descripciones físicas |
| Transformar coordenadas a EPSG:25830 | PASS | Transformación ETRS89 geográfica a UTM30N |
| Consultar valores numéricos WMS de las cuatro señales | PASS | Respuestas JSON `ALTITUD` |
| Identificar 847002 como punto no representativo del terreno | PASS | Reseña indica huella del primer escalón de paso inferior |
| Validación independiente del datum del MDT | BLOCKED | No hay VCS/datum en metadatos ni tags del COG; marcas sobre estructuras |
| Aceptar estadística como calibración vertical | NOT RUN | Muestra exploratoria, no homogénea y espacialmente limitada |

Fuentes de reseñas: IGN REDNAP, línea 847, señales 847001–847004; reseñas recuperadas por búsqueda indexada del PDF oficial. Las altitudes de referencia son las ortométricas publicadas por IGN.


## 14. Acceso al ASCII oficial completo EGM08-REDNAP (2027-01-01)

Se consiguió abrir directamente el recurso ASCII completo del IGN en el visor web, aunque no se pudo descargar como archivo al entorno de trabajo:

- URL: https://datos-geodesia.ign.es/geoide/ascii/EGM08_REDNAP.asc
- Cabecera expuesta: `NCOLS 841`, `NROWS 541`, `XLLCENTER -9.5`, `YLLCENTER 35`, `CELLSIZE 0.01666666`, `NODATA_VALUE -999`.
- El visor declara 45.991 líneas de texto: 6 líneas de cabecera y 541 filas de datos presentadas en 85 segmentos de texto por fila. La presentación web divide las filas en segmentos; no debe confundirse con el formato físico original del fichero.
- Se pudo inspeccionar tanto el inicio como el final del recurso. Esto confirma que el endpoint sirve el contenido completo en modo lectura web.
- La descarga directa al entorno y el cálculo SHA-256 siguen BLOCKED; por tanto, no se ha incorporado la rejilla completa al repositorio ni se declara validado el parser de fichero completo.
- Los fixtures locales 2×2 oficiales siguen siendo las únicas muestras usadas por las pruebas automatizadas actuales.

Próximo paso: conseguir una copia binaria/textual descargable del ASCII para calcular hash, validar las 541×841 celdas, contar NODATA y ejecutar el parser completo; mientras tanto, mantener el adaptador geoidal limitado a la rejilla local/muestras y sin extrapolación.


## 15. Verificación integral y fijación de EGM08-REDNAP (2027-01-01)

Se creó `scripts/verify-egm08-rednap.mjs` y el workflow aislado `.github/workflows/verify-egm08-rednap.yml`. El workflow descarga el fichero oficial del IGN, lo analiza con el parser del proyecto, valida georreferenciación/dimensiones y contrasta tres muestras de Madrid; después fija la rejilla y su suma SHA-256 en el repositorio.

**GitHub Actions — workflow “Verify official IGN EGM08-REDNAP grid”:**
- Run #1 `53190792007`: PASS, descarga del original y verificación completa.
- Run #2 `53190866864`: PASS, descarga/verificación y fijación del fichero en el repo.
- Run #3 `53190916423`: PASS, verificación endurecida de dimensiones, georreferenciación y NODATA; comprobó que la fijación ya estaba sincronizada.

Resultados medidos en los logs de CI:
- Fichero: `data/geodesia/EGM08_REDNAP.asc`.
- Tamaño: 4.094.921 bytes.
- SHA-256: `cb19d6da658d06a6f31a06c55113218bde6a0381ab995927ef55b88c3d9d5d61`.
- Dimensiones: 841 × 541 = 454.981 celdas.
- NODATA: 0.
- Paso: 0.01666666°; centro oeste -9.5°; centro norte calculado 43.9999964°; NODATA declarado -999.
- Rango de valores: 38.772–58.118 m.
- Puerta del Sol: N=51.111680207754105 m; diferencia frente al control de referencia de script 7.8×10⁻⁹ m.
- IFEMA: N=51.131401361760545 m; diferencia 3.8×10⁻⁸ m.
- REDNAP 847017: N=51.1148625926117 m; diferencia 1.9×10⁻⁷ m frente al valor esperado de la muestra.

El archivo está incorporado en el repositorio junto con:
- `data/geodesia/EGM08_REDNAP.asc.sha256`.
- `data/geodesia/README.md`, con atribución IGN y nota de aplicación exclusiva a alturas explícitamente REDNAP.
- `scripts/verify-egm08-rednap.mjs`, verificador reproducible.
- `.github/workflows/verify-egm08-rednap.yml`, workflow manual y disparado al modificar verificador/workflow; fija automáticamente el fichero oficial actualizado tras verificarlo.

**Conclusión:** rejilla EGM08-REDNAP íntegra y parser validado con los 454.981 valores reales: PASS. Esto elimina el bloqueo de disponibilidad/verificación de la rejilla geoidal. No elimina el bloqueo del datum vertical del MDT municipal: la rejilla solo se puede aplicar a cotas ortométricas que estén confirmadas como REDNAP. No se conecta aún al terreno ni a Cesium.


## 16. Intento de inspección de COG municipal y estado del recurso (2027-01-01)

Se creó un workflow separado `.github/workflows/inspect-madrid-mdt-cog.yml` y el inspector `scripts/inspect-madrid-mdt-cog.py` (GDAL) para descargar el ZIP municipal, extraer los GeoTIFF y registrar WKT, geotransform, metadatos, nodata, escalas, offsets y unidades de bandas.

La descarga oficial del mosaico 1 m está publicada en la ficha del Ayuntamiento:

`https://geoportal.madrid.es/fsdescargas/IDEAM_WBGEOPORTAL/ELEVACIONES/ACTUALIZADO/MDT/MOSAICO/MDT_1m.zip`

Resultados de ejecución:
- Run #1 `53191028226`: GDAL instalado correctamente; descarga detenida con HTTP 403 (485 bytes). Inspección GeoTIFF no ejecutada.
- Run #2 `53191128459`: repetición con HTTP/1.1, User-Agent de navegador, Referer del catálogo y Origin; volvió a responder HTTP 403 (485 bytes). Inspección GeoTIFF no ejecutada.
- Se siguió el recurso de cuadrícula de distribución del registro ISO: el enlace `cuadricula_1kmx1km.zip` redirige a la página municipal de “servicio o recurso no disponible”.

### Inconsistencia de distribución del registro

El resumen de la serie declara COG y TIN shapefile; sin embargo, la lista concreta de recursos online consultable publica el KML de ámbito, el ZIP de cuadrícula de distribución y el ZIP de líneas de ruptura. No aparece un enlace directo a un shapefile TIN. La declaración de producción confirma que se genera TIN, se rasteriza a COG y se corta en cuadrículas de 1 km; esto no acredita que el TIN fuente esté disponible para descarga pública.

**Conclusión:** no se han obtenido bytes del COG ni tags GeoTIFF; por tanto, el VCS/datum vertical sigue sin identificarse. La descarga queda BLOCKED por el endpoint público que devuelve 403 desde GitHub Actions incluso con cabeceras de navegador, y por el recurso de cuadrícula redirigido a página de mantenimiento. El script de inspección está preparado pero no ha procesado ningún raster. No etiquetar MDT como REDNAP ni aplicar EGM08.

Próximas vías: solicitar al Departamento de Cartografía un enlace de descarga operativo y la referencia vertical; comprobar si existe un endpoint alternativo del catálogo/servidor; y, si facilitan un fichero, ejecutar el inspector GDAL sin modificar el motor.



## 17. Cargador local de la rejilla y regresión del núcleo (2027-01-01)

Se añadió `src/geo/egm08-rednap-loader.js`:
- Resuelve la ruta relativa `data/geodesia/EGM08_REDNAP.asc` desde el módulo de la aplicación; no consulta un servidor geoidal externo.
- Descarga el recurso del mismo despliegue, analiza el ASC con el parser existente y exige las dimensiones oficiales 841 × 541.
- Memoiza la promesa para que llamadas concurrentes/repetidas compartan una única carga en memoria.
- Si la descarga o el parseo falla, limpia la promesa fallida para permitir reintentar.
- El módulo expone también una factoría para tests con fetch simulado.

Se añadieron cuatro pruebas en `tests/egm08-rednap-loader.test.mjs`: URL relativa empaquetada, carga concurrente memoizada, reintento tras HTTP fallido y rechazo de dimensiones inesperadas.

**CI principal run #133** (`53191346335`), commit `d05ee59b5dfd931a888ebac28c17f0c6ba543499`:
- 84/84 pruebas Node PASS (incluye las cuatro nuevas pruebas del cargador).
- InputRouter BROWSER PASS.
- INDEX v0.9 BROWSER PASS con Cesium y tilesets simulados; personaje, muestreo de suelo, límite de altura, sombra, reinicio, movimiento, drag-look y consola limpia.

**Alcance:** el cargador está implementado y probado, pero no se conecta aún al módulo GroundSampler ni a Cesium. El datum vertical del MDT municipal sigue sin confirmación; cargar el geoide no autoriza a aplicarlo a una cota de datum desconocido.


## 18. Fuente alternativa de terreno IGN PNOA MDT02 (2027-01-01)

La descarga del COG municipal de 1 m sigue bloqueada por HTTP 403. Para no detener el motor se incorporó una fuente alternativa oficial: el WCS del IGN PNOA MDT02, cobertura `Elevacion25830_2`, resolución de 2 m y CRS horizontal EPSG:25830.

Endpoint: `https://servicios.idee.es/wcs-inspire/mdt`.

Implementación:
- `src/geo/wcs-asc.js`: extracción de la parte ESRI ASCII desde `multipart/related`.
- `src/geo/utm30.js`: transformación ETRS89 geográfico ↔ UTM30N, validada con controles de coordenadas EPSG:25830.
- `src/geo/ign-mdt02-source.js`: petición WCS por teselas UTM de 1 km, 500 × 500 muestras, validación de dimensiones/origen/resolución, interpolación bilineal y caché de promesas.
- `src/geo/terrain-tile-codec.js`: almacenamiento binario con cuantización a centímetro, offset por tesela, Int16/Int32 y gzip.
- `src/geo/terrain-tile-store.js`: OPFS prioritario, IndexedDB de respaldo, persistencia de bytes y deduplicación de escrituras concurrentes.
- `src/geo/ign-mdt02-installer.js`: preflight de cuota, persistencia solicitada, concurrencia limitada, reintentos y reanudación a partir de las teselas ya guardadas.

### Comprobaciones reales del servicio

- Chromium ejecutó un GET directo al WCS desde origen web: HTTP 200, CORS permitido y respuesta multipart legible. La primera prueba tenía un error en la expresión de comprobación del ASCII; corregido, el test de CORS pasó.
- Una tesela de 1 km devuelve 500 × 500 alturas a 2 m.
- Se descargaron seis teselas representativas distribuidas por el término municipal. Todas devolvieron dimensiones, celda y origen esperados; las seis contenían alturas válidas y cero NODATA.
- Prueba real en Puerta del Sol: altura ortométrica WCS 648.227 m; N EGM08-REDNAP 51.111680 m; conversión elipsoidal 699.339 m. Esta es una muestra de integración del servicio, no un nuevo punto de control geodésico independiente.
- Prueba Chromium de una tesela real, serialización, escritura/lectura OPFS y fallback IndexedDB: PASS. La altura recuperada tras cuantización difiere menos de 5 mm.
- Instalador real con tres teselas de zonas distintas de Madrid: 3/3 instaladas, 0 fallidas, 960.905 bytes persistidos (media 320.302 bytes/tesela en esa muestra).

## 19. Manifiesto municipal de teselas

Se generó `data/terrain/ign-mdt02-madrid-tiles.json` a partir del polígono oficial del término municipal, capa `TERMINO_MPAL_AYTO_MADRID`, FeatureServer layer 4, EPSG:25830.

- Superficie geométrica: 604.015 km².
- Teselas cuadradas de 1 km que intersectan el municipio: **707**.
- Cada tesela: 500 × 500 celdas, 2 m.
- Estimación conservadora de instalación completa: 247.450.000 bytes (aprox. 247 MB decimales). La muestra real de tres teselas sugiere un tamaño comprimido medio menor, pero no se ha descargado el conjunto completo.
- El juego avisa del tamaño estimado y recomienda Wi-Fi; el instalador descarga en segundo plano después de preparar la zona inicial.
- La instalación completa de las 707 teselas todavía está NOT RUN. El instalador sí se probó con tres teselas reales y sus pruebas unitarias de reanudación, cuota, reintentos y concurrencia pasan.

## 20. Malla ECEF y runtime integrados en Next

Se añadieron:
- `src/geo/terrain-mesh.js`: convierte las alturas ortométricas a elipsoidales usando EGM08-REDNAP y genera geometría ECEF para Cesium.
- `src/geo/terrain-mesh-layer.js`: streaming de teselas cercanas, lectura local primero, descarga si falta, LOD central 4 m y vecinas 8 m, creación y retirada de `Cesium.Primitive`.
- `src/game/terrain-runtime.js`: inicializa rejilla geoidal, manifiesto, store, fuente WCS, capa y el instalador offline.
- `index.html`: el personaje usa ahora la altura del MDT02 convertida a WGS84 elipsoidal; la malla de terreno se renderiza bajo el jugador y las teselas se actualizan al cambiar de cuadrícula UTM. La instalación municipal completa se ejecuta en segundo plano.

Pruebas:
- CI principal run #212 (`53198290098`): **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- El smoke integrado de `index.html` utiliza WCS sintético y tilesets simulados; comprueba el runtime local, el geoide real versionado, el Primitive de terreno, altura del personaje, sombra, reinicio, movimiento y consola limpia.
- Prueba independiente con WCS real + CesiumJS 1.148.1: tesela real convertida en Primitive, tesela guardada en OPFS, segunda actualización reutiliza la misma malla; PASS (run #3 `53198047080`).
- Pruebas unitarias de geometría, store, instalador y runtime incluidas en la suite principal.

### Referencia vertical: estado y cautela

El servicio WCS declara alturas ortométricas, pero la ficha de cobertura no expone un VCS/datum vertical explícito. El runtime registra `INFERRED_FROM_NATIONAL_REFERENCE`: la etiqueta REDNAP se basa en el RD 1071/2007, artículo 4 (referencia altimétrica peninsular Alicante, materializada por REDNAP), y en la compatibilidad observada con señales IGN; no se presenta como declaración VCS explícita del dataset. La conversión a elipsoidal está implementada y probada, pero esta inferencia debe mantenerse visible hasta obtener confirmación del IGN o un metadato vertical formal del servicio.

### Límites pendientes

- El COG municipal 1 m y sus tags GeoTIFF siguen bloqueados por HTTP 403; no se ha determinado su datum vertical.
- No se ha completado la descarga de las 707 teselas.
- Los 21 ZIP Multipatch distritales todavía no están integrados en el instalador de contenido.
- Las zonas 3D ArcGIS continúan siendo streaming remoto; no hay todavía paquete offline de edificios.
- Colisiones de terreno/edificios, física del personaje y primer coche siguen pendientes de integración y aceptación.
- Android/Xiaomi y rendimiento móvil: NOT RUN en esta iteración.


## 21. Segunda vía municipal: WMS MDT_2025 y GeoTIFF paletizado (2027-01-01)

Se investigaron dos servicios raster oficiales:
- `https://servpub.madrid.es/georaster/ELEVACIONES/MDT_2025/ows`
- `https://servpub.madrid.es/georaster/ELEVACIONES/MDT_ACTUALIZADO/ows`

Resultados:
- WMS GetCapabilities: HTTP 200 en ambos servicios; capas `MDT_2025` y `MDT_ACTUALIZADO` disponibles.
- WCS GetCapabilities 2.0.1: el servidor devuelve XML de excepción `ServiceUnavailable`, texto `Service Raster is disabled`; no publica CoverageId ni DescribeCoverage.
- WMS GetMap `image/tiff`: rechazado con ServiceException.
- WMS GetMap `image/geotiff`: HTTP 200, pero GDAL identifica los GeoTIFF como banda Byte con interpretación Palette, no como banda numérica de elevación. Incluyen georreferenciación EPSG:25830, pero sus valores son índices de color; no se deben usar como alturas del terreno.
- Los ZIP municipales 2025, 2026, malla 2023 y líneas de ruptura siguen devolviendo HTTP 403 (478–512 bytes HTML) desde GitHub Actions, incluso con cabeceras de navegador.

### WMS GetFeatureInfo en cuatro señales REDNAP

El WMS devuelve atributos de elevación para las señales 847001, 847003, 847004 y 847017. Para MDT_2025 se obtuvieron respectivamente 666.5700, 668.6107, 658.1771 y 644.2209 m frente a H REDNAP 666.1725, 668.3682, 658.0732 y 644.4481 m.

- Residuales MDT_2025 − H: +0.3975, +0.2425, +0.1039 y −0.2272 m.
- Media +0.1292 m; MAE 0.2428 m; RMSE 0.2642 m.
- MDT_ACTUALIZADO en la misma sonda: media +0.1808 m; MAE 0.2931 m; RMSE 0.3226 m.

Estos cuatro puntos están sobre bordillos, base de fuente u otras superficies construidas, no forman una muestra homogénea de terreno abierto. Los residuales son compatibles con el RMSE municipal publicado (0.40 m), pero no validan el datum vertical. Tampoco se ha identificado un VCS explícito en las capacidades WMS.

**Conclusión:** WMS es útil para visualización y consulta puntual, pero el GeoTIFF paletizado no es un DEM numérico y WCS está deshabilitado. No sustituye al WCS numérico del IGN MDT02 para la malla de terreno. Se mantiene la cautela sobre la inferencia REDNAP de la fuente IGN.


## 22. Metadatos de producción WMS y contraste actualizado (2027-01-01)

Se recuperó el contenido de GetCapabilities de ambos servicios municipales. El WMS de MDT_2025 describe un modelo generado a partir del vuelo fotogramétrico de verano de 2023, con regeneración de cuadrículas afectadas por actualizaciones topográficas durante 2025. MDT_ACTUALIZADO describe datos de vuelos de verano de 2023 y 2024, entidades restituidas a cota suelo y líneas de ruptura para excluir elementos elevados de la triangulación.

Ambos publican paso de malla de 10 cm y error medio cuadrático en coordenada Z de 0,40 m. Los CRS anunciados por WMS son EPSG:3857, EPSG:25830 y CRS:84, que son referencias horizontales. Las capacidades no declaran sistema vertical, VCS, datum altimétrico ni transformación de alturas. El texto confirma que son modelos de terreno (no DSM de cubiertas), pero no permite asignar sus cotas a REDNAP.

### Segunda consulta puntual reproducible

Workflow `.github/workflows/probe-madrid-mdt-wms.yml`, run `53198290111`, commit `d3be3d05da6924e3fe134866afaadb47927d54f7`: PASS. Consultó GetCapabilities y GetFeatureInfo en cuatro señales REDNAP. Resultados MDT_ACTUALIZADO (m): 847001 666.5700073; 847003 668.8114624; 847004 658.1801147; 847017 644.2235718. Frente a H REDNAP, residuales +0.3975, +0.4433, +0.1069 y -0.2245 m. No son correcciones de datum: incluyen el error de MDT y la posible diferencia física entre la señal y el terreno rasterizado.

### Estado de aceptación

- Metadatos de producción, resolución nominal y RMSE Z publicados: PASS.
- CRS horizontal identificados: PASS.
- VCS/datum vertical identificado en WMS: NOT FOUND.
- Contraste puntual en cuatro señales: PASS como comprobación exploratoria; NO PASS como validación geodésica.
- Aplicar EGM08-REDNAP a las cotas municipales: BLOCKED hasta obtener declaración vertical inequívoca o validación independiente adecuada.

No se cambia el proveedor de terreno del juego ni se calibra el MDT con estos cuatro residuales.


### Confirmación de formato interno GeoTIFF (run #3 `53199507781`)

La repetición corregida leyó cuatro respuestas WMS `image/geotiff` con rasterio/GDAL. Todas son GTiff EPSG:25830, una banda `uint8`, interpretación `palette`, tabla de 256 colores y resolución 0,10 m. Los valores de banda son índices cromáticos (muestras observadas 100–150), no alturas en metros. Se descarta definitivamente este formato WMS como sustituto de la fuente DEM. WCS 1.0.0/1.1.1/2.0.1 devuelve `ServiceUnavailable: Service Raster is disabled`.


## 22. Prueba de controles táctiles en Chromium móvil (2027-01-01)

Se añadió `tests/browser/index.mobile.browser.mjs` y workflow `.github/workflows/test-index-mobile.yml` con Chromium configurado como teléfono (viewport 412 × 915, deviceScaleFactor 2, isMobile y hasTouch).

Run #4 `53200011716`: PASS.
- Joystick: eventos `pointerdown/pointermove` con `pointerType=touch`; entrada X=0.697 y movimiento real del jugador (longitud −3.7034500 → −3.7034385 en el intervalo de prueba).
- Cámara: drag táctil cambia yaw.
- Botón direccional: estado activo mientras se mantiene el dedo y liberado al levantarlo.
- Joystick y panel direccional dentro del viewport; sin scroll horizontal.
- Terreno local inicializado y cero excepciones JavaScript.

Los tres primeros intentos fallaron por una aserción del test que leía `longitude/latitude` cuando la API devuelve `lon/lat`; el registro de eventos ya mostraba el joystick activo y al jugador moviéndose. Se corrigió el test y run #4 pasó. No se detectó un fallo del control táctil del juego.

**Alcance:** esto es emulación móvil en Chromium de escritorio, no prueba en Android físico. Xiaomi/Android y rendimiento real siguen NOT RUN.

CI principal run #237 `53200011887`: **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS tras la integración de terreno.


## 22. Prueba de controles táctiles y catálogo de descargas 3D (2027-01-01)

### Prueba de interacción móvil emulada

Se añadió `tests/browser/index.mobile.browser.mjs` y el workflow `.github/workflows/test-index-mobile.yml`. Chromium se configura con viewport 412 × 915, deviceScaleFactor 2, isMobile y hasTouch, y los gestos se envían mediante CDP como eventos táctiles reales para la página.

Ejecución #6 `53200633644`: **PASS**. Comprueba:
- Ausencia de overflow horizontal y controles dentro de la pantalla.
- Joystick: pointerdown/move de tipo touch, entrada analógica no nula y desplazamiento geográfico del jugador.
- Drag-look sobre canvas y cambio de yaw de cámara.
- Cuatro botones: avanzar, retroceder, izquierda y derecha; activación mantenida y liberación al levantar el dedo.
- CORRER: activación y liberación táctil.
- SALTAR: activación de la ventana de salto.
- Sin excepciones JavaScript.

La instrumentación `getJoystickState` y `getJumpActive` queda disponible solo con `?test=1`; no se expone en el modo normal. Esta prueba es Chromium móvil emulado, no aceptación en Android físico/Xiaomi.

CI principal run #245 (`53200847370`): **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.

### Catálogo municipal de edificios 3D actualizado (01/07/2026)

Se inspeccionó el selector dinámico oficial de descargas del conjunto `ece2d15a-d16f-46e8-aaec-9576771b9997`. Ofrece cinco categorías:
1. `SHAPE-MULTIPACH-DISTRITOS`: 21 ZIP, tamaño publicado total 222.38 MB.
2. `SHAPE-MULTIPACH-MDT-BARRIOS`: descarga mediante selección en mapa.
3. `IFC4x3-MDT-BARRIOS`: descarga mediante selección en mapa.
4. `SHAPE-MULTIPACH-MANZANAS`: descarga mediante selección en mapa.
5. `OBJ-MANZANAS`: descarga mediante selección en mapa.

Las cuatro últimas no publican URLs de archivo ni tamaños hasta seleccionar entidades en el visor dinámico. El catálogo no muestra una categoría I3S/SLPK en este selector; el SLPK de ciudad completa es un recurso independiente de la ficha del dataset.

### Acceso a los paquetes y límites de la prueba

- Workflow #1 `53200541027`: 21/21 distritos respondieron HTTP 403 tanto en HEAD como en GET Range desde GitHub Actions. El total publicado es 222.38 MB.
- Workflow #2 `53200914874`: recursos SLPK de ciudad completa 2026 y de edificios en construcción, shapefile 2D con ID_3D y ZIP del tema 01 respondieron HTTP 403 en HEAD y GET Range desde GitHub Actions.
- En una sesión de navegador interactiva anterior, la URL oficial de `14.Moratalaz_3D.ZIP` no mostró Access Denied y el navegador pareció iniciar una descarga, pero el entorno no expone el gestor de descargas ni permite confirmar que el archivo terminara. Por tanto, esto no es una descarga verificada ni habilita todavía la integración.

**Estado de edificios LOD2 offline: BLOCKED** por acceso reproducible a los bytes. La vía de descarga mediante selección en mapa sigue sin automatizarse. No se ha integrado ningún Multipatch/IFC/OBJ/SLPK en el juego. La capa de edificios que ya se ve por streaming remoto no se considera paquete offline.


### Revalidación tras aislar la instrumentación de prueba (2027-01-01)

Se modificó `index.html` para que `getJoystickState` y `getJumpActive` solo existan cuando la URL lleva `?test=1`; el juego normal no expone esos dos accesores de diagnóstico.

Tras el cambio:
- Workflow móvil #7 `53201299130`: **PASS**, joystick analógico, drag-look, cuatro direcciones, correr, saltar, liberación y viewport 412×915.
- Workflow de integración de terreno #9 `53201299113`: **PASS**, smoke integrado de Cesium, WCS MDT02 simulado, geoide EGM08 local, terreno ECEF, personaje, sombra, reinicio, movimiento y consola limpia.
- CI principal #250 `53201321875`: **116/116 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.

La prueba de WCS real con CesiumJS 1.148.1 y 9 teselas permanece PASS en el workflow dedicado #2 `53196713651`; el runtime municipal completo de 707 teselas continúa NOT RUN.


## 23. Descargas oficiales Multipatch por distrito (2027-01-01)

Se inspeccionó la página dinámica oficial `descargasDisponibles.iam?fileIdent=ece2d15a-d16f-46e8-aaec-9576771b9997`. La categoría `SHAPE-MULTIPACH-DISTRITOS` publica 21 ZIP, uno por distrito. Se incorporó el inventario a `data/buildings/multipatch-district-manifest.json` con URL codificada, nombre, distrito, tamaño publicado y estado explícito `NOT_VERIFIED`.

La tabla del portal publica estos tamaños (MB):
- Centro 18.49; Arganzuela 5.61; Retiro 2.97; Salamanca 5.99; Chamartín 8.01; Tetuán 7.87; Chamberí 5.25; Fuencarral-El Pardo 17.78; Moncloa-Aravaca 20.74; Latina 7.94; Carabanchel 13.75; Usera 6.30; Puente de Vallecas 9.43; Moratalaz 2.10; Ciudad Lineal 30.01; Hortaleza 21.72; Villaverde 5.66; Villa de Vallecas 7.99; Vicálvaro 6.36; San Blas-Canillejas 11.11; Barajas 7.30.
- Suma de tamaños publicados en la tabla: 222.38 MB. Una estimación anterior del inventario había dado 231.56 MB; la diferencia no se puede resolver sin tamaños exactos Content-Length/descargas completas. El manifiesto deja `exactBytes=null`.

### Acceso y límites comprobados

- GitHub Actions ejecutó HEAD y GET Range sobre los 21 enlaces: los 21 respondieron HTTP 403 (HTML Access Denied) desde el runner.
- Navegador TinyFish en perfil stealth abrió directamente `14.Moratalaz_3D.ZIP`: no mostró Access Denied y el navegador pareció iniciar una descarga adjunta. El entorno no expone el gestor de descargas ni permite confirmar que la transferencia llegara al 100%; tamaño publicado 2.10 MB.
- Intento separado de verificar CORS mediante `fetch()` desde un origen externo no se pudo ejecutar en la herramienta de navegador; CORS permanece NOT RUN.
- La página de descargas tiene otras cuatro categorías: Multipatch con MDT por barrio, IFC4x3 con MDT por barrio, Multipatch por manzana y OBJ por manzana. Esas categorías solo ofrecen selección en visor de mapa; no publican una lista de paquetes ni tamaños. La ficha no lista I3S/SLPK.

**Conclusión:** el inventario de 21 ZIP está identificado y versionado, pero la descarga programática desde el entorno de CI está bloqueada y la descarga de navegador solo se observó iniciar para Moratalaz. No se han descargado ni integrado los Multipatch. Instalador offline de edificios: NOT RUN/BLOCKED hasta confirmar acceso binario desde el origen real del juego y verificar un ZIP completo.


## 10. Integración de terreno e inspección EGM96 (2027-01-01)

El runtime `src/game/terrain-runtime.js` ya carga la rejilla EGM08-REDNAP completa, el manifiesto MDT02 y la fuente WCS; `src/geo/terrain-mesh.js` convierte las alturas ortométricas de la tesela a ECEF WGS84 mediante `h=H+N`. El workflow principal #314 (`53208746795`) confirmó en Chromium que Cesium renderiza la malla ECEF y que el personaje recibe una altura elipsoidal, pero el WCS del smoke test estaba simulado. No declarar aún validación del MDT real ni de su datum vertical.

La capa I3S `MODELADO_3D_MADRID` declara `EGM96_height` y VCS WKID 5773; se convierte usando la rejilla EGM96 local. El workflow de verificación geoidal #12 (`53208746748`) descargó la rejilla NGA EGM96 15′ (1440×721) y confirmó que el asset local binario coincide con el origen: SHA-256 `3414f586fa1797039a85329b2832dc06585c7993b495690be0dc6a9b0672beeb`.

Comparación de ondulaciones en ocho ubicaciones de Madrid:

| Punto | N EGM96 (m) | N EGM08-REDNAP (m) | N08 − N96 (m) |
|---|---:|---:|---:|
| Centro | 51,8174 | 51,1116 | −0,7058 |
| Fuencarral-El Pardo | 51,9907 | 51,1702 | −0,8205 |
| Hortaleza | 51,8434 | 51,1280 | −0,7154 |
| Villa de Vallecas | 51,7304 | 51,1179 | −0,6126 |
| Latina | 51,8178 | 51,1322 | −0,6856 |
| IFEMA | 51,8283 | 51,1309 | −0,6974 |
| REDNAP 847017 | 52,0723 | 51,2809 | −0,7914 |
| Moratalaz | 51,7787 | 51,1157 | −0,6630 |

Estas diferencias describen dos modelos geoidales distintos. No son un offset que deba sumarse a una capa ya transformada. El camino correcto es convertir cada fuente con su propio modelo: MDT02 con EGM08-REDNAP (si se confirma su datum ortométrico REDNAP) e I3S con EGM96; ambos resultados se expresan en WGS84 elipsoidal. La prueba no mide todavía la separación entre la base real de un edificio y el terreno en el mismo XY.

Estados actualizados:
- Rejilla EGM96 original y asset local: **PASS** (workflow #12).
- Conversión y render de malla ECEF con geoide EGM08 local: **PASS** en Chromium, con WCS simulado (workflow #314).
- Streaming I3S real en cinco zonas: **PASS** (workflow #9).
- Datum vertical del WCS MDT02: **BLOCKED** por falta de VCS explícito confirmado.
- Cotas coincidentes de base I3S y MDT02 real: **NOT RUN**.
- Colisiones horizontales del jugador con edificios: **BLOCKED**; las huellas 2D con `ID_3D` son la vía a investigar.


### Muestra WCS real y transformación completa — Puerta del Sol (2027-01-01)

Workflows #7 (`53209711097`, `53209710916`) ejecutaron el test de navegador contra `https://servicios.idee.es/wcs-inspire/mdt` sin interceptar el WCS. Resultado en lon −3.703790°, lat 40.416780°:

| Magnitud | Valor |
|---|---:|
| ETRS89 / UTM30 E | 440291.2888 m |
| ETRS89 / UTM30 N | 4474255.1553 m |
| Altura ortométrica WCS | 648.227449 m |
| Ondulación EGM08-REDNAP | 51.111680 m |
| Altura elipsoidal WGS84 | 699.339129 m |

La tesela real contiene 500×500 celdas de 2 m (250.000 válidas), con rango H 634.869–668.007 m. La capa construyó nueve teselas ECEF en Cesium (ventana 3×3 km), sin fallos; una segunda actualización reutilizó las nueve desde caché. Se registraron nueve primitivas Cesium y 333.847 bytes persistidos para la tesela central. Cero errores JS.

Este resultado valida el camino de datos WCS real → interpolación → conversión EGM08 → malla ECEF en esa zona. La identificación del datum REDNAP continúa inferida, no confirmada por VCS explícito. No demuestra exactitud en toda la ciudad ni coincidencia con bases I3S.

La descarga del ZIP de huellas 2D y los endpoints FeatureServer/MapServer alternativos fueron bloqueados por HTTP 403 en GitHub Actions. Por tanto, no hay aún huellas descargadas con las que generar colliders o medir las bases I3S.


### Integración simultánea de edificios y terreno reales

Workflow #1 (`53210144390`) cargó la capa I3S oficial y el WCS IGN MDT02 real en la misma instancia de CesiumJS 1.148.1. La petición WCS respondió HTTP 200; el runtime mantuvo una tesela MDT activa y el personaje reportó groundHeight=700,1 m elipsoidales en 40.41695°N, −3.70345°E. En paralelo, I3S cargó 44 teselas, generó 898 eventos visibles, 141 solicitudes de geometría y 70 páginas de nodos, sin fallos ni errores JS; las cinco zonas muestreadas tuvieron streaming visible. WebGL 2 y 102 frames.

La integración demuestra coexistencia de ambas fuentes reales, pero no una comparación de base de edificio con MDT en el mismo XY. La cota del jugador no es una muestra de base I3S. El datum vertical del WCS continúa inferido.
