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

/**
 * Hero Industrial Editorial Premium: fotografia real da frota como fundo
 * full-bleed sob véu azul-marinho profundo, headline editorial com acento
 * amarelo institucional, um único CTA de cotação e a cotação guiada ao lado.
 * Inspiração de linguagem (fundo fotográfico escuro), sem copiar marca,
 * texto ou métricas de terceiros. Placas já vêm borradas no asset.
 */
export function HomeHero({ photo, quote }: HomeHeroProps) {
  const [activeRouteId, setActiveRouteId] = useState<HomeHeroRouteId>("sao-paulo");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [inView, setInView] = useState(true);
  const heroRef = useRef<HTMLElement>(null);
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
    const hero = heroRef.current;
    if (!hero || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: "120px" }
    );
    observer.observe(hero);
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
    const hero = heroRef.current;
    if (!hero) return;
    hero.style.setProperty("--parallax-x", "0px");
    hero.style.setProperty("--parallax-y", "0px");
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    if (reducedMotion || event.pointerType === "touch") return;
    const hero = heroRef.current;
    if (!hero) return;
    const rect = hero.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const relativeX = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const relativeY = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
    }
    frameRef.current = window.requestAnimationFrame(() => {
      hero.style.setProperty("--parallax-x", `${((relativeX - 0.5) * 12).toFixed(2)}px`);
      hero.style.setProperty("--parallax-y", `${((relativeY - 0.5) * 8).toFixed(2)}px`);
      frameRef.current = null;
    });
  }

  return (
    <section
      ref={heroRef}
      className={styles.hero}
      aria-labelledby="home-hero-title"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-in-view={inView ? "true" : "false"}
      onPointerMove={handlePointerMove}
      onPointerCancel={resetParallax}
      onPointerLeave={resetParallax}
    >
      <div className={styles.backdrop} aria-hidden="true">
        <Image
          src={photo.src}
          alt=""
          width={photo.width}
          height={photo.height}
          sizes="100vw"
          priority
          draggable={false}
          className={styles.backdropPhoto}
        />
        <div className={styles.backdropScrim} />
        <svg
          className={styles.routeMap}
          viewBox="0 0 640 360"
          focusable="false"
        >
          <path
            className={styles.brazilOutline}
            d="M238 42 L360 48 L512 78 L604 96 L576 150 L552 190 L526 218 L458 272 L402 334 L348 348 L310 300 L258 262 L188 212 L126 152 L116 92 L178 54 Z"
          />
          {HOME_HERO_ROUTES.map((route) => (
            <path
              key={route.id}
              d={route.path}
              className={
                route.id === activeRouteId ? styles.routeLineActive : styles.routeLine
              }
            />
          ))}
          {HOME_HERO_ROUTES.map((route) => (
            <circle
              key={route.id}
              cx={route.x}
              cy={route.y}
              r={route.id === activeRouteId ? 6 : 4}
              className={
                route.id === activeRouteId
                  ? styles.destinationDotActive
                  : styles.destinationDot
              }
            />
          ))}
          <circle className={styles.hubPulse} cx="356" cy="252" r="16" />
          <circle className={styles.hubDot} cx="356" cy="252" r="6" />
        </svg>
      </div>

      <div className={`abba-container ${styles.grid}`}>
        <div className={styles.copy}>
          <p className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            24h · TIC Campinas/SP · Todo o Brasil
          </p>
          <h1 id="home-hero-title" className={styles.title}>
            Transporte de cargas em que{" "}
            <span className={styles.titleAccent}>Campinas confia.</span>
          </h1>
          <p className={styles.lead}>
            Frota própria de pequeno, médio e grande porte — carroceria, sider,
            baú e plataforma, com empilhadeira na operação. Organize origem,
            destino, carga e data antes do WhatsApp.
          </p>

          <div className={styles.actions}>
            <a href="#cotacao" className={styles.primaryAction}>
              <span>Fazer cotação guiada</span>
              <span aria-hidden="true">→</span>
            </a>
            <span className={styles.actionNote}>
              Sem compromisso · Atendimento 24 horas
            </span>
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

          <p className={styles.photoCredit}>
            <span className={styles.fleetBadge}>Frota real Abba Log</span>
            {photo.label}
          </p>
        </div>

        <div className={styles.quote}>{quote}</div>
      </div>

      <div className={`abba-container ${styles.routeBar}`}>
        <div className={styles.routeReadout} aria-live="polite">
          <span className={styles.routeKicker}>Rota em destaque</span>
          <strong>
            Campinas/SP → {activeRoute.city}/{activeRoute.uf}
          </strong>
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
          Ver rota Campinas → {activeRoute.city}
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
