// Planning templates only. Nothing here constitutes ownership or operational evidence.
export type VolantiusTemplate = Readonly<{
  key: string;
  name: string;
  category: string;
  ownership: "unverified";
  credentials: "unverified";
  connection: "not_connected";
  health: "unknown";
  metrics: null;
}>;

const entries = [
  ["qss", "QSS", "Operaciones industriales"],
  ["tavora", "TAVORA", "Comercio y alimentos"],
  ["vinclea", "VINCLEA", "Conductores"],
  ["barbetheus", "BARBETHEUS", "Barbería"],
  ["aulentis", "AULENTIS", "Gestión institucional"],
  ["kern", "KERN", "Proyecto tecnológico"],
] as const;

export const volantiusTemplates: readonly VolantiusTemplate[] = Object.freeze(
  entries.map(([key, name, category]) =>
    Object.freeze({
      key,
      name,
      category,
      ownership: "unverified" as const,
      credentials: "unverified" as const,
      connection: "not_connected" as const,
      health: "unknown" as const,
      metrics: null,
    }),
  ),
);

export function findVolantiusTemplate(
  key: unknown,
): VolantiusTemplate | undefined {
  return typeof key === "string"
    ? volantiusTemplates.find((item) => item.key === key)
    : undefined;
}
