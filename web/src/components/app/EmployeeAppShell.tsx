"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/design-system/BrandLogo";
import { Button } from "@/components/design-system/Button";
import { StateCard } from "@/components/design-system/StateCard";
import {
  apiRequest,
  getStoredSession,
  saveStoredSession,
  type EmployeeDto,
  type EmployeeRole,
  type OperationRegionDto,
  type StoredSession,
  type TripDto,
  type VehicleDto,
} from "@/lib/app-api";
import {
  compressImageFileToDataUrl,
  enqueueOfflineAction,
  flushOfflineQueue,
  getOfflineQueue,
} from "@/lib/offline-queue";
import { PwaInstallCard } from "./PwaInstallCard";

type AppTab = "inicio" | "jornada" | "viagem";

function formatElapsed(startedIso: string, nowMs: number): string {
  if (!nowMs) return "00:00";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startedIso).getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  return `${h}:${m}`;
}

function formatClock(nowMs: number): string {
  if (!nowMs) return "--:--";
  const d = new Date(nowMs);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function EmployeeAppShell() {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<EmployeeRole>("MOTORISTA");
  const [hasGestor, setHasGestor] = useState<boolean | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  const [tab, setTab] = useState<AppTab>("inicio");
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [regions, setRegions] = useState<OperationRegionDto[]>([]);
  const [trips, setTrips] = useState<TripDto[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [online, setOnline] = useState(true);
  const [queueCount, setQueueCount] = useState(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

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
  const [actionLoading, setActionLoading] = useState(false);
  const [opBanner, setOpBanner] = useState<{ kind: "ok" | "warn" | "err"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [offlineActiveTrip, setOfflineActiveTrip] = useState<{
    localRef: string;
    startedAt: string;
    vehicleLabel: string;
    customerName: string;
    destinationLabel: string;
  } | null>(null);

  const watchIdRef = useRef<number | null>(null);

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
    if (!activeToken || !navigator.onLine) return;
    const res = await flushOfflineQueue();
    setQueueCount(res.remaining);
    if (res.synced > 0) {
      setOfflineActiveTrip(null);
      setSyncMessage(`${res.synced} registro(s) sincronizado(s) com o servidor.`);
      await refreshOperationalData(activeToken);
    } else if (res.lastError) {
      setSyncMessage(`Pendência na fila: ${res.lastError}`);
    }
  }, [refreshOperationalData]);

  useEffect(() => {
    const saved = getStoredSession();
    queueMicrotask(() => {
      setNowMs(Date.now());
      setOnline(navigator.onLine);
      setQueueCount(getOfflineQueue().length);
      if (saved) {
        setSession(saved);
        if (saved.employee.lgpd_gps_consent_at) {
          setGpsConsent(true);
        }
        refreshOperationalData(saved.token);
      }
    });

    apiRequest<{ has_gestor?: boolean }>("/health/", { token: null })
      .then((h) => setHasGestor(Boolean(h.has_gestor)))
      .catch(() => setHasGestor(null));

    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    const onOnline = () => {
      setOnline(true);
      syncOfflineNow();
    };
    const onOffline = () => setOnline(false);
    const onQueue = () => setQueueCount(getOfflineQueue().length);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("abbalog:queue-updated", onQueue);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("abbalog:queue-updated", onQueue);
    };
  }, [refreshOperationalData, syncOfflineNow]);

  const activeServerTrip =
    trips.find((t) => t.status === "EM_ANDAMENTO") || null;

  // Rastreamento GPS somente durante jornada ativa (LGPD)
  useEffect(() => {
    if (
      !session ||
      session.employee.role !== "MOTORISTA" ||
      (!activeServerTrip && !offlineActiveTrip) ||
      !gpsConsent ||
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
        if (now - lastSent < 30000) return;
        lastSent = now;
        const pointPayload = {
          recorded_at: new Date(pos.timestamp || now).toISOString(),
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
            enqueueOfflineAction({
              kind: "GPS_POINT",
              serverTripId: activeServerTrip.id,
              payload: pointPayload,
            });
          }
        } else {
          enqueueOfflineAction({
            kind: "GPS_POINT",
            serverTripId: activeServerTrip?.id,
            localTripRef: offlineActiveTrip?.localRef,
            payload: pointPayload,
          });
        }
      },
      () => {
        // Sem sinal GPS não bloqueia o motorista (Briefing p. 10)
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
    );

    return () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [session, activeServerTrip, offlineActiveTrip, gpsConsent]);

  async function handleAuthSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setAuthError(null);
    setAuthInfo(null);
    setAuthLoading(true);
    try {
      if (authMode === "register") {
        const res = await apiRequest<{
          employee: EmployeeDto;
          message: string;
          token?: string;
          expires_at?: string;
        }>("/auth/register/", {
          method: "POST",
          body: { name, role, pin },
          token: null,
        });
        if (res.token && res.expires_at) {
          const newSession: StoredSession = {
            token: res.token,
            expiresAt: res.expires_at,
            employee: res.employee,
          };
          saveStoredSession(newSession);
          setSession(newSession);
          await refreshOperationalData(res.token);
        } else {
          setAuthInfo(res.message);
          setAuthMode("login");
        }
      } else {
        const res = await apiRequest<{
          token: string;
          expires_at: string;
          employee: EmployeeDto;
        }>("/auth/login/", {
          method: "POST",
          body: { name, pin, device_info: navigator.userAgent.slice(0, 180) },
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
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Erro ao autenticar.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleLogout() {
    if (session) {
      try {
        await apiRequest("/auth/logout/", { method: "POST", token: session.token });
      } catch {
        // Ignora erro offline
      }
    }
    saveStoredSession(null);
    setSession(null);
    setTrips([]);
    setPin("");
  }

  async function getCurrentCoords(): Promise<{
    lat: number;
    lng: number;
    accuracy_m: number;
  } | null> {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy_m: pos.coords.accuracy,
          }),
        () => resolve(null),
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
      setOpBanner({ kind: "ok", text: "Selfie pronta para o registro da jornada." });
    } catch {
      setOpBanner({ kind: "err", text: "Não foi possível processar a imagem." });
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

    const body: Record<string, unknown> = {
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
      if (!navigator.onLine) throw new Error("OFFLINE");
      await apiRequest<TripDto>("/trips/", {
        method: "POST",
        body,
        token: session.token,
      });
      setSelfieDataUrl(null);
      setOpBanner({
        kind: coords ? "ok" : "warn",
        text: coords
          ? "Jornada iniciada e sincronizada com GPS."
          : "Jornada iniciada sem GPS (gestor avisado sem bloquear você).",
      });
      await refreshOperationalData(session.token);
    } catch {
      const localRef = `local-trip-${Date.now()}`;
      enqueueOfflineAction({ kind: "START_TRIP", localTripRef: localRef, payload: body });
      const chosenVehicle = vehicles.find((v) => String(v.id) === selectedVehicleId);
      setOfflineActiveTrip({
        localRef,
        startedAt,
        vehicleLabel: chosenVehicle ? chosenVehicle.plate : session.employee.role,
        customerName: customerName.trim(),
        destinationLabel: destinationLabel.trim(),
      });
      setSelfieDataUrl(null);
      setOpBanner({
        kind: "warn",
        text: "Sem sinal: jornada salva na fila offline e será sincronizada automaticamente.",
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
    const stopBody: Record<string, unknown> = {
      ended_at: new Date().toISOString(),
      end_lat: coords?.lat ?? null,
      end_lng: coords?.lng ?? null,
      accuracy_m: coords?.accuracy_m ?? null,
      selfie_data_url: selfieDataUrl,
      occurrences: occurrenceNote.trim(),
      manual_distance_km: manualDistance.trim() || undefined,
    };

    try {
      if (activeServerTrip && navigator.onLine) {
        const stopped = await apiRequest<TripDto>(`/trips/${activeServerTrip.id}/stop/`, {
          method: "POST",
          body: stopBody,
          token: session.token,
        });
        setSelfieDataUrl(null);
        setOccurrenceNote("");
        setManualDistance("");
        setOpBanner({
          kind: "ok",
          text: `Jornada encerrada! Distância: ${stopped.distance_km} km${
            stopped.calculated_cost ? ` · Custo: R$ ${stopped.calculated_cost}` : ""
          }.`,
        });
        await refreshOperationalData(session.token);
        setTab("viagem");
      } else {
        throw new Error("OFFLINE");
      }
    } catch {
      enqueueOfflineAction({
        kind: "STOP_TRIP",
        serverTripId: activeServerTrip?.id,
        localTripRef: offlineActiveTrip?.localRef,
        payload: stopBody,
      });
      setOfflineActiveTrip(null);
      setSelfieDataUrl(null);
      setOccurrenceNote("");
      setOpBanner({
        kind: "warn",
        text: "Encerramento salvo na fila offline. Assim que o sinal voltar, será enviado automaticamente.",
      });
    } finally {
      setActionLoading(false);
    }
  }

  async function handleManualGpsPing() {
    if (!session || (!activeServerTrip && !offlineActiveTrip)) return;
    const coords = await getCurrentCoords();
    if (!coords) {
      setOpBanner({
        kind: "warn",
        text: "GPS indisponível no aparelho agora — você não foi bloqueado.",
      });
      return;
    }
    const payload = {
      recorded_at: new Date().toISOString(),
      lat: coords.lat,
      lng: coords.lng,
      accuracy_m: coords.accuracy_m,
    };
    try {
      if (activeServerTrip && navigator.onLine) {
        const res = await apiRequest<{ distance_km: string; calculated_cost: string | null }>(
          `/trips/${activeServerTrip.id}/gps/`,
          { method: "POST", body: payload, token: session.token }
        );
        setOpBanner({
          kind: "ok",
          text: `Ponto GPS gravado (${res.distance_km} km acumulados).`,
        });
        await refreshOperationalData(session.token);
      } else {
        throw new Error("OFFLINE");
      }
    } catch {
      enqueueOfflineAction({
        kind: "GPS_POINT",
        serverTripId: activeServerTrip?.id,
        localTripRef: offlineActiveTrip?.localRef,
        payload,
      });
      setOpBanner({ kind: "warn", text: "Ponto GPS salvo na fila offline." });
    }
  }

  // -------------------- TELA DE LOGIN / CADASTRO PIN (A2) --------------------
  if (!session) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          backgroundColor: "var(--abba-navy-deep)",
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
                  Abba Log · App A2
                </h1>
                <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.7)" }}>
                  Acesso operacional da equipe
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

          <div className="a2-card" style={{ padding: "20px", display: "grid", gap: "16px" }}>
            <div className="state-switch-bar">
              <button
                type="button"
                className={`state-pill state-pill--dark ${authMode === "login" ? "state-pill--active" : ""}`}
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
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                }}
              >
                Primeiro acesso (Criar PIN)
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} style={{ display: "grid", gap: "14px" }}>
              <div className="abba-field">
                <label htmlFor="app-name" className="a2-metric-label">
                  Seu nome completo
                </label>
                <input
                  id="app-name"
                  className="abba-input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: João Silva"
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
                    onChange={(e) => setRole(e.target.value as EmployeeRole)}
                  >
                    <option value="MOTORISTA">Motorista</option>
                    <option value="AJUDANTE">Ajudante</option>
                    <option value="ESCRITORIO">Escritório</option>
                    <option value="GESTOR">
                      Gestor {hasGestor === false ? "(primeiro setup)" : "(requer aprovação)"}
                    </option>
                  </select>
                </div>
              ) : null}

              <div className="abba-field">
                <label htmlFor="app-pin" className="a2-metric-label">
                  PIN numérico (4 a 8 dígitos)
                </label>
                <input
                  id="app-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{4,8}"
                  maxLength={8}
                  required
                  className="abba-input"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                />
              </div>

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
                  <span className="abba-state__eyebrow">Aguardando aprovação</span>
                  <p className="abba-state__desc">{authInfo}</p>
                </div>
              ) : null}

              <Button type="submit" variant="a2-primary" fullWidth loading={authLoading} arrow>
                {authMode === "register" ? "Enviar cadastro" : "Entrar no aplicativo"}
              </Button>
            </form>

            <p style={{ margin: 0, fontSize: "11px", color: "rgba(255,255,255,0.65)", lineHeight: 1.5 }}>
              PIN armazenado com hash criptográfico no servidor. Novos acessos
              só entram em operação após aprovação do gestor.
            </p>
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

  return (
    <div
      style={{
        minHeight: "100dvh",
        backgroundColor: "var(--abba-navy)",
        color: "var(--abba-white)",
        display: "flex",
        flexDirection: "column",
        paddingTop: "env(safe-area-inset-top, 0px)",
      }}
    >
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
              {emp.name}
            </div>
            <div style={{ fontSize: "11px", color: "rgba(255,255,255,0.7)", display: "flex", gap: "6px", alignItems: "center" }}>
              <span>{emp.role}</span>
              <span>·</span>
              <span style={{ color: online ? "#8ef0c0" : "var(--abba-yellow)" }}>
                {online ? "Online" : "Offline"}
              </span>
              {queueCount > 0 ? (
                <span style={{ color: "var(--abba-yellow)", fontWeight: 700 }}>
                  ({queueCount} fila)
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
          {isGestor ? (
            <Link
              href="/app/gestor"
              className="abba-badge abba-badge--yellow"
              style={{ padding: "6px 10px" }}
            >
              Painel Gestor →
            </Link>
          ) : null}
          <button
            type="button"
            onClick={handleLogout}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid var(--abba-navy-border)",
              color: "#fff",
              borderRadius: "8px",
              padding: "6px 10px",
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
          padding: "18px 16px 96px",
          display: "grid",
          gap: "16px",
          alignContent: "start",
        }}
      >
        {queueCount > 0 ? (
          <div className="a2-card" style={{ borderColor: "var(--abba-yellow)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "12px" }}>
              <strong>{queueCount}</strong> registro(s) aguardando sincronização.
            </span>
            <Button variant="a2-ghost" onClick={syncOfflineNow} style={{ padding: "6px 10px", fontSize: "12px" }}>
              Sincronizar
            </Button>
          </div>
        ) : null}

        {syncMessage ? (
          <div className="a2-card" style={{ fontSize: "12px", color: "#8ef0c0" }} role="status">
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
            <p className="abba-state__desc" style={{ color: "#fff", fontWeight: 600 }}>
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

            {/* Hora atual e tempo de jornada */}
            <div className="a2-clock-grid">
              <div className="a2-card">
                <div className="a2-metric-label">Hora atual</div>
                <div className="a2-metric-value">{formatClock(nowMs)}</div>
              </div>
              <div className="a2-card">
                <div className="a2-metric-label">Tempo de jornada</div>
                <div
                  className="a2-metric-value"
                  style={{ color: isRunning ? "var(--abba-yellow)" : "#fff" }}
                >
                  {currentStartIso ? formatElapsed(currentStartIso, nowMs) : "00:00"}
                </div>
              </div>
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
                      style={{ fontSize: "12px", color: "#fff" }}
                    />
                    {selfieDataUrl ? (
                      <span style={{ fontSize: "11px", color: "#8ef0c0" }}>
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
                      <strong>Distância atual:</strong> {activeServerTrip.distance_km} km
                    </div>
                  ) : null}
                </div>

                {isDriver ? (
                  <div style={{ display: "grid", gap: "10px" }}>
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
                        KM rodado (se GPS pausou com tela desligada)
                      </label>
                      <input
                        id="a2-km"
                        type="number"
                        step="0.1"
                        min="0"
                        className="abba-input"
                        value={manualDistance}
                        onChange={(e) => setManualDistance(e.target.value)}
                        placeholder="Opcional · preenchido automaticamente se GPS ativo"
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
                      style={{ fontSize: "12px", color: "#fff" }}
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
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              Minhas jornadas e instalação
            </h2>
            <PwaInstallCard />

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
                description="Inicie sua primeira jornada na aba Início."
              />
            ) : (
              trips.slice(0, 12).map((t) => (
                <div key={t.id} className="a2-card" style={{ display: "grid", gap: "4px", fontSize: "13px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>
                      #{t.id} · {t.vehicle_plate || t.role_snapshot}
                    </strong>
                    <span className="abba-badge abba-badge--pending-dark">
                      {t.status}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.75)" }}>
                    {t.customer_name || "Cliente não informado"} ·{" "}
                    {t.destination_label || t.service_description || "Operação"}
                  </div>
                  <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--abba-yellow)" }}>
                    {t.distance_km} km · {t.photos_count} foto(s) · {t.alerts_count} alerta(s)
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* ABA 3: VIAGEM — Resumo Auditável (distância × custo/km × fator) */}
        {tab === "viagem" ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              Resumo auditável da viagem
            </h2>

            {!latestTrip ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem viagem"
                title="Nenhuma viagem concluída ou ativa"
                description="Ao iniciar ou finalizar uma jornada, distância, tempo e custo auditável aparecerão aqui."
              />
            ) : (
              <div className="a2-card" style={{ display: "grid", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="a2-metric-label">Viagem #{latestTrip.id}</span>
                  <span className="abba-badge abba-badge--yellow">{latestTrip.status}</span>
                </div>

                <div className="a2-clock-grid">
                  <div>
                    <div className="a2-metric-label">Distância</div>
                    <div className="a2-metric-value">{latestTrip.distance_km} km</div>
                  </div>
                  <div>
                    <div className="a2-metric-label">Custo calculado</div>
                    <div className="a2-metric-value" style={{ color: "var(--abba-yellow)" }}>
                      {latestTrip.calculated_cost
                        ? `R$ ${latestTrip.calculated_cost}`
                        : "Tarifa pendente"}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: "12px", color: "rgba(255,255,255,0.8)", borderTop: "1px solid var(--abba-navy-border)", paddingTop: "10px", display: "grid", gap: "4px" }}>
                  <div>
                    <strong>Fórmula auditável:</strong> {latestTrip.distance_km} km ×{" "}
                    {latestTrip.applied_cost_per_km
                      ? `R$ ${latestTrip.applied_cost_per_km}/km`
                      : "[PREENCHER: tarifa do eixo]"}{" "}
                    × fator {latestTrip.applied_region_factor}
                  </div>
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
            )}
          </div>
        ) : null}
      </main>

      {/* Navegação inferior fixa A2: Início · Jornada · Viagem */}
      <nav
        className="a2-tabbar"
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
            ["jornada", "Jornada"],
            ["viagem", "Viagem"],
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
