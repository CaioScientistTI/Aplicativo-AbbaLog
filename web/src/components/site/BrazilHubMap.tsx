"use client";

import { useEffect, useRef, useState } from "react";
import {
  BRAZIL_OUTLINE,
  HUB_CAMPINAS,
  HUB_DESTINATIONS,
  brazilOutlinePath,
  fallbackLabel,
  projectBrazil,
} from "@/lib/brazil-hub-map";
import { OSM_ATTRIBUTION, OSM_TILE_URL } from "@/lib/map-trail";

/** Leaflet não aceita var(): resolve o token CSS em runtime (fonte única). */
function tokenColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

const FALLBACK_W = 420;
const FALLBACK_H = 400;

/**
 * Fallback sem tiles (SSR, offline ou erro do OpenStreetMap):
 * contorno do Brasil projetado de coordenadas reais + rotas do hub.
 */
function BrazilFallback() {
  const hub = projectBrazil(HUB_CAMPINAS.lat, HUB_CAMPINAS.lng, FALLBACK_W, FALLBACK_H);
  return (
    <svg
      viewBox={`0 0 ${FALLBACK_W} ${FALLBACK_H}`}
      role="img"
      aria-label="Mapa do Brasil com rotas rodoviárias saindo do hub TIC Campinas/SP para as principais capitais e corredores atendidos"
      style={{ width: "100%", height: "100%", display: "block" }}
      preserveAspectRatio="xMidYMid meet"
    >
      <path
        d={brazilOutlinePath(FALLBACK_W, FALLBACK_H)}
        fill="var(--abba-navy-surface)"
        stroke="var(--abba-cyan-bright)"
        strokeOpacity="0.55"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <g stroke="var(--abba-yellow)" strokeWidth="1.3" strokeDasharray="4 4" opacity="0.8" fill="none">
        {HUB_DESTINATIONS.map((city) => {
          const p = projectBrazil(city.lat, city.lng, FALLBACK_W, FALLBACK_H);
          const mx = (hub.x + p.x) / 2;
          const my = (hub.y + p.y) / 2 - 14;
          return <path key={city.name} d={`M${hub.x} ${hub.y} Q${mx} ${my} ${p.x} ${p.y}`} />;
        })}
      </g>
      <g fill="var(--abba-cyan-bright)">
        {HUB_DESTINATIONS.map((city) => {
          const p = projectBrazil(city.lat, city.lng, FALLBACK_W, FALLBACK_H);
          return <circle key={city.name} cx={p.x} cy={p.y} r="3.2" />;
        })}
      </g>
      <circle cx={hub.x} cy={hub.y} r="11" fill="var(--abba-yellow)" fillOpacity="0.22" />
      <circle cx={hub.x} cy={hub.y} r="5" fill="var(--abba-yellow)" />
      <g
        fontFamily="var(--font-body)"
        fontSize="12.5"
        fontWeight="600"
        fill="var(--abba-map-label)"
      >
        {HUB_DESTINATIONS.filter((city) => city.label).map((city) => {
          const label = fallbackLabel(city, FALLBACK_W, FALLBACK_H);
          return (
            <text key={city.name} x={label.x} y={label.y} textAnchor={label.anchor}>
              {city.shortLabel ?? city.name}
            </text>
          );
        })}
        {(() => {
          const label = fallbackLabel(HUB_CAMPINAS, FALLBACK_W, FALLBACK_H);
          return (
            <text x={label.x} y={label.y} textAnchor={label.anchor} fill="var(--abba-yellow)" fontWeight="700">
              Campinas (TIC)
            </text>
          );
        })()}
      </g>
    </svg>
  );
}

/**
 * Mapa real (OpenStreetMap/Leaflet, sem chave) carregado só quando entra
 * na tela. Sem tiles/offline, o fallback SVG correto continua visível.
 */
export function BrazilHubMap() {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [tilesReady, setTilesReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || failed) return;
    let cancelled = false;
    let map: import("leaflet").Map | undefined;

    const start = () => {
      import("leaflet")
        .then((L) => {
          if (cancelled || !mapRef.current) return;
          map = L.map(mapRef.current, {
            scrollWheelZoom: false,
            dragging: false,
            doubleClickZoom: false,
            touchZoom: false,
            zoomControl: true,
            zoomSnap: 0.25,
            zoomDelta: 0.5,
            attributionControl: true,
            minZoom: 3,
            maxZoom: 8,
            maxBounds: [
              [-36, -76],
              [8, -32],
            ],
            maxBoundsViscosity: 0.8,
          });
          const leafletMap = map;
          let tilesLoaded = 0;
          let tileErrors = 0;
          L.tileLayer(OSM_TILE_URL, { maxZoom: 8, attribution: OSM_ATTRIBUTION })
            .on("tileload", () => {
              tilesLoaded += 1;
              if (!cancelled) setTilesReady(true);
            })
            .on("tileerror", () => {
              // Um tile falho não mata o mapa: só falha se nada carregar.
              tileErrors += 1;
              if (!cancelled && tilesLoaded === 0 && tileErrors >= 4) {
                setTilesReady(false);
                setFailed(true);
              }
            })
            .addTo(leafletMap);

          const yellow = tokenColor("--abba-yellow", "#ffd400");
          const navy = tokenColor("--abba-navy", "#06264d");
          const cyan = tokenColor("--abba-cyan", "#0877b8");

          // Contorno do Brasil sobre os tiles: reforça a malha nacional.
          L.polygon(
            BRAZIL_OUTLINE.map(([lat, lng]) => [lat, lng] as [number, number]),
            { color: cyan, weight: 1.4, fillColor: navy, fillOpacity: 0.08 },
          ).addTo(leafletMap);

          for (const city of HUB_DESTINATIONS) {
            L.polyline(
              [
                [HUB_CAMPINAS.lat, HUB_CAMPINAS.lng],
                [city.lat, city.lng],
              ],
              { color: yellow, weight: 1.6, dashArray: "5 5", opacity: 0.85 },
            ).addTo(leafletMap);
            const marker = L.circleMarker([city.lat, city.lng], {
              radius: 4.5,
              color: navy,
              weight: 1.4,
              fillColor: cyan,
              fillOpacity: 1,
            }).addTo(leafletMap);
            if (city.label) {
              const side = city.labelSide ?? "right";
              // Em tela estreita, SP/Curitiba viram tooltip sob toque/clique:
              // permanente colidiria com o hub no cluster Sudeste.
              const narrow = (frameRef.current?.clientWidth ?? 999) < 400;
              const permanent =
                city.leafletPermanent !== false &&
                !(narrow && (city.name === "São Paulo" || city.name === "Curitiba"));
              marker.bindTooltip(city.shortLabel ?? city.name, {
                permanent,
                direction: side,
                offset: side === "left" ? [-6, 0] : side === "right" ? [6, 0] : [0, side === "top" ? -6 : 6],
                className: "abba-map-tooltip",
              });
            }
          }

          L.circleMarker([HUB_CAMPINAS.lat, HUB_CAMPINAS.lng], {
            radius: 8,
            color: navy,
            weight: 2,
            fillColor: yellow,
            fillOpacity: 1,
          })
            .addTo(leafletMap)
            .bindTooltip("Campinas", {
              permanent: true,
              direction: "left",
              offset: [-8, 0],
              className: "abba-map-tooltip abba-map-tooltip--hub",
            });

          leafletMap.fitBounds(
            L.latLngBounds(BRAZIL_OUTLINE.map(([lat, lng]) => [lat, lng] as [number, number])),
            { padding: [10, 10] },
          );
          // Zoom-out abaixo do enquadramento recriaria colisão de rótulos.
          leafletMap.setMinZoom(leafletMap.getZoom());
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    };

    if (typeof IntersectionObserver === "undefined") {
      start();
      return () => {
        cancelled = true;
        map?.remove();
      };
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          start();
        }
      },
      { rootMargin: "240px" },
    );
    observer.observe(frame);
    return () => {
      cancelled = true;
      observer.disconnect();
      map?.remove();
    };
  }, [failed]);

  return (
    <div
      style={{
        backgroundColor: "var(--abba-navy-deep)",
        borderRadius: "var(--radius-xl)",
        padding: "var(--space-6)",
        color: "var(--abba-white)",
        border: "1px solid var(--abba-navy-border)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          marginBottom: "var(--space-4)",
          flexWrap: "wrap",
        }}
      >
        <span className="abba-badge abba-badge--yellow">Hub TIC Campinas/SP</span>
        <span
          style={{
            fontFamily: "var(--font-body)",
            fontSize: "12px",
            fontWeight: 600,
            letterSpacing: "0.04em",
            color: "var(--abba-on-dark-78)",
          }}
        >
          Malha nacional · 24h
        </span>
      </div>

      <div
        ref={frameRef}
        style={{
          position: "relative",
          height: "min(420px, 92vw)",
          borderRadius: "var(--radius-lg, 16px)",
          overflow: "hidden",
          background: "var(--abba-navy-surface)",
        }}
      >
        {!tilesReady || failed ? (
          <div style={{ position: "absolute", inset: 0, padding: "10px" }}>
            <BrazilFallback />
          </div>
        ) : null}
        {!failed ? (
          <div
            ref={mapRef}
            role="region"
            aria-label="Mapa OpenStreetMap do Brasil com rotas do hub TIC Campinas/SP para as principais capitais e corredores atendidos"
            aria-hidden={!tilesReady}
            style={{
              position: "absolute",
              inset: 0,
              opacity: tilesReady ? 1 : 0,
              visibility: tilesReady ? "visible" : "hidden",
              transition: "opacity 320ms ease",
            }}
          />
        ) : null}
        <ul className="sr-only">
          <li>Hub: Campinas (TIC)/SP</li>
          {HUB_DESTINATIONS.map((city) => (
            <li key={city.name}>
              Rota Campinas para {city.name}/{city.uf}
            </li>
          ))}
        </ul>
      </div>

      <p style={{ margin: "12px 0 0", fontSize: "12.5px", color: "var(--abba-on-dark-75)", lineHeight: 1.55 }}>
        Saída estratégica do Terminal Intermodal de Cargas (TIC) em Campinas/SP com
        atendimento rodoviário para todo o território nacional.
        {failed ? " Mapa interativo indisponível agora; rotas ilustradas acima." : ""}
      </p>
    </div>
  );
}
