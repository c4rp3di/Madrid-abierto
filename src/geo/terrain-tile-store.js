const DEFAULT_DIRECTORY = 'madrid-abierto';
const TERRAIN_DIRECTORY = 'terrain-mdt02-v1';
const DATABASE_NAME = 'madrid-abierto-terrain-v1';
const STORE_NAME = 'tiles';

function validateId(id) {
  if (typeof id !== 'string' || !/^[0-9]+_[0-9]+$/.test(id)) {
    throw new TypeError('Identificador de tesela inválido');
  }
  return id;
}

function copyBytes(value) {
  if (value instanceof Uint8Array) return value.slice();
  if (value instanceof ArrayBuffer) return new Uint8Array(value.slice(0));
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength));
  }
  throw new TypeError('Los datos de tesela deben ser bytes');
}

async function createOpfsStore(storage) {
  const root = await storage.getDirectory();
  const appDirectory = await root.getDirectoryHandle(DEFAULT_DIRECTORY, { create: true });
  const directory = await appDirectory.getDirectoryHandle(TERRAIN_DIRECTORY, { create: true });
  const writes = new Map();

  return Object.freeze({
    backend: 'OPFS',
    async put(id, bytes) {
      validateId(id);
      if (writes.has(id)) return writes.get(id);
      const promise = (async () => {
        const file = await directory.getFileHandle(id + '.bin', { create: true });
        const writable = await file.createWritable({ keepExistingData: false });
        try {
          await writable.write(copyBytes(bytes));
          await writable.close();
        } catch (error) {
          try { await writable.abort(); } catch {}
          throw error;
        }
      })();
      writes.set(id, promise);
      try { await promise; }
      finally { writes.delete(id); }
    },
    async get(id) {
      validateId(id);
      try {
        const file = await directory.getFileHandle(id + '.bin');
        return new Uint8Array(await (await file.getFile()).arrayBuffer());
      } catch (error) {
        if (error?.name === 'NotFoundError') return null;
        throw error;
      }
    },
    async delete(id) {
      validateId(id);
      try { await directory.removeEntry(id + '.bin'); }
      catch (error) { if (error?.name !== 'NotFoundError') throw error; }
    },
    async keys() {
      const result = [];
      for await (const [name] of directory.entries()) {
        if (name.endsWith('.bin')) result.push(name.slice(0, -4));
      }
      return result.sort();
    },
    async clear() {
      for (const id of await this.keys()) await this.delete(id);
    },
    async count() {
      return (await this.keys()).length;
    },
  });
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Error IndexedDB'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error || new Error('Transacción IndexedDB abortada'));
  });
}

async function createIndexedDbStore(indexedDBRef) {
  const request = indexedDBRef.open(DATABASE_NAME, 1);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: 'id' });
  };
  const db = await requestResult(request);
  const writes = new Map();

  return Object.freeze({
    backend: 'IndexedDB',
    async put(id, bytes) {
      validateId(id);
      if (writes.has(id)) return writes.get(id);
      const promise = (async () => {
        const transaction = db.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).put({ id, bytes: copyBytes(bytes).buffer });
        await transactionDone(transaction);
      })();
      writes.set(id, promise);
      try { await promise; }
      finally { writes.delete(id); }
    },
    async get(id) {
      validateId(id);
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const result = await requestResult(transaction.objectStore(STORE_NAME).get(id));
      await transactionDone(transaction);
      return result ? new Uint8Array(result.bytes) : null;
    },
    async delete(id) {
      validateId(id);
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(id);
      await transactionDone(transaction);
    },
    async keys() {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const keys = await requestResult(transaction.objectStore(STORE_NAME).getAllKeys());
      await transactionDone(transaction);
      return keys.map(String).sort();
    },
    async clear() {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).clear();
      await transactionDone(transaction);
    },
    async count() {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const count = await requestResult(transaction.objectStore(STORE_NAME).count());
      await transactionDone(transaction);
      return count;
    },
    close() {
      db.close();
    },
  });
}

/** OPFS primero; IndexedDB se usa cuando OPFS no está disponible o no puede abrirse. */
export async function createTerrainTileStore({
  storage = globalThis.navigator?.storage,
  indexedDBRef = globalThis.indexedDB,
} = {}) {
  if (typeof storage?.getDirectory === 'function') {
    try {
      return await createOpfsStore(storage);
    } catch {
      // La cuota, el permiso o el soporte OPFS pueden impedir su uso; se prueba IndexedDB.
    }
  }
  if (indexedDBRef && typeof indexedDBRef.open === 'function') {
    return createIndexedDbStore(indexedDBRef);
  }
  throw new Error('Ni OPFS ni IndexedDB están disponibles para almacenar el terreno');
}

/** Solicita persistencia del origen y devuelve la cuota disponible sin asumir que será concedida. */
export async function requestTerrainStoragePersistence(storage = globalThis.navigator?.storage) {
  if (!storage) throw new Error('StorageManager no disponible');
  let persisted = false;
  if (typeof storage.persisted === 'function') persisted = await storage.persisted();
  if (!persisted && typeof storage.persist === 'function') {
    persisted = await storage.persist();
  }
  const estimate = typeof storage.estimate === 'function' ? await storage.estimate() : {};
  return Object.freeze({
    persisted: Boolean(persisted),
    quotaBytes: Number.isFinite(estimate.quota) ? estimate.quota : null,
    usageBytes: Number.isFinite(estimate.usage) ? estimate.usage : null,
    availableBytes: Number.isFinite(estimate.quota) && Number.isFinite(estimate.usage)
      ? Math.max(0, estimate.quota - estimate.usage)
      : null,
  });
}
