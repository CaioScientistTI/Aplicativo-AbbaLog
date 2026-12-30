import { ApiError, apiRequest, type TripDto } from "./app-api";

export type OfflineActionKind =
  | "START_TRIP"
  | "GPS_POINT"
  | "PHOTO"
  | "EXPENSE"
  | "DELIVERY_PROOF"
  | "STOP_TRIP";

export type OfflineSyncStatus =
  | "saved_locally"
  | "pending_sync"
  | "syncing"
  | "synced"
  | "failed";

export interface OfflineQueueItem {
  id: string;
  kind: OfflineActionKind;
  localTripRef?: string;
  serverTripId?: number;
  payload: Record<string, unknown>;
  status: OfflineSyncStatus;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PersistedOfflineTrip {
  localRef: string;
  serverTripId?: number;
  startedAt: string;
  vehicleLabel: string;
  customerName: string;
  destinationLabel: string;
}

export interface OfflineQueueSnapshot {
  items: OfflineQueueItem[];
  tripLinks: Record<string, number>;
  activeOfflineTrip: PersistedOfflineTrip | null;
  savedLocallyCount: number;
  pendingCount: number;
  syncingCount: number;
  failedCount: number;
  syncedRecentCount: number;
}

export interface OfflineStoreAdapter {
  getAllOperations(): Promise<OfflineQueueItem[]>;
  putOperation(item: OfflineQueueItem): Promise<void>;
  deleteOperation(id: string): Promise<void>;
  getTripLinks(): Promise<Record<string, number>>;
  setTripLink(localRef: string, serverTripId: number): Promise<void>;
  getActiveOfflineTrip(): Promise<PersistedOfflineTrip | null>;
  setActiveOfflineTrip(trip: PersistedOfflineTrip | null): Promise<void>;
}

export type OfflineApiExecutor = <T>(
  path: string,
  options: { method: string; body?: unknown }
) => Promise<T>;

const DB_NAME = "abbalog_offline_db_v2";
const DB_VERSION = 1;
const STORE_OPS = "operations";
const STORE_LINKS = "trip_links";
const STORE_META = "meta";
const META_ACTIVE_TRIP_KEY = "active_offline_trip";

const LEGACY_LOCALSTORAGE_KEY = "abbalog_offline_queue_v1";
const FALLBACK_STORAGE_KEY = "abbalog_offline_fallback_v2";

function emitQueueUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("abbalog:queue-updated"));
  }
}

export function generateSyncId(prefix = "sync"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// -------------------- INDEXEDDB STORE ADAPTER --------------------

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error("Falha ao abrir IndexedDB."));
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_OPS)) {
        db.createObjectStore(STORE_OPS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_LINKS)) {
        db.createObjectStore(STORE_LINKS, { keyPath: "localRef" });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
  });
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Erro em operação IndexedDB."));
  });
}

class IndexedDbOfflineStore implements OfflineStoreAdapter {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private migratedLegacy = false;

  private async getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openOfflineDb();
    }
    const db = await this.dbPromise;
    if (!this.migratedLegacy) {
      this.migratedLegacy = true;
      await this.migrateLegacyLocalStorage(db);
    }
    return db;
  }

  private async migrateLegacyLocalStorage(db: IDBDatabase) {
    if (typeof window === "undefined") return;
    try {
      const legacyRaw = window.localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
      if (!legacyRaw) return;
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const tx = db.transaction(STORE_OPS, "readwrite");
        const store = tx.objectStore(STORE_OPS);
        const now = new Date().toISOString();
        for (const rawItem of parsed) {
          const item: OfflineQueueItem = {
            id: String(rawItem.id || generateSyncId()),
            kind: rawItem.kind,
            localTripRef: rawItem.localTripRef,
            serverTripId: rawItem.serverTripId,
            payload: rawItem.payload || {},
            status: "pending_sync",
            attempts: 0,
            lastError: null,
            createdAt: rawItem.createdAt || now,
            updatedAt: now,
          };
          store.put(item);
        }
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      }
      window.localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
    } catch {
      // Ignora erro de migracao legada
    }
  }

  async getAllOperations(): Promise<OfflineQueueItem[]> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_OPS, "readonly");
    const list = await idbRequest<OfflineQueueItem[]>(tx.objectStore(STORE_OPS).getAll());
    return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async putOperation(item: OfflineQueueItem): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_OPS, "readwrite");
    await idbRequest(tx.objectStore(STORE_OPS).put(item));
  }

  async deleteOperation(id: string): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_OPS, "readwrite");
    await idbRequest(tx.objectStore(STORE_OPS).delete(id));
  }

  async getTripLinks(): Promise<Record<string, number>> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_LINKS, "readonly");
    const rows = await idbRequest<Array<{ localRef: string; serverTripId: number }>>(
      tx.objectStore(STORE_LINKS).getAll()
    );
    const out: Record<string, number> = {};
    for (const row of rows) {
      out[row.localRef] = row.serverTripId;
    }
    return out;
  }

  async setTripLink(localRef: string, serverTripId: number): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_LINKS, "readwrite");
    await idbRequest(tx.objectStore(STORE_LINKS).put({ localRef, serverTripId }));
  }

  async getActiveOfflineTrip(): Promise<PersistedOfflineTrip | null> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_META, "readonly");
    const row = await idbRequest<{ key: string; value: PersistedOfflineTrip } | undefined>(
      tx.objectStore(STORE_META).get(META_ACTIVE_TRIP_KEY)
    );
    return row?.value ?? null;
  }

  async setActiveOfflineTrip(trip: PersistedOfflineTrip | null): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(STORE_META, "readwrite");
    if (trip === null) {
      await idbRequest(tx.objectStore(STORE_META).delete(META_ACTIVE_TRIP_KEY));
    } else {
      await idbRequest(tx.objectStore(STORE_META).put({ key: META_ACTIVE_TRIP_KEY, value: trip }));
    }
  }
}

// Fallback em memoria/localStorage caso IndexedDB esteja indisponivel (ex.: aba privada restrita)
export class MemoryOrLocalStorageStore implements OfflineStoreAdapter {
  private ops = new Map<string, OfflineQueueItem>();
  private links = new Map<string, number>();
  private activeTrip: PersistedOfflineTrip | null = null;
  private useLocalStorage: boolean;

  constructor(useLocalStorage = false) {
    this.useLocalStorage = useLocalStorage;
    if (useLocalStorage) {
      this.hydrate();
    }
  }

  private hydrate() {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        ops?: OfflineQueueItem[];
        links?: Record<string, number>;
        activeTrip?: PersistedOfflineTrip | null;
      };
      for (const op of parsed.ops || []) this.ops.set(op.id, op);
      for (const [k, v] of Object.entries(parsed.links || {})) this.links.set(k, v);
      this.activeTrip = parsed.activeTrip ?? null;
    } catch {
      // Ignora storage corrompido
    }
  }

  private persist() {
    if (!this.useLocalStorage || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        FALLBACK_STORAGE_KEY,
        JSON.stringify({
          ops: Array.from(this.ops.values()),
          links: Object.fromEntries(this.links.entries()),
          activeTrip: this.activeTrip,
        })
      );
    } catch {
      // Storage cheio
    }
  }

  async getAllOperations(): Promise<OfflineQueueItem[]> {
    return Array.from(this.ops.values()).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
  }

  async putOperation(item: OfflineQueueItem): Promise<void> {
    this.ops.set(item.id, { ...item });
    this.persist();
  }

  async deleteOperation(id: string): Promise<void> {
    this.ops.delete(id);
    this.persist();
  }

  async getTripLinks(): Promise<Record<string, number>> {
    return Object.fromEntries(this.links.entries());
  }

  async setTripLink(localRef: string, serverTripId: number): Promise<void> {
    this.links.set(localRef, serverTripId);
    this.persist();
  }

  async getActiveOfflineTrip(): Promise<PersistedOfflineTrip | null> {
    return this.activeTrip ? { ...this.activeTrip } : null;
  }

  async setActiveOfflineTrip(trip: PersistedOfflineTrip | null): Promise<void> {
    this.activeTrip = trip ? { ...trip } : null;
    this.persist();
  }
}

let defaultStore: OfflineStoreAdapter | null = null;

function getDefaultStore(): OfflineStoreAdapter {
  if (defaultStore) return defaultStore;
  if (typeof window !== "undefined" && "indexedDB" in window) {
    defaultStore = new IndexedDbOfflineStore();
  } else {
    defaultStore = new MemoryOrLocalStorageStore(typeof window !== "undefined");
  }
  return defaultStore;
}

// Mutex global para impedir dois flushes simultaneos
const activeFlushes = new WeakMap<OfflineStoreAdapter, Promise<FlushResult>>();

export interface FlushResult {
  synced: number;
  remaining: number;
  failed: number;
  lastError: string | null;
  resolvedLinks: Record<string, number>;
}

export async function getOfflineQueueSnapshot(
  store: OfflineStoreAdapter = getDefaultStore()
): Promise<OfflineQueueSnapshot> {
  const [items, tripLinks, activeOfflineTrip] = await Promise.all([
    store.getAllOperations(),
    store.getTripLinks(),
    store.getActiveOfflineTrip(),
  ]);

  let savedLocallyCount = 0;
  let pendingCount = 0;
  let syncingCount = 0;
  let failedCount = 0;
  let syncedRecentCount = 0;

  for (const item of items) {
    if (item.status === "saved_locally") savedLocallyCount += 1;
    else if (item.status === "pending_sync") pendingCount += 1;
    else if (item.status === "syncing") syncingCount += 1;
    else if (item.status === "failed") failedCount += 1;
    else if (item.status === "synced") syncedRecentCount += 1;
  }

  return {
    items,
    tripLinks,
    activeOfflineTrip,
    savedLocallyCount,
    pendingCount,
    syncingCount,
    failedCount,
    syncedRecentCount,
  };
}

export async function saveActiveOfflineTrip(
  trip: PersistedOfflineTrip | null,
  store: OfflineStoreAdapter = getDefaultStore()
): Promise<void> {
  await store.setActiveOfflineTrip(trip);
  emitQueueUpdated();
}

export async function enqueueOfflineAction(
  item: {
    id?: string;
    kind: OfflineActionKind;
    localTripRef?: string;
    serverTripId?: number;
    payload: Record<string, unknown>;
    isOnlineNow?: boolean;
  },
  store: OfflineStoreAdapter = getDefaultStore()
): Promise<OfflineQueueItem> {
  const now = new Date().toISOString();
  const isOnline =
    item.isOnlineNow !== undefined
      ? item.isOnlineNow
      : typeof navigator !== "undefined"
        ? navigator.onLine
        : false;

  // Se ja existe associacao persistida no IndexedDB para localTripRef, ja vincula imediatamente!
  let resolvedServerId = item.serverTripId;
  if (!resolvedServerId && item.localTripRef) {
    const links = await store.getTripLinks();
    resolvedServerId = links[item.localTripRef];
  }

  const full: OfflineQueueItem = {
    id: item.id || generateSyncId(item.kind.toLowerCase()),
    kind: item.kind,
    localTripRef: item.localTripRef,
    serverTripId: resolvedServerId,
    payload: item.payload,
    status: isOnline ? "pending_sync" : "saved_locally",
    attempts: 0,
    lastError: null,
    createdAt: now,
    updatedAt: now,
  };
  await store.putOperation(full);
  emitQueueUpdated();
  return full;
}

export async function retryFailedOfflineActions(
  store: OfflineStoreAdapter = getDefaultStore()
): Promise<void> {
  const items = await store.getAllOperations();
  const now = new Date().toISOString();
  for (const item of items) {
    if (item.status === "failed") {
      await store.putOperation({
        ...item,
        status: "pending_sync",
        lastError: null,
        updatedAt: now,
      });
    }
  }
  emitQueueUpdated();
}

export async function clearSyncedOfflineActions(
  store: OfflineStoreAdapter = getDefaultStore()
): Promise<void> {
  const items = await store.getAllOperations();
  for (const item of items) {
    if (item.status === "synced") {
      await store.deleteOperation(item.id);
    }
  }
  emitQueueUpdated();
}

function isPermanentClientRejection(err: unknown): boolean {
  if (err instanceof ApiError) {
    // 400 (validacao), 403 (permissao), 404 (inexistente), 409 (conflito de estado)
    return [400, 403, 404, 409].includes(err.status);
  }
  return false;
}

export async function flushOfflineQueue(options?: {
  store?: OfflineStoreAdapter;
  executor?: OfflineApiExecutor;
}): Promise<FlushResult> {
  const store = options?.store ?? getDefaultStore();
  const existingFlush = activeFlushes.get(store);
  if (existingFlush) {
    return existingFlush;
  }

  const executor: OfflineApiExecutor =
    options?.executor ??
    (<T>(path: string, reqOpts: { method: string; body?: unknown }) =>
      apiRequest<T>(path, reqOpts));

  const runPromise = (async (): Promise<FlushResult> => {
    const tripLinks = await store.getTripLinks();
    const queue = await store.getAllOperations();
    const pendingItems = queue.filter((q) => q.status !== "synced");

    if (pendingItems.length === 0) {
      return {
        synced: 0,
        remaining: 0,
        failed: 0,
        lastError: null,
        resolvedLinks: tripLinks,
      };
    }

    let synced = 0;
    let lastError: string | null = null;

    for (const current of pendingItems) {
      // Rele do storage caso um item anterior (START_TRIP) tenha acabado de preencher serverTripId
      const latestAll = await store.getAllOperations();
      const item = latestAll.find((x) => x.id === current.id) ?? current;
      if (item.status === "synced") continue;

      const now = new Date().toISOString();
      await store.putOperation({
        ...item,
        status: "syncing",
        attempts: item.attempts + 1,
        updatedAt: now,
      });
      emitQueueUpdated();

      try {
        if (item.kind === "START_TRIP") {
          const trip = await executor<TripDto>("/trips/", {
            method: "POST",
            body: { ...item.payload, client_sync_id: item.id },
          });

          // Persiste IMEDIATAMENTE a associacao localTripRef -> serverTripId no IndexedDB
          if (item.localTripRef) {
            tripLinks[item.localTripRef] = trip.id;
            await store.setTripLink(item.localTripRef, trip.id);

            // Propaga serverTripId para todas as operacoes filhas pendentes no storage
            const allNow = await store.getAllOperations();
            for (const child of allNow) {
              if (
                child.id !== item.id &&
                child.localTripRef === item.localTripRef &&
                !child.serverTripId
              ) {
                await store.putOperation({
                  ...child,
                  serverTripId: trip.id,
                  updatedAt: new Date().toISOString(),
                });
              }
            }

            // Atualiza metadados da viagem offline ativa (se ainda existir)
            const activeOffline = await store.getActiveOfflineTrip();
            if (activeOffline && activeOffline.localRef === item.localTripRef) {
              await store.setActiveOfflineTrip({
                ...activeOffline,
                serverTripId: trip.id,
              });
            }
          }

          await store.putOperation({
            ...item,
            serverTripId: trip.id,
            status: "synced",
            attempts: item.attempts + 1,
            lastError: null,
            updatedAt: new Date().toISOString(),
          });
          synced += 1;
          emitQueueUpdated();
        } else {
          const targetTripId =
            item.serverTripId ??
            (item.localTripRef ? tripLinks[item.localTripRef] : undefined);

          if (!targetTripId) {
            // START_TRIP ainda nao foi sincronizado; mantem pendente sem descartar
            await store.putOperation({
              ...item,
              status: "pending_sync",
              attempts: item.attempts + 1,
              lastError: "Aguardando sincronização do início da viagem.",
              updatedAt: new Date().toISOString(),
            });
            lastError = "Aguardando sincronização do início da viagem.";
            emitQueueUpdated();
            continue;
          }

          if (item.kind === "GPS_POINT") {
            await executor(`/trips/${targetTripId}/gps/`, {
              method: "POST",
              body: {
                ...item.payload,
                client_sync_id: item.id,
                source: "OFFLINE_QUEUE",
              },
            });
          } else if (item.kind === "PHOTO") {
            await executor(`/trips/${targetTripId}/photos/`, {
              method: "POST",
              body: { ...item.payload, client_sync_id: item.id },
            });
          } else if (item.kind === "EXPENSE") {
            await executor(`/trips/${targetTripId}/expenses/`, {
              method: "POST",
              body: { ...item.payload, client_sync_id: item.id },
            });
          } else if (item.kind === "DELIVERY_PROOF") {
            await executor(`/trips/${targetTripId}/delivery-proof/`, {
              method: "POST",
              body: { ...item.payload, client_sync_id: item.id },
            });
          } else if (item.kind === "STOP_TRIP") {
            await executor(`/trips/${targetTripId}/stop/`, {
              method: "POST",
              body: {
                ...item.payload,
                client_sync_id: item.id,
              },
            });
            // Encerramento confirmado no servidor -> limpa viagem offline ativa
            const activeOffline = await store.getActiveOfflineTrip();
            if (
              activeOffline &&
              (activeOffline.localRef === item.localTripRef ||
                activeOffline.serverTripId === targetTripId)
            ) {
              await store.setActiveOfflineTrip(null);
            }
          }

          await store.putOperation({
            ...item,
            serverTripId: targetTripId,
            status: "synced",
            attempts: item.attempts + 1,
            lastError: null,
            updatedAt: new Date().toISOString(),
          });
          synced += 1;
          emitQueueUpdated();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro ao sincronizar fila.";
        lastError = message;
        const isPermanent = isPermanentClientRejection(err);
        await store.putOperation({
          ...item,
          status: isPermanent ? "failed" : "pending_sync",
          attempts: item.attempts + 1,
          lastError: message,
          updatedAt: new Date().toISOString(),
        });
        emitQueueUpdated();
      }
    }

    const finalItems = await store.getAllOperations();
    const remaining = finalItems.filter((x) => x.status !== "synced").length;
    const totalFailed = finalItems.filter((x) => x.status === "failed").length;
    return {
      synced,
      remaining,
      failed: totalFailed,
      lastError,
      resolvedLinks: await store.getTripLinks(),
    };
  })();

  activeFlushes.set(store, runPromise);
  try {
    return await runPromise;
  } finally {
    activeFlushes.delete(store);
  }
}

/**
 * Redimensiona selfie da câmera (Android/iOS) para JPEG leve (~40-80 KB),
 * garantindo envio rápido em 4G e persistência segura na fila offline.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxEdge = 640,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Formato de imagem inválido."));
      img.onload = () => {
        const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
