# Next v0.9 — consolidación

La página ejecutable de la rama principal pasa a ser `index.html`. La revisión v0.9 corrige los seis hallazgos de la inspección de v0.8:

1. El muestreo periódico excluye las cinco entidades del avatar.
2. El muestreo rechaza ascensos mayores de 0,45 m por muestra; es una protección provisional, no sustituye al MDT.
3. Los controles ◀ ▶ se describen como desplazamiento lateral, que es su comportamiento actual.
4. La sombra se sitúa y actualiza a la altura del suelo + 0,03 m.
5. La apertura por `file://` muestra un aviso claro para usar HTTP(S).
6. Reiniciar vuelve a muestrear el suelo y espera a que termine una muestra anterior.

## Evidencia

GitHub Actions run #75 (`53185957666`), commit `2f1b2901e2fe59bf5ddbb99244e0ddc3ac34e63d`:
- 70/70 pruebas Node PASS.
- InputRouter BROWSER PASS.
- INDEX v0.9 BROWSER PASS en Chromium headless.

El test de página completa usa CesiumJS real con respuestas ArcGIS/OSM simuladas. No valida las capas municipales reales, el MDT, la referencia vertical ni Android.

## Archivo Legacy

Se preservan los hitos Next v0.4–v0.8 mediante tags Git. El paquete `legacy/Game.zip` se extrajo a `legacy/Game/` excluyendo `__pycache__` y `.pyc`; el ZIP se retiró después de verificar la extracción. Ningún código Legacy pasa a ser dependencia de Next.


Consolidación de repositorio: la CI crea tags históricos v0.4–v0.8, preservando los snapshots de código. En los tags v0.6–v0.8 se omite únicamente el archivo de workflow de CI para respetar el límite de permisos de GitHub Actions; el resto del árbol de cada hito se conserva. Después se extrae `legacy/Game.zip` sin bytecode/caché y se retiran las páginas Next versionadas de la raíz.

La consolidación usa un índice Git temporal nuevo para construir snapshots históricos; se comprueba la extracción antes de retirar el ZIP original.


## CI final de la rama consolidada

GitHub Actions run #88 (`53186924320`), commit `98607688beece88d77c7a7ec0c3251dee5ed41ad`: **70/70 pruebas Node PASS**, **InputRouter BROWSER PASS** e **INDEX v0.9 BROWSER PASS**. El workflow queda limpio, sin pasos temporales de extracción ni job de mantenimiento. Los datos geográficos del smoke test siguen simulados.


## Edificios oficiales I3S — actualización 2027-01-01

Se integra la capa municipal `MODELADO_3D_MADRID` con `Cesium.I3SDataProvider` y transformación geoidal local EGM96. El fallback a los tilesets anteriores se conserva si I3S no está disponible.

La primera ejecución detectó fallos al clonar una función de proyección dentro del Web Worker. La proyección se sustituyó por la clase nativa `Cesium.GeographicProjection`, ajustada para devolver grados, y el test ahora falla si se registra cualquier tesela fallida.

- Workflow I3S #6 (`53205001096`): **PASS**.
- Workflow principal #307 (`53205001038`): **125/125 Node PASS**, InputRouter BROWSER PASS e INDEX v0.9 BROWSER PASS.
- Viewport 412×915, DPR 2; 113 geometrías, 53 páginas de nodos, 262 teselas visibles, 0 teselas fallidas, 0 errores JS y 0 respuestas HTTP fallidas observadas.

El test obtiene edificios desde el servicio ArcGIS oficial real. OSM y WCS MDT02 se simulan; por tanto, no certifica terreno municipal real ni alturas del MDT. Android físico y rendimiento de GPU siguen NOT RUN.

## Cobertura I3S y control geoidal — 2027-01-01

El test I3S #9 (`53208496394`) pasa en cinco ubicaciones de Madrid, con 158 solicitudes de geometría, 69 páginas de nodos, 0 fallos de tesela, 0 errores JS y 105 frames WebGL. Es una muestra geográfica, no una certificación de toda la extensión municipal.

El workflow geoidal #12 (`53208746748`) verifica el asset EGM96 contra la rejilla NGA original y compara EGM96 con EGM08-REDNAP en ocho puntos. N08−N96 varía entre −0,6126 y −0,8205 m. Se conserva la conversión por separado: MDT02/REDNAP con EGM08-REDNAP; I3S con EGM96. No se aplica un offset fijo entre ambas capas.

La suite #314 (`53208746795`) pasa con 125/125 Node, InputRouter BROWSER e INDEX v0.9 BROWSER. Las cotas coincidentes de las bases de edificios y el terreno siguen NOT RUN; las colisiones horizontales siguen BLOCKED. Android físico sigue NOT RUN.


## MDT02 real y geodesia aplicada — 2027-01-01

Los workflows de terreno #7 (`53209711097`, `53209710916`) han pasado con una tesela WCS IGN real en Puerta del Sol: H=648,227449 m, N EGM08=51,111680 m y h elipsoidal=699,339129 m. Se cargaron nueve teselas de 2 m en CesiumJS 1.148.1, sin fallos, y se reutilizaron nueve en la segunda actualización. Esto es una validación real de una ventana local, no de todo Madrid. El VCS del WCS sigue inferido.

La suite principal #333 (`53209710962`) pasa. La inspección de huellas #4 (`53209476588`) confirma que el ZIP SHP_ID3D y los endpoints alternativos consultados devuelven HTTP 403 desde CI; las colisiones siguen BLOCKED y las cotas coincidentes I3S/MDT02 siguen NOT RUN.


## Integración I3S + MDT02 real en una escena — 2027-01-01

Workflow #1 (`53210144390`) PASS: la capa I3S oficial y el WCS MDT02 real funcionaron juntos en CesiumJS 1.148.1. WCS HTTP 200, 1 tesela MDT activa, jugador groundHeight 700,1 m; 44 teselas I3S cargadas, 898 eventos visibles, 141 solicitudes de geometría (48,7 MB), 70 páginas, cero fallos, cero errores JS, WebGL 2 y 102 frames. Streaming positivo en las cinco zonas probadas. Suite principal #343 (`53210144454`) PASS.

No se ha medido aún la base de edificios contra el terreno en el mismo XY; colliders siguen BLOCKED por el HTTP 403 de las fuentes poligonales desde CI. Android físico sigue NOT RUN.
