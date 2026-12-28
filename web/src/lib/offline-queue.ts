import { apiRequest, type TripDto } from "./app-api";

export type OfflineActionKind = "START_TRIP" | "GPS_POINT" | "PHOTO" | "STOP_TRIP";

export interface OfflineQueueItem {
  id: string;
  kind: OfflineActionKind;
  localTripRef?: string;
  serverTripId?: number;
  payload: Record<string, unknown>;
  createdAt: string;
}

const QUEUE_KEY = "abbalog_offline_queue_v1";

export function getOfflineQueue(): OfflineQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(items: OfflineQueueItem[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("abbalog:queue-updated"));
  } catch {
    // Storage cheio ou bloqueado
  }
}

export function enqueueOfflineAction(
  item: Omit<OfflineQueueItem, "id" | "createdAt">
): OfflineQueueItem {
  const full: OfflineQueueItem = {
    ...item,
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const next = [...getOfflineQueue(), full];
  saveOfflineQueue(next);
  return full;
}

export async function flushOfflineQueue(): Promise<{
  synced: number;
  remaining: number;
  lastError: string | null;
}> {
  const queue = getOfflineQueue();
  if (queue.length === 0) {
    return { synced: 0, remaining: 0, lastError: null };
  }

  const tripRefMap = new Map<string, number>();
  const remaining: OfflineQueueItem[] = [];
  let synced = 0;
  let lastError: string | null = null;

  for (const item of queue) {
    try {
      if (item.kind === "START_TRIP") {
        const trip = await apiRequest<TripDto>("/trips/", {
          method: "POST",
          body: { ...item.payload, client_sync_id: item.id },
        });
        if (item.localTripRef) {
          tripRefMap.set(item.localTripRef, trip.id);
        }
        synced += 1;
      } else {
        const targetTripId =
          item.serverTripId ??
          (item.localTripRef ? tripRefMap.get(item.localTripRef) : undefined);

        if (!targetTripId) {
          remaining.push(item);
          continue;
        }

        if (item.kind === "GPS_POINT") {
          await apiRequest(`/trips/${targetTripId}/gps/`, {
            method: "POST",
            body: {
              ...item.payload,
              client_sync_id: item.id,
              source: "OFFLINE_QUEUE",
            },
          });
        } else if (item.kind === "PHOTO") {
          await apiRequest(`/trips/${targetTripId}/photos/`, {
            method: "POST",
            body: { ...item.payload, client_sync_id: item.id },
          });
        } else if (item.kind === "STOP_TRIP") {
          await apiRequest(`/trips/${targetTripId}/stop/`, {
            method: "POST",
            body: item.payload,
          });
        }
        synced += 1;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Erro ao sincronizar fila.";
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  return { synced, remaining: remaining.length, lastError };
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
