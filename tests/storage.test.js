import { describe, it, assert } from './harness.js';
import { SCHEMA_VERSION, createStorage, migrate } from '../js/storage.js';
import { createProgress, normalizeProgress } from '../js/progress.js';

function memoryBackend() {
  const map = new Map();
  return {
    available: true,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key)
  };
}

function blockedBackend() {
  return {
    available: false,
    getItem() {
      throw new Error('storage blocked');
    },
    setItem() {
      throw new Error('storage blocked');
    },
    removeItem() {
      throw new Error('storage blocked');
    }
  };
}

describe('storage — round trip', () => {
  it('saves and reloads progress', () => {
    const storage = createStorage(memoryBackend());
    const progress = { ...createProgress(), xp: 120 };
    assert.ok(storage.save(progress));
    assert.equal(storage.load().xp, 120);
  });

  it('stamps the schema version on save', () => {
    const storage = createStorage(memoryBackend());
    storage.save(createProgress());
    assert.equal(storage.load().schemaVersion, SCHEMA_VERSION);
  });

  it('clears saved progress', () => {
    const storage = createStorage(memoryBackend());
    storage.save(createProgress());
    storage.clear();
    assert.equal(storage.load(), null);
  });
});

describe('storage — resilience', () => {
  it('keeps working when storage is blocked', () => {
    const storage = createStorage(blockedBackend());
    assert.notOk(storage.isPersistent);
    assert.equal(storage.load(), null);
    assert.notOk(storage.save(createProgress()));
  });

  it('ignores corrupt saved data instead of crashing', () => {
    const backend = memoryBackend();
    backend.setItem('ear-trainer/v1', '{not valid json');
    assert.equal(createStorage(backend).load(), null);
  });

  it('discards payloads from a newer schema', () => {
    assert.equal(migrate({ schemaVersion: SCHEMA_VERSION + 1, xp: 5 }), null);
  });

  it('normalises a partial payload without dropping progress', () => {
    const restored = normalizeProgress({ xp: 40, unlockedLessonIds: ['same-different', 'up-down'] });
    assert.equal(restored.xp, 40);
    assert.includes(restored.unlockedLessonIds, 'up-down');
    assert.includes(restored.unlockedLessonIds, 'note-names');
    assert.equal(restored.settings.difficulty, 'beginner');
  });
});
