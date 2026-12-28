import Image from "next/image";

interface BrandLogoProps {
  variant?: "s1" | "a2-icon";
  priority?: boolean;
}

export function BrandLogo({ variant = "s1", priority = false }: BrandLogoProps) {
  if (variant === "a2-icon") {
    return (
      <div className="a2-phone__icon">
        <Image
          src="/brand/icone-abba-a2.png"
          alt="Ícone oficial Abba Log"
          width={80}
          height={80}
          priority={priority}
          loading="eager"
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>
    );
  }

  return (
    <Image
      src="/brand/logo-abba-log.png"
      alt="Abba Log Transportes"
      width={156}
      height={68}
      priority={priority}
      style={{ height: "54px", width: "auto", objectFit: "contain" }}
    />
  );
}
