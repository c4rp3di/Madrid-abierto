# Rejilla geoidal oficial EGM08-REDNAP

Fuente: Instituto Geográfico Nacional (IGN), servidor oficial de Geodesia.
URL: https://datos-geodesia.ign.es/geoide/ascii/EGM08_REDNAP.asc
Sistema vertical: adaptación EGM2008 al marco REDNAP.
Formato: ESRI ASCII Grid, 841 columnas × 541 filas, paso 0.01666666°.
Licencia: CC BY 4.0. Atribución: Instituto Geográfico Nacional (IGN), modelo EGM08-REDNAP.
La rejilla no identifica por sí misma el datum vertical de otros datasets; solo se aplica a alturas declaradas explícitamente como ortométricas REDNAP.

El SHA-256 se conserva en EGM08_REDNAP.asc.sha256. La verificación de integridad, dimensiones y controles de Madrid se ejecuta mediante scripts/verify-egm08-rednap.mjs.


## Rejilla EGM96 para la capa I3S municipal

Fuente: NGA EGM96 15-minute grid, distribuida por OSGeo PROJ-data.
URL: https://cdn.proj.org/us_nga_egm96_15.tif
Licencia: dominio público (modelo NGA EGM96).
Cobertura global: 1440 × 721 celdas, paso 0.25°.
Representación versionada: `EGM96_15CM_LE.bin.gz.b64`; Base64 de gzip de Int16 con centímetros, little-endian, filas de norte a sur.
SHA-256 del binario descomprimido: `3414f586fa1797039a85329b2832dc06585c7993b495690be0dc6a9b0672beeb`.
Metadatos: `EGM96_15CM_LE.json`.

La capa I3S `MODELADO_3D_MADRID` declara EPSG:5773 (EGM96 height). Para convertirla a WGS84 elipsoidal se usa `h = H_EGM96 + N_EGM96`. No se debe usar la rejilla EGM08-REDNAP para esta conversión: en Puerta del Sol las dos ondulaciones difieren aproximadamente 0.706 m. La rejilla EGM08-REDNAP se mantiene para el terreno municipal IGN MDT02, que usa esa referencia ortométrica en la integración actual.
