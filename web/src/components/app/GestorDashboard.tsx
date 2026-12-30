"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/design-system/BrandLogo";
import { Button } from "@/components/design-system/Button";
import { StateCard } from "@/components/design-system/StateCard";
import {
  apiDownloadFile,
  apiRequest,
  getStoredSession,
  saveStoredSession,
  type AlertDto,
  type AuditLogDto,
  type CostReportDto,
  type EmployeeDto,
  type KpisDto,
  type LeadDto,
  type LeadRevealDto,
  type NotificationDto,
  type OperationalSettingsDto,
  type RouteBiDto,
  type OperationRegionDto,
  type StoredSession,
  type TariffRateDto,
  type TripDto,
  type VehicleDto,
} from "@/lib/app-api";
import { TripTrailMap } from "./TripTrailMap";

type GestorTab =
  | "leads"
  | "viagens"
  | "alertas"
  | "equipe"
  | "cadastros"
  | "relatorios";

const LEAD_STAGES: { value: LeadDto["stage"]; label: string }[] = [
  { value: "novo", label: "Novo" },
  { value: "contatado", label: "Contatado" },
  { value: "qualificado", label: "Qualificado (Google Ads)" },
  { value: "orcamento_enviado", label: "Orçamento enviado" },
  { value: "fechado", label: "Fechado" },
  { value: "perdido", label: "Perdido" },
];

const GESTOR_TABS: GestorTab[] = ["leads", "viagens", "alertas", "equipe", "cadastros", "relatorios"];

/** Idade do dado mais recente em linguagem humana (frescor, não hora de carga). */
function freshnessLabel(ageSeconds: number | null | undefined, latestDataAt?: string | null): string {
  if (ageSeconds == null) return latestDataAt ? `dado mais recente em ${new Date(latestDataAt).toLocaleString("pt-BR")}` : "sem dado ainda";
  if (ageSeconds < 120) return "dado mais recente agora há pouco";
  if (ageSeconds < 3600) return `dado mais recente há ${Math.round(ageSeconds / 60)} min`;
  if (ageSeconds < 86400) return `dado mais recente há ${Math.round(ageSeconds / 3600)} h`;
  return `dado mais recente há ${Math.round(ageSeconds / 86400)} dia(s)`;
}

export function GestorDashboard() {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [tab, setTab] = useState<GestorTab>("leads");
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [leads, setLeads] = useState<LeadDto[]>([]);
  const [trips, setTrips] = useState<TripDto[]>([]);
  const [alerts, setAlerts] = useState<AlertDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [tariffs, setTariffs] = useState<TariffRateDto[]>([]);
  const [regions, setRegions] = useState<OperationRegionDto[]>([]);
  const [settings, setSettings] = useState<OperationalSettingsDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [report, setReport] = useState<CostReportDto | null>(null);
  const [kpis, setKpis] = useState<KpisDto | null>(null);
  const [routeBi, setRouteBi] = useState<RouteBiDto | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [kpiFailed, setKpiFailed] = useState(false);

  const [selectedTripId, setSelectedTripId] = useState<number | null>(null);
  const [revealedPhones, setRevealedPhones] = useState<Record<number, string>>({});
  const [revealingLeadId, setRevealingLeadId] = useState<number | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [lossReasons, setLossReasons] = useState<Record<number, string>>({});
  const [leadValues, setLeadValues] = useState<Record<number, { estimated: string; closed: string }>>({});
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [adjustTripId, setAdjustTripId] = useState<number | null>(null);
  const [adjustDistanceKm, setAdjustDistanceKm] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [pinModalTarget, setPinModalTarget] = useState<{ id: number; name: string } | null>(null);
  const [pinDraft, setPinDraft] = useState("");
  const [pinConfirmDraft, setPinConfirmDraft] = useState("");
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [pinSaving, setPinSaving] = useState(false);

  // Formulários de cadastro operacional configuráveis pelo gestor
  const [newPlate, setNewPlate] = useState("");
  const [newModel, setNewModel] = useState("");
  const [newBodyType, setNewBodyType] = useState("BAU");
  const [newAxles, setNewAxles] = useState("3");
  const [newCapKg, setNewCapKg] = useState("");
  const [newTrackerId, setNewTrackerId] = useState("");

  const [tariffAxles, setTariffAxles] = useState("3");
  const [tariffCost, setTariffCost] = useState("");

  const [regionName, setRegionName] = useState("");
  const [regionFactor, setRegionFactor] = useState("1.000");
  const [regionLat, setRegionLat] = useState("");
  const [regionLng, setRegionLng] = useState("");
  const [regionRadius, setRegionRadius] = useState("");

  const [filterPlate, setFilterPlate] = useState("");
  const [filterCustomer, setFilterCustomer] = useState("");
  const loadedTabsRef = useRef<Set<GestorTab>>(new Set());
  const inFlightRequestsRef = useRef(0);
  const [alertsTabLoaded, setAlertsTabLoaded] = useState(false);
  const [tripsTabLoaded, setTripsTabLoaded] = useState(false);

  const loadTab = useCallback(
    async (
      targetTab: GestorTab,
      authToken: string,
      options?: { includeCore?: boolean; force?: boolean }
    ) => {
      const includeCore = Boolean(options?.includeCore);
      const force = Boolean(options?.force);
      const needTabFetch =
        force ||
        (!loadedTabsRef.current.has(targetTab) &&
          targetTab !== "leads" &&
          targetTab !== "equipe");

      if (!includeCore && !needTabFetch) return;

      inFlightRequestsRef.current += 1;
      setLoading(true);
      try {
        const tasks: Promise<void>[] = [];

        if (includeCore) {
          tasks.push(
            apiRequest<LeadDto[]>("/leads/", { token: authToken }).then((d) => setLeads(d)),
            apiRequest<EmployeeDto[]>("/employees/", { token: authToken }).then((d) => setEmployees(d)),
            apiRequest<KpisDto>("/reports/kpis/", { token: authToken })
              .then((d) => {
                setKpiFailed(false);
                setKpis(d);
              })
              .catch(() => {
                setKpiFailed(true);
                setKpis(null);
              }),
            apiRequest<{ items: NotificationDto[]; unread: number }>("/notifications/", { token: authToken })
              .then((d) => setNotifications(d.items))
              .catch(() => setNotifications([]))
          );
        }

        if (needTabFetch) {
          if (targetTab === "viagens") {
            tasks.push(
              apiRequest<TripDto[]>("/trips/", { token: authToken }).then((tripsData) => {
                setTrips(tripsData);
                setTripsTabLoaded(true);
                if (tripsData.length > 0) {
                  setSelectedTripId((prev) => prev ?? tripsData[0].id);
                }
              })
            );
          } else if (targetTab === "alertas") {
            tasks.push(
              apiRequest<AlertDto[]>("/alerts/", { token: authToken }).then((d) => {
                setAlerts(d);
                setAlertsTabLoaded(true);
              })
            );
          } else if (targetTab === "cadastros") {
            tasks.push(
              apiRequest<VehicleDto[]>("/vehicles/", { token: authToken }).then((d) => setVehicles(d)),
              apiRequest<TariffRateDto[]>("/tariffs/", { token: authToken }).then((d) => setTariffs(d)),
              apiRequest<OperationRegionDto[]>("/regions/", { token: authToken }).then((d) => setRegions(d)),
              apiRequest<OperationalSettingsDto>("/settings/", { token: authToken }).then((d) => setSettings(d))
            );
          } else if (targetTab === "relatorios") {
            tasks.push(
              apiRequest<CostReportDto>("/reports/costs/", { token: authToken }).then((d) => setReport(d)),
              apiRequest<RouteBiDto>("/reports/route-intelligence/?period=month", { token: authToken })
                .then((d) => setRouteBi(d))
                .catch(() => setRouteBi(null)),
              apiRequest<AuditLogDto[]>("/audit/", { token: authToken }).then((d) => setAuditLogs(d))
            );
          }
        }

        await Promise.all(tasks);
        if (includeCore) {
          loadedTabsRef.current.add("leads");
          loadedTabsRef.current.add("equipe");
        }
        if (needTabFetch) {
          loadedTabsRef.current.add(targetTab);
        }
        setLoadError(null);
        setHasLoaded(true);
        setLoadedAt(new Date().toISOString());
        if (includeCore) {
          setRevealedPhones({});
        }
      } catch (err) {
        // Erro ≠ vazio: KPIs/listas não viram zero; tela declara a falha.
        setLoadError(err instanceof Error ? err.message : "Erro ao carregar painel do gestor.");
        setFeedback({
          kind: "err",
          text: err instanceof Error ? err.message : "Erro ao carregar painel do gestor.",
        });
      } finally {
        inFlightRequestsRef.current = Math.max(0, inFlightRequestsRef.current - 1);
        if (inFlightRequestsRef.current === 0) {
          setLoading(false);
        }
      }
    },
    []
  );

  const loadAll = useCallback(
    async (authToken: string) => {
      loadedTabsRef.current.clear();
      await loadTab(tab, authToken, { includeCore: true, force: true });
    },
    [loadTab, tab]
  );

  useEffect(() => {
    const saved = getStoredSession();
    queueMicrotask(() => {
      setSession(saved);
      if (saved && saved.employee.role === "GESTOR") {
        void loadTab("leads", saved.token, { includeCore: true, force: false });
      } else {
        setLoading(false);
      }
    });
  }, [loadTab]);

  if (!session || session.employee.role !== "GESTOR") {
    return (
      <div
        style={{
          minHeight: "100dvh",
          backgroundColor: "var(--abba-navy-deep)",
          color: "var(--abba-on-dark)",
          display: "grid",
          placeItems: "center",
          padding: "24px",
        }}
      >
        <div style={{ maxWidth: "460px", width: "100%", display: "grid", gap: "16px" }}>
          <StateCard
            kind="error"
            theme="dark"
            eyebrow="Acesso restrito · Backend protegido"
            title="Painel exclusivo do Gestor"
            description="Entre no aplicativo /app com um perfil Gestor aprovado para acessar CRM de leads, aprovações, frota, tarifas, alertas e relatórios."
            action={
              <Link href="/app" className="abba-btn abba-btn--a2-primary abba-btn--full">
                Ir para login do App (/app) →
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const token = session.token;
  const openAlertsCount = alertsTabLoaded
    ? alerts.filter((a) => !a.acknowledged_at).length
    : (kpis?.alerts_open ?? 0);
  const tripsTabCount = tripsTabLoaded ? trips.length : (kpis?.trips_total ?? 0);
  const selectedTrip = trips.find((t) => t.id === selectedTripId) || trips[0] || null;

  function selectTab(nextTab: GestorTab) {
    setTab(nextTab);
    void loadTab(nextTab, token);
  }

  async function handleLeadStage(lead: LeadDto, stage: LeadDto["stage"]) {
    setFeedback(null);
    const reason = (lossReasons[lead.id] ?? lead.loss_reason ?? "").trim();
    if (stage === "perdido" && !reason) {
      setFeedback({
        kind: "err",
        text: "Digite o motivo da perda antes de marcar o lead como perdido.",
      });
      return;
    }
    try {
      await apiRequest(`/leads/${lead.id}/`, {
        method: "PATCH",
        body: { stage, loss_reason: reason },
        token,
      });
      setFeedback({
        kind: "ok",
        text:
          stage === "qualificado"
            ? `Lead #${lead.id} marcado como Qualificado — pronto para exportação de conversões offline.`
            : `Lead #${lead.id} atualizado para ${stage}.`,
      });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao atualizar lead." });
    }
  }

  async function handleLeadValues(lead: LeadDto) {
    const v = leadValues[lead.id];
    if (!v) return;
    try {
      const updated = await apiRequest<LeadDto>(`/leads/${lead.id}/`, { method: "PATCH", token, body: { estimated_value: v.estimated ? v.estimated.replace(/\./g, "").replace(",", ".") : null, closed_value: v.closed ? v.closed.replace(/\./g, "").replace(",", ".") : null } });
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? updated : l)));
      setFeedback({ kind: "ok", text: `Valores do lead #${lead.id} salvos.` });
    } catch (err) { setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Falha ao salvar valores." }); }
  }

  async function handleRevealLead(lead: LeadDto) {
    if (revealedPhones[lead.id]) {
      setRevealedPhones((prev) => { const next = { ...prev }; delete next[lead.id]; return next; });
      return;
    }
    setRevealingLeadId(lead.id);
    setFeedback(null);
    try {
      const data = await apiRequest<LeadRevealDto>(`/leads/${lead.id}/reveal-contact/`, {
        method: "POST",
        body: { purpose: "contato_comercial" },
        token,
      });
      setRevealedPhones((prev) => ({ ...prev, [lead.id]: data.whatsapp }));
      loadedTabsRef.current.delete("relatorios");
      setFeedback({ kind: "ok", text: `Telefone do lead #${lead.id} revelado — acesso registrado na auditoria.` });
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Não foi possível revelar o telefone." });
    } finally {
      setRevealingLeadId(null);
    }
  }

  async function handleEmployeePatch(empId: number, patch: Partial<EmployeeDto>) {
    setFeedback(null);
    try {
      await apiRequest(`/employees/${empId}/`, {
        method: "PATCH",
        body: patch,
        token,
      });
      setFeedback({ kind: "ok", text: "Cadastro do funcionário atualizado e auditado." });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao atualizar funcionário." });
    }
  }

  function handleResetPin(empId: number, empName: string) {
    setPinModalTarget({ id: empId, name: empName });
    setPinDraft("");
    setPinConfirmDraft("");
    setPinModalError(null);
  }

  async function handleConfirmResetPin(ev: React.FormEvent) {
    ev.preventDefault();
    if (!pinModalTarget || pinSaving) return;
    const cleanPin = pinDraft.replace(/\D/g, "");
    const cleanConfirm = pinConfirmDraft.replace(/\D/g, "");
    if (cleanPin.length < 4 || cleanPin.length > 8) {
      setPinModalError("Informe um PIN numérico de 4 a 8 dígitos.");
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setPinModalError("Os dois PINs não conferem.");
      return;
    }
    setPinSaving(true);
    setPinModalError(null);
    try {
      await apiRequest(`/employees/${pinModalTarget.id}/reset-pin/`, {
        method: "POST",
        body: { pin: cleanPin },
        token,
      });
      setFeedback({
        kind: "ok",
        text: `PIN de ${pinModalTarget.name} redefinido com segurança; sessões anteriores foram encerradas.`,
      });
      setPinModalTarget(null);
      setPinDraft("");
      setPinConfirmDraft("");
      await loadAll(token);
    } catch (err) {
      setPinModalError(err instanceof Error ? err.message : "Erro ao redefinir PIN.");
    } finally {
      setPinSaving(false);
    }
  }
  async function handleDeleteEmployee(empId: number, empName: string) {
    if (!window.confirm(`Excluir o acesso de ${empName}? Sessões serão revogadas.`)) return;
    setFeedback(null);
    try {
      await apiRequest(`/employees/${empId}/`, { method: "DELETE", token });
      setFeedback({ kind: "ok", text: `Acesso de ${empName} excluído e auditado.` });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao excluir acesso." });
    }
  }

  async function handleAckAlert(alertId: number) {
    try {
      await apiRequest(`/alerts/${alertId}/ack/`, { method: "POST", token });
      setFeedback({ kind: "ok", text: `Ciência registrada no alerta #${alertId}.` });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao confirmar alerta." });
    }
  }

  async function handleAdjustTripDistance(ev: React.FormEvent, tripId: number) {
    ev.preventDefault();
    setFeedback(null);
    try {
      const updated = await apiRequest<TripDto>(`/trips/${tripId}/adjust-distance/`, {
        method: "POST",
        body: {
          distance_km: adjustDistanceKm,
          reason: adjustReason,
        },
        token,
      });
      setAdjustTripId(null);
      setAdjustDistanceKm("");
      setAdjustReason("");
      setFeedback({
        kind: "ok",
        text: `Distância da viagem #${updated.id} ajustada para ${updated.distance_km} km (parâmetros históricos preservados e auditados).`,
      });
      await loadAll(token);
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Erro ao ajustar distância da viagem.",
      });
    }
  }

  async function handleRevokeEmployeeSessions(empId: number, empName: string) {
    setFeedback(null);
    try {
      const res = await apiRequest<{ revoked_count: number }>("/auth/sessions/revoke-all/", {
        method: "POST",
        body: { employee_id: empId },
        token,
      });
      setFeedback({
        kind: "ok",
        text: `${res.revoked_count} sessão(ões) ativa(s) de ${empName} revogada(s) e auditada(s).`,
      });
      await loadAll(token);
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Erro ao revogar sessões.",
      });
    }
  }

  async function handleCreateVehicle(ev: React.FormEvent) {
    ev.preventDefault();
    setFeedback(null);
    try {
      await apiRequest("/vehicles/", {
        method: "POST",
        body: {
          plate: newPlate,
          model: newModel,
          body_type: newBodyType,
          axles: Number(newAxles),
          capacity_kg: newCapKg ? Number(newCapKg) : null,
          tracker_external_id: newTrackerId,
        },
        token,
      });
      setNewPlate("");
      setNewModel("");
      setNewCapKg("");
      setNewTrackerId("");
      setFeedback({ kind: "ok", text: "Veículo cadastrado na frota." });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao cadastrar veículo." });
    }
  }

  async function handleUpsertTariff(ev: React.FormEvent) {
    ev.preventDefault();
    setFeedback(null);
    try {
      await apiRequest("/tariffs/", {
        method: "POST",
        body: { axles: Number(tariffAxles), cost_per_km: tariffCost },
        token,
      });
      setTariffCost("");
      setFeedback({ kind: "ok", text: "Tarifa por eixo salva." });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao salvar tarifa." });
    }
  }

  async function handleCreateRegion(ev: React.FormEvent) {
    ev.preventDefault();
    setFeedback(null);
    try {
      await apiRequest("/regions/", {
        method: "POST",
        body: {
          name: regionName,
          region_factor: regionFactor,
          center_lat: regionLat ? Number(regionLat) : null,
          center_lng: regionLng ? Number(regionLng) : null,
          radius_km: regionRadius ? Number(regionRadius) : null,
        },
        token,
      });
      setRegionName("");
      setRegionLat("");
      setRegionLng("");
      setRegionRadius("");
      setFeedback({ kind: "ok", text: "Região/cerca virtual cadastrada." });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao cadastrar região." });
    }
  }

  async function handleSaveSettings(ev: React.FormEvent) {
    ev.preventDefault();
    if (!settings) return;
    setFeedback(null);
    try {
      await apiRequest("/settings/", { method: "PATCH", body: settings, token });
      setFeedback({ kind: "ok", text: "Limites de alerta e retenção LGPD salvos." });
      await loadAll(token);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao salvar configurações." });
    }
  }

  async function handleFilterReport() {
    const q = new URLSearchParams();
    if (filterPlate.trim()) q.set("plate", filterPlate.trim());
    if (filterCustomer.trim()) q.set("customer", filterCustomer.trim());
    try {
      const data = await apiRequest<CostReportDto>(
        `/reports/costs/${q.toString() ? `?${q.toString()}` : ""}`,
        { token }
      );
      setReport(data);
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao filtrar relatório." });
    }
  }

  async function handleExportRouteBi(fmt: "csv" | "xlsx") {
    try { await apiDownloadFile(`/reports/route-intelligence/?export=${fmt}`, `abbalog-trilha-rota-bi.${fmt}`, token); }
    catch(err){ setFeedback({kind:"err",text:err instanceof Error?err.message:"Erro ao baixar BI."}); }
  }
  async function handleExportReport(fmt: "csv" | "pdf") {
    const q = new URLSearchParams({ export: fmt });
    if (filterPlate.trim()) q.set("plate", filterPlate.trim());
    if (filterCustomer.trim()) q.set("customer", filterCustomer.trim());
    try {
      await apiDownloadFile(
        `/reports/costs/?${q.toString()}`,
        `abbalog-relatorio-custos.${fmt}`,
        token
      );
    } catch (err) {
      setFeedback({ kind: "err", text: err instanceof Error ? err.message : "Erro ao baixar relatório." });
    }
  }

  return (
    <div style={{ minHeight: "100dvh", backgroundColor: "var(--abba-navy-deep)", color: "var(--abba-on-dark)" }}>
      {/* Topo Gestor */}
      <header
        style={{
          backgroundColor: "var(--abba-navy)",
          borderBottom: "1px solid var(--abba-navy-border)",
          padding: "14px 0",
          position: "sticky",
          top: 0,
          zIndex: 35,
        }}
      >
        <div
          className="abba-container"
          style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "12px" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <BrandLogo variant="a2-icon" priority />
            <div>
              <div style={{ fontWeight: 800, fontSize: "16px" }}>
                Torre de Controle · Abba Log
              </div>
              <div style={{ fontSize: "12px", color: "var(--abba-on-dark-72)" }}>
                Logado como {session.employee.name} (GESTOR)
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
            <Link href="/app" className="vitrine-topbar__link">
              Operação
            </Link>
            <Link href="/" className="vitrine-topbar__link">
              Site Público
            </Link>
            <Button
              variant="a2-ghost"
              style={{ padding: "7px 12px", fontSize: "12px" }}
              onClick={() => loadAll(token)}
            >
              Atualizar
            </Button>
            <Button
              variant="a2-ghost"
              style={{ padding: "7px 12px", fontSize: "12px" }}
              onClick={async () => {
                try {
                  await apiRequest("/auth/logout/", { method: "POST", token });
                } catch {
                  // Mesmo offline, limpa a sessão deste navegador
                } finally {
                  saveStoredSession(null);
                  setSession(null);
                }
              }}
            >
              Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="abba-container rota-pro-main" style={{ paddingTop: "24px", paddingBottom: "48px", display: "grid", gap: "20px" }}>
        <section className="rota-pro-hero"><div><span className="rota-kicker">Abba Log · Gestão</span><h1>Operação, custo e cliente em uma só vista.</h1><p>Cotações, viagens, alertas e BI com telefone oculto na tela e próximo passo claro.</p></div><div className="rota-pro-actions"><button type="button" onClick={() => selectTab("viagens")}>Ver mapa</button><button type="button" onClick={() => selectTab("alertas")}>Alertas ({openAlertsCount})</button><button type="button" onClick={() => selectTab("relatorios")}>BI e exportação</button></div></section>
        {/* KPIs rápidos — cada número declara fonte, período e frescor */}
        <p role="status" style={{ margin: 0, fontSize: "12px", color: "var(--abba-on-dark-72)" }}>
          Fonte: Banco Abba Log · Abas carregadas sob demanda
          {loadedAt ? ` · Atualizado às ${new Date(loadedAt).toLocaleTimeString("pt-BR")}` : ""}
          {" "}· Telefone de cliente mascarado no servidor; revelar registra auditoria.
        </p>
        {loadError ? (
          <StateCard kind="error" theme="dark" eyebrow="Falha ao carregar" title="Não foi possível buscar os dados agora" description={hasLoaded ? `${loadError} Mostrando os dados da carga anterior — podem estar desatualizados.` : `${loadError} Os números abaixo ficam como “—” até carregar: erro não é zero nem lista vazia.`} action={<Button variant="a2-primary" onClick={() => loadAll(token)}>Tentar de novo</Button>} />
        ) : null}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "12px" }} aria-busy={loading}>
          {([
            ["Cotações no funil", kpis?.leads_total, "Total real de cotações do site", undefined],
            ["Cotações qualificadas", kpis?.leads_qualified, "Prontas para orçamento e conversão offline", "var(--abba-yellow)"],
            ["Viagens registradas", kpis?.trips_total, "Jornadas do app com GPS consentido", undefined],
            ["Alertas abertos", kpis?.alerts_open, "Alertas sem ciência da gestão", (kpis?.alerts_open ?? 0) > 0 ? "var(--abba-danger-on-dark)" : "var(--abba-success-on-dark)"],
            ["Aprovações pendentes", kpis?.employees_pending, "Cadastros comuns (nunca Gestor automático)", undefined],
            ["Margem operacional", kpis ? `R$ ${(Number(kpis.revenue_total ?? 0) - Number(kpis.expenses_total ?? 0) - Number(kpis.calculated_cost_total ?? 0)).toFixed(2)}` : undefined, `Pipeline R$ ${kpis?.pipeline_estimated ?? "—"} · fechado R$ ${kpis?.closed_value_total ?? "—"} · ${kpis?.margin_formula ?? "receita − despesas − custo calculado"}`, "var(--abba-yellow)"],
          ] as const).map(([label, value, lineage, color]) => (
            <div key={label} className="a2-card">
              <div className="a2-metric-label">{label}</div>
              <div className="a2-metric-value" style={color ? { color } : undefined}>{loading && !hasLoaded ? "…" : value ?? "—"}{kpiFailed && value == null ? <span className="kpi-lineage"> (KPI indisponível nesta carga)</span> : null}</div>
              <div className="kpi-lineage">{lineage}{kpis?.data_lineage ? ` · ${freshnessLabel(kpis.data_lineage.freshness.age_seconds, kpis.data_lineage.freshness.latest_data_at)}` : ""}</div>
            </div>
          ))}
        </div>

        {/* Navegação de abas */}
        <div className="state-switch-bar" role="tablist" aria-label="Abas da Torre de Controle">
          {(
            [
              ["leads", `Leads CRM (${leads.length})`],
              ["viagens", `Viagens & Mapa (${tripsTabCount})`],
              ["alertas", `Alertas (${openAlertsCount})`],
              ["equipe", `Equipe (${employees.length})`],
              ["cadastros", "Cadastros & Limites"],
              ["relatorios", "BI, relatórios e auditoria"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              id={`gestor-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls={tab === id ? `gestor-panel-${id}` : undefined}
              tabIndex={tab === id ? 0 : -1}
              className={`state-pill state-pill--dark ${tab === id ? "state-pill--active" : ""}`}
              onClick={() => selectTab(id)}
              onKeyDown={(e) => {
                const idx = GESTOR_TABS.indexOf(id);
                let next: GestorTab | null = null;
                if (e.key === "ArrowRight") next = GESTOR_TABS[(idx + 1) % GESTOR_TABS.length];
                if (e.key === "ArrowLeft") next = GESTOR_TABS[(idx - 1 + GESTOR_TABS.length) % GESTOR_TABS.length];
                if (e.key === "Home") next = GESTOR_TABS[0];
                if (e.key === "End") next = GESTOR_TABS[GESTOR_TABS.length - 1];
                if (next) {
                  e.preventDefault();
                  selectTab(next);
                  document.getElementById(`gestor-tab-${next}`)?.focus();
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {feedback ? (
          <div
            className={`abba-state abba-state--dark ${feedback.kind === "err" ? "abba-state--error" : ""}`}
            role={feedback.kind === "err" ? "alert" : "status"}
          >
            <p className="abba-state__desc" style={{ color: "var(--abba-on-dark)", fontWeight: 700 }}>
              {feedback.text}
            </p>
          </div>
        ) : null}

        {notifications.length ? (
          <section aria-label="Notificações internas" className="a2-card" style={{ display: "grid", gap: "8px" }}>
            <strong>Notificações internas ({notifications.filter((n) => !n.read_at).length} não lidas)</strong>
            {notifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                style={{
                  fontSize: "13px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                <span>
                  {n.read_at ? "✓" : "●"} {n.title} — {n.message}
                </span>
                {!n.read_at ? (
                  <Button
                    variant="a2-ghost"
                    style={{ padding: "6px 12px", fontSize: "12px", minHeight: "36px" }}
                    onClick={() =>
                      void apiRequest(`/notifications/${n.id}/read/`, { method: "POST", token }).then(() =>
                        loadAll(token)
                      )
                    }
                  >
                    Marcar lida
                  </Button>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}
        {loading ? (
          <StateCard
            kind="loading"
            theme="dark"
            eyebrow="Carregando"
            title="Sincronizando dados do painel..."
            description="Buscando cotações, viagens, alertas, frota, tarifas e trilha de auditoria."
          />
        ) : null}

        {/* ABA 1: LEADS CRM */}
        {!loading && tab === "leads" ? (
          <section role="tabpanel" id="gestor-panel-leads" tabIndex={0} aria-labelledby="gestor-tab-leads" style={{ display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
                  Fila Comercial e CRM
                </h2>
                <p style={{ margin: "4px 0 0", fontSize: "12px", color: "var(--abba-on-dark-72)" }}>
                  Ao mover para <strong>Qualificado</strong>, o sistema prepara o registro para exportação de conversões offline (Google Ads), mantendo o telefone protegido.
                </p>
              </div>
              <Button
                variant="a2-primary"
                style={{ padding: "10px 16px", fontSize: "13px" }}
                onClick={() =>
                  apiDownloadFile(
                    "/leads/offline-conversions.csv",
                    "abbalog-lead-qualified-offline.csv",
                    token
                  )
                }
              >
                Exportar conversões offline (CSV)
              </Button>
            </div>

            {leads.length === 0 ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem leads ainda"
                title="Nenhuma cotação recebida"
                description="Próximo passo: abra o site e envie uma cotação de teste — ela aparece aqui com origem e campanha, telefone mascarado."
                action={<Link href="/" className="abba-btn abba-btn--a2-primary">Abrir site e cotar</Link>}
              />
            ) : (
              leads.map((lead) => (
                <article key={lead.id} className="a2-card" style={{ display: "grid", gap: "10px" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px", alignItems: "center" }}>
                    <div>
                      <strong>
                        #{lead.id} · {lead.contact_name}
                      </strong>{" "}
                      <span style={{ fontSize: "12px", color: "var(--abba-yellow)" }}>
                        ({revealedPhones[lead.id] ?? lead.whatsapp_masked ?? lead.whatsapp}){" "}
                        <button type="button" className="state-pill state-pill--dark" aria-expanded={Boolean(revealedPhones[lead.id])} aria-label={`${revealedPhones[lead.id] ? "Ocultar" : "Revelar"} telefone do lead ${lead.id} (revelar registra auditoria)`} disabled={revealingLeadId === lead.id} onClick={() => void handleRevealLead(lead)}>{revealingLeadId === lead.id ? "Revelando…" : revealedPhones[lead.id] ? "Ocultar" : "Revelar (auditado)"}</button>
                      </span>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      <span className="abba-badge abba-badge--pending-dark">{lead.service}</span>
                      {lead.qualified_at ? (
                        <span className="abba-badge abba-badge--yellow">Qualificado ✓</span>
                      ) : null}
                    </div>
                  </div>

                  <div style={{ fontSize: "13px", color: "var(--abba-on-dark-88)" }}>
                    <strong>Rota:</strong> {lead.origin} → {lead.destination} ·{" "}
                    <strong>Carga:</strong> {lead.cargo_type} ({lead.weight || "peso n/i"},{" "}
                    {lead.volume || "vol n/i"})
                  </div>

                  <div style={{ fontSize: "11px", fontFamily: "var(--font-mono)", color: "var(--abba-on-dark-68)" }}>
                    Página: {lead.source_page} · Origem: {lead.utm_source || "-"} /{" "}
                    {lead.utm_campaign || "-"}
                    {lead.gclid ? ` · ID anúncio: ${lead.gclid}` : ""}
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <select
                      aria-label={`Estágio do lead ${lead.id}`}
                      className="abba-input"
                      style={{ width: "auto", minWidth: "200px" }}
                      value={lead.stage}
                      onChange={(e) =>
                        handleLeadStage(lead, e.target.value as LeadDto["stage"])
                      }
                    >
                      {LEAD_STAGES.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))}
                    </select>

                    <input
                      className="abba-input"
                      style={{ flex: 1, minWidth: "200px" }}
                      aria-label="Motivo da perda do lead" placeholder="Motivo da perda (obrigatório ao marcar Perdido)"
                      value={lossReasons[lead.id] ?? lead.loss_reason}
                      onChange={(e) =>
                        setLossReasons((prev) => ({
                          ...prev,
                          [lead.id]: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                    <input className="abba-input" style={{ maxWidth: "170px" }} inputMode="decimal" aria-label={`Valor estimado do lead ${lead.id}`} placeholder="Valor estimado R$" value={leadValues[lead.id]?.estimated ?? lead.estimated_value ?? ""} onChange={(e) => setLeadValues((prev) => ({ ...prev, [lead.id]: { estimated: e.target.value, closed: prev[lead.id]?.closed ?? lead.closed_value ?? "" } }))} />
                    <input className="abba-input" style={{ maxWidth: "170px" }} inputMode="decimal" aria-label={`Valor fechado do lead ${lead.id}`} placeholder="Valor fechado R$" value={leadValues[lead.id]?.closed ?? lead.closed_value ?? ""} onChange={(e) => setLeadValues((prev) => ({ ...prev, [lead.id]: { estimated: prev[lead.id]?.estimated ?? lead.estimated_value ?? "", closed: e.target.value } }))} />
                    <Button variant="a2-ghost" style={{ padding: "8px 14px", fontSize: "13px" }} onClick={() => void handleLeadValues(lead)}>Salvar valores</Button>
                    <select className="abba-input" style={{ width: "auto", minWidth: "200px" }} aria-label={`Responsável do lead ${lead.id}`} value={lead.assigned_to ?? ""} onChange={(e) => void apiRequest(`/leads/${lead.id}/`, { method: "PATCH", token, body: { assigned_to: e.target.value ? Number(e.target.value) : null } }).then(() => loadAll(token))}><option value="">Responsável: não atribuído</option>{employees.filter((e) => e.approval_status === "APROVADO").map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select>
                  </div>
                </article>
              ))
            )}
          </section>
        ) : null}

        {/* ABA 2: VIAGENS & MAPA DE TRILHA */}
        {!loading && tab === "viagens" ? (
          <section role="tabpanel" id="gestor-panel-viagens" tabIndex={0} aria-labelledby="gestor-tab-viagens" style={{ display: "grid", gap: "16px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              Viagens, jornadas e trilha GPS
            </h2>

            {selectedTrip ? (
              <TripTrailMap points={selectedTrip.gps_points} tripId={selectedTrip.id} />
            ) : null}

            {trips.length === 0 ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Sem viagens"
                title="Nenhuma jornada iniciada"
                description="Próximo passo: a equipe inicia a jornada no app /app; aqui você vê mapa, custo e alertas."
                action={<Link href="/app" className="abba-btn abba-btn--a2-primary">Abrir app da equipe</Link>}
              />
            ) : (
              <div style={{ display: "grid", gap: "10px" }}>
                {trips.map((t) => (
                  <div
                    key={t.id}
                    className="a2-card"
                    style={{
                      borderColor:
                        selectedTrip?.id === t.id
                          ? "var(--abba-yellow)"
                          : "var(--abba-navy-border)",
                      display: "flex",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    <div style={{ display: "grid", gap: "4px", fontSize: "13px" }}>
                      <div>
                        <strong>
                          #{t.id} · {t.employee_name} ({t.role_snapshot})
                        </strong>{" "}
                        {t.vehicle_plate ? `· Placa ${t.vehicle_plate} (${t.vehicle_axles} eixos)` : ""}
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--abba-on-dark-75)" }}>
                        {t.customer_name || "Cliente n/i"} → {t.destination_label || "Destino n/i"} ·{" "}
                        {t.distance_km} km ({t.distance_source}) ·{" "}
                        <strong style={{ color: "var(--abba-yellow)" }}>
                          {t.calculated_cost ? `R$ ${t.calculated_cost}` : "Sem tarifa"}
                        </strong>
                      </div>
                      <div style={{ fontSize: "11px", color: "var(--abba-on-dark-58)" }}>
                        GPS filtrado: {t.gps_distance_km} km · Snapshot histórico:{" "}
                        {t.applied_cost_per_km ? `R$ ${t.applied_cost_per_km}/km` : "—"} × fator{" "}
                        {t.applied_region_factor}
                        {t.distance_adjustment_reason
                          ? ` · Ajuste: ${t.distance_adjustment_reason}`
                          : ""}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <Button
                        variant="a2-ghost"
                        style={{ padding: "7px 12px", fontSize: "12px" }}
                        onClick={() => setSelectedTripId(t.id)}
                      >
                        Ver trilha ({t.gps_points.length} pts)
                      </Button>
                      <Button
                        variant="a2-ghost"
                        style={{ padding: "7px 12px", fontSize: "12px" }}
                        onClick={() => {
                          if (adjustTripId === t.id) {
                            setAdjustTripId(null);
                          } else {
                            setAdjustTripId(t.id);
                            setAdjustDistanceKm(t.distance_km);
                            setAdjustReason(t.distance_adjustment_reason || "");
                          }
                        }}
                      >
                        Ajustar km
                      </Button>
                    </div>
                    {adjustTripId === t.id ? (
                      <form
                        onSubmit={(ev) => void handleAdjustTripDistance(ev, t.id)}
                        style={{
                          width: "100%",
                          display: "grid",
                          gridTemplateColumns: "minmax(120px, 160px) 1fr auto",
                          gap: "8px",
                          paddingTop: "8px",
                          borderTop: "1px solid var(--abba-navy-border)",
                        }}
                      >
                        <input
                          className="abba-input"
                          type="number"
                          step="0.01"
                          min="0"
                          required
                          aria-label="Nova distância em km" placeholder="Nova dist. (km)"
                          value={adjustDistanceKm}
                          onChange={(e) => setAdjustDistanceKm(e.target.value)}
                        />
                        <input
                          className="abba-input"
                          required
                          minLength={5}
                          aria-label="Justificativa do ajuste de distância" placeholder="Justificativa obrigatória do ajuste (auditado)"
                          value={adjustReason}
                          onChange={(e) => setAdjustReason(e.target.value)}
                        />
                        <Button type="submit" variant="a2-primary" style={{ padding: "8px 14px", fontSize: "12px" }}>
                          Salvar ajuste
                        </Button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {/* ABA 3: ALERTAS */}
        {!loading && tab === "alertas" ? (
          <section role="tabpanel" id="gestor-panel-alertas" tabIndex={0} aria-labelledby="gestor-tab-alertas" style={{ display: "grid", gap: "12px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              Alertas operacionais configuráveis
            </h2>
            <p style={{ margin: 0, fontSize: "12px", color: "var(--abba-on-dark-74)" }}>
              Regra LGPD e segurança: falta de GPS ou saída da cerca avisa o gestor
              sem bloquear o motorista; localização falsa é sempre marcada como{" "}
              <strong>suspeita</strong>, nunca como prova automática.
            </p>
            {alerts.length === 0 ? (
              <StateCard
                kind="empty"
                theme="dark"
                eyebrow="Tudo tranquilo"
                title="Nenhum alerta disparado"
                description="Alertas de parado demais, fora da região, salto impossível, GPS sem sinal ou suspeita de localização falsa aparecerão aqui."
              />
            ) : (
              alerts.map((al) => (
                <div
                  key={al.id}
                  className={`abba-state abba-state--dark ${
                    al.severity === "CRITICO" ? "abba-state--error" : "abba-state--warning"
                  }`}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "8px" }}>
                    <span className="abba-state__eyebrow">
                      {al.alert_type} · {al.severity} · {al.employee_name || "Operação"}
                    </span>
                    {al.acknowledged_at ? (
                      <span style={{ fontSize: "11px", color: "var(--abba-success-on-dark)", fontWeight: 700 }}>
                        ✓ Visto por {al.acknowledged_by_name}
                      </span>
                    ) : (
                      <Button
                        variant="a2-ghost"
                        style={{ padding: "5px 10px", fontSize: "11px" }}
                        onClick={() => handleAckAlert(al.id)}
                      >
                        Registrar ciência
                      </Button>
                    )}
                  </div>
                  <p className="abba-state__desc" style={{ color: "var(--abba-on-dark)" }}>
                    {al.message}
                  </p>
                </div>
              ))
            )}
          </section>
        ) : null}

        {/* ABA 4: EQUIPE & APROVAÇÕES */}
        {!loading && tab === "equipe" ? (
          <section role="tabpanel" id="gestor-panel-equipe" tabIndex={0} aria-labelledby="gestor-tab-equipe" style={{ display: "grid", gap: "12px" }}>
            <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
              Equipe e segurança de acessos
            </h2>
            {employees.map((emp) => (
              <div
                key={emp.id}
                className="a2-card"
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <div>
                  <strong>{emp.name}</strong> <span>Matrícula {emp.matricula ?? "—"}</span>{" "}
                  <span className="abba-badge abba-badge--pending-dark">{emp.role}</span>{" "}
                  <span className="abba-badge abba-badge--yellow">{emp.approval_status}</span>
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
                  {emp.role === "AJUDANTE" ? (
                    <label style={{ fontSize: "12px", display: "flex", alignItems: "center", gap: "6px" }}>
                      <input
                        type="checkbox"
                        checked={emp.helper_photo_required}
                        onChange={(e) =>
                          handleEmployeePatch(emp.id, {
                            helper_photo_required: e.target.checked,
                          })
                        }
                      />
                      Exigir foto
                    </label>
                  ) : null}
                  {emp.approval_status !== "APROVADO" ? (
                    <Button
                      variant="a2-primary"
                      style={{ padding: "7px 12px", fontSize: "12px" }}
                      onClick={() =>
                        handleEmployeePatch(emp.id, { approval_status: "APROVADO" })
                      }
                    >
                      Aprovar
                    </Button>
                  ) : null}
                  {emp.approval_status === "APROVADO" ? (
                    <Button
                      variant="a2-ghost"
                      style={{ padding: "7px 12px", fontSize: "12px" }}
                      onClick={() => void handleRevokeEmployeeSessions(emp.id, emp.name)}
                    >
                      Revogar sessões
                    </Button>
                  ) : null}
                  <Button variant="a2-ghost" style={{padding:"7px 12px",fontSize:"12px"}} onClick={() => void handleResetPin(emp.id, emp.name)}>Redefinir PIN</Button>
                  {emp.role !== "GESTOR" && emp.id !== session.employee.id ? (
                    <Button variant="a2-stop" style={{ padding: "7px 12px", fontSize: "12px" }} onClick={() => void handleDeleteEmployee(emp.id, emp.name)}>
                      Excluir acesso
                    </Button>
                  ) : null}
                  {emp.approval_status !== "BLOQUEADO" && emp.id !== session.employee.id ? (
                    <Button
                      variant="a2-stop"
                      style={{ padding: "7px 12px", fontSize: "12px" }}
                      onClick={() =>
                        handleEmployeePatch(emp.id, { approval_status: "BLOQUEADO" })
                      }
                    >
                      Bloquear
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* ABA 5: CADASTROS OPERACIONAIS CONFIGURÁVEIS PELA TELA */}
        {!loading && tab === "cadastros" ? (
          <section role="tabpanel" id="gestor-panel-cadastros" tabIndex={0} aria-labelledby="gestor-tab-cadastros" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: "16px" }}>
            {/* Frota */}
            <form onSubmit={handleCreateVehicle} className="a2-card" style={{ display: "grid", gap: "10px", alignContent: "start" }}>
              <h3 style={{ margin: 0, fontSize: "16px" }}>1. Frota (Placas e eixos)</h3>
              <input className="abba-input" required aria-label="Placa do veículo" placeholder="Placa (ex.: ABC1D23)" value={newPlate} onChange={(e) => setNewPlate(e.target.value)} />
              <input className="abba-input" required aria-label="Modelo do veículo" placeholder="Modelo (ex.: Scania R440)" value={newModel} onChange={(e) => setNewModel(e.target.value)} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <select aria-label="Tipo de carroceria" className="abba-input" value={newBodyType} onChange={(e) => setNewBodyType(e.target.value)}>
                  <option value="UTILITARIO">Utilitário</option>
                  <option value="CARROCERIA">Carroceria</option>
                  <option value="SIDER">Sider</option>
                  <option value="BAU">Baú</option>
                  <option value="PLATAFORMA">Plataforma</option>
                </select>
                <input className="abba-input" type="number" min="2" max="9" required aria-label="Número de eixos" placeholder="Eixos" value={newAxles} onChange={(e) => setNewAxles(e.target.value)} />
              </div>
              <input className="abba-input" type="number" aria-label="Capacidade em kg (opcional)" placeholder="Capacidade (kg) — opcional" value={newCapKg} onChange={(e) => setNewCapKg(e.target.value)} />
              <input className="abba-input" aria-label="Código do rastreador (opcional)" placeholder="Código do rastreador (opcional)" value={newTrackerId} onChange={(e) => setNewTrackerId(e.target.value)} />
              <Button type="submit" variant="a2-primary" fullWidth>Cadastrar veículo</Button>
              <div style={{ fontSize: "12px", color: "var(--abba-on-dark-75)", display: "grid", gap: "4px" }}>
                {vehicles.length === 0 ? "Nenhum veículo cadastrado." : vehicles.map((v) => (
                  <div key={v.id}>• {v.plate} — {v.model} ({v.axles} eixos)</div>
                ))}
              </div>
            </form>

            {/* Tarifas por eixo */}
            <form onSubmit={handleUpsertTariff} className="a2-card" style={{ display: "grid", gap: "10px", alignContent: "start" }}>
              <h3 style={{ margin: 0, fontSize: "16px" }}>2. Tarifa (Custo/km por eixo)</h3>
              <input className="abba-input" type="number" min="2" max="9" required aria-label="Número de eixos da tarifa" placeholder="Nº de eixos" value={tariffAxles} onChange={(e) => setTariffAxles(e.target.value)} />
              <input className="abba-input" type="number" step="0.01" min="0.01" required aria-label="Custo por km em reais" placeholder="Custo por km (R$)" value={tariffCost} onChange={(e) => setTariffCost(e.target.value)} />
              <Button type="submit" variant="a2-primary" fullWidth>Salvar tarifa do eixo</Button>
              <div style={{ fontSize: "12px", color: "var(--abba-on-dark-75)", display: "grid", gap: "4px" }}>
                {tariffs.length === 0 ? "Nenhuma tarifa cadastrada." : tariffs.map((t) => (
                  <div key={t.id}>• {t.axles} eixos → R$ {t.cost_per_km}/km</div>
                ))}
              </div>
            </form>

            {/* Regiões e Cerca Virtual */}
            <form onSubmit={handleCreateRegion} className="a2-card" style={{ display: "grid", gap: "10px", alignContent: "start" }}>
              <h3 style={{ margin: 0, fontSize: "16px" }}>3. Regiões e Cerca Virtual</h3>
              <input className="abba-input" required aria-label="Nome da região" placeholder="Nome da região (ex.: RMC Campinas)" value={regionName} onChange={(e) => setRegionName(e.target.value)} />
              <input className="abba-input" type="number" step="0.001" required aria-label="Fator regional" placeholder="Fator regional (ex.: 1.150)" value={regionFactor} onChange={(e) => setRegionFactor(e.target.value)} />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
                <input className="abba-input" type="number" step="0.0001" aria-label="Latitude do centro da cerca" placeholder="Centro Lat" value={regionLat} onChange={(e) => setRegionLat(e.target.value)} />
                <input className="abba-input" type="number" step="0.0001" aria-label="Longitude do centro da cerca" placeholder="Centro Lng" value={regionLng} onChange={(e) => setRegionLng(e.target.value)} />
              </div>
              <input className="abba-input" type="number" step="0.5" aria-label="Raio da cerca em km" placeholder="Raio da cerca (km)" value={regionRadius} onChange={(e) => setRegionRadius(e.target.value)} />
              <Button type="submit" variant="a2-primary" fullWidth>Cadastrar região</Button>
              <div style={{ fontSize: "12px", color: "var(--abba-on-dark-75)", display: "grid", gap: "4px" }}>
                {regions.length === 0 ? "Nenhuma região cadastrada." : regions.map((r) => (
                  <div key={r.id}>• {r.name} (fator {r.region_factor}{r.radius_km ? `, raio ${r.radius_km} km` : ""})</div>
                ))}
              </div>
            </form>

            {/* Limites de Alerta e Retenção LGPD */}
            {settings ? (
              <form onSubmit={handleSaveSettings} className="a2-card" style={{ display: "grid", gap: "10px", alignContent: "start" }}>
                <h3 style={{ margin: 0, fontSize: "16px" }}>4. Limites de Alerta e LGPD</h3>
                <label className="abba-field">
                  <span className="a2-metric-label">Parado demais (minutos)</span>
                  <input className="abba-input" type="number" min="5" value={settings.max_stopped_minutes} onChange={(e) => setSettings({ ...settings, max_stopped_minutes: Number(e.target.value) })} />
                </label>
                <label className="abba-field">
                  <span className="a2-metric-label">Salto impossível (km/h)</span>
                  <input className="abba-input" type="number" min="80" value={settings.max_jump_kmh} onChange={(e) => setSettings({ ...settings, max_jump_kmh: Number(e.target.value) })} />
                </label>
                <label className="abba-field">
                  <span className="a2-metric-label">Sem sinal GPS (minutos)</span>
                  <input className="abba-input" type="number" min="5" value={settings.gps_signal_timeout_minutes} onChange={(e) => setSettings({ ...settings, gps_signal_timeout_minutes: Number(e.target.value) })} />
                </label>
                <label className="abba-field">
                  <span className="a2-metric-label">Retenção trilha GPS LGPD (dias)</span>
                  <input className="abba-input" type="number" min="7" value={settings.gps_retention_days} onChange={(e) => setSettings({ ...settings, gps_retention_days: Number(e.target.value) })} />
                </label>
                <label className="abba-field">
                  <span className="a2-metric-label">Integração com rastreador (opcional)</span>
                  <input className="abba-input" aria-label="Provedor de rastreador (opcional)" placeholder="Não configurada (opcional)" value={settings.tracker_api_provider} onChange={(e) => setSettings({ ...settings, tracker_api_provider: e.target.value })} />
                </label>
                <Button type="submit" variant="a2-primary" fullWidth>Salvar limites</Button>
              </form>
            ) : null}
          </section>
        ) : null}

        {/* ABA 6: RELATÓRIOS CSV/PDF & AUDITORIA */}
        {!loading && tab === "relatorios" ? (
          <section role="tabpanel" id="gestor-panel-relatorios" tabIndex={0} aria-labelledby="gestor-tab-relatorios" style={{ display: "grid", gap: "18px" }}>
            <div className="a2-card" style={{ display: "grid", gap: "12px" }}>
              <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 800 }}>
                Relatório auditável de custos (CSV e PDF)
              </h2>
              <p style={{ margin: 0, fontSize: "12px", color: "var(--abba-on-dark-78)" }}>
                Fórmula oficial: <strong>distância × custo/km do eixo × fator da região</strong>
              </p>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", alignItems: "center" }}>
                <input
                  className="abba-input"
                  style={{ maxWidth: "180px" }}
                  aria-label="Filtrar relatório por placa" placeholder="Filtrar placa..."
                  value={filterPlate}
                  onChange={(e) => setFilterPlate(e.target.value)}
                />
                <input
                  className="abba-input"
                  style={{ maxWidth: "220px" }}
                  aria-label="Filtrar relatório por cliente" placeholder="Filtrar cliente..."
                  value={filterCustomer}
                  onChange={(e) => setFilterCustomer(e.target.value)}
                />
                <Button variant="a2-ghost" onClick={handleFilterReport}>
                  Aplicar filtro
                </Button>
                <Button variant="a2-primary" onClick={() => handleExportReport("csv")}>
                  Baixar CSV
                </Button>
                <Button variant="a2-primary" onClick={() => handleExportReport("pdf")}>
                  Baixar PDF
                </Button>
                <Button variant="a2-primary" onClick={() => handleExportRouteBi("xlsx")}>Power BI XLSX</Button>
                <Button variant="a2-ghost" onClick={() => handleExportRouteBi("csv")}>Trilha CSV</Button>
              </div>

              {report?.data_lineage ? (
                <p style={{ margin: 0, fontSize: "12px", color: "var(--abba-on-dark-74)" }}>
                  Fonte: {report.data_lineage.source} · Período: {report.data_lineage.period.from ? new Date(report.data_lineage.period.from).toLocaleDateString("pt-BR") : "sem viagens"} até {report.data_lineage.period.to ? new Date(report.data_lineage.period.to).toLocaleDateString("pt-BR") : "—"} · {freshnessLabel(report.data_lineage.freshness.age_seconds, report.data_lineage.freshness.latest_data_at)} · Gerado às {new Date(report.data_lineage.freshness.generated_at).toLocaleTimeString("pt-BR")}
                  {report.data_lineage.completeness ? ` · Com custo calculado: ${report.data_lineage.completeness.trips_with_calculated_cost}/${report.data_lineage.completeness.trips_total} viagens` : ""}
                  <br />Linhagem: {report.data_lineage.lineage}
                </p>
              ) : null}
              {report ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "20px", paddingTop: "8px", borderTop: "1px solid var(--abba-navy-border)" }}>
                  <div>
                    <div className="a2-metric-label">Viagens no filtro</div>
                    <div className="a2-metric-value">{report.trips_count}</div>
                  </div>
                  <div>
                    <div className="a2-metric-label">Distância total</div>
                    <div className="a2-metric-value">{report.total_distance_km} km</div>
                  </div>
                  <div>
                    <div className="a2-metric-label">Custo total auditável</div>
                    <div className="a2-metric-value" style={{ color: "var(--abba-yellow)" }}>
                      R$ {report.total_cost}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="a2-card" style={{ display: "grid", gap: "12px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                BI de rota (viagens e despesas)
              </h3>
              {routeBi ? (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "20px" }}>
                    <div><div className="a2-metric-label">Viagens</div><div className="a2-metric-value">{routeBi.totals.trips}</div></div>
                    <div><div className="a2-metric-label">Distância</div><div className="a2-metric-value">{routeBi.totals.distance_km} km</div></div>
                    <div><div className="a2-metric-label">Custo calculado</div><div className="a2-metric-value">R$ {routeBi.totals.calculated_cost}</div></div>
                    <div><div className="a2-metric-label">Despesas</div><div className="a2-metric-value" style={{ color: "var(--abba-yellow)" }}>R$ {routeBi.totals.expenses}</div></div>
                  </div>
                  {routeBi.data_lineage ? (
                    <p className="kpi-lineage">
                      Fonte: {routeBi.data_lineage.source} · {routeBi.data_lineage.period.basis} · {freshnessLabel(routeBi.data_lineage.freshness.age_seconds, routeBi.data_lineage.freshness.latest_data_at)}
                      <br />Linhagem: {routeBi.data_lineage.lineage}
                    </p>
                  ) : null}
                  {routeBi.totals.trips === 0 ? (
                    <p style={{ margin: 0, fontSize: "13px", color: "var(--abba-on-dark-74)" }}>Sem viagens ainda: o BI aparece quando a equipe registrar jornada e despesa no app.</p>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "14px", fontSize: "13px" }}>
                      <div>
                        <strong>Despesas por categoria</strong>
                        {routeBi.expenses_by_category.length === 0 ? <p style={{ color: "var(--abba-on-dark-74)" }}>Nenhuma despesa lançada.</p> : routeBi.expenses_by_category.map((r) => (
                          <div key={`${r.category}-${r.direction}`}>{r.category} ({r.direction}) · {r.items} item(ns) · R$ {r.total}</div>
                        ))}
                      </div>
                      <div>
                        <strong>Despesas por cidade</strong>
                        {routeBi.expenses_by_city.length === 0 ? <p style={{ color: "var(--abba-on-dark-74)" }}>Sem cidade nas despesas.</p> : routeBi.expenses_by_city.slice(0, 8).map((r) => (
                          <div key={r.city}>{r.city} · {r.items} item(ns) · R$ {r.total}</div>
                        ))}
                      </div>
                      <div>
                        <strong>Por caminhão</strong>
                        {routeBi.by_vehicle.map((r) => (
                          <div key={r.vehicle__plate ?? "sem-placa"}>{r.vehicle__plate ?? "Sem placa"} · {r.trips} viagem(ns) · {r.distance_km ?? "0.00"} km</div>
                        ))}
                      </div>
                      <div>
                        <strong>Série mensal</strong>
                        {routeBi.series.map((r) => (
                          <div key={r.bucket}>{new Date(r.bucket).toLocaleDateString("pt-BR", { month: "short", year: "numeric" })} · {r.trips} viagem(ns) · {r.distance_km ?? "0.00"} km</div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p style={{ margin: 0, fontSize: "13px", color: "var(--abba-on-dark-74)" }}>
                  BI de rota indisponível nesta carga (não é zero): use Atualizar ou baixe o XLSX/CSV acima.
                </p>
              )}
            </div>

            <div className="a2-card" style={{ display: "grid", gap: "10px" }}>
              <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800 }}>
                Trilha de Auditoria (quem mudou o quê e quando)
              </h3>
              {auditLogs.length === 0 ? <p style={{ margin: 0, fontSize: "13px", color: "var(--abba-on-dark-74)" }}>Nenhuma ação auditada ainda. Revelar telefone, aprovar equipe e ajustar km aparecem aqui com autor e horário.</p> : null}
              <div style={{ display: "grid", gap: "6px", maxHeight: "340px", overflowY: "auto" }}>
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      padding: "8px 10px",
                      borderRadius: "8px",
                      backgroundColor: "var(--abba-on-dark-surface)",
                      fontFamily: "var(--font-mono)",
                      fontSize: "11px",
                    }}
                  >
                    <strong style={{ color: "var(--abba-yellow)" }}>{log.action}</strong>{" "}
                    · {log.entity_type} #{log.entity_id} · por{" "}
                    {log.actor_name || "Visitante/Sistema"} ·{" "}
                    {new Date(log.created_at).toLocaleString("pt-BR")}
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}
      </main>

      {pinModalTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gestor-pin-modal-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 120,
            background: "rgba(3, 19, 38, 0.82)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <form
            onSubmit={handleConfirmResetPin}
            className="a2-card"
            style={{
              width: "100%",
              maxWidth: "420px",
              background: "var(--abba-navy-deep)",
              border: "1px solid var(--abba-cyan-bright)",
              display: "grid",
              gap: "14px",
            }}
          >
            <div>
              <span className="a2-metric-label" style={{ color: "var(--abba-yellow)" }}>
                Segurança de acesso
              </span>
              <h3 id="gestor-pin-modal-title" style={{ margin: "4px 0 0", fontSize: "19px", fontWeight: 800 }}>
                Redefinir PIN de {pinModalTarget.name}
              </h3>
              <p style={{ margin: "6px 0 0", fontSize: "12px", color: "var(--abba-on-dark-78)" }}>
                O novo PIN fica oculto na tela e encerra todas as sessões anteriores deste colaborador.
              </p>
            </div>

            <div className="abba-field">
              <label htmlFor="gestor-new-pin" className="a2-metric-label">
                Novo PIN (4 a 8 números)
              </label>
              <input
                id="gestor-new-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4,8}"
                maxLength={8}
                required
                autoComplete="new-password"
                className="abba-input"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
              />
            </div>

            <div className="abba-field">
              <label htmlFor="gestor-confirm-pin" className="a2-metric-label">
                Confirme o novo PIN
              </label>
              <input
                id="gestor-confirm-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4,8}"
                maxLength={8}
                required
                autoComplete="new-password"
                className="abba-input"
                value={pinConfirmDraft}
                onChange={(e) => setPinConfirmDraft(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
              />
            </div>

            {pinModalError ? (
              <div className="abba-alert-error" role="alert">
                <span>!</span>
                <span>{pinModalError}</span>
              </div>
            ) : null}

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
              <Button
                variant="a2-ghost"
                style={{ padding: "8px 14px", fontSize: "13px" }}
                onClick={() => {
                  setPinModalTarget(null);
                  setPinModalError(null);
                }}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="a2-primary"
                loading={pinSaving}
                style={{ padding: "8px 16px", fontSize: "13px" }}
              >
                Salvar novo PIN
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
