"use client";

import { useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/design-system/BrandLogo";

const NAV_LINKS = [
  { href: "/servicos/transporte-de-cargas", label: "Cargas" },
  { href: "/servicos/armazenagem", label: "Armazenagem" },
  { href: "/servicos/mudancas", label: "Mudanças" },
  { href: "/frota", label: "Frota" },
  { href: "/sobre", label: "Sobre" },
  { href: "/contato", label: "Contato" },
];

export function SiteHeader({ ctaHref = "/#cotacao" }: { ctaHref?: string }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="s1-header">
      <div className="abba-container s1-header__inner">
        <Link href="/" aria-label="Abba Log Transportes — Página inicial">
          <BrandLogo variant="s1" priority />
        </Link>

        <nav className="s1-nav" aria-label="Navegação principal">
          {NAV_LINKS.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <Link
            href="/app"
            style={{
              padding: "5px 10px",
              borderRadius: "var(--radius-sm)",
              border: "1.5px solid rgba(6,38,77,0.3)",
              fontSize: "12px",
            }}
          >
            App Equipe
          </Link>
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Link href={ctaHref} className="abba-btn abba-btn--s1-primary">
            <span className="desk-only">Solicitar orçamento</span>
            <span className="mob-only">Orçamento</span>
            <span className="abba-btn__arrow" aria-hidden="true">
              →
            </span>
          </Link>

          <button
            type="button"
            className="mob-only"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            style={{
              width: "42px",
              height: "42px",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "var(--radius-md)",
              border: "2px solid rgba(6,38,77,0.35)",
              background: "transparent",
              color: "var(--abba-navy)",
              fontWeight: 800,
              fontSize: "18px",
              cursor: "pointer",
            }}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          aria-label="Menu móvel"
          style={{
            borderTop: "1px solid var(--abba-yellow-divider)",
            backgroundColor: "var(--abba-yellow)",
            padding: "var(--space-4) var(--space-5) var(--space-5)",
          }}
        >
          <div style={{ display: "grid", gap: "10px" }}>
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                style={{
                  fontWeight: 800,
                  color: "var(--abba-navy)",
                  padding: "8px 0",
                  borderBottom: "1px solid rgba(6,38,77,0.1)",
                }}
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/app"
              onClick={() => setMenuOpen(false)}
              style={{
                fontWeight: 800,
                color: "var(--abba-navy)",
                padding: "8px 0",
              }}
            >
              App da Equipe (Android / iPhone) →
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
