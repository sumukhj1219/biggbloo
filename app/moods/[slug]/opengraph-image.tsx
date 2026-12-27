import { OG_SIZE, renderOg } from "@/lib/og";
import { notFound } from "next/navigation";
import { MOODS, effectName, isMood } from "@/lib/effects";

export const alt = "Mood";
export const size = OG_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return MOODS.map(({ slug }) => ({ slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isMood(slug)) notFound();
  return renderOg({ title: effectName(slug) });
}
