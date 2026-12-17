const DB_NAME = 'pettwin-photo';
const DB_VERSION = 1;
const STORE_NAME = 'pets';
const SLOT = 'current';
export const LEGACY_KEY = 'pettwin-photo-demo-v1';
const DEFAULT_NAME = '我的照片宠物';

export function dataURLToBlob(value, type) {
  if (typeof value !== 'string') return null;
  const match = /^data:(image\/[a-z+.-]+);base64,(.+)$/is.exec(value);
  if (!match || (type && match[1] !== type)) return null;
  try {
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], {type: match[1]});
  } catch {
    return null;
  }
}

async function blobToDataURL(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return 'data:' + blob.type + ';base64,' + btoa(binary);
}

function normalizeFraming(value) {
  if (!value || typeof value !== 'object') return null;
  const clamp = (input, min, max, fallback) => Number.isFinite(Number(input))
    ? Math.min(max, Math.max(min, Number(input))) : fallback;
  return {
    zoom: clamp(value.zoom, 100, 550, 100),
    x: clamp(value.x, 0, 100, 50),
    y: clamp(value.y, 0, 100, 50)
  };
}

// 旧版记录把图片存成 data URL。JSON 语法错误会抛出，由调用方决定如何提示；
// 结构不合法（例如没有 JPEG 主图）返回 null，等同于没有保存过宠物。
export function parseLegacyPhoto(raw) {
  const saved = JSON.parse(raw);
  if (typeof saved?.url !== 'string' || !saved.url.startsWith('data:image/jpeg;base64,')) return null;
  const photo = dataURLToBlob(saved.url, 'image/jpeg');
  if (!photo) return null;
  return {
    name: typeof saved.name === 'string' && saved.name ? saved.name : DEFAULT_NAME,
    photo,
    cutout: typeof saved.cutout === 'string' ? dataURLToBlob(saved.cutout, 'image/png') : null,
    touches: Number.isSafeInteger(saved.touches) && saved.touches >= 0 ? saved.touches : 0,
    paused: saved.paused === true,
    framing: normalizeFraming(saved.framing),
    cutoutFraming: normalizeFraming(saved.cutoutFraming)
  };
}

function createLegacyBackend(storage) {
  function requireStorage() {
    if (!storage) throw new Error('本地存储不可用');
    return storage;
  }
  return {
    async load() {
      const raw = requireStorage().getItem(LEGACY_KEY);
      return raw == null ? null : parseLegacyPhoto(raw);
    },
    async save(record) {
      const payload = {
        name: record.name,
        url: await blobToDataURL(record.photo),
        touches: record.touches,
        paused: Boolean(record.paused)
      };
      if (record.cutout) payload.cutout = await blobToDataURL(record.cutout);
      if (record.framing) payload.framing = record.framing;
      if (record.cutoutFraming) payload.cutoutFraming = record.cutoutFraming;
      requireStorage().setItem(LEGACY_KEY, JSON.stringify(payload));
    },
    async clear() {
      requireStorage().removeItem(LEGACY_KEY);
    }
  };
}

function openDatabase(factory) {
  return new Promise((resolve, reject) => {
    let request;
    try { request = factory.open(DB_NAME, DB_VERSION); }
    catch (error) { reject(error); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, {keyPath: 'id'});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('数据库被占用'));
  });
}

function runTransaction(db, mode, action) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('事务中止'));
    const request = action(tx.objectStore(STORE_NAME));
    if (request) request.onsuccess = () => { result = request.result; };
  });
}

// WebKit 的 IndexedDB 写入 Blob 会失败，统一存 ArrayBuffer 加 MIME 类型。
async function packImage(blob) {
  return {type: blob.type, buffer: await blob.arrayBuffer()};
}

async function unpackImage(value) {
  if (!value || typeof value.type !== 'string' || !(value.buffer instanceof ArrayBuffer)) return null;
  return new Blob([value.buffer], {type: value.type});
}

function createIndexedBackend(factory, storage) {
  let opening;
  const database = () => opening ??= openDatabase(factory);
  function legacyRaw() {
    try { return storage?.getItem(LEGACY_KEY) ?? null; } catch { return null; }
  }
  function clearLegacy() {
    try { storage?.removeItem(LEGACY_KEY); } catch {}
  }
  async function putRecord(record) {
    const stored = {
      id: SLOT,
      name: record.name,
      touches: record.touches,
      paused: Boolean(record.paused),
      framing: record.framing ?? null,
      cutoutFraming: record.cutoutFraming ?? null,
      photo: await packImage(record.photo),
      cutout: record.cutout ? await packImage(record.cutout) : null
    };
    const db = await database();
    await runTransaction(db, 'readwrite', store => store.put(stored));
  }
  return {
    async load() {
      const db = await database();
      const stored = await runTransaction(db, 'readonly', store => store.get(SLOT));
      let record = null;
      const photo = await unpackImage(stored?.photo);
      if (photo) {
        record = {
          name: typeof stored.name === 'string' && stored.name ? stored.name : DEFAULT_NAME,
          photo,
          cutout: await unpackImage(stored.cutout),
          touches: Number.isSafeInteger(stored.touches) && stored.touches >= 0 ? stored.touches : 0,
          paused: stored.paused === true,
          framing: normalizeFraming(stored.framing),
          cutoutFraming: normalizeFraming(stored.cutoutFraming)
        };
      }
      const raw = legacyRaw();
      if (raw != null) {
        if (record) {
          clearLegacy();
        } else {
          let migrated = null;
          try { migrated = parseLegacyPhoto(raw); }
          catch { clearLegacy(); } // 无法解析的旧记录不再阻塞启动
          if (migrated) {
            try { await putRecord(migrated); clearLegacy(); } catch {}
            record = migrated;
          }
        }
      }
      return record;
    },
    save: putRecord,
    async clear() {
      const db = await database();
      await runTransaction(db, 'readwrite', store => store.delete(SLOT));
    }
  };
}

export function createPhotoStore(options = {}) {
  const storage = 'localStorage' in options ? options.localStorage : getStorage();
  const factory = 'indexedDB' in options ? options.indexedDB : globalThis.indexedDB;
  const legacy = createLegacyBackend(storage);
  const indexed = factory ? createIndexedBackend(factory, storage) : null;
  let backend = indexed ?? legacy;
  return {
    async load() {
      if (!indexed) return legacy.load();
      try {
        return await indexed.load();
      } catch {
        backend = legacy;
        return legacy.load();
      }
    },
    save(record) { return backend.save(record); },
    clear() { return backend.clear(); }
  };
}

function getStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}
