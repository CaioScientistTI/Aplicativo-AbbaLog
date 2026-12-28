import { EmployeeAppShell } from "@/components/app/EmployeeAppShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "App Operacional | Abba Log Transportes",
  description:
    "Aplicativo PWA instalável para Android e Apple iOS da equipe operacional Abba Log Transportes.",
  path: "/app",
  noIndex: true,
});

export default function AppOperacionalPage() {
  return <EmployeeAppShell />;
}
