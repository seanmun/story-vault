import test from "node:test";
import assert from "node:assert/strict";
import { shouldDraw, canAssemble } from "../../lib/film.ts";

const scene = {
  id: "one",
  image_path: "owner/scenes/story/v2/0.jpg",
  approved_path: "owner/scenes/story/v2/0.jpg",
  status: "done",
};
const blank = {
  ...scene,
  id: "two",
  image_path: null,
  approved_path: null,
  status: "pending",
};
test("only current approved paths can be assembled", () => {
  assert.equal(canAssemble([]), false);
  assert.equal(canAssemble([scene]), true);
  assert.equal(canAssemble([scene, blank]), false);
  assert.equal(canAssemble([{ ...scene, image_path: "new" }]), false);
  assert.equal(canAssemble([{ ...scene, status: "generating" }]), false);
});
test("drawing scopes preserve completed scenes and prevent replaying the same version", () => {
  const request = {
    storyId: "story",
    stage: "redraw",
    version: 3,
    sceneId: "one",
  };
  assert.equal(shouldDraw(request, scene), true);
  assert.equal(shouldDraw(request, blank), false);
  assert.equal(shouldDraw({ ...request, version: 2 }, scene), false);
  assert.equal(shouldDraw({ ...request, stage: "illustrate" }, scene), false);
  assert.equal(shouldDraw({ ...request, stage: "remake" }, scene), true);
  assert.equal(shouldDraw({ ...request, stage: "auto" }, blank), true);
  for (const stage of ["plan", "assemble"])
    assert.equal(shouldDraw({ ...request, stage }, blank), false);
});
