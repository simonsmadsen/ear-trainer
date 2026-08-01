/**
 * Versioned local storage boundary.
 *
 * Local-by-default and nothing else: no account, no network, no telemetry. When
 * storage is blocked (private mode, disabled cookies, embedded webview) the app
 * falls back to an in-memory store so practice still works for the session.
 */

export const STORAGE_KEY = 'ear-trainer/v1';
export const SCHEMA_VERSION = 1;

function createMemoryBackend() {
  const map = new Map();
  return {
    available: false,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key)
  };
}

function detectBackend() {
  try {
    const probe = '__ear_trainer_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return {
      available: true,
      getItem: (key) => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
      removeItem: (key) => window.localStorage.removeItem(key)
    };
  } catch (error) {
    return createMemoryBackend();
  }
}

/**
 * @param {object} [backend] injectable storage backend for tests
 */
export function createStorage(backend) {
  const store = backend || detectBackend();

  function load() {
    let raw = null;
    try {
      raw = store.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
    if (!raw) {
      return null;
    }
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch (error) {
      return null;
    }
    return migrate(parsed);
  }

  function save(data) {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify({ ...data, schemaVersion: SCHEMA_VERSION }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clear() {
    try {
      store.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }

  return {
    isPersistent: Boolean(store.available),
    load,
    save,
    clear
  };
}

/**
 * Bring older saved payloads forward. Unknown or future versions are discarded
 * rather than guessed at, which keeps a corrupt save from breaking practice.
 */
export function migrate(data) {
  if (!data || typeof data !== 'object') {
    return null;
  }
  if (data.schemaVersion === SCHEMA_VERSION) {
    return data;
  }
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > SCHEMA_VERSION) {
    return null;
  }
  return { ...data, schemaVersion: SCHEMA_VERSION };
}
