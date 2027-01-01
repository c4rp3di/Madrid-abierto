import { sampleGeoidUndulation, orthometricToEllipsoidal } from './egm08-rednap.js';

export const HEIGHT_DATUM = Object.freeze({
  ELLIPSOIDAL_WGS84: 'ELLIPSOIDAL_WGS84',
  ORTHOMETRIC_EGM08_REDNAP: 'ORTHOMETRIC_EGM08_REDNAP',
  UNDECLARED: 'UNDECLARED',
});

/**
 * Convierte una cota declarada a altura elipsoidal WGS84 para Cesium.
 * No deduce el datum a partir del CRS horizontal ni aplica offsets aproximados.
 */
export function toCesiumEllipsoidalHeight({
  height,
  verticalDatum,
  longitudeDegrees,
  latitudeDegrees,
  geoidGrid = null,
}) {
  if (!Number.isFinite(height)) throw new TypeError('La altura debe ser finita');

  if (verticalDatum === HEIGHT_DATUM.ELLIPSOIDAL_WGS84) {
    return Object.freeze({
      ellipsoidalHeight: height,
      sourceVerticalDatum: verticalDatum,
      targetVerticalDatum: HEIGHT_DATUM.ELLIPSOIDAL_WGS84,
      geoidUndulation: null,
    });
  }

  if (verticalDatum === HEIGHT_DATUM.UNDECLARED || !verticalDatum) {
    throw new TypeError('Datum vertical no declarado; se rechaza la conversión');
  }

  if (verticalDatum !== HEIGHT_DATUM.ORTHOMETRIC_EGM08_REDNAP) {
    throw new RangeError('Datum vertical no soportado: ' + verticalDatum);
  }

  if (!Number.isFinite(longitudeDegrees) || !Number.isFinite(latitudeDegrees)) {
    throw new TypeError('Se requieren longitud y latitud para consultar EGM08-REDNAP');
  }
  if (!geoidGrid) throw new TypeError('Se requiere la rejilla EGM08-REDNAP oficial');

  const geoidUndulation = sampleGeoidUndulation(
    geoidGrid, longitudeDegrees, latitudeDegrees,
  );
  if (geoidUndulation === null) {
    throw new RangeError('La posición está fuera de la rejilla EGM08-REDNAP o contiene NODATA');
  }

  return Object.freeze({
    ellipsoidalHeight: orthometricToEllipsoidal(height, geoidUndulation),
    sourceVerticalDatum: verticalDatum,
    targetVerticalDatum: HEIGHT_DATUM.ELLIPSOIDAL_WGS84,
    geoidUndulation,
  });
}
