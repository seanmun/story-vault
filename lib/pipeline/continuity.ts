import { nameKey } from "../characters";

export type Outfit = { person: string; event?: string; outfit: string };

function eventKey(value: unknown) {
  return typeof value === "string" && value.trim() ? nameKey(value) : "main";
}

// Save wardrobe in the scene prompt so retries and individual redraws reuse
// exactly the same clothes without another planning call or a prior picture.
export function dressScene(
  action: string,
  present: string[],
  event: string | undefined,
  wardrobe: Outfit[] | undefined,
) {
  if (!Array.isArray(wardrobe)) return action;
  const visible = new Set(present.map(nameKey).filter(Boolean));
  const lines: string[] = [];
  for (const entry of wardrobe) {
    if (typeof entry?.person !== "string" || typeof entry.outfit !== "string")
      continue;
    const person = nameKey(entry.person);
    const outfit = entry.outfit.trim().replace(/\s+/g, " ").slice(0, 240);
    if (
      !outfit ||
      eventKey(entry.event) !== eventKey(event) ||
      !visible.delete(person)
    )
      continue;
    lines.push(entry.person.trim() + ": " + outfit);
  }
  if (!lines.length) return action;
  return (
    action +
    "\nWardrobe for this shot (use these clothes even if the reference photo differs): " +
    lines.join("; ") +
    "."
  );
}
