// Canonical source in video-production/packages/characters. Sync with npm run sync.
export type Identity = { name: string; aliases?: readonly string[] | null };

export function nameKey(value: string) {
  return value.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export function matchingPeople<T extends Identity>(people: readonly T[], label: string): T[] {
  const key = nameKey(label);
  if (!key) return [];
  const direct = people.filter(person => nameKey(person.name) === key);
  return direct.length ? direct : people.filter(person =>
    person.aliases?.some(alias => nameKey(alias) === key)
  );
}

export function findPerson<T extends Identity>(people: readonly T[], label: string): T | null {
  const matches = matchingPeople(people, label);
  return matches.length === 1 ? matches[0] : null;
}

export function newPeople<T extends Identity>(roster: readonly Identity[], detected: readonly T[]) {
  const known = new Set(roster.flatMap(person =>
    [person.name, ...(person.aliases ?? [])].map(nameKey)
  ));
  return detected.filter(person => {
    const key = nameKey(person.name);
    if (!key || known.has(key)) return false;
    known.add(key);
    return true;
  });
}

// Require the chosen reference to belong to this person's available candidates.
export function chooseReference<T extends { id: string; characterId: string }>(
  candidates: readonly T[], characterId: string, id: string
): T {
  const choice = candidates.find(item => item.id === id && item.characterId === characterId);
  if (!choice) throw new Error("This reference is unavailable for this character.");
  return choice;
}
