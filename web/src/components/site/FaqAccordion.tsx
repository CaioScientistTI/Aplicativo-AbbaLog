"use client";

import { useState } from "react";
import type { FaqItem } from "@/lib/site-data";

export function FaqAccordion({ items }: { items: FaqItem[] }) {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <div style={{ display: "grid", gap: "10px" }}>
      {items.map((item, idx) => {
        const isOpen = openIndex === idx;
        return (
          <div
            key={item.question}
            style={{
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--abba-border)",
              backgroundColor: "var(--abba-white)",
              overflow: "hidden",
            }}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIndex(isOpen ? -1 : idx)}
              style={{
                width: "100%",
                padding: "16px 20px",
                background: "transparent",
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px",
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <span
                style={{
                  fontSize: "var(--text-sm)",
                  fontWeight: 800,
                  color: "var(--abba-navy)",
                }}
              >
                {item.question}
              </span>
              <span
                aria-hidden="true"
                style={{
                  fontFamily: "var(--font-mono)",
                  fontWeight: 800,
                  color: "var(--abba-cyan)",
                  flexShrink: 0,
                }}
              >
                {isOpen ? "−" : "+"}
              </span>
            </button>
            {isOpen ? (
              <div
                style={{
                  padding: "12px 20px 18px",
                  borderTop: "1px solid var(--abba-border-subtle)",
                  fontSize: "var(--text-sm)",
                  lineHeight: 1.6,
                  color: "var(--abba-muted)",
                }}
              >
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
