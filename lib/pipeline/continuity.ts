import { findPerson, nameKey } from "../characters";
import type { CharacterRef } from "./images";

// Store the selected notes with the scene so a redraw needs no new analysis.
// Distinct IDs for different ages/outfits prevent copying across time jumps.
export type Look = { id: string; description: string };
export function withLooks(prompt: string, ids: unknown, notes: unknown) {
  if (!Array.isArray(ids) || !Array.isArray(notes)) return prompt;
  const lines: string[] = [];
  for (const id of new Set(ids)) {
    if (typeof id !== "string" || !/^[a-z0-9_-]{1,48}$/i.test(id)) continue;
    const item = notes.find((n) => n?.id === id);
    if (typeof item?.description !== "string" || !item.description.trim())
      continue;
    lines.push(
      "[look:" +
        id +
        "] " +
        item.description.trim().replace(/\s+/g, " ").slice(0, 220),
    );
    if (lines.length === 8) break;
  }
  return [prompt, ...lines].join("\n");
}
type Frame = {
  index: number;
  characters_present: string[];
  image_prompt: string | null;
  status: string;
  image_path: string | null;
  approved_path: string | null;
  reference_path?: string | null;
};
function looks(frame: Frame) {
  return new Set(
    Array.from(
      (frame.image_prompt ?? "").matchAll(/^\[look:([a-z0-9_-]+)\]/gim),
      (m) => m[1],
    ),
  );
}
function names(frame: Frame, cast: CharacterRef[]) {
  return new Set(
    frame.characters_present
      .map((label) => nameKey(findPerson(cast, label)?.name ?? label))
      .filter(Boolean),
  );
}
export type Example = { path: string; purpose: string };

// Prefer a stable, approved illustration over feeding each frame into the
// next. On a full remake, only use artwork from this pass, including retries.
export function examplesFor(
  scene: Frame,
  frames: Frame[],
  cast: CharacterRef[],
  version: number,
  remake: boolean,
): Example[] {
  const present = names(scene, cast),
    tags = looks(scene);
  const ranked = frames
    .flatMap((frame) => {
      const path = frame.image_path;
      if (frame.index === scene.index || !path || frame.status !== "done")
        return [];
      const current = path.includes("/v" + version + "/");
      const approved = frame.approved_path === path;
      if (!current && (remake || !approved)) return [];
      if (current && frame.index >= scene.index) return [];
      const shared = [...names(frame, cast)].filter((n) => present.has(n));
      const oldTags = looks(frame);
      const common = [...tags].filter((id) => oldTags.has(id));
      const legacy = !tags.size && !oldTags.size;
      // Avoid leaking the younger appearance into a later era, even as style guidance.
      if (!legacy && shared.length && !common.length) return [];
      const identity = legacy ? shared : [];
      // A changed story photo supersedes old art for this person.
      if (
        !current &&
        frame.reference_path &&
        ![...names(frame, cast)].some(
          (n) =>
            findPerson(cast, n)?.reference_image_path === frame.reference_path,
        )
      )
        return [];
      const matches = common.length + identity.length;
      const purpose = matches
        ? "Match only " +
          [...common, ...identity].join(", ") +
          " and the painting style."
        : "Painting style only. Do not copy subjects, clothing or location.";
      return [
        {
          path,
          purpose,
          score: (matches ? 100 : 0) + (approved ? 20 : 0) + matches,
          index: frame.index,
          keys: [...common, ...identity],
        },
      ];
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const first = ranked[0];
  if (!first) return [];
  const second = ranked.find(
    (r) => r.path !== first.path && r.keys.some((k) => !first.keys.includes(k)),
  );
  return (second ? [first, second] : [first]).map(({ path, purpose }) => ({
    path,
    purpose,
  }));
}

export function imageBrief(
  labels: string[],
  cast: CharacterRef[],
  art: Example[],
) {
  const people = [
    ...new Set(
      labels
        .map((l) => findPerson(cast, l))
        .filter((c): c is CharacterRef => !!c),
    ),
  ];
  function role(person: CharacterRef) {
    return (
      labels.find((label) => findPerson(cast, label) === person) ?? person.name
    );
  }
  const refs: Example[] = [];
  for (const person of people) {
    if (!person.reference_image_path || refs.length === 5) continue;
    refs.push({
      path: person.reference_image_path,
      purpose:
        "Face and identity of " +
        role(person) +
        " only. Use the age and wardrobe in the story.",
    });
  }
  const primary = refs[0]?.path ?? null;
  for (const item of art)
    if (refs.length < 5 && !refs.some((r) => r.path === item.path))
      refs.push(item);
  const instructions = [
    ...refs.map((r, i) => "Image " + (i + 1) + ": " + r.purpose),
    ...people
      .filter((c) => c.physical_description)
      .map((c) => role(c) + ": " + c.physical_description),
  ].join("\n");
  return { refs, primary, instructions };
}
