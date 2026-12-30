import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../src/lib/app-api";
import {
  MemoryOrLocalStorageStore,
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueueSnapshot,
  retryFailedOfflineActions,
  saveActiveOfflineTrip,
  type OfflineApiExecutor,
} from "../src/lib/offline-queue";

test("recupera associacao local->servidor apos falha parcial e reabertura do PWA sem duplicidade", async () => {
  const store = new MemoryOrLocalStorageStore(false);
  const localRef = "local-trip-900";

  await saveActiveOfflineTrip(
    {
      localRef,
      startedAt: "2026-12-29T10:00:00.000Z",
      vehicleLabel: "ABC1D23",
      customerName: "Cliente Teste",
      destinationLabel: "Jundiai / SP",
    },
    store
  );

  const startOp = await enqueueOfflineAction(
    {
      id: "sync-start-1",
      kind: "START_TRIP",
      localTripRef: localRef,
      payload: { vehicle: 1, gps_consent_confirmed: true },
      isOnlineNow: false,
    },
    store
  );
  const gpsOp = await enqueueOfflineAction(
    {
      id: "sync-gps-1",
      kind: "GPS_POINT",
      localTripRef: localRef,
      payload: { lat: -22.9056, lng: -47.0608 },
      isOnlineNow: false,
    },
    store
  );
  const stopOp = await enqueueOfflineAction(
    {
      id: "sync-stop-1",
      kind: "STOP_TRIP",
      localTripRef: localRef,
      payload: { manual_distance_km: "42.50" },
      isOnlineNow: false,
    },
    store
  );

  assert.equal(startOp.status, "saved_locally");
  assert.equal(gpsOp.status, "saved_locally");
  assert.equal(stopOp.status, "saved_locally");

  // Flush #1: START_TRIP sobe e recebe ID 77, mas a rede cai exatamente no GPS_POINT
  const callsFlush1: Array<{ path: string; body: Record<string, unknown> }> = [];
  const flakyExecutor: OfflineApiExecutor = async <T>(
    path: string,
    opts: { method: string; body?: unknown }
  ): Promise<T> => {
    const body = (opts.body || {}) as Record<string, unknown>;
    callsFlush1.push({ path, body });
    if (path === "/trips/") {
      return { id: 77 } as T;
    }
    throw new ApiError("Queda de sinal 4G durante sincronização.", 0, {
      isNetworkError: true,
    });
  };

  const res1 = await flushOfflineQueue({ store, executor: flakyExecutor });
  assert.equal(res1.synced, 1);
  assert.equal(res1.remaining, 2);
  assert.equal(res1.resolvedLinks[localRef], 77);

  // Simula fechamento e reabertura do PWA: leitura fresca do storage persistido
  const midSnap = await getOfflineQueueSnapshot(store);
  assert.equal(midSnap.tripLinks[localRef], 77);
  assert.equal(midSnap.activeOfflineTrip?.serverTripId, 77);
  const gpsMid = midSnap.items.find((i) => i.id === "sync-gps-1");
  const stopMid = midSnap.items.find((i) => i.id === "sync-stop-1");
  assert.equal(gpsMid?.serverTripId, 77);
  assert.equal(stopMid?.serverTripId, 77);

  // Flush #2: rede voltou -> NAO reenvia START_TRIP e sincroniza GPS + STOP com client_sync_id
  const callsFlush2: Array<{ path: string; body: Record<string, unknown> }> = [];
  const healthyExecutor: OfflineApiExecutor = async <T>(
    path: string,
    opts: { method: string; body?: unknown }
  ): Promise<T> => {
    const body = (opts.body || {}) as Record<string, unknown>;
    callsFlush2.push({ path, body });
    return { ok: true } as T;
  };

  const res2 = await flushOfflineQueue({ store, executor: healthyExecutor });
  assert.equal(res2.synced, 2);
  assert.equal(res2.remaining, 0);
  assert.equal(callsFlush2.length, 2);
  assert.equal(callsFlush2[0].path, "/trips/77/gps/");
  assert.equal(callsFlush2[0].body.client_sync_id, "sync-gps-1");
  assert.equal(callsFlush2[1].path, "/trips/77/stop/");
  assert.equal(callsFlush2[1].body.client_sync_id, "sync-stop-1");

  const finalSnap = await getOfflineQueueSnapshot(store);
  assert.equal(finalSnap.activeOfflineTrip, null);
  assert.equal(finalSnap.syncedRecentCount, 3);
  assert.equal(finalSnap.pendingCount, 0);
});

test("mutex impede dois flushes simultaneos e evita envio duplicado", async () => {
  const store = new MemoryOrLocalStorageStore(false);
  await enqueueOfflineAction(
    {
      id: "sync-mutex-start",
      kind: "START_TRIP",
      localTripRef: "local-mutex",
      payload: { vehicle: 2 },
      isOnlineNow: true,
    },
    store
  );

  let serverHits = 0;
  const slowExecutor: OfflineApiExecutor = async <T>() => {
    serverHits += 1;
    await new Promise((r) => setTimeout(r, 40));
    return { id: 91 } as T;
  };

  const [r1, r2] = await Promise.all([
    flushOfflineQueue({ store, executor: slowExecutor }),
    flushOfflineQueue({ store, executor: slowExecutor }),
  ]);

  assert.equal(serverHits, 1);
  assert.equal(r1.synced, 1);
  assert.equal(r2.synced, 1);
});

test("erro permanente 409 marca item como failed e retryFailedOfflineActions reabilita", async () => {
  const store = new MemoryOrLocalStorageStore(false);
  await enqueueOfflineAction(
    {
      id: "sync-fail-stop",
      kind: "STOP_TRIP",
      serverTripId: 55,
      payload: {},
      isOnlineNow: true,
    },
    store
  );

  const rejectExecutor: OfflineApiExecutor = async () => {
    throw new ApiError("Esta viagem já foi encerrada anteriormente.", 409);
  };

  const res = await flushOfflineQueue({ store, executor: rejectExecutor });
  assert.equal(res.failed, 1);
  assert.equal(res.remaining, 1);

  const snap1 = await getOfflineQueueSnapshot(store);
  assert.equal(snap1.failedCount, 1);
  assert.equal(snap1.items[0].attempts, 1);

  await retryFailedOfflineActions(store);
  const snap2 = await getOfflineQueueSnapshot(store);
  assert.equal(snap2.failedCount, 0);
  assert.equal(snap2.pendingCount, 1);
});

test("sincroniza EXPENSE e DELIVERY_PROOF offline vinculados a START_TRIP com client_sync_id", async () => {
  const store = new MemoryOrLocalStorageStore(false);
  const localRef = "local-trip-exp-proof";

  await enqueueOfflineAction(
    {
      id: "sync-start-ep",
      kind: "START_TRIP",
      localTripRef: localRef,
      payload: { vehicle: 3, gps_consent_confirmed: true },
      isOnlineNow: false,
    },
    store
  );
  await enqueueOfflineAction(
    {
      id: "sync-exp-1",
      kind: "EXPENSE",
      localTripRef: localRef,
      payload: { category: "PEDAGIO", direction: "IDA", city: "Jundiai", amount: "24.80" },
      isOnlineNow: false,
    },
    store
  );
  await enqueueOfflineAction(
    {
      id: "sync-proof-1",
      kind: "DELIVERY_PROOF",
      localTripRef: localRef,
      payload: { receiver_name: "Carlos M.", signature_data_url: "data:image/png;base64,AAA" },
      isOnlineNow: false,
    },
    store
  );

  const calls: Array<{ path: string; body: Record<string, unknown> }> = [];
  const executor: OfflineApiExecutor = async <T>(
    path: string,
    opts: { method: string; body?: unknown }
  ): Promise<T> => {
    calls.push({ path, body: (opts.body || {}) as Record<string, unknown> });
    if (path === "/trips/") return { id: 108 } as T;
    return { ok: true } as T;
  };

  const res = await flushOfflineQueue({ store, executor });
  assert.equal(res.synced, 3);
  assert.equal(res.remaining, 0);
  assert.equal(calls.length, 3);
  assert.equal(calls[1].path, "/trips/108/expenses/");
  assert.equal(calls[1].body.client_sync_id, "sync-exp-1");
  assert.equal(calls[2].path, "/trips/108/delivery-proof/");
  assert.equal(calls[2].body.client_sync_id, "sync-proof-1");
});

