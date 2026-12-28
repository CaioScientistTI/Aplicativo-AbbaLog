import type { ReactNode } from "react";

interface StateCardProps {
  kind: "empty" | "loading" | "error" | "warning";
  theme?: "light" | "dark";
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}

export function StateCard({
  kind,
  theme = "light",
  eyebrow,
  title,
  description,
  action,
}: StateCardProps) {
  const classes = [
    "abba-state",
    theme === "dark" ? "abba-state--dark" : "",
    kind === "error" ? "abba-state--error" : "",
    kind === "warning" ? "abba-state--warning" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={classes}
      role={kind === "error" ? "alert" : "status"}
      aria-live="polite"
    >
      <span className="abba-state__eyebrow">{eyebrow}</span>
      <h4 className="abba-state__title">{title}</h4>
      <p className="abba-state__desc">{description}</p>
      {kind === "loading" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "6px" }}>
          <div className="abba-skeleton" style={{ width: "86%" }} />
          <div className="abba-skeleton" style={{ width: "62%" }} />
        </div>
      ) : null}
      {action ? <div style={{ marginTop: "8px" }}>{action}</div> : null}
    </div>
  );
}
