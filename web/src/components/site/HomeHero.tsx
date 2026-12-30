"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  HOME_HERO_ROUTES,
  type HomeHeroRouteId,
} from "@/lib/home-hero-routes";
import styles from "./HomeHero.module.css";

interface FleetPhoto {
  src: string;
  alt: string;
  label: string;
  width: number;
  height: number;
}

interface HomeHeroProps {
  photo: FleetPhoto;
  quote: ReactNode;
}

export function HomeHero({ photo, quote }: HomeHeroProps) {
  const [activeRouteId, setActiveRouteId] = useState<HomeHeroRouteId>("sao-paulo");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visualInView, setVisualInView] = useState(true);
  const visualRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number | null>(null);

  const activeRoute =
    HOME_HERO_ROUTES.find((route) => route.id === activeRouteId) ?? HOME_HERO_ROUTES[0];

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const visual = visualRef.current;
    if (!visual || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisualInView(entry.isIntersecting),
      { rootMargin: "120px" }
    );
    observer.observe(visual);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
      }
    },
    []
  );

  function resetParallax() {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const visual = visualRef.current;
    if (!visual) return;
    visual.style.setProperty("--pointer-x", "50%");
    visual.style.setProperty("--pointer-y", "50%");
    visual.style.setProperty("--parallax-x", "0px");
    visual.style.setProperty("--parallax-y", "0px");
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (reducedMotion) return;
    if (event.pointerType === "touch") return;

    const visual = visualRef.current;
    if (!visual) return;

    const rect = visual.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const relativeX = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width)
    );
    const relativeY = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height)
    );

    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
    }

    frameRef.current = window.requestAnimationFrame(() => {
      visual.style.setProperty("--pointer-x", `${relativeX * 100}%`);
      visual.style.setProperty("--pointer-y", `${relativeY * 100}%`);
      visual.style.setProperty(
        "--parallax-x",
        `${((relativeX - 0.5) * 14).toFixed(2)}px`
      );
      visual.style.setProperty(
        "--parallax-y",
        `${((relativeY - 0.5) * 10).toFixed(2)}px`
      );
      frameRef.current = null;
    });
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    handlePointerMove(event);
  }

  return (
    <section className={styles.hero} aria-labelledby="home-hero-title">
      <div className={`abba-container ${styles.grid}`}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>
            Terminal Intermodal de Cargas (TIC) · Campinas/SP · Atendimento 24
            horas
          </p>
          <h1 id="home-hero-title" className={styles.title}>
            Transporte de cargas em Campinas, com rota e cotação sob controle.
          </h1>
          <p className={styles.lead}>
            Transporte de cargas e logística com frota própria de pequeno,
            médio e grande porte — carroceria, sider, baú e plataforma.
            Organize origem, destino, carga e data antes do WhatsApp.
          </p>

          <div className={styles.actions}>
            <a href="#cotacao" className={styles.primaryAction}>
              <span>Fazer cotação guiada</span>
              <span aria-hidden="true">→</span>
            </a>
            <Link href="/frota" className={styles.secondaryAction}>
              Conhecer a frota real
            </Link>
          </div>

          <dl className={styles.proofs}>
            <div>
              <dt>Base operacional</dt>
              <dd>TIC · Campinas/SP</dd>
            </div>
            <div>
              <dt>Atendimento</dt>
              <dd>24 horas por dia</dd>
            </div>
            <div>
              <dt>Abrangência</dt>
              <dd>Todo o Brasil</dd>
            </div>
          </dl>
        </div>

        <div className={styles.quote}>{quote}</div>

        <div
          ref={visualRef}
          className={styles.visual}
          data-reduced-motion={reducedMotion ? "true" : "false"}
          data-in-view={visualInView ? "true" : "false"}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerCancel={resetParallax}
          onPointerLeave={resetParallax}
        >
          <figure className={styles.photoFigure}>
            <Image
              src={photo.src}
              alt={photo.alt}
              width={photo.width}
              height={photo.height}
              sizes="(max-width: 920px) calc(100vw - 40px), 577px"
              draggable={false}
              className={styles.photo}
            />
            <figcaption className={styles.visualCaption}>
              <span className={styles.fleetBadge}>Frota real Abba Log</span>
              <span>{photo.label}</span>
            </figcaption>
          </figure>
          <div className={styles.photoScrim} aria-hidden="true" />
          <div className={styles.pointerGlow} aria-hidden="true" />

          <svg
            className={styles.routeMap}
            viewBox="0 0 640 360"
            aria-hidden="true"
            focusable="false"
          >
            <path
              className={styles.brazilOutline}
              d="M238 42 L360 48 L512 78 L604 96 L576 150 L552 190 L526 218 L458 272 L402 334 L348 348 L310 300 L258 262 L188 212 L126 152 L116 92 L178 54 Z"
            />
            <g className={styles.routeLines}>
              {HOME_HERO_ROUTES.map((route) => (
                <path
                  key={route.id}
                  d={route.path}
                  className={
                    route.id === activeRouteId
                      ? styles.routeLineActive
                      : styles.routeLine
                  }
                />
              ))}
            </g>
            <g className={styles.destinationDots}>
              {HOME_HERO_ROUTES.map((route) => (
                <circle
                  key={route.id}
                  cx={route.x}
                  cy={route.y}
                  r={route.id === activeRouteId ? 7 : 4.5}
                  className={
                    route.id === activeRouteId
                      ? styles.destinationDotActive
                      : styles.destinationDot
                  }
                />
              ))}
            </g>
            <circle className={styles.hubPulse} cx="356" cy="252" r="18" />
            <circle className={styles.hubDot} cx="356" cy="252" r="7" />
            <text className={styles.hubLabel} x="274" y="238">
              Campinas · TIC
            </text>
            <text
              className={styles.destinationLabel}
              x={activeRoute.x}
              y={activeRoute.y - 16}
              textAnchor="middle"
            >
              {activeRoute.city}/{activeRoute.uf}
            </text>
          </svg>

          <div className={styles.routePanel}>
            <div className={styles.routeReadout} aria-live="polite">
              <span className={styles.routeKicker}>Rota em destaque</span>
              <strong>
                Campinas/SP → {activeRoute.city}/{activeRoute.uf}
              </strong>
              <span>{activeRoute.note}</span>
            </div>

            <div
              className={styles.routeChips}
              role="group"
              aria-label="Escolher destino em destaque"
            >
              {HOME_HERO_ROUTES.map((route) => (
                <button
                  key={route.id}
                  type="button"
                  className={
                    route.id === activeRouteId
                      ? `${styles.routeChip} ${styles.routeChipActive}`
                      : styles.routeChip
                  }
                  aria-pressed={route.id === activeRouteId}
                  onClick={() => setActiveRouteId(route.id)}
                >
                  {route.city}/{route.uf}
                </button>
              ))}
            </div>

            <Link href={activeRoute.href} className={styles.routeLink}>
              Cotar Campinas → {activeRoute.city}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
