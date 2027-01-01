# Huellas y colisionadores de edificios

**Revisión:** 2027-01-01  
**Rama:** `main` · Next v0.9

## Fuente y relación entre capas

Se inspeccionaron los ZIP oficiales del Geoportal municipal:

- `EDIFICACIONES_CONSTRUCCIONES_2D_P.zip`: huellas PolygonZ, EPSG:25830.
- `ALTURAS_EDIFICIOS.ZIP`: polígonos de cambios de altura, EPSG:25830.

El XML de metadatos de `ALTURAS_EDIFICIOS` documenta el proceso de origen: la capa `01_EDIFICIO_CAMBIO_ALTURA_P` se une espacialmente (`INTERSECT`) con `01_EDIFICIO_HUELLA_P`. El campo `Z_HUELLA` procede de `ZMINIMA` de la huella y `Z_CAMB_ALT` de la cota del polígono de cambio. `ALTURA` se calcula como `Z_CAMB_ALT - Z_HUELLA`.

Por tanto, `ALTURA` es una altura relativa y no requiere convertir una cota absoluta de edificio a WGS84. La base vertical del colisionador se resolverá con el muestreo local del terreno. No se debe inferir el datum vertical a partir de EPSG:25830, que solo identifica el CRS horizontal.

## Inspección de los datos

| Medida | Resultado |
|---|---:|
| Huellas en `01_EDIFICIO_P` | 153.123 |
| Registros en `ALTURAS_EDIFICIOS` | 492.776 |
| ID_3D únicos en ALTURAS | 131.991 |
| ID_3D enlazados con huellas | 130.611 |
| Huellas sin altura enlazada | 22.512 |
| Anillos en las huellas | 154.405 |
| Vértices | 2.481.585 |

Un edificio puede tener muchos registros de cambio de altura. Para el primer colisionador de desplazamiento a pie se conserva la altura relativa máxima por `ID_3D` y se usa la huella completa como contorno horizontal. Las geometrías de cambio de altura no cubren necesariamente toda la huella y no deben usarse como sustituto del contorno del edificio.

La altura máxima por ID tiene mediana de 13,611 m, percentil 90 de 28,142 m, percentil 99 de 43,232 m y máximo de 248,740 m. Las 22.512 huellas sin altura enlazada quedan fuera de la cobertura inicial; no se les inventa una altura.

## Comparación con el MDT02 real

Se muestreó el WCS real del IGN en un punto interior de un edificio de cinco distritos. Las diferencias registradas son `altura MDT02 ortométrica - Z_HUELLA`:

| Distrito | ID_3D | MDT02 (m) | Z_HUELLA (m) | Diferencia (m) |
|---|---:|---:|---:|---:|
| Centro | 10139808 | 649,066 | 647,909 | +1,157 |
| Fuencarral-El Pardo | 10125400 | 689,699 | 688,024 | +1,675 |
| Hortaleza | 10117793 | 703,797 | 703,492 | +0,305 |
| Villa de Vallecas | 10153430 | 634,270 | 632,421 | +1,849 |
| Latina | 10023644 | 643,753 | 642,076 | +1,677 |

Las cinco muestras WCS fueron satisfactorias. La dispersión pequeña es favorable, pero no demuestra por sí sola la identidad del datum: la evidencia del VCS del WCS continúa como `INFERRED_FROM_NATIONAL_REFERENCE`. Los valores de `Z_HUELLA` pueden representar mínimos dentro de la huella y no necesariamente el terreno en el punto de muestra.

## Formato del paquete

`scripts/build-building-colliders.py` genera:

- `manifest.json` con hashes de origen, cobertura, tamaños y lista de teselas.
- Una tesela gzip JSON por cuadrícula ocupada de 1 km.
- Coordenadas UTM cuantizadas al centímetro y codificadas por deltas por anillo.
- Altura en centímetros, como máximo `ALTURA` por `ID_3D`.
- Huellas multipartes y anillos conservados.

El generador valida que ambos insumos sean PolygonZ y declaren EPSG:25830; también comprueba en todos los registros que `ALTURA = Z_CAMB_ALT - Z_HUELLA`. La prueba de construcción usa shapefiles sintéticos y valida el cruce de ID, la cuantización, la compresión y la selección de altura máxima. La inspección local de los 492.776 registros reales encontró cero discrepancias aritméticas en esa resta.

Una ejecución exploratoria sobre los ZIP reales produjo 473 teselas ocupadas, 136.567 copias de huellas y 10.973.276 bytes comprimidos. Esta cifra es una medición de la ejecución local de análisis; el paquete generado no está versionado todavía.

## Runtime y límites

`src/game/building-colliders.js` implementa un runtime CPU independiente de Cesium:

- carga diferida de teselas gzip y caché LRU;
- prueba punto-en-polígono con anillos interiores y multipartes;
- margen horizontal de colisión configurable;
- devuelve `not-loaded` si la tesela todavía no está cargada, para que el movimiento no avance a ciegas;
- ignora edificios cuya altura relativa no supera la altura del avatar.

El runtime ya está conectado al bucle del jugador detrás de la opción de desarrollo `?collisions=1`. El workflow browser #2 (`53213507843`) carga una tesela gzip sintética y confirma que el personaje se detiene ante una huella. La opción no está activada por defecto. Los datos reales todavía no están publicados bajo `data/buildings/colliders-v1/`; por tanto, las colisiones con edificios municipales reales siguen **NOT RUN**. La cobertura de edificios sin altura enlazada sigue **BLOCKED** hasta obtener alturas válidas o una regla de fallback demostrada.

## Estados

| Elemento | Estado | Evidencia |
|---|---|---|
| Integridad y lectura de los ZIP | PASS | ZIP íntegros y 13 capas PolygonZ en EPSG:25830 |
| Cruce de ID_3D | PASS parcial | 130.611 coincidencias; 22.512 huellas sin altura |
| Semántica relativa de ALTURA | PASS | XML de linaje confirma resta `Z_CAMB_ALT - Z_HUELLA` |
| Cinco controles WCS/huella | PASS parcial | Cinco muestras reales; VCS sigue inferido |
| Generador de teselas | PASS (fixture) | Workflow `test-building-collider-builder.yml` |
| Runtime CPU | PASS (unit tests) | Suite #378: 133/133 Node; gzip, holes, multipartes, radio, caché LRU y errores |
| Paquete real publicado en el juego | NOT RUN | Salida local exploratoria, aún no versionada |
| Colisiones conectadas al jugador | NOT RUN | Pendiente integración y prueba browser |
| Cobertura de edificios sin ALTURA | BLOCKED | No se inventan alturas |
| Android físico | NOT RUN | Sin prueba en dispositivo |

## Ejecución local

```bash
python -m pip install pyshp==2.3.1
python scripts/build-building-colliders.py \
  --footprints EDIFICACIONES_CONSTRUCCIONES_2D_P.zip \
  --heights ALTURAS_EDIFICIOS.ZIP \
  --output data/buildings/colliders-v1
```


### Integración con el jugador

`index.html?collisions=1` activa el runtime de forma optativa. El jugador precarga la tesela de su posición inicial; antes de aceptar cada paso, el bucle consulta el punto candidato. Una huella bloquea el paso. Una tesela vecina no cargada detiene temporalmente el movimiento mientras se descarga. Si el manifiesto inicial no está disponible, el flag deja el movimiento detenido (fail-closed); el caso está verificado en Chromium por el workflow #5 (`53213724897`). El modo normal sin query param conserva el comportamiento anterior.

La prueba browser #2 confirma el bloqueo con un edificio sintético. No se debe interpretar como validación de los 130.611 edificios enlazados: falta publicar el paquete real y ejecutar la prueba contra teselas producidas desde los ZIP municipales.
