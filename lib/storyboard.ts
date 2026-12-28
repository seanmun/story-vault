// Canonical source in video-production/packages/storyboard.
export type Frame = { id: string; duration: number };
export function timeline<T extends Frame>(frames: readonly T[]) {
  let end = 0;
  return frames.map((frame) => {
    if (!Number.isFinite(frame.duration) || frame.duration <= 0)
      throw new Error("Invalid frame duration");
    const start = end;
    end = Math.round((end + frame.duration) * 1000) / 1000;
    return { ...frame, start, end };
  });
}
export function timecode(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return [Math.floor(total / 60), total % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function splitScenes(text: string) {
  const scenes: { heading: string; body: string }[] = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const heading = line.trim();
    if (
      /^(?:(?:INT\.?\/EXT|EXT\.?\/INT|INT|EXT|I\/E|EST)\.?\s+|\.(?!\.)\S)/i.test(
        heading,
      )
    ) {
      scenes.push({ heading: heading.replace(/^\./, ""), body: "" });
    } else {
      if (!scenes.length && !heading) continue;
      if (!scenes.length) scenes.push({ heading: "Opening", body: "" });
      scenes[scenes.length - 1].body += line + "\n";
    }
  }
  return scenes.map((scene) => ({ ...scene, body: scene.body.trim() }));
}
export function pendingFrames<T extends { id: string; path: string | null }>(
  frames: T[],
  approved: Record<string, string>,
) {
  return frames.filter(
    (frame) => !frame.path || approved[frame.id] !== frame.path,
  );
}
