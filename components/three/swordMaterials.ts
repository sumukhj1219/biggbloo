// The greatsword's parts (GLB nodes prefixed "ds-") and which look each one gets. The looks themselves are
// made in RockScene with the same noise material as the rest of the scene, so the sword shares its flat
// shading, grain and lighting instead of standing apart.

export const isSwordPart = (name: string) => name.startsWith("ds-");

export type SwordKind = "blade" | "body" | "grip" | "fitting";

// Order matters: "handle-end" is a fitting, plain "handle" is the wrapped grip.
export const swordKind = (name: string): SwordKind | null => {
  const n = name.toLowerCase();
  if (!isSwordPart(n)) return null;
  if (n.includes("left-right")) return "blade";
  if (n.includes("mainbody")) return "body";
  if (n.includes("handle-end") || n.includes("attacher")) return "fitting";
  if (n.includes("handle")) return "grip";
  return "body";
};
