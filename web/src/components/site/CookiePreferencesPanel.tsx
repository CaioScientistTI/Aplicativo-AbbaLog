"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/design-system/Button";
import {
  getConsentPreferences,
  saveConsentPreferences,
} from "@/lib/attribution";

function subscribeConsent(callback: () => void) {
  window.addEventListener("abbalog:consent-updated", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("abbalog:consent-updated", callback);
    window.removeEventListener("storage", callback);
  };
}

function getConsentSnapshot(): string {
  const prefs = getConsentPreferences();
  if (!prefs) return "0:0";
  return `${prefs.analytics ? 1 : 0}:${prefs.advertising ? 1 : 0}`;
}

export function CookiePreferencesPanel() {
  const storedKey = useSyncExternalStore(
    subscribeConsent,
    getConsentSnapshot,
    () => "0:0"
  );
  const [storedAnalytics, storedAdvertising] = storedKey
    .split(":")
    .map((v) => v === "1");

  const [draft, setDraft] = useState<{
    analytics: boolean;
    advertising: boolean;
  } | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const analytics = draft ? draft.analytics : storedAnalytics;
  const advertising = draft ? draft.advertising : storedAdvertising;

  function handleSave(nextAnalytics: boolean, nextAdvertising: boolean) {
    saveConsentPreferences({
      analytics: nextAnalytics,
      advertising: nextAdvertising,
    });
    setDraft(null);
    setSavedMsg("Preferências salvas e aplicadas ao modo de consentimento.");
  }

  return (
    <div className="s1-fact-card" style={{ display: "grid", gap: "var(--space-4)" }}>
      <div className="abba-label">Gerenciar preferências de cookies</div>

      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "var(--text-sm)" }}>
        <input type="checkbox" checked disabled style={{ marginTop: "4px" }} />
        <span>
          <strong>Essenciais (sempre ativos):</strong> funcionamento da cotação
          guiada, armazenamento da sua escolha de consentimento e segurança básica.
        </span>
      </label>

      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "var(--text-sm)", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={analytics}
          onChange={(e) => {
            setDraft({ analytics: e.target.checked, advertising });
            setSavedMsg(null);
          }}
          style={{ marginTop: "4px" }}
        />
        <span>
          <strong>Análise e desempenho (GA4):</strong> ajuda a medir etapas da
          cotação e melhorar a velocidade do site.
        </span>
      </label>

      <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "var(--text-sm)", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={advertising}
          onChange={(e) => {
            setDraft({ analytics, advertising: e.target.checked });
            setSavedMsg(null);
          }}
          style={{ marginTop: "4px" }}
        />
        <span>
          <strong>Publicidade e atribuição (Google Ads):</strong> permite medir
          conversões de campanhas com consentimento explícito.
        </span>
      </label>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
        <Button
          variant="s1-primary"
          onClick={() => handleSave(analytics, advertising)}
        >
          Salvar minhas escolhas
        </Button>
        <Button variant="s1-subtle" onClick={() => handleSave(false, false)}>
          Recusar opcionais
        </Button>
        <Button variant="s1-outline" onClick={() => handleSave(true, true)}>
          Aceitar todos
        </Button>
      </div>

      {savedMsg ? (
        <p style={{ margin: 0, fontSize: "var(--text-xs)", color: "var(--abba-success)", fontWeight: 700 }} role="status">
          {savedMsg}
        </p>
      ) : null}
    </div>
  );
}
