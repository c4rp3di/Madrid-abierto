# Geometrías de edificios, colisión de paredes y superficies de cubierta

**Revisión:** 2027-01-02  
**Rama:** `main` · Next v0.9 · colisionadores MDCOLV2 + pipeline MDROOF1

## Fuentes municipales

Se recuperaron y examinaron los ZIP originales:

- `EDIFICACIONES_CONSTRUCCIONES_2D_P.zip`: 13 capas PolygonZ en EPSG:25830; `01_EDIFICIO_P` contiene 153.123 huellas de edificio.
- `ALTURAS_EDIFICIOS.ZIP`: 492.776 polígonos PolygonZ con `ID_3D`, `ALTURA`, `Z_CAMB_ALT` y `Z_HUELLA`; 131.991 IDs distintos.
- 88.871 IDs tienen más de un valor de altura y 60.074 tienen tres o más niveles. La capa representa parches/cambios de altura, no un único techo plano por edificio.

El XML de linaje describe una unión espacial `INTERSECT` uno-a-uno entre `01_EDIFICIO_CAMBIO_ALTURA_P` y `01_EDIFICIO_HUELLA_P`. `ALTURA = Z_CAMB_ALT - Z_HUELLA`. Aunque la resta es correcta en los 492.776 registros, el identificador de esa unión no es una clave geométrica fiable para asignar el parche a la huella.

## Auditoría del ID_3D

Se eligieron 80 registros de forma reproducible a lo largo de la capa. En 27, el `ID_3D` del registro no era el de la huella que contenía el polígono; otra huella cubría geométricamente el parche completo. Esto demuestra el riesgo de usar solo el ID de la unión espacial. El 27/80 es el resultado de esa muestra diagnóstica y **no** debe extrapolarse como porcentaje de error de todo Madrid.

Consecuencia: el paquete de paredes MDCOLV2 v2 existente se generó agrupando `ALTURA` por el ID de origen. Sus controles jugables ensayados siguen pasando, pero la asociación de alturas del conjunto completo no se considera aceptada. Antes de declarar cobertura de paredes para toda la ciudad hay que reconstruir las alturas mediante asignación geométrica y repetir las pruebas.

## Colisión de paredes actual — MDCOLV2 v2

El paquete actual `data/buildings/colliders-v2.pack` contiene 497 teselas y 153.123 huellas. El runtime `src/game/building-colliders.js` usa huellas completas, point-in-polygon con anillos interiores/multipartes, caché LRU y alturas relativas/fallback. La opción sigue siendo optativa mediante `?collisions=1`.

La integración real probó dos controles del jugador con WCS MDT02 e I3S activos y cinco distritos con carga de teselas. Esos controles son evidencia válida para los puntos ensayados, no una aceptación de todas las alturas ni de todas las huellas de Madrid. La atribución de altura de MDCOLV2 se debe regenerar con el nuevo criterio espacial.

## Pipeline de superficies de cubierta — MDROOF1

Se incorpora un pipeline independiente para conservar los parches de altura como superficies horizontales candidatas a caminar:

1. Construye un índice STRtree de las huellas reales `01_EDIFICIO_P`.
2. Para cada polígono de `ALTURAS_EDIFICIOS`, consulta las huellas que lo intersectan y calcula el solape real.
3. Solo acepta un candidato si cubre al menos el 95% del parche y no existe un segundo candidato con solape significativo.
4. Recorta la geometría del parche a la huella ganadora. Si la asignación es ambigua, no se genera superficie.
5. Conserva el ID de origen únicamente como diagnóstico; el ID de edificio se toma de la huella ganadora.

Builder: `scripts/build-building-roof-surfaces.py`  
Runtime de lectura: `src/game/building-roofs.js`  
Formato binario: `MDROOF1`, bloques gzip por tesela de 1 km.

Cada parche conserva `buildingId`, `sourceBuildingId`, `Z_CAMB_ALT`, `ALTURA`, `Z_HUELLA`, bbox y anillos. El runtime consulta la geometría local, respeta huecos y exige una muestra local de terreno MDT02. Para evitar caminar fuera del tejado, exige un margen de 0,34 m al borde por defecto. Si no hay parche, la tesela no está cargada, falta terreno o la diferencia vertical no es positiva, no declara una superficie transitable.

### Referencia vertical

El metadato de ALTURAS_EDIFICIOS no declara explícitamente un CRS vertical para `Z_CAMB_ALT`. Por ello, el runtime no lo etiqueta como cota ortométrica oficial. Calcula la diferencia frente a MDT02 y devuelve `heightSource=Z_CAMB_ALT_MINUS_MDT02_INFERRED`. La referencia vertical sigue **INFERRED** hasta completar una calibración específica de los parches contra WCS en sus propias coordenadas.

### Pruebas

Workflow `Test municipal roof surface patches` #1 (`53226237337`): **PASS**.

- Fixture PolygonZ: 5 parches; 3 reasignados a la huella geométricamente correcta y recortados, 1 ambiguo descartado y 1 sin huella descartado.
- Runtime Node: 6/6 pruebas PASS para lectura, altura relativa a MDT02, huecos, borde seguro, falta de terreno, discrepancia vertical y cabecera inválida.

Estas pruebas son sintéticas. La generación completa del paquete real MDROOF1, la calibración vertical de sus parches y el movimiento del jugador sobre cubiertas todavía no están aceptados.

## Escalada y paseo por cubiertas — diseño pendiente de integración

La arquitectura separa tres conceptos que no deben mezclarse:

- **Pared/volumen:** huella completa y rango vertical; bloquea el paso lateral cuando el jugador está por debajo de la coronación.
- **Superficie de cubierta:** solo los parches MDROOF1 validados, cada uno con su propia elevación y contorno.
- **Acceso de escalada:** puntos/rutas explícitos (fachada escalable, escalera, escalera exterior o punto de interacción). No se deducen automáticamente de una huella.

Para caminar sobre cubiertas será necesario que el jugador conserve una cota vertical propia, pueda cambiar de parche con desniveles limitados y respete bordes, patios y huecos. No se conectará al movimiento hasta que el paquete real y la calibración vertical estén verificados. Las cubiertas sin datos fiables permanecerán no transitables.

## Ejecución local

```bash
python -m pip install pyshp==2.3.1 shapely==2.1.2
python scripts/build-building-roof-surfaces.py \
  --footprints EDIFICACIONES_CONSTRUCCIONES_2D_P.zip \
  --heights ALTURAS_EDIFICIOS.ZIP \
  --output data/buildings/roof-surfaces-v1.pack
```

El paquete de cubiertas se mantiene separado y se cargará bajo demanda; no se descarga al iniciar el juego mientras no se active el sistema de escalada.


## Generación completa del paquete real y controles MDT02

Se generó localmente `roof-surfaces-v1.pack` con los ZIP municipales originales. El verificador independiente terminó PASS:

| Métrica | Resultado |
|---|---:|
| Tamaño | 31.320.598 bytes |
| Teselas | 473 |
| Parches fuente | 492.776 |
| Parches aceptados | 490.762 |
| Parches reasignados por geometría | 172.209 |
| Parches ambiguos descartados | 21 |
| Parches sin huella | 1.993 |
| Edificios con parches | 151.425 |
| Piezas únicas / copias en teselas | 490.762 / 502.477 |
| Anillos / vértices | 523.545 / 6.361.228 |

El 35,1% de los parches aceptados se asignó a una huella distinta del ID_3D que venía en el registro. Esto refuerza que la asignación espacial es necesaria. El paquete se encuentra generado y verificado en el entorno de trabajo, pero no está publicado todavía en el repositorio.

El workflow WCS #1 `53226881185` contrastó cinco parches interiores reales contra MDT02: Centro 32,066 m; Fuencarral-El Pardo 5,507 m; Hortaleza 28,192 m; Villa de Vallecas 17,085 m; Latina 7,372 m. Las cinco diferencias son plausibles para cubiertas. La referencia vertical de `Z_CAMB_ALT` sigue **INFERRED**, ya que el shapefile no declara un CRS vertical explícito.

Un smoke local del runtime cargó una tesela real MDROOF1 (473 teselas en el manifiesto) y localizó una superficie dentro de un polígono real. La altura de terreno de ese smoke fue una entrada de prueba; la comprobación con terreno real está representada únicamente por los cinco controles WCS anteriores.
