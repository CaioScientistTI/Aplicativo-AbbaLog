export function tripStatusLabel(status: string): string {
  if (status === "EM_ANDAMENTO") return "Em andamento";
  if (status === "CONCLUIDA") return "Concluída";
  return "Registrada";
}
export function roleLabel(role: string): string {
  const labels: Record<string,string> = { GESTOR:"Gestor", MOTORISTA:"Motorista", AJUDANTE:"Ajudante", ESCRITORIO:"Escritório" };
  return labels[role] ?? "Equipe";
}
export function tariffLabel(cost: string | null): string {
  if (cost) return `R$ ${cost}`;
  return "Aguardando cálculo";
}
