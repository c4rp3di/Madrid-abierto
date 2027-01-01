# Huellas y colisionadores de edificios

**Revisión:** 2027-01-01  
**Rama:** `main` · Next v0.9 · paquete de colisión v2

## Fuente y relación entre capas

Se inspeccionaron los ZIP oficiales del Geoportal municipal:

- `EDIFICACIONES_CONSTRUCCIONES_2D_P.zip`: huellas PolygonZ, EPSG:25830.
- `ALTURAS_EDIFICIOS.ZIP`: polígonos de cambios de altura, EPSG:25830.

El XML de metadatos de `ALTURAS_EDIFICIOS` documenta el proceso: `01_EDIFICIO_CAMBIO_ALTURA_P` se une espacialmente (`INTERSECT`) con `01_EDIFICIO_HUELLA_P`. `Z_HUELLA` procede de `ZMINIMA` de la huella y `Z_CAMB_ALT` de la cota del polígono de cambio. `ALTURA = Z_CAMB_ALT - Z_HUELLA`.

`ALTURA` es una altura relativa. No se convierte una cota absoluta a WGS84 para la ruta principal. La capa `01_EDIFICIO_P` también contiene una Z superior por huella, pero su datum vertical no está declarado. Por ello, su uso para edificios sin `ALTURA` queda marcado como **INFERRED**, contrastado contra MDT02 y con margen conservador.

## Inspección de los datos

| Medida | Resultado |
|---|---:|
| Huellas en `01_EDIFICIO_P` | 153.123 |
| Registros en `ALTURAS_EDIFICIOS` | 492.776 |
| ID_3D únicos en ALTURAS | 131.991 |
| ID_3D enlazados con huellas | 130.611 |
| Huellas con ALTURA enlazada | 130.611 |
| Huellas sin ALTURA enlazada | 22.512 |
| IDs de ALTURAS sin huella en `01_EDIFICIO_P` | 1.380 |
| Discrepancias `ALTURA != Z_CAMB_ALT - Z_HUELLA` | 0 |

Un edificio puede tener muchos registros de cambio de altura. Para el colisionador a pie se conserva la altura relativa máxima por `ID_3D` y se usa la huella completa como contorno horizontal. Las geometrías de cambio de altura no cubren necesariamente toda la huella y no sustituyen al contorno del edificio.

## Contraste de la Z superior con MDT02 real

Se amplió la prueba WCS del IGN a **40 controles reales** en cinco distritos: 20 edificios con `ALTURA` enlazada y 20 sin ella. Los 40 muestreos MDT02 fueron satisfactorios.

- En los 20 controles con altura conocida, `Z_superior - MDT02_ortométrico - ALTURA` quedó entre −3,72 m y +2,80 m; los 20 casos quedan dentro de un margen absoluto de 4 m.
- En los 20 controles sin altura enlazada, `Z_superior - MDT02_ortométrico` quedó entre 0,73 m y 25,37 m (mediana 17,27 m).
- En 16 de esos 20 casos, la estimación superó 5,65 m; al descontar el margen de 4 m queda por encima de la altura de avatar de 1,65 m.

Esta evidencia permite un fallback conservador, no una declaración oficial del datum vertical. La Z de huella sigue marcada **INFERRED_NOT_EXPLICITLY_DECLARED**. Los edificios de estimación baja o dudosa no se convierten artificialmente en obstáculos altos.

## Formato del paquete v2

`scripts/build-building-colliders.py` genera un directorio con los bloques gzip individuales, `manifest.json` y un único archivo binario `colliders-v2.pack` para su publicación. El runtime descarga el paquete una vez y descomprime solo la tesela necesaria.

Cabecera del paquete: 8 bytes `MDCOLV2\0`, longitud little-endian del manifiesto y JSON de índice; después, bloques gzip consecutivos con offset y longitud por tesela.

Cada huella contiene:

- `ID_3D`;
- `ALTURA` máxima en centímetros (cero si no hay enlace);
- Z superior de `01_EDIFICIO_P` en centímetros;
- bounding box UTM30 y anillos delta-codificados.

La política de altura del runtime es:

```
altura_efectiva = max(
  ALTURA_relativa,
  Z_superior - MDT02_ortométrico_local - 4 m
)
```

El segundo término solo aporta cobertura a huellas sin `ALTURA` y se identifica como `TOPZ_TERRAIN_INFERRED`. Si falta la muestra ortométrica local, el runtime devuelve `needs-ground-height` y el jugador espera; no permite avanzar a ciegas.

### Paquete real generado en el entorno de trabajo

Se generó y verificó localmente el paquete municipal v2:

| Métrica | Resultado |
|---|---:|
| Huellas incluidas | 153.123 |
| Huellas con ALTURA relativa | 130.611 |
| Huellas con fallback inferido | 22.512 |
| Teselas de 1 km | 497 |
| Copias de huellas en teselas | 159.734 |
| Anillos | 178.030 |
| Vértices | 2.727.389 |
| Bloques gzip | 12.599.047 bytes |
| Archivo `colliders-v2.pack` | 12.641.691 bytes |

El verificador completo `scripts/verify_building_colliders_pack.py` valida cabecera, manifiesto, offsets consecutivos, descompresión gzip de cada tesela, estructura de cada huella y recuentos sin duplicar geometrías repetidas entre teselas. La ejecución local sobre el paquete real terminó PASS con los recuentos de la tabla. También se comprobó que los 40 controles de contraste aparecen en su tesela y dentro de su polígono. El paquete todavía **no está publicado en el repositorio**.

## Runtime y pruebas

`src/game/building-colliders.js` implementa:

- lectura del paquete único v2;
- descompresión gzip de teselas bajo demanda y caché LRU;
- punto-en-polígono con anillos interiores, multipartes y radio del avatar;
- altura relativa `ALTURA` o fallback `TOPZ_TERRAIN_INFERRED`;
- estados `not-loaded` y `needs-ground-height` para bloquear movimiento mientras faltan datos.

`index.html?collisions=1` activa la integración optativa con el personaje. No está activada por defecto. El workflow browser #18 (`53216382944`) PASS: el paquete v2 se genera con el builder Python del repositorio desde shapefiles PolygonZ de fixture; Chromium móvil emulado (412×915, DPR 2) lo carga, el joystick táctil envía movimiento y el fallback topZ-terreno bloquea al jugador. También verifica fail-closed si falta el paquete. El fixture del generador #11 (`53215190200`) PASS.

La prueba sintética valida el runtime y el bucle del jugador, no colisiones reales dentro del juego. El paquete real está generado y estructuralmente verificado, pero todavía no está en `data/buildings/colliders-v2.pack`; por tanto, la aceptación de colisión jugable con datos municipales reales sigue **NOT RUN**.

## Estados

| Elemento | Estado | Evidencia |
|---|---|---|
| Integridad y lectura de los ZIP | PASS | ZIP íntegros; 13 capas PolygonZ en EPSG:25830 |
| Cruce de ID_3D | PASS parcial | 130.611 coincidencias; 22.512 huellas sin ALTURA |
| Semántica relativa de ALTURA | PASS | Linaje XML y 0 discrepancias aritméticas en 492.776 registros |
| Contraste vertical MDT02 | PASS parcial | 40/40 controles reales; datum de Z superior sigue inferido |
| Generador y pack v2 | PASS (fixture + verificación local) | Builder #14 `53215940194`; 497 bloques verificados localmente con el verificador completo |
| Runtime CPU | PASS (Node.js/CI) | Suite principal #447 `53216552227`: 136/136 PASS; paquete v2, LRU, holes, multipartes y fallback |
| Integración de movimiento sintética | PASS (Chromium) | Browser #15; fallback topZ y fail-closed |
| Colisión real en el juego | NOT RUN | Paquete aún no publicado en el repo |
| Rendimiento con paquete real en Android | NOT RUN | Requiere paquete publicado y dispositivo |
| Android físico | NOT RUN | Sin prueba en dispositivo |

## Ejecución local

```bash
python -m pip install pyshp==2.3.1
python scripts/build-building-colliders.py \
  --footprints EDIFICACIONES_CONSTRUCCIONES_2D_P.zip \
  --heights ALTURAS_EDIFICIOS.ZIP \
  --output data/buildings/colliders-v2
```


### Microbenchmark CPU local (no dispositivo)

Se midió el algoritmo de consulta sobre la tesela real más densa (`443_4471`, 2.764 huellas), con 5.000 puntos y radio de 0,34 m. En Node.js/Linux: media 0,025 ms, p50 0,0216 ms, p95 0,0354 ms, p99 0,0934 ms y máximo 2,94 ms. La tesela de mayor bloque comprimido (`440_4473`, 2.426 huellas) dio media 0,0198 ms y p95 0,0291 ms.

Esto valida el coste del algoritmo CPU aislado con geometría municipal real, no el rendimiento del bucle completo, navegador móvil, GPU ni Android. La aceptación en Xiaomi continúa **NOT RUN**.
