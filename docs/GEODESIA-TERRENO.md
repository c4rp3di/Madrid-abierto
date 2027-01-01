# Geodesia y terreno — investigación técnica

**Revisión:** 2027-01-01  
**Base de código:** `main`, Next v0.9.  
**Estado:** investigación de fuentes PASS; integración del MDT y validación vertical BLOCKED.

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

En `tests/egm08-rednap.test.mjs` hay pruebas sintéticas de cabecera, orientación norte-sur, interpolación, NODATA, límites y signo de la transformación. Estas pruebas **no equivalen** a cargar el archivo oficial completo ni a validar el datum del MDT. El módulo sigue sin conectarse a `ground-sampler.js` o a un proveedor de terreno real.

La ejecución GitHub Actions más reciente verificada en esta revisión es run #89, ID `53187091038`, sobre commit `8dc33632d3b7413873d5aba5d9704a730ca2c18d`: estado completed/success; los pasos de pruebas Node, smoke de InputRouter y smoke de `index.html` terminaron correctamente.

## 6. Siguiente secuencia obligatoria

1. Obtener y conservar los metadatos XML completos del MDT y de sus ficheros COG; identificar VCS/datum vertical, unidades, nodata y cualquier transformación aplicada.
2. Descargar una muestra real del COG y de las líneas de ruptura; inspeccionar tags GeoTIFF, CRS, escala, nodata y valores, sin asumir el datum por el nombre del producto.
3. Reproducir con el archivo ASC oficial el valor geoidal de varios puntos de Madrid, incluidos los cuatro controles existentes; añadir una prueba de regresión basada en datos oficiales.
4. Si el MDT resulta estar en REDNAP, implementar un adaptador tipado que convierta `H` a `h` con EGM08-REDNAP. Si usa otro datum, documentar y probar la transformación correspondiente antes de conectar el motor.
5. Contrastar el MDT con más controles independientes y distribuidos por la ciudad; no ajustar un offset a partir de cuatro puntos.
6. Crear un proveedor de alturas en EPSG:25830 con interpolación raster y caché, más un adaptador a coordenadas Cesium. Mantener el datum como campo obligatorio y rechazar `UNDECLARED`.
7. Solo después diseñar y validar colliders simplificados de edificios/terreno. La geometría visual 3D Tiles no será automáticamente colisión.

## 7. Estados

| Elemento | Estado | Evidencia / limitación |
|---|---|---|
| Fuente oficial EGM08-REDNAP localizada | PASS | Rejilla ASCII y documentación IGN consultadas |
| Convención `h=H+N` documentada | PASS | Documentación IGN y módulo actual |
| Parser/interpolador EGM08 con pruebas sintéticas | PASS | Suite Node/CI; sin archivo completo oficial |
| MDT municipal 1 m identificado | PASS | Ficha y descarga municipal localizadas |
| Datum vertical del MDT | BLOCKED | No queda declarado inequívocamente en ficha consultada |
| Validación de rejilla oficial completa | NOT RUN | Falta prueba reproducible contra el ASC descargado |
| Integración EGM08 con el proveedor de terreno | NOT RUN | El módulo está aislado |
| Proveedor MDT y colisiones | BLOCKED | Depende de datum y controles |
| Jugabilidad Android sobre terreno real | NOT RUN | Sin build integrada de terreno |

## 8. Atribución y licencias

- IGN: atribuir el modelo EGM08-REDNAP al Instituto Geográfico Nacional y conservar referencia a la fuente oficial.
- Ayuntamiento de Madrid: atribuir el MDT y sus derivados al Ayuntamiento de Madrid / Departamento de Cartografía; la ficha consultada indica CC BY 4.0.
- Antes de redistribuir paquetes derivados, verificar las condiciones específicas de cada conjunto de datos y conservar licencia, versión, fecha y procedencia en el manifiesto.
