export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 4) return "Telefone protegido";
  return `•• •••••-${digits.slice(-4)}`;
}
