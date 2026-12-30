"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { BrandLogo } from "@/components/design-system/BrandLogo";
import { Button } from "@/components/design-system/Button";
import { StateCard } from "@/components/design-system/StateCard";
import {
  ApiError,
  apiRequest,
  getStoredSession,
  saveStoredSession,
  type EmployeeDto,
  type EmployeeRole,
  type HealthDto,
  type OperationRegionDto,
  type StoredSession,
  type TripDto,
  type TripEventDto,
  type TripExpenseDto,
  type VehicleDto,
} from "@/lib/app-api";
import {
  clearSyncedOfflineActions,
  compressImageFileToDataUrl,
  enqueueOfflineAction,
  flushOfflineQueue,
  generateSyncId,
  getOfflineQueueSnapshot,
  retryFailedOfflineActions,
  saveActiveOfflineTrip,
  type OfflineQueueSnapshot,
  type PersistedOfflineTrip,
} from "@/lib/offline-queue";
import { PwaInstallCard } from "./PwaInstallCard";
import { TripTrailMap } from "./TripTrailMap";
import { DeliveryProofCard } from "./DeliveryProofCard";
import { SITE_CONFIG } from "@/lib/site-data";
import { roleLabel, tariffLabel, tripStatusLabel } from "@/lib/app-labels";

type AppTab = "inicio" | "jornada" | "viagem" | "entregas" | "perfil";
type AuthMode = "login" | "register" | "bootstrap";

interface GpsTelemetryState {
  status: "idle" | "active" | "unavailable";
  accuracyM: number | null;
  lastCapturedIso: string | null;
}

const EMPTY_SNAPSHOT: OfflineQueueSnapshot = {
  items: [],
  tripLinks: {},
  activeOfflineTrip: null,
  savedLocallyCount: 0,
  pendingCount: 0,
  syncingCount: 0,
  failedCount: 0,
  syncedRecentCount: 0,
};

function formatElapsed(startedIso: string, nowMs: number): string {
  if (!nowMs) return "00:00";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startedIso).getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  return `${h}:${m}`;
}

function formatIsoTime(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function EmployeeAppShell() {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [matricula, setMatricula] = useState("");
  const [newMatricula, setNewMatricula] = useState<number | null>(null);
  const [pin, setPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [bootstrapCode, setBootstrapCode] = useState("");
  const [role, setRole] = useState<Exclude<EmployeeRole, "GESTOR">>("MOTORISTA");
  const [hasGestor, setHasGestor] = useState<boolean | null>(null);
  const [bootstrapConfigured, setBootstrapConfigured] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [tab, setTab] = useState<AppTab>("inicio");
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [regions, setRegions] = useState<OperationRegionDto[]>([]);
  const [trips, setTrips] = useState<TripDto[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [online, setOnline] = useState(true);
  const [queueSnapshot, setQueueSnapshot] = useState<OfflineQueueSnapshot>(EMPTY_SNAPSHOT);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [gpsTelemetry, setGpsTelemetry] = useState<GpsTelemetryState>({
    status: "idle",
    accuracyM: null,
    lastCapturedIso: null,
  });

  // Campos de jornada (Motorista / Ajudante / Escritório)
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>("");
  const [selectedRegionId, setSelectedRegionId] = useState<string>("");
  const [customerName, setCustomerName] = useState("");
  const [destinationLabel, setDestinationLabel] = useState("");
  const [serviceDesc, setServiceDesc] = useState("");
  const [gpsConsent, setGpsConsent] = useState(false);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [occurrenceNote, setOccurrenceNote] = useState("");
  const [manualDistance, setManualDistance] = useState("");
  const [expenseCategory,setExpenseCategory]=useState("PEDAGIO"); const [expenseDirection,setExpenseDirection]=useState("IDA"); const [expenseCity,setExpenseCity]=useState(""); const [expenseAmount,setExpenseAmount]=useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [opBanner, setOpBanner] = useState<{ kind: "ok" | "warn" | "err"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [offlineActiveTrip, setOfflineActiveTrip] = useState<PersistedOfflineTrip | null>(null);
  const [gpsPaused,setGpsPaused]=useState(false);
  const [tripExpenses,setTripExpenses]=useState<{tripId:number;items:TripExpenseDto[]}|null>(null);
  const [tripEvents,setTripEvents]=useState<{tripId:number;items:TripEventDto[]}|null>(null);
  const [expenseSaving, setExpenseSaving] = useState(false);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);
  const [deliveryTripId, setDeliveryTripId] = useState<number | null>(null);

  const watchIdRef = useRef<number | null>(null);

  const refreshQueueSnapshot = useCallback(async () => {
    try {
      const snap = await getOfflineQueueSnapshot();
      setQueueSnapshot(snap);
      setOfflineActiveTrip(snap.activeOfflineTrip);
    } catch {
      // Mantem ultimo snapshot valido
    }
  }, []);

  const refreshOperationalData = useCallback(async (token: string) => {
    setLoadingData(true);
    try {
      const [vehList, regList, tripList] = await Promise.all([
        apiRequest<VehicleDto[]>("/vehicles/", { token }),
        apiRequest<OperationRegionDto[]>("/regions/", { token }),
        apiRequest<TripDto[]>("/trips/", { token }),
      ]);
      setVehicles(vehList);
      setRegions(regList);
      setTrips(tripList);
    } catch {
      // Em modo offline mantém estado atual sem travar a interface
    } finally {
      setLoadingData(false);
    }
  }, []);

  const syncOfflineNow = useCallback(async () => {
    const activeToken = getStoredSession()?.token;
    if (!activeToken || !navigator.onLine) {
      await refreshQueueSnapshot();
      return;
    }
    const res = await flushOfflineQueue();
    await refreshQueueSnapshot();
    if (res.synced > 0 && res.remaining === 0) {
      setSyncMessage(`Sincronizado no servidor: ${res.synced} registro(s) confirmados.`);
      await refreshOperationalData(activeToken);
    } else if (res.synced > 0 && res.remaining > 0) {
      setSyncMessage(
        `${res.synced} sincronizado(s); ainda restam ${res.remaining} aguardando envio${
          res.lastError ? ` (${res.lastError})` : ""
        }.`
      );
      await refreshOperationalData(activeToken);
    } else if (res.failed > 0 && res.lastError) {
      setSyncMessage(`Falha na sincronização: ${res.lastError}`);
    } else if (res.lastError) {
      setSyncMessage(`Aguardando envio: ${res.lastError}`);
    }
  }, [refreshOperationalData, refreshQueueSnapshot]);

  useEffect(() => {
    const saved = getStoredSession();
    queueMicrotask(() => {
      setNowMs(Date.now());
      setOnline(navigator.onLine);
      void refreshQueueSnapshot();
      if (saved) {
        setSession(saved);
        if (saved.employee.lgpd_gps_consent_at) {
          setGpsConsent(true);
        }
        void refreshOperationalData(saved.token);
        if (navigator.onLine) {
          void syncOfflineNow();
        }
      }
    });

    apiRequest<HealthDto>("/health/", { token: null })
      .then((h) => {
        setHasGestor(Boolean(h.has_gestor));
        setBootstrapConfigured(Boolean(h.gestor_bootstrap_configured));
      })
      .catch(() => {
        setHasGestor(null);
        setBootstrapConfigured(false);
      });

    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    const onOnline = () => {
      setOnline(true);
      void syncOfflineNow();
    };
    const onOffline = () => setOnline(false);
    const onQueue = () => {
      void refreshQueueSnapshot();
    };
    const onSessionExpired = () => {
      setSession(null);
      setTrips([]);
      setAuthError("Sua sessão expirou ou foi revogada. Entre novamente com seu PIN.");
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("abbalog:queue-updated", onQueue);
    window.addEventListener("abbalog:session-expired", onSessionExpired);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("abbalog:queue-updated", onQueue);
      window.removeEventListener("abbalog:session-expired", onSessionExpired);
    };
  }, [refreshOperationalData, refreshQueueSnapshot, syncOfflineNow]);

  const activeServerTrip =
    trips.find((t) => t.status === "EM_ANDAMENTO") || null;
  const mapTripId = activeServerTrip?.id || trips[0]?.id || null;
  useEffect(()=>{ if(!session||!mapTripId) return; let cancelled=false; apiRequest<TripExpenseDto[]>(`/trips/${mapTripId}/expenses/`,{token:session.token}).then(e=>{if(!cancelled)setTripExpenses({tripId:mapTripId,items:e});}).catch(()=>{}); apiRequest<TripEventDto[]>(`/trips/${mapTripId}/events/`,{token:session.token}).then(v=>{if(!cancelled)setTripEvents({tripId:mapTripId,items:v});}).catch(()=>{}); return ()=>{cancelled=true;}; },[session,mapTripId,trips.length]);

  // Rastreamento GPS somente durante jornada ativa (LGPD)
  useEffect(() => {
    if (
      !session ||
      session.employee.role !== "MOTORISTA" ||
      (!activeServerTrip && !offlineActiveTrip) ||
      !gpsConsent || gpsPaused ||
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    let lastSent = 0;
    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        const capturedIso = new Date(pos.timestamp || now).toISOString();
        setGpsTelemetry({
          status: "active",
          accuracyM: Math.round(pos.coords.accuracy),
          lastCapturedIso: capturedIso,
        });

        if (now - lastSent < 30000) return;
        lastSent = now;
        const syncId = generateSyncId("gps");
        const pointPayload = {
          client_sync_id: syncId,
          recorded_at: capturedIso,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy_m: pos.coords.accuracy,
          speed_kmh:
            pos.coords.speed !== null ? Number((pos.coords.speed * 3.6).toFixed(1)) : null,
          is_mock_suspected: pos.coords.accuracy === 0,
        };
        if (activeServerTrip && navigator.onLine) {
          try {
            await apiRequest(`/trips/${activeServerTrip.id}/gps/`, {
              method: "POST",
              body: pointPayload,
              token: session.token,
            });
          } catch {
            await enqueueOfflineAction({
              id: syncId,
              kind: "GPS_POINT",
              serverTripId: activeServerTrip.id,
              payload: pointPayload,
            });
          }
        } else {
          await enqueueOfflineAction({
            id: syncId,
            kind: "GPS_POINT",
            serverTripId: activeServerTrip?.id ?? offlineActiveTrip?.serverTripId,
            localTripRef: offlineActiveTrip?.localRef,
            payload: pointPayload,
          });
        }
      },
      () => {
        setGpsTelemetry((prev) => ({ ...prev, status: "unavailable" }));
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [session, activeServerTrip, offlineActiveTrip, gpsConsent, gpsPaused]);

  async function handleAuthSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    if (authMode === "register" && pin !== pinConfirmation) { setAuthError("Os PINs não conferem. Confira e tente novamente."); return; }
    setAuthLoading(true);
    try {
      if (authMode === "register") {
        const res = await apiRequest<{
          employee: EmployeeDto;
          message: string;
          token: string;
          expires_at: string;
        }>("/auth/register/", {
          method: "POST",
          body: { name, role, pin },
          token: null,
        });
        const newSession: StoredSession = { token: res.token, expiresAt: res.expires_at, employee: res.employee };
        saveStoredSession(newSession);
        setSession(newSession);
        setNewMatricula(res.employee.matricula);
        setAuthInfo(res.message);
        await refreshOperationalData(res.token);
      } else if (authMode === "bootstrap") {
        const res = await apiRequest<{
          employee: EmployeeDto;
          message: string;
          token: string;
          expires_at: string;
        }>("/auth/bootstrap-gestor/", {
          method: "POST",
          body: {
            name,
            pin,
            bootstrap_code: bootstrapCode,
            device_info: navigator.userAgent.slice(0, 180),
          },
          token: null,
        });
        const newSession: StoredSession = {
          token: res.token,
          expiresAt: res.expires_at,
          employee: res.employee,
        };
        saveStoredSession(newSession);
        setSession(newSession);
        setHasGestor(true);
        setBootstrapCode("");
        await refreshOperationalData(res.token);
      } else {
        const res = await apiRequest<{
          token: string;
          expires_at: string;
          employee: EmployeeDto;
        }>("/auth/login/", {
          method: "POST",
          body: { identifier: matricula || name, pin, device_info: navigator.userAgent.slice(0, 180) },
          token: null,
        });
        const newSession: StoredSession = {
          token: res.token,
          expiresAt: res.expires_at,
          employee: res.employee,
        };
        saveStoredSession(newSession);
        setSession(newSession);
        if (res.employee.lgpd_gps_consent_at) setGpsConsent(true);
        await refreshOperationalData(res.token);
        if (navigator.onLine) {
          await syncOfflineNow();
        }
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.retryAfterSeconds) {
        setAuthError(
          `Muitas tentativas falhas. Bloqueio temporário por ${err.retryAfterSeconds}s.`
        );
      } else {
        setAuthError(err instanceof Error ? err.message : "Erro ao autenticar.");
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout(revokeAll = false) {
    if (session) {
      try {
        await apiRequest(revokeAll ? "/auth/sessions/revoke-all/" : "/auth/logout/", {
          method: "POST",
          body: revokeAll ? {} : undefined,
          token: session.token,
        });
      } catch {
        // Ignora erro offline
      }
    }
    saveStoredSession(null);
    setSession(null);
    setTrips([]); setTripExpenses(null); setTripEvents(null);
    setPin("");
    if (revokeAll) {
      setAuthInfo("Todas as suas sessões ativas foram revogadas em todos os dispositivos.");
    }
  }

  async function getCurrentCoords(): Promise<{
    lat: number;
    lng: number;
    accuracy_m: number;
  } | null> {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsTelemetry((prev) => ({ ...prev, status: "unavailable" }));
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy,
          };
          setGpsTelemetry({
            status: "active",
            accuracyM: Math.round(pos.coords.accuracy),
            lastCapturedIso: new Date(pos.timestamp || Date.now()).toISOString(),
          });
          resolve(coords);
        },
        () => {
          setGpsTelemetry((prev) => ({ ...prev, status: "unavailable" }));
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
      );
    });
  }

  async function handleSelfiePick(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setSelfieDataUrl(dataUrl);
      setOpBanner({ kind: "ok", text: "Selfie redimensionada e pronta para envio." });
    } catch {
      setOpBanner({ kind: "err", text: "Não foi possível processar a imagem. Tente outra foto." });
    }
  }

  async function handleStartJourney() {
    if (!session) return;
    setOpBanner(null);

    const isDriver = session.employee.role === "MOTORISTA";
    if (isDriver && !selectedVehicleId) {
      setOpBanner({
        kind: "err",
        text: "Selecione o caminhão por placa antes de iniciar a jornada.",
      });
      return;
    }
    if (isDriver && !gpsConsent) {
      setOpBanner({
        kind: "err",
        text: "Confirme a ciência LGPD do GPS (ativo somente durante a jornada).",
      });
      return;
    }

    setActionLoading(true);
    const coords = isDriver ? await getCurrentCoords() : null;
    const startedAt = new Date().toISOString();
    const startSyncId = generateSyncId("start");

    const body: Record<string, unknown> = {
      client_sync_id: startSyncId,
      vehicle: selectedVehicleId ? Number(selectedVehicleId) : null,
      region: selectedRegionId ? Number(selectedRegionId) : null,
      customer_name: customerName.trim(),
      destination_label: destinationLabel.trim(),
      service_description: serviceDesc.trim(),
      gps_consent_confirmed: gpsConsent,
      started_at: startedAt,
      start_lat: coords?.lat ?? null,
      start_lng: coords?.lng ?? null,
      accuracy_m: coords?.accuracy_m ?? null,
      selfie_data_url: selfieDataUrl,
    };

    try {
      if (!navigator.onLine) throw new ApiError("Sem sinal", 0, { isNetworkError: true });
      await apiRequest<TripDto>("/trips/", {
        method: "POST",
        body,
        token: session.token,
      });
      setSelfieDataUrl(null);
      setOpBanner({
        kind: coords ? "ok" : "warn",
        text: coords
          ? "Sincronizado no servidor: jornada iniciada com GPS."
          : "Sincronizado no servidor: jornada iniciada sem GPS (gestor avisado sem bloquear você).",
      });
      await refreshOperationalData(session.token);
    } catch (err) {
      // Erros de validacao/negocio (400/403/409) nao devem ir para fila offline — exibe erro real!
      if (err instanceof ApiError && !err.isNetworkError && err.status >= 400 && err.status < 500) {
        setOpBanner({ kind: "err", text: err.message });
        return;
      }
      const localRef = `local-trip-${Date.now()}`;
      await enqueueOfflineAction({
        id: startSyncId,
        kind: "START_TRIP",
        localTripRef: localRef,
        payload: body,
      });
      const chosenVehicle = vehicles.find((v) => String(v.id) === selectedVehicleId);
      const persisted: PersistedOfflineTrip = {
        localRef,
        startedAt,
        vehicleLabel: chosenVehicle ? chosenVehicle.plate : session.employee.role,
        customerName: customerName.trim(),
        destinationLabel: destinationLabel.trim(),
      };
      await saveActiveOfflineTrip(persisted);
      setOfflineActiveTrip(persisted);
      setSelfieDataUrl(null);
      setOpBanner({
        kind: "warn",
        text: "Salvo neste aparelho. Será enviado automaticamente quando o sinal voltar.",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleStopJourney() {
    if (!session) return;
    setActionLoading(true);
    setOpBanner(null);

    const isDriver = session.employee.role === "MOTORISTA";
    const coords = isDriver ? await getCurrentCoords() : null;
    const stopSyncId = generateSyncId("stop");
    const stopBody: Record<string, unknown> = {
      client_sync_id: stopSyncId,
      ended_at: new Date().toISOString(),
      end_lat: coords?.lat ?? null,
      end_lng: coords?.lng ?? null,
      accuracy_m: coords?.accuracy_m ?? null,
      selfie_data_url: selfieDataUrl,
      occurrences: occurrenceNote.trim(),
      manual_distance_km: manualDistance.trim() || undefined,
    };

    try {
      const targetServerId = activeServerTrip?.id ?? offlineActiveTrip?.serverTripId;
      if (targetServerId && navigator.onLine) {
        const stopped = await apiRequest<TripDto>(`/trips/${targetServerId}/stop/`, {
          method: "POST",
          body: stopBody,
          token: session.token,
        });
        await saveActiveOfflineTrip(null);
        setOfflineActiveTrip(null);
        setSelfieDataUrl(null);
        setOccurrenceNote("");
        setManualDistance("");
        setOpBanner({
          kind: "ok",
          text: `Sincronizado no servidor: jornada encerrada! Distância: ${stopped.distance_km} km${
            stopped.calculated_cost ? ` · Custo: R$ ${stopped.calculated_cost}` : ""
          }.`,
        });
        await refreshOperationalData(session.token);
        setTab("viagem");
      } else {
        throw new ApiError("Sem sinal", 0, { isNetworkError: true });
      }
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError && err.status >= 400 && err.status < 500) {
        setOpBanner({ kind: "err", text: err.message });
        return;
      }
      await enqueueOfflineAction({
        id: stopSyncId,
        kind: "STOP_TRIP",
        serverTripId: activeServerTrip?.id ?? offlineActiveTrip?.serverTripId,
        localTripRef: offlineActiveTrip?.localRef,
        payload: stopBody,
      });
      await saveActiveOfflineTrip(null);
      setOfflineActiveTrip(null);
      setSelfieDataUrl(null);
      setOccurrenceNote("");
      setManualDistance("");
      setOpBanner({
        kind: "warn",
        text: "Salvo localmente no aparelho: encerramento aguardando envio ao servidor (com idempotência garantida).",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleAddExpense() {
    if (!session || (!activeServerTrip && !offlineActiveTrip) || expenseSaving) return;
    const normalizedAmount = expenseAmount.trim().replace(",", ".");
    const parsedAmount = Number(normalizedAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setOpBanner({ kind: "err", text: "Informe um valor válido em reais (ex.: 24,50)." });
      return;
    }

    setExpenseSaving(true);
    const syncId = generateSyncId("expense");
    const coords = !gpsPaused && gpsConsent ? await getCurrentCoords() : null;
    const payload = {
      category: expenseCategory,
      direction: expenseDirection,
      city: expenseCity.trim(),
      amount: parsedAmount.toFixed(2),
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      client_sync_id: syncId,
    };

    try {
      const targetServerId = activeServerTrip?.id ?? offlineActiveTrip?.serverTripId;
      if (targetServerId && navigator.onLine) {
        const saved = await apiRequest<TripExpenseDto>(`/trips/${targetServerId}/expenses/`, {
          method: "POST",
          token: session.token,
          body: payload,
        });
        setTripExpenses((prev) => ({
          tripId: targetServerId,
          items: [...(prev?.tripId === targetServerId ? prev.items : []), saved],
        }));
        setExpenseAmount("");
        setExpenseSheetOpen(false);
        setOpBanner({
          kind: "ok",
          text: coords
            ? "Despesa registrada com marcador no mapa."
            : "Despesa registrada na viagem.",
        });
        return;
      }
      throw new ApiError("Sem sinal", 0, { isNetworkError: true });
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError && err.status >= 400 && err.status < 500) {
        setOpBanner({ kind: "err", text: err.message });
        return;
      }
      await enqueueOfflineAction({
        id: syncId,
        kind: "EXPENSE",
        serverTripId: activeServerTrip?.id ?? offlineActiveTrip?.serverTripId,
        localTripRef: offlineActiveTrip?.localRef,
        payload,
      });
      setExpenseAmount("");
      setExpenseSheetOpen(false);
      setOpBanner({
        kind: "warn",
        text: "Sem sinal agora: despesa salva neste aparelho e será enviada quando voltar a internet.",
      });
    } finally {
      setExpenseSaving(false);
    }
  }
  async function handleManualGpsPing() {
    if (!session || (!activeServerTrip && !offlineActiveTrip)) return;
    if(gpsPaused||!gpsConsent){setOpBanner({kind:"warn",text:"GPS pausado/sem consentimento: nenhum ponto foi capturado."});return;}
    const coords = await getCurrentCoords();
    if (!coords) {
      setOpBanner({
        kind: "warn",
        text: "GPS indisponível no aparelho agora — você não foi bloqueado.",
      });
      return;
    }
    const syncId = generateSyncId("gps");
    const payload = {
      client_sync_id: syncId,
      recorded_at: new Date().toISOString(),
      lat: coords.lat,
      lng: coords.lng,
      accuracy_m: coords.accuracy_m,
    };
    try {
      const targetServerId = activeServerTrip?.id ?? offlineActiveTrip?.serverTripId;
      if (targetServerId && navigator.onLine) {
        const res = await apiRequest<{ distance_km: string; calculated_cost: string | null }>(
          `/trips/${targetServerId}/gps/`,
          { method: "POST", body: payload, token: session.token }
        );
        setOpBanner({
          kind: "ok",
          text: `Sincronizado no servidor: ponto GPS gravado (±${Math.round(coords.accuracy_m)}m · ${res.distance_km} km).`,
        });
        await refreshOperationalData(session.token);
      } else {
        throw new ApiError("Sem sinal", 0, { isNetworkError: true });
      }
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError && err.status >= 400 && err.status < 500) {
        setOpBanner({ kind: "err", text: err.message });
        return;
      }
      await enqueueOfflineAction({
        id: syncId,
        kind: "GPS_POINT",
        serverTripId: activeServerTrip?.id ?? offlineActiveTrip?.serverTripId,
        localTripRef: offlineActiveTrip?.localRef,
        payload,
      });
      setOpBanner({
        kind: "warn",
        text: "Salvo localmente no aparelho: ponto GPS aguardando envio ao servidor.",
      });
    }
  }

  // -------------------- TELA DE LOGIN / CADASTRO PIN (A2) --------------------
  if (!session) {
    return (
      <div className="rota-shell"
        style={{
          minHeight: "100dvh",
          color: "var(--abba-white)",
          padding: "calc(env(safe-area-inset-top, 12px) + 16px) 16px calc(env(safe-area-inset-bottom, 12px) + 24px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ width: "100%", maxWidth: "420px", display: "grid", gap: "18px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <BrandLogo variant="a2-icon" priority />
              <div>
                <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
                  Abba Log · Operação
                </h1>
                <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.7)" }}>
                  Jornada, veículo e custos da equipe em um só lugar
                </span>
              </div>
            </div>
            <Link
              href="/"
              style={{
                fontSize: "12px",
                color: "var(--abba-yellow)",
                fontWeight: 700,
              }}
            >
              Site →
            </Link>
          </div>

          <section className="rota-hero" aria-label="Frota Abba Log em rota"><Image src="/frota/scania-sider.webp" alt="" fill priority sizes="(max-width: 520px) 100vw, 420px" /><div className="rota-hero__content"><span className="rota-kicker">Abba Log · Equipe</span><h2 className="rota-title">Sua jornada começa aqui.</h2><p className="rota-lead">Veículo, tempo, GPS e despesas acompanhados com clareza, mesmo sem sinal.</p><span className="rota-chip">{online ? "● Conectado agora" : "● Sem sinal — fila offline ativa"}</span></div></section>
          <div role="status" aria-live="polite" style={{display:"flex",justifyContent:"space-between",gap:"8px",fontSize:"12px",color:"rgba(255,255,255,0.82)"}}><span>{online ? "● Online" : "● Offline — registros ficam na fila do aparelho"}</span><span>{queueSnapshot.pendingCount + queueSnapshot.savedLocallyCount + queueSnapshot.failedCount} pendência(s)</span></div>
          <div className="a2-card rota-glass" style={{ padding: "20px", display: "grid", gap: "16px" }}>
            <div className="state-switch-bar" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className={`state-pill state-pill--dark ${authMode === "login" ? "state-pill--active" : ""}`}
                aria-pressed={authMode === "login"}
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
              >
                Entrar com PIN
              </button>
              <button
                type="button"
                className={`state-pill state-pill--dark ${authMode === "register" ? "state-pill--active" : ""}`}
                aria-pressed={authMode === "register"}
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                }}
              >
                Primeiro acesso (Criar PIN)
              </button>
              {hasGestor === false ? (
                <button
                  type="button"
                  className={`state-pill state-pill--dark ${authMode === "bootstrap" ? "state-pill--active" : ""}`}
                  onClick={() => {
                    setAuthMode("bootstrap");
                    setAuthError(null);
                  }}
                >
                  Ativar Gestor inicial
                </button>
              ) : null}
            </div>

            <form onSubmit={handleAuthSubmit} style={{ display: "grid", gap: "14px" }}>
              <div className="abba-field">
                <label htmlFor="app-name" className="a2-metric-label">
                  {authMode === "login" ? "Sua matrícula ou nome" : "Seu nome completo"}
                </label>
                <input
                  id="app-name"
                  className="abba-input"
                  required
                  value={authMode === "login" ? matricula : name}
                  onChange={(e) => authMode === "login" ? setMatricula(e.target.value) : setName(e.target.value)}
                  placeholder={authMode === "login" ? "Ex.: 1001 ou João Silva" : "Ex.: João Silva"}
                  inputMode="text"
                  autoComplete={authMode === "login" ? "username" : "name"}
                />
              </div>

              {authMode === "register" ? (
                <div className="abba-field">
                  <label htmlFor="app-role" className="a2-metric-label">
                    Sua função na Abba Log
                  </label>
                  <select
                    id="app-role"
                    className="abba-input"
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as Exclude<EmployeeRole, "GESTOR">)
                    }
                  >
                    <option value="MOTORISTA">Motorista</option>
                    <option value="AJUDANTE">Ajudante</option>
                    <option value="ESCRITORIO">Escritório</option>
                  </select>
                </div>
              ) : null}

              {authMode === "bootstrap" ? (
                <div className="abba-field">
                  <label htmlFor="app-bootstrap-code" className="a2-metric-label">
                    Código secreto de ativação (GESTOR_BOOTSTRAP_CODE)
                  </label>
                  <input
                    id="app-bootstrap-code"
                    type="password"
                    required
                    className="abba-input"
                    value={bootstrapCode}
                    onChange={(e) => setBootstrapCode(e.target.value)}
                    placeholder="Código de uso único configurado no servidor"
                  />
                  {!bootstrapConfigured ? (
                    <span style={{ fontSize: "11px", color: "var(--abba-yellow)" }}>
                      Configure GESTOR_BOOTSTRAP_CODE na Vercel ou use o comando CLI{" "}
                      <code>manage.py bootstrap_gestor</code>.
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="abba-field">
                <label htmlFor="app-pin" className="a2-metric-label">
                  PIN numérico (4 a 8 dígitos)
                </label>
                <input
                  id="app-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  autoComplete={authMode === "login" ? "current-password" : "new-password"}
                  aria-describedby="pin-help"
                  pattern="[0-9]{4,8}"
                  maxLength={8}
                  required
                  className="abba-input"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                <span id="pin-help" style={{ fontSize: "12px", color: "var(--abba-on-dark-78)" }}>
                  Use 4 a 8 números. Nunca compartilhe seu PIN.
                </span>
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-pressed={showPin}
                  style={{
                    background: "var(--abba-navy-surface)",
                    border: "1px solid var(--abba-cyan-bright)",
                    color: "var(--abba-on-dark)",
                    borderRadius: "8px",
                    padding: "8px 12px",
                    minHeight: "40px",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {showPin ? "Ocultar PIN" : "Ver PIN"}
                </button>
              </div>
              {authMode === "register" ? (<div className="abba-field"><label htmlFor="app-pin-confirmation" className="a2-metric-label">Confirme seu PIN</label><input id="app-pin-confirmation" type={showPin ? "text" : "password"} inputMode="numeric" pattern="[0-9]{4,8}" maxLength={8} required className="abba-input" value={pinConfirmation} onChange={(e) => setPinConfirmation(e.target.value.replace(/\D/g, ""))} autoComplete="new-password" /></div>) : null}
              {authError ? (
                <div className="abba-alert-error" role="alert">
                  <span>!</span>
                  <span>{authError}</span>
                </div>
              ) : null}

              {authInfo ? (
                <div
                  className="abba-state abba-state--dark"
                  style={{ borderColor: "var(--abba-yellow)" }}
                  role="status"
                >
                  <span className="abba-state__eyebrow">Status do acesso</span>
                  <p className="abba-state__desc">{authInfo}</p>
                </div>
              ) : null}

              <Button type="submit" variant="a2-primary" fullWidth loading={authLoading} arrow>
                {authMode === "register"
                  ? "Criar acesso e entrar"
                  : authMode === "bootstrap"
                    ? "Provisionar Gestor inicial"
                    : "Entrar no aplicativo"}
              </Button>
            </form>

            <p style={{ margin: 0, fontSize: "12px", color: "var(--abba-on-dark-78)", lineHeight: 1.5 }}>
              Seu PIN é pessoal e o acesso bloqueia após várias tentativas erradas. Cadastro por aqui libera apenas Motorista ou Ajudante — nunca Gestor. Seus dados são usados só para acesso e operação, conforme a <Link href="/privacidade" style={{ color: "var(--abba-yellow)", fontWeight: 700 }}>Política de Privacidade</Link>.
            </p>
            <details><summary style={{cursor:"pointer",color:"var(--abba-yellow)",fontWeight:700}}>Esqueci meu PIN ou preciso de ajuda</summary><p style={{fontSize:"12px",lineHeight:1.5,color:"rgba(255,255,255,0.82)"}}>Por segurança, a recuperação é assistida pela gestão e não confirma se uma conta existe. Não envie seu PIN. <a href={`https://wa.me/${SITE_CONFIG.getWhatsappPrimaryDigits()}?text=${encodeURIComponent("Olá, preciso de ajuda com acesso ao app da equipe Abba Log.")}`} target="_blank" rel="noopener noreferrer" style={{color:"var(--abba-yellow)",fontWeight:700}}>Pedir ajuda no WhatsApp</a>.</p></details>
          </div>

          <PwaInstallCard />
        </div>
      </div>
    );
  }

  // -------------------- APP A2 AUTENTICADO --------------------
  const emp = session.employee;
  const isDriver = emp.role === "MOTORISTA";
  const isGestor = emp.role === "GESTOR";
  const isRunning = Boolean(activeServerTrip || offlineActiveTrip);
  const currentStartIso = activeServerTrip?.started_at || offlineActiveTrip?.startedAt;
  const latestTrip = activeServerTrip || trips[0] || null;
  const needPhoto = isDriver || emp.helper_photo_required;
  const unsyncedCount =
    queueSnapshot.savedLocallyCount +
    queueSnapshot.pendingCount +
    queueSnapshot.syncingCount +
    queueSnapshot.failedCount;

  return (
    <div className="rota-shell"
      style={{
        minHeight: "100dvh",
        color: "var(--abba-white)",
        display: "flex",
        flexDirection: "column",
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
    >
      {newMatricula ? <div role="status" style={{background:"var(--abba-yellow)",color:"var(--abba-black)",padding:"18px",textAlign:"center"}}><div style={{fontWeight:800}}>Guarde sua matrícula</div><div style={{fontSize:"52px",fontWeight:900,letterSpacing:"2px"}}>{newMatricula}</div><p style={{margin:0}}>Use matrícula + PIN para entrar.</p><button type="button" onClick={() => setNewMatricula(null)} style={{marginTop:"10px",fontWeight:800}}>Entendi, continuar</button></div> : null}
      {/* Topo fixo A2 com ícone oficial ajustado */}
      <header
        style={{
          backgroundColor: "var(--abba-navy-deep)",
          borderBottom: "1px solid var(--abba-navy-border)",
          padding: "12px 16px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          position: "sticky",
          top: 0,
          zIndex: 30,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
          <BrandLogo variant="a2-icon" priority />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: "14px", fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {emp.name} · Matrícula {emp.matricula ?? "—"}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)", display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
              <span>{roleLabel(emp.role)}</span>
              <span>·</span>
              <span style={{ color: online ? "var(--abba-success-on-dark)" : "var(--abba-yellow)" }}>
                {online ? "Online" : "Offline"}
              </span>
              {unsyncedCount > 0 ? (
                <span style={{ color: "var(--abba-yellow)", fontWeight: 700 }}>
                  ({unsyncedCount} pendente{unsyncedCount > 1 ? "s" : ""})
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          {isGestor ? (
            <Link
              href="/app/gestor"
              className="abba-badge abba-badge--yellow"
              style={{ padding: "6px 10px" }}
            >
              Gestor →
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => void handleLogout(false)}
            style={{
              background: "var(--abba-navy-surface)",
              border: "1px solid var(--abba-navy-border)",
              color: "var(--abba-on-dark)",
              borderRadius: "8px",
              padding: "8px 12px",
              minHeight: "38px",
              fontSize: "12px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Sair
          </button>
        </div>
      </header>

      {/* Corpo rolável mobile-first */}
      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: "520px",
          margin: "0 auto",
          padding: "18px 16px 108px",
          display: "grid",
          gap: "16px",
          alignContent: "start",
        }}
      >
        {/* Painel explícito de estados de sincronização offline (IndexedDB) */}
        {unsyncedCount > 0 || queueSnapshot.syncedRecentCount > 0 ? (
          <div
            className="a2-card"
            style={{
              borderColor:
                queueSnapshot.failedCount > 0
                  ? "var(--abba-danger-on-dark)"
                  : unsyncedCount > 0
                    ? "var(--abba-yellow)"
                    : "var(--abba-success-on-dark)",
              display: "grid",
              gap: "8px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span className="a2-metric-label" style={{ color: "var(--abba-on-dark)" }}>
                Sincronização dos registros
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                {queueSnapshot.failedCount > 0 ? (
                  <Button
                    variant="a2-ghost"
                    onClick={async () => {
                      await retryFailedOfflineActions();
                      await syncOfflineNow();
                    }}
                    style={{ padding: "5px 10px", fontSize: "11px" }}
                  >
                    Reenviar falhas
                  </Button>
                ) : null}
                {unsyncedCount > 0 ? (
                  <Button
                    variant="a2-ghost"
                    onClick={() => void syncOfflineNow()}
                    style={{ padding: "5px 10px", fontSize: "11px" }}
                  >
                    Sincronizar agora
                  </Button>
                ) : null}
                {queueSnapshot.syncedRecentCount > 0 && unsyncedCount === 0 ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await clearSyncedOfflineActions();
                      await refreshQueueSnapshot();
                    }}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "rgba(255,255,255,0.65)",
                      fontSize: "11px",
                      cursor: "pointer",
                      textDecoration: "underline",
                    }}
                  >
                    Limpar
                  </button>
                ) : null}
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", fontSize: "11px" }}>
              {queueSnapshot.savedLocallyCount > 0 ? (
                <span className="abba-badge abba-badge--pending-dark">
                  Salvo localmente: {queueSnapshot.savedLocallyCount}
                </span>
              ) : null}
              {queueSnapshot.pendingCount > 0 ? (
                <span className="abba-badge abba-badge--yellow">
                  Aguardando envio: {queueSnapshot.pendingCount}
                </span>
              ) : null}
              {queueSnapshot.syncingCount > 0 ? (
                <span className="abba-badge abba-badge--yellow">
                  Sincronizando: {queueSnapshot.syncingCount}
                </span>
              ) : null}
              {queueSnapshot.syncedRecentCount > 0 ? (
                <span style={{ color: "var(--abba-success-on-dark)", fontWeight: 700 }}>
                  ✓ Sincronizado no servidor: {queueSnapshot.syncedRecentCount}
                </span>
              ) : null}
              {queueSnapshot.failedCount > 0 ? (
                <span style={{ color: "var(--abba-danger-on-dark)", fontWeight: 700 }}>
                  ! Falhou: {queueSnapshot.failedCount}
                </span>
              ) : null}
            </div>
          </div>
        ) : null}

        {syncMessage ? (
          <div className="a2-card" style={{ fontSize: "12px", color: "var(--abba-success-on-dark)" }} role="status">
            {syncMessage}
          </div>
        ) : null}

        {opBanner ? (
          <div
            className={`abba-state abba-state--dark ${
              opBanner.kind === "err"
                ? "abba-state--error"
                : opBanner.kind === "warn"
                  ? "abba-state--warning"
                  : ""
            }`}
            role={opBanner.kind === "err" ? "alert" : "status"}
          >
            <p className="abba-state__desc" style={{ color: "var(--abba-on-dark)", fontWeight: 600 }}>
              {opBanner.text}
            </p>
          </div>
        ) : null}

        {/* ABA 1: INÍCIO — "Pronto para sair" */}
        {tab === "inicio" ? (
          <>
            <div>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "var(--abba-yellow)",
                }}
              >
                {isRunning ? "Jornada em andamento" : "Pronto para sair"}
              </span>
              <h1 style={{ margin: "4px 0 0", fontSize: "24px", fontWeight: 800 }}>
                {isRunning
                  ? activeServerTrip?.vehicle_plate
                    ? `Veículo ${activeServerTrip.vehicle_plate} ativo`
                    : "Expediente em andamento"
                  : "Tudo certo para iniciar"}
              </h1>
            </div>

            {/* Tempo de jornada (sem repetir o relógio do aparelho) */}
            <div className="a2-card rota-glass rota-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
              <div>
                <div className="a2-metric-label">Tempo de jornada</div>
                <div
                  className="a2-metric-value rota-big"
                  style={{ color: isRunning ? "var(--abba-yellow)" : "var(--abba-on-dark)" }}
                >
                  {currentStartIso ? formatElapsed(currentStartIso, nowMs) : "00:00"}
                </div>
              </div>
              <span className={isRunning ? "abba-badge abba-badge--yellow" : "abba-badge abba-badge--pending-dark"}>
                {isRunning ? "Em operação" : "Aguardando início"}
              </span>
            </div>

            {!isRunning ? (
              <div className="a2-card" style={{ display: "grid", gap: "12px" }}>
                {isDriver ? (
                  <>
                    <div className="abba-field">
                      <label htmlFor="a2-vehicle" className="a2-metric-label">
                        Veículo do dia (placa cadastrada pelo gestor) *
                      </label>
                      {vehicles.length === 0 ? (
                        <div style={{ fontSize: "12px", color: "var(--abba-yellow)" }}>
                          Nenhuma placa cadastrada ainda. O gestor deve cadastrar a
                          frota em{" "}
                          <Link href="/app/gestor" style={{ textDecoration: "underline" }}>
                            Painel do Gestor
                          </Link>
                          .
                        </div>
                      ) : (
                        <select
                          id="a2-vehicle"
                          className="abba-input"
                          value={selectedVehicleId}
                          onChange={(e) => setSelectedVehicleId(e.target.value)}
                        >
                          <option value="">Escolha o caminhão por placa...</option>
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.plate} — {v.model} ({v.axles} eixos)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {regions.length > 0 ? (
                      <div className="abba-field">
                        <label htmlFor="a2-region" className="a2-metric-label">
                          Região / Cerca operacional
                        </label>
                        <select
                          id="a2-region"
                          className="abba-input"
                          value={selectedRegionId}
                          onChange={(e) => setSelectedRegionId(e.target.value)}
                        >
                          <option value="">Padrão (fator 1.00)</option>
                          {regions.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} (fator {r.region_factor})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </>
                ) : null}

                {emp.role !== "ESCRITORIO" ? (
                  <>
                    <div className="abba-field">
                      <label htmlFor="a2-customer" className="a2-metric-label">
                        Cliente da viagem / serviço
                      </label>
                      <input
                        id="a2-customer"
                        className="abba-input"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Nome do cliente"
                      />
                    </div>
                    <div className="abba-field">
                      <label htmlFor="a2-dest" className="a2-metric-label">
                        {isDriver ? "Destino / Rota" : "Serviço do dia"}
                      </label>
                      <input
                        id="a2-dest"
                        className="abba-input"
                        value={isDriver ? destinationLabel : serviceDesc}
                        onChange={(e) =>
                          isDriver
                            ? setDestinationLabel(e.target.value)
                            : setServiceDesc(e.target.value)
                        }
                        placeholder={
                          isDriver
                            ? "Ex.: Campinas → Jundiaí"
                            : "Ex.: Carga/descarga e mudança"
                        }
                      />
                    </div>
                  </>
                ) : null}

                {needPhoto ? (
                  <div className="abba-field">
                    <label htmlFor="a2-selfie" className="a2-metric-label">
                      Selfie de início (câmera frontal)
                    </label>
                    <input
                      id="a2-selfie"
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleSelfiePick}
                      style={{ fontSize: "12px", color: "var(--abba-on-dark)" }}
                    />
                    {selfieDataUrl ? (
                      <span style={{ fontSize: "11px", color: "var(--abba-success-on-dark)" }}>
                        ✓ Foto capturada e otimizada
                      </span>
                    ) : null}
                  </div>
                ) : null}

                {isDriver ? (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      fontSize: "12px",
                      color: "rgba(255,255,255,0.84)",
                      lineHeight: 1.45,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={gpsConsent}
                      onChange={(e) => setGpsConsent(e.target.checked)}
                      style={{ marginTop: "3px" }}
                    />
                    <span>
                      <strong>Ciência LGPD:</strong> autorizo o registro de GPS{" "}
                      <strong>somente durante a jornada ativa</strong>. (Obs.: no
                      navegador/PWA, o GPS funciona com a tela ativa e pode pausar
                      com a tela bloqueada.)
                    </span>
                  </label>
                ) : null}
              </div>
            ) : (
              <div className="a2-card" style={{ display: "grid", gap: "12px" }}>
                <div style={{ fontSize: "13px", display: "grid", gap: "4px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: activeServerTrip ? "var(--abba-success-on-dark)" : "var(--abba-yellow)" }}>
                      {activeServerTrip
                        ? `✓ Viagem #${activeServerTrip.id} sincronizada no servidor`
                        : "● Salva localmente (aguardando envio ao servidor)"}
                    </span>
                  </div>
                  <div>
                    <strong>Cliente:</strong>{" "}
                    {activeServerTrip?.customer_name ||
                      offlineActiveTrip?.customerName ||
                      "Não informado"}
                  </div>
                  <div>
                    <strong>Destino:</strong>{" "}
                    {activeServerTrip?.destination_label ||
                      offlineActiveTrip?.destinationLabel ||
                      "Em rota"}
                  </div>
                  {activeServerTrip ? (
                    <div>
                      <strong>Distância GPS filtrada:</strong> {activeServerTrip.gps_distance_km} km
                    </div>
                  ) : null}
                </div>

                {isDriver ? (
                  <div style={{ display: "grid", gap: "10px" }}>
                    {/* Telemetria explicita de GPS: disponibilidade, precisao e horario */}
                    <div
                      style={{
                        backgroundColor: "rgba(255,255,255,0.05)",
                        border: "1px solid var(--abba-navy-border)",
                        borderRadius: "10px",
                        padding: "10px 12px",
                        fontSize: "12px",
                        display: "grid",
                        gap: "4px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <span className="a2-metric-label">Status do GPS</span>
                        <strong
                          style={{
                            color:
                              gpsTelemetry.status === "active"
                                ? "var(--abba-success-on-dark)"
                                : gpsTelemetry.status === "unavailable"
                                  ? "var(--abba-yellow)"
                                  : "var(--abba-on-dark-75)",
                          }}
                        >
                          {gpsTelemetry.status === "active"
                            ? "GPS ativo"
                            : gpsTelemetry.status === "unavailable"
                              ? "Indisponível (não bloqueia)"
                              : "Aguardando captura"}
                        </strong>
                      </div>
                      <div style={{ color: "var(--abba-on-dark-78)", display: "flex", justifyContent: "space-between", gap: "8px" }}>
                        <span>
                          Precisão:{" "}
                          {gpsTelemetry.accuracyM !== null ? `±${gpsTelemetry.accuracyM} m` : "—"}
                        </span>
                        <span>Última captura: {formatIsoTime(gpsTelemetry.lastCapturedIso)}</span>
                      </div>
                    </div>

                    <Button
                      variant="a2-primary"
                      fullWidth
                      onClick={() => {
                        setExpenseCategory("PEDAGIO");
                        setExpenseSheetOpen(true);
                      }}
                    >
                      + Lançar pedágio ou despesa
                    </Button>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                      <Button variant="a2-ghost" fullWidth onClick={() => setTab("entregas")}>
                        Canhoto digital
                      </Button>
                      <Button variant="a2-ghost" fullWidth onClick={() => setGpsPaused((v) => !v)}>
                        {gpsPaused ? "Retomar GPS" : "Pausar GPS"}
                      </Button>
                    </div>
                    <Button variant="a2-ghost" fullWidth onClick={handleManualGpsPing}>
                      Atualizar ponto GPS agora
                    </Button>
                    <div className="abba-field">
                      <label htmlFor="a2-occ" className="a2-metric-label">
                        Ocorrência / observação (opcional)
                      </label>
                      <input
                        id="a2-occ"
                        className="abba-input"
                        value={occurrenceNote}
                        onChange={(e) => setOccurrenceNote(e.target.value)}
                        placeholder="Ex.: Espera em doca, pedágio, avaria..."
                      />
                    </div>
                    <div className="abba-field">
                      <label htmlFor="a2-km" className="a2-metric-label">
                        Hodômetro / distância real em km (opcional)
                      </label>
                      <input
                        id="a2-km"
                        type="number"
                        step="0.1"
                        min="0"
                        className="abba-input"
                        value={manualDistance}
                        onChange={(e) => setManualDistance(e.target.value)}
                        placeholder="Se informado, prevalece sobre o GPS filtrado (auditado)"
                      />
                    </div>
                  </div>
                ) : null}

                {needPhoto ? (
                  <div className="abba-field">
                    <label htmlFor="a2-selfie-end" className="a2-metric-label">
                      Selfie de encerramento
                    </label>
                    <input
                      id="a2-selfie-end"
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleSelfiePick}
                      style={{ fontSize: "12px", color: "var(--abba-on-dark)" }}
                    />
                  </div>
                ) : null}
              </div>
            )}

            {/* UM BOTÃO PRINCIPAL POR VEZ */}
            {!isRunning ? (
              <Button
                variant="a2-primary"
                fullWidth
                arrow
                loading={actionLoading}
                onClick={handleStartJourney}
              >
                {isDriver ? "Iniciar jornada" : "Registrar entrada"}
              </Button>
            ) : (
              <Button
                variant="a2-stop"
                fullWidth
                loading={actionLoading}
                onClick={handleStopJourney}
              >
                {isDriver ? "Encerrar jornada" : "Registrar saída"}
              </Button>
            )}
          </>
        ) : null}

        {/* ABA 2: JORNADA — Histórico + Fila Offline + Instalar Android/iPhone */}
        {tab === "jornada" ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>Histórico de viagens</h2><div className="rota-quick"><button type="button" onClick={() => setTab("inicio")}>Ir ao Início para registrar gasto</button><button type="button" onClick={() => setTab("viagem")}>Ver rota e custo</button></div>
            <PwaInstallCard />
            {trips[0] ? <TripTrailMap points={trips[0].gps_points} tripId={trips[0].id} expenses={tripExpenses?.tripId===trips[0].id?tripExpenses.items:[]} events={tripEvents?.tripId===trips[0].id?tripEvents.items:[]} /> : null}

            {loadingData ? (
              <StateCard
                kind="loading"
                theme="dark"
                eyebrow="Sincronizando"
                title="Carregando histórico..."
                description="Consultando jornadas registradas no servidor."
              />
            ) : trips.length === 0 ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem registros"
                title="Nenhuma jornada registrada ainda"
                description="Próximo passo: inicie sua jornada na aba Início. Tempo, distância e sincronização aparecem aqui."
                action={<button type="button" className="abba-btn abba-btn--a2-primary" onClick={() => setTab("inicio")}>Ir ao Início e começar</button>}
              />
            ) : (
              trips.slice(0, 12).map((t) => (
                <div key={t.id} className="a2-card rota-glass rota-card" style={{ display: "grid", gap: "8px", fontSize: "13px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>
                      #{t.id} · {t.vehicle_plate || roleLabel(t.role_snapshot)}
                    </strong>
                    <span className="abba-badge abba-badge--pending-dark">
                      {tripStatusLabel(t.status)}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--abba-on-dark-75)" }}>
                    {t.customer_name || "Cliente não informado"} ·{" "}
                    {t.destination_label || t.service_description || "Operação"}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--abba-yellow)" }}>
                    {t.distance_km} km · {t.photos_count} foto(s) · {t.alerts_count} alerta(s)
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* ABA 3: VIAGEM — Resumo operacional */}
        {tab === "viagem" ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>Resumo da viagem</h2>
            <div className="rota-quick">
              <button
                type="button"
                onClick={() => {
                  if (isRunning) {
                    setExpenseCategory("PEDAGIO");
                    setExpenseSheetOpen(true);
                  } else {
                    setTab("inicio");
                  }
                }}
              >
                {isRunning ? "+ Lançar pedágio ou despesa" : "Ir ao Início"}
              </button>
              <button type="button" onClick={() => setTab("entregas")}>
                Canhoto digital
              </button>
            </div>

            {!latestTrip ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem viagem"
                title="Nenhuma viagem concluída ou ativa"
                description="Próximo passo: inicie uma jornada no Início. Distância, rota e despesas lançadas aparecem aqui."
                action={<button type="button" className="abba-btn abba-btn--a2-primary" onClick={() => setTab("inicio")}>Ir ao Início e começar</button>}
              />
            ) : (
              (() => {
                const currentTripExpenses =
                  tripExpenses?.tripId === latestTrip.id ? tripExpenses.items : [];
                const currentTripEvents =
                  tripEvents?.tripId === latestTrip.id ? tripEvents.items : [];
                const driverExpensesTotal = currentTripExpenses.reduce(
                  (acc, item) => acc + (Number(item.amount) || 0),
                  0
                );
                return (
                  <div className="a2-card rota-glass rota-card" style={{ display: "grid", gap: "14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="a2-metric-label">Viagem #{latestTrip.id}</span>
                      <span className="abba-badge abba-badge--yellow">{tripStatusLabel(latestTrip.status)}</span>
                    </div>

                    <div className="a2-clock-grid">
                      <div>
                        <div className="a2-metric-label">Distância</div>
                        <div className="a2-metric-value rota-big">{latestTrip.distance_km} km</div>
                      </div>
                      {isGestor ? (
                        <div>
                          <div className="a2-metric-label">Custo calculado</div>
                          <div className="a2-metric-value" style={{ color: "var(--abba-yellow)" }}>
                            {tariffLabel(latestTrip.calculated_cost)}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="a2-metric-label">Despesas lançadas</div>
                          <div className="a2-metric-value" style={{ color: "var(--abba-yellow)" }}>
                            R$ {driverExpensesTotal.toFixed(2).replace(".", ",")}
                          </div>
                        </div>
                      )}
                    </div>

                    <TripTrailMap
                      points={latestTrip.gps_points}
                      tripId={latestTrip.id}
                      expenses={currentTripExpenses}
                      events={currentTripEvents}
                    />
                    <div style={{ fontSize: "12px", color: "var(--abba-on-dark-88)", borderTop: "1px solid var(--abba-navy-border)", paddingTop: "10px", display: "grid", gap: "4px" }}>
                      {isGestor ? (
                        <div>
                          <strong>Cálculo gerencial:</strong> {latestTrip.distance_km} km ×{" "}
                          {latestTrip.applied_cost_per_km ? `R$ ${latestTrip.applied_cost_per_km}/km` : "tarifa não cadastrada"}{" "}
                          · fator regional {latestTrip.applied_region_factor}
                        </div>
                      ) : (
                        <div>
                          <strong>Despesas na viagem:</strong> {currentTripExpenses.length} lançamento(s)
                        </div>
                      )}
                      <div>
                        <strong>Placa / Eixos:</strong>{" "}
                        {latestTrip.vehicle_plate
                          ? `${latestTrip.vehicle_plate} (${latestTrip.vehicle_axles} eixos)`
                          : "Não aplicável"}
                      </div>
                      <div>
                        <strong>Pontos GPS gravados:</strong> {latestTrip.gps_points.length}
                      </div>
                      {latestTrip.occurrences ? (
                        <div>
                          <strong>Ocorrências:</strong> {latestTrip.occurrences}
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        ) : null}
        {tab === "entregas" ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>Entregas</h2>
            {trips.length || offlineActiveTrip ? (
              <>
                {trips.length ? (
                  <div className="abba-field">
                    <label htmlFor="delivery-trip-select" className="a2-metric-label">
                      Viagem da entrega
                    </label>
                    <select
                      id="delivery-trip-select"
                      className="abba-input"
                      aria-label="Viagem da entrega"
                      value={deliveryTripId ?? latestTrip?.id ?? ""}
                      onChange={(e) => setDeliveryTripId(Number(e.target.value))}
                    >
                      {trips.slice(0, 12).map((t) => (
                        <option key={t.id} value={t.id}>
                          #{t.id} · {t.destination_label || t.customer_name || "Operação"} · {tripStatusLabel(t.status)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <DeliveryProofCard
                  key={deliveryTripId ?? latestTrip?.id ?? offlineActiveTrip?.localRef ?? "offline"}
                  tripId={deliveryTripId ?? latestTrip?.id ?? offlineActiveTrip?.serverTripId}
                  localTripRef={offlineActiveTrip?.localRef}
                  trackingCode={trips.find((t) => t.id === (deliveryTripId ?? latestTrip?.id))?.tracking_code}
                />
              </>
            ) : (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem viagem"
                title="Nenhuma viagem para entregar"
                description="Inicie uma jornada no Início; o canhoto aparece aqui."
                action={<button type="button" className="abba-btn abba-btn--a2-primary" onClick={() => setTab("inicio")}>Ir ao Início</button>}
              />
            )}
          </div>
        ) : null}
        {tab === "perfil" ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>Perfil e Privacidade</h2>
            <div className="a2-card rota-glass rota-card" style={{ display: "grid", gap: "10px" }}>
              <div>
                <strong style={{ display: "block", fontSize: "17px" }}>{emp.name}</strong>
                <span style={{ fontSize: "13px", color: "var(--abba-on-dark-78)" }}>
                  Matrícula {emp.matricula ?? "—"} · {roleLabel(emp.role)}
                </span>
              </div>
              <span style={{ fontSize: "13px", color: "var(--abba-on-dark-78)" }}>
                Permissões: {emp.role === "GESTOR" ? "operação completa, usuários, custos e relatórios" : "suas viagens, despesas, ocorrências e entregas"}
              </span>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "var(--abba-navy-deep)",
                  border: "1px solid var(--abba-navy-border)",
                }}
              >
                <div style={{ fontSize: "13px" }}>
                  <strong style={{ display: "block" }}>Consentimento de GPS (LGPD)</strong>
                  <span style={{ fontSize: "12px", color: "var(--abba-on-dark-75)" }}>
                    {gpsConsent ? "Ativo somente durante jornada aberta" : "Desativado (você pode ativar quando quiser)"}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={gpsConsent}
                  onClick={() => setGpsConsent((v) => !v)}
                  className={gpsConsent ? "abba-badge abba-badge--yellow" : "abba-badge abba-badge--pending-dark"}
                  style={{ minHeight: "36px", padding: "6px 12px", cursor: "pointer", border: "1px solid var(--abba-navy-border)" }}
                >
                  {gpsConsent ? "Ativo" : "Desativado"}
                </button>
              </div>
              <span style={{ fontSize: "12px", color: "var(--abba-on-dark-75)" }}>
                Conexão: {online ? "online" : "sem sinal"} · {unsyncedCount} item(ns) na fila offline
              </span>
            </div>

            <div className="a2-card rota-glass rota-card" style={{ display: "grid", gap: "10px" }}>
              <strong style={{ fontSize: "14px", color: "var(--abba-danger-on-dark)" }}>
                Segurança do aparelho
              </strong>
              <span style={{ fontSize: "12px", color: "var(--abba-on-dark-78)" }}>
                Perdeu o celular ou trocou de aparelho? Encerre todas as sessões abertas desta matrícula.
              </span>
              {!confirmRevokeAll ? (
                <Button
                  variant="a2-ghost"
                  fullWidth
                  onClick={() => setConfirmRevokeAll(true)}
                >
                  Sair de todos os aparelhos
                </Button>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                  <Button
                    variant="a2-ghost"
                    fullWidth
                    onClick={() => setConfirmRevokeAll(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="a2-stop"
                    fullWidth
                    onClick={() => {
                      setConfirmRevokeAll(false);
                      void handleLogout(true);
                    }}
                  >
                    Confirmar saída geral
                  </Button>
                </div>
              )}
            </div>

            <PwaInstallCard />
          </div>
        ) : null}
      </main>

      {/* Bottom Sheet de Despesa em 3 Toques (online e offline) */}
      {expenseSheetOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-sheet-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(3, 19, 38, 0.82)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "520px",
              background: "var(--abba-navy)",
              borderTop: "3px solid var(--abba-yellow)",
              borderRadius: "20px 20px 0 0",
              padding: "18px 16px calc(env(safe-area-inset-bottom, 12px) + 20px)",
              display: "grid",
              gap: "14px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <h3 id="expense-sheet-title" style={{ margin: 0, fontSize: "18px", fontWeight: 800 }}>
                Lançar despesa em 3 toques
              </h3>
              <button
                type="button"
                onClick={() => setExpenseSheetOpen(false)}
                style={{
                  background: "var(--abba-navy-surface)",
                  border: "1px solid var(--abba-navy-border)",
                  color: "var(--abba-on-dark)",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  minHeight: "38px",
                  fontSize: "13px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Fechar
              </button>
            </div>

            <div style={{ display: "grid", gap: "6px" }}>
              <span className="a2-metric-label" style={{ color: "var(--abba-yellow)" }}>
                1. O que você pagou?
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                {(
                  [
                    ["PEDAGIO", "Pedágio"],
                    ["COMBUSTIVEL", "Combustível"],
                    ["ALIMENTACAO", "Alimentação"],
                    ["MANUTENCAO", "Manutenção"],
                    ["OUTRO", "Outro"],
                  ] as const
                ).map(([val, label]) => {
                  const active = expenseCategory === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setExpenseCategory(val)}
                      style={{
                        minHeight: "46px",
                        borderRadius: "10px",
                        border: active ? "2px solid var(--abba-yellow)" : "1px solid var(--abba-navy-border)",
                        background: active ? "var(--abba-yellow)" : "var(--abba-navy-deep)",
                        color: active ? "var(--abba-navy)" : "var(--abba-on-dark)",
                        fontSize: "14px",
                        fontWeight: 800,
                        cursor: "pointer",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="abba-field">
              <label htmlFor="expense-amount" className="a2-metric-label" style={{ color: "var(--abba-yellow)" }}>
                2. Valor (R$)
              </label>
              <input
                id="expense-amount"
                aria-label="Valor da despesa em reais"
                className="abba-input"
                type="text"
                inputMode="decimal"
                placeholder="Ex.: 24,50"
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                style={{ fontSize: "20px", fontWeight: 800 }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr", gap: "8px" }}>
              <select
                className="abba-input"
                value={expenseDirection}
                onChange={(e) => setExpenseDirection(e.target.value)}
                aria-label="Sentido"
              >
                <option value="IDA">Ida</option>
                <option value="VOLTA">Volta</option>
              </select>
              <input
                aria-label="Cidade da despesa (opcional)"
                className="abba-input"
                placeholder="Cidade (opcional)"
                value={expenseCity}
                onChange={(e) => setExpenseCity(e.target.value)}
              />
            </div>

            <Button
              variant="a2-primary"
              fullWidth
              loading={expenseSaving}
              onClick={() => void handleAddExpense()}
            >
              3. Salvar despesa
            </Button>
          </div>
        </div>
      ) : null}

      {/* Navegação inferior fixa A2 */}
      <nav
        className="a2-tabbar rota-tabbar"
        aria-label="Navegação inferior do aplicativo"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 35,
          paddingBottom: "calc(env(safe-area-inset-bottom, 8px) + 8px)",
        }}
      >
        {(
          [
            ["inicio", "Início"],
            ["viagem", "Viagens"],
            ["entregas", "Entregas"],
            ["jornada", "Histórico"],
            ["perfil", "Perfil"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`a2-tab ${tab === id ? "a2-tab--active" : ""}`}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
