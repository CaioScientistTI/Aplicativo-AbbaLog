import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant =
  | "s1-primary"
  | "s1-outline"
  | "s1-subtle"
  | "a2-primary"
  | "a2-stop"
  | "a2-ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  arrow?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  size?: "md" | "lg";
  children: ReactNode;
}

export function Button({
  variant = "s1-primary",
  arrow = false,
  loading = false,
  fullWidth = false,
  size = "md",
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = [
    "abba-btn",
    `abba-btn--${variant}`,
    size === "lg" ? "abba-btn--lg" : "",
    fullWidth ? "abba-btn--full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type={props.type ?? "button"}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <span className="abba-spinner" aria-hidden="true" /> : null}
      <span>{children}</span>
      {arrow && !loading ? (
        <span className="abba-btn__arrow" aria-hidden="true">
          →
        </span>
      ) : null}
    </button>
  );
}
