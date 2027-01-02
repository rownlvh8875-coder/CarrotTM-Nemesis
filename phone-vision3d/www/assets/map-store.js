// Persist geometry separately from the small index used on each position update.
export const automaticByteLimit = 64 * 1024 * 1024;
const automaticCountLimit = 512;
const visitInterval = 30 * 60 * 1000;
const recentRouteAge = 14 * 24 * 60 * 60 * 1000;

export function areaMetadata(entry) {
  return {
    id: entry.id, name: entry.name, saved: entry.saved, autoFetched: !!entry.autoFetched,
    bytes: new Blob([JSON.stringify(entry.data)]).size,
    roadLevels: entry.data?.roadLevels===2,
    sceneRevision: entry.data?.sceneRevision===2 ? 2 : entry.data?.sceneRevision===1,
    osmBase: entry.data?.osmBase, visits: 0, lastVisit: 0,
  };
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    let blocked = false;
    const open = indexedDB.open('carrot-tm-offline-areas', 3);
    open.onupgradeneeded = event => {
      const db = open.result;
      const areas = event.oldVersion ? open.transaction.objectStore('areas')
        : db.createObjectStore('areas', { keyPath: 'id' });
      const metadata = db.createObjectStore('metadata', { keyPath: 'id' });
      const migrated = [];
      const records = areas.openCursor();
      records.onsuccess = () => {
        const cursor = records.result;
        if (cursor) {
          const meta = areaMetadata(cursor.value);
          metadata.put(meta);
          migrated.push(meta);
          cursor.continue();
          return;
        }
        let selected;
        try { selected = JSON.parse(localStorage.getItem('carrot-tm.map-network') || '{}').area; } catch {}
        for (const id of evictionPlan(migrated, null, [selected], Date.now()) || []) {
          areas.delete(id);
          metadata.delete(id);
        }
      };
    };
    open.onsuccess = () => {
      if (blocked) { open.result.close(); return; }
      open.result.onversionchange = () => open.result.close();
      resolve(open.result);
    };
    open.onerror = () => reject(open.error);
    open.onblocked = () => {
      blocked = true;
      reject(new Error('다른 창에서 열린 지도를 닫고 다시 시도하세요.'));
    };
  });
}

async function transact(stores, mode, work, signal) {
  const db = await openDatabase();
  try {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    return await new Promise((resolve, reject) => {
      const txn = db.transaction(stores, mode);
      const abort = () => {
        try { txn.abort(); } catch (error) {
          if (error.name !== 'InvalidStateError') throw error;
        }
      };
      signal?.addEventListener('abort', abort, { once: true });
      const result = work(txn);
      txn.oncomplete = () => {
        signal?.removeEventListener('abort', abort);
        resolve(result?.result);
      };
      txn.onabort = () => {
        signal?.removeEventListener('abort', abort);
        reject(txn.error ?? new DOMException('Cancelled', 'AbortError'));
      };
    });
  } finally {
    db.close();
  }
}

export function listAreas() {
  return transact(['metadata'], 'readonly', txn => txn.objectStore('metadata').getAll());
}

export function readArea(id) {
  return transact(['areas'], 'readonly', txn => txn.objectStore('areas').get(id));
}

export function deleteArea(id) {
  return transact(['areas', 'metadata'], 'readwrite', txn => {
    txn.objectStore('metadata').delete(id);
    return txn.objectStore('areas').delete(id);
  });
}

export function visitArea(id, now) {
  return transact(['metadata'], 'readwrite', txn => {
    const store = txn.objectStore('metadata');
    const request = store.get(id);
    request.onsuccess = () => {
      const meta = request.result;
      if (!meta?.autoFetched || now - meta.lastVisit < visitInterval) return;
      const prior = now - meta.lastVisit < recentRouteAge ? meta.visits : 0;
      store.put({ ...meta, lastVisit: now, visits: Math.min(8, prior + 1) });
    };
  });
}

// Return null when making room would require removing a protected area.
export function evictionPlan(records, incoming, protectedIds, now, budget = automaticByteLimit) {
  const automatic = records.filter(row => row.autoFetched);
  let bytes = automatic.reduce((sum, row) => sum + row.bytes, incoming?.bytes ?? 0);
  let count = automatic.length + (incoming ? 1 : 0);
  if (bytes <= budget && count <= automaticCountLimit) return [];
  const score = row => now - row.lastVisit < recentRouteAge ? row.visits : 0;
  const candidates = automatic.filter(row => !protectedIds.includes(row.id)).sort((a, b) =>
    score(a) - score(b) || Math.max(a.saved, a.lastVisit) - Math.max(b.saved, b.lastVisit));
  const removed = [];
  for (const row of candidates) {
    if (bytes <= budget && count <= automaticCountLimit) break;
    removed.push(row.id);
    bytes -= row.bytes;
    count--;
  }
  return bytes <= budget && count <= automaticCountLimit ? removed : null;
}

export function saveArea(entry, metadata, signal, protectedIds = () => []) {
  return transact(['areas', 'metadata'], 'readwrite', txn => {
    const areas = txn.objectStore('areas');
    const index = txn.objectStore('metadata');
    const result = { result: { inserted: false, removed: [] } };
    if (!entry.autoFetched) {
      areas.put(entry);
      index.put(metadata);
      result.result.inserted = true;
      return result;
    }
    const request = index.getAll();
    request.onsuccess = () => {
      const prior=request.result.find(row=>row.id===entry.id);
      // Replace only an older automatic area, atomically, after all data
      // arrived. Keep an offline copy and never overwrite a manual download.
      if (prior && (!prior.autoFetched || sceneRank(prior) >= sceneRank(metadata))) return;
      if(prior) {
        metadata.visits=prior.visits;
        metadata.lastVisit=prior.lastVisit;
      }
      const others=prior ? request.result.filter(row=>row!==prior) : request.result;
      const removed = evictionPlan(others, metadata, protectedIds(), Date.now());
      if (!removed) {
        result.result.full = true;
        return;
      }
      for (const id of removed) {
        areas.delete(id);
        index.delete(id);
      }
      if(prior) { areas.put(entry); index.put(metadata); }
      else { areas.add(entry); index.add(metadata); }
      result.result = { inserted: true, removed };
    };
    return result;
  }, signal);
}

// Metadata from earlier releases lacks sceneRevision. Keep it readable offline.
export function sceneRank(area) {
  return !area?.roadLevels ? 0 : area.sceneRevision===2 ? 3 : area.sceneRevision ? 2 : 1;
}
