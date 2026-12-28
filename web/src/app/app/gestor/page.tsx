import { GestorDashboard } from "@/components/app/GestorDashboard";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Painel do Gestor | Abba Log Transportes",
  description:
    "Gestão de leads, aprovação de funcionários, frota, tarifas, alertas e relatórios auditáveis da Abba Log Transportes.",
  path: "/app/gestor",
  noIndex: true,
});

export default function GestorPage() {
  return <GestorDashboard />;
}
