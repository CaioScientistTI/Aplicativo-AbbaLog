"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/design-system/Button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallCard() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<
    "standalone" | "ios-safari" | "ios-other" | "android" | "desktop"
  >("desktop");
  const [swReady, setSwReady] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then(() => setSwReady(true))
        .catch(() => setSwReady(false));
    }

    const ua = navigator.userAgent || "";
    const isIos =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as unknown as { standalone?: boolean }).standalone);

    const onOnline=()=>setOnline(true); const onOffline=()=>setOnline(false); window.addEventListener("online",onOnline); window.addEventListener("offline",onOffline);
    queueMicrotask(() => { setOnline(navigator.onLine);
      if (isStandalone) {
        setPlatform("standalone");
      } else if (isIos) {
        const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
        setPlatform(isSafari ? "ios-safari" : "ios-other");
      } else if (isAndroid) {
        setPlatform("android");
      } else {
        setPlatform("desktop");
      }
    });

    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      setDeferredPrompt(ev as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstall); window.removeEventListener("online",onOnline); window.removeEventListener("offline",onOffline);
  }, []);

  async function handleAndroidInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstallFeedback("Aplicativo instalado na tela inicial!");
      setPlatform("standalone");
    }
    setDeferredPrompt(null);
  }

  return (
    <div className="a2-card" style={{ display: "grid", gap: "10px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <span className="a2-metric-label">Instalar no celular (Android &amp; Apple)</span>
        <span
          className="abba-badge"
          style={{
            backgroundColor: swReady
              ? "rgba(33,134,90,0.22)"
              : "rgba(255,255,255,0.1)",
            color: swReady ? "var(--abba-success-on-dark)" : "var(--abba-on-dark)",
          }}
        >
          {online ? (swReady ? "Online · offline pronto" : "Online") : "Offline · fila no aparelho"}
        </span>
      </div>

      {platform === "standalone" ? (
        <p style={{ margin: 0, fontSize: "12px", color: "var(--abba-success-on-dark)", fontWeight: 700 }}>
          ✓ App Abba Log rodando instalado na tela inicial.
        </p>
      ) : deferredPrompt ? (
        <>
          <p style={{ margin: 0, fontSize: "12px", color: "rgba(255,255,255,0.8)" }}>
            Instale com 1 toque para abrir em tela cheia com o ícone oficial da
            Abba Log e fila offline.
          </p>
          <Button variant="a2-primary" fullWidth onClick={handleAndroidInstall}>
            Instalar App Abba Log agora
          </Button>
        </>
      ) : platform === "ios-safari" || platform === "ios-other" ? (
        <div style={{ display: "grid", gap: "6px", fontSize: "12px", color: "rgba(255,255,255,0.84)", lineHeight: 1.5 }}>
          <strong style={{ color: "var(--abba-yellow)" }}>
            Como instalar no iPhone / iPad (Apple iOS):
          </strong>
          {platform === "ios-other" ? (
            <span>
              1. Abra este link no navegador <strong>Safari</strong> do iPhone.
            </span>
          ) : null}
          <span>
            {platform === "ios-other" ? "2." : "1."} Toque no botão{" "}
            <strong>Compartilhar</strong> na barra inferior do Safari.
          </span>
          <span>
            {platform === "ios-other" ? "3." : "2."} Role e toque em{" "}
            <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong> e depois em{" "}
            <strong>Adicionar</strong>.
          </span>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "6px", fontSize: "12px", color: "var(--abba-on-dark-78)", lineHeight: 1.5 }}>
          <span>
            <strong>Android (Chrome):</strong> toque no menu do navegador{" "}
            → <strong>Instalar aplicativo</strong> (ou{" "}
            <em>Adicionar à tela inicial</em>).
          </span>
          {platform === "desktop" ? <span><strong>Apple iPhone (Safari):</strong> toque em <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong>.</span> : null}
        </div>
      )}

      {installFeedback ? (
        <div style={{ fontSize: "12px", color: "var(--abba-success-on-dark)", fontWeight: 700 }}>
          {installFeedback}
        </div>
      ) : null}
    </div>
  );
}
