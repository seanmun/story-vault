export const stages = [
  "plan",
  "illustrate",
  "redraw",
  "assemble",
  "auto",
  "remake",
] as const;
export type Stage = (typeof stages)[number];
export type FilmRequest = {
  storyId: string;
  version: number;
  stage: Stage;
  sceneId?: string;
  direction?: string;
  seed?: number;
};
export type SceneState = {
  id: string;
  image_path: string | null;
  approved_path?: string | null;
  status: string;
};
export function canAssemble(rows: SceneState[]) {
  return (
    rows.length > 0 &&
    rows.every(
      (s) =>
        s.status === "done" && s.image_path && s.approved_path === s.image_path,
    )
  );
}
export function shouldDraw(request: FilmRequest, scene: SceneState) {
  if (request.stage === "plan" || request.stage === "assemble") return false;
  if (request.stage === "redraw" && request.sceneId !== scene.id) return false;
  // New files have a version prefix, so a resumed task skips finished work.
  if (scene.status === "done" && scene.image_path) {
    if (scene.image_path.includes("/v" + request.version + "/")) return false;
    return request.stage === "redraw" || request.stage === "remake";
  }
  return true;
}
