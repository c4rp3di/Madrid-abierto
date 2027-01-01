import { parseEsriAsciiGrid } from './egm08-rednap.js';

export const EGM08_REDNAP_GRID_URL = new URL(
  '../../data/geodesia/EGM08_REDNAP.asc',
  import.meta.url,
);

const OFFICIAL_DIMENSIONS = Object.freeze({ ncols: 841, nrows: 541 });

/**
 * Crea un cargador memoizado para una rejilla ESRI ASCII.
 * El fetch apunta a un recurso local del mismo despliegue; no usa un proveedor externo.
 * Si la carga falla, permite reintentar en la siguiente llamada.
 */
export function createEgm08RednapGridLoader({
  fetchImpl = globalThis.fetch,
  url = EGM08_REDNAP_GRID_URL,
  expectedDimensions = OFFICIAL_DIMENSIONS,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Se requiere fetch para cargar la rejilla');
  let pending = null;

  return function loadGrid() {
    if (!pending) {
      pending = (async () => {
        const response = await fetchImpl(url);
        if (!response || !response.ok) {
          throw new Error('No se pudo cargar la rejilla EGM08-REDNAP local');
        }
        const source = await response.text();
        const grid = parseEsriAsciiGrid(source);
        if (grid.ncols !== expectedDimensions.ncols || grid.nrows !== expectedDimensions.nrows) {
          throw new RangeError(
            'Dimensiones inesperadas en EGM08-REDNAP: ' + grid.ncols + ' × ' + grid.nrows,
          );
        }
        return grid;
      })().catch(error => {
        pending = null;
        throw error;
      });
    }
    return pending;
  };
}

const loadDefaultGrid = createEgm08RednapGridLoader();

/** Carga una vez y reutiliza en memoria la rejilla oficial empaquetada con la aplicación. */
export function loadBundledEgm08RednapGrid() {
  return loadDefaultGrid();
}
