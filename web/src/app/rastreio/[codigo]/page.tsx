import { RastreioClient } from "./client";

export default async function RastreioPage({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  return <RastreioClient codigo={codigo} />;
}
export const instant = false;
