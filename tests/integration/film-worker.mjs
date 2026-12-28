// Exercise the real route and Trigger task with isolated accounts and no provider credentials.
import { build } from "esbuild";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const rows = {
  stories: [
    { id: "story", user_id: "owner", status: "ready", recording_id: "rec" },
  ],
  recordings: [
    {
      id: "rec",
      user_id: "owner",
      storage_path: "owner/original",
      transcription: "Test",
      transcription_meta: { words: [{}] },
    },
  ],
  characters: [
    {
      id: "person",
      user_id: "owner",
      name: "Alex",
      aliases: ["Narrator"],
      reference_image_path: "owner/current",
    },
    { id: "other", user_id: "owner", name: "William", aliases: [] },
  ],
  current_story_appearances: [
    {
      user_id: "owner",
      story_id: "story",
      character_id: "person",
      image_path: "owner/young",
      era: "Age 25",
    },
  ],
  story_videos: [],
  story_scenes: [],
};
let viewer = "owner",
  draws = [],
  tasks = [],
  renders = [],
  interrupt = true;
const db = {
  auth: {
    getUser: async () => ({ data: { user: viewer ? { id: viewer } : null } }),
  },
  from(table) {
    let items = rows[table].slice(),
      update;
    function result() {
      for (const row of items)
        if (update) Object.assign(row, structuredClone(update));
      return structuredClone(items);
    }
    return {
      select() {
        return this;
      },
      order(key, opts) {
        items.sort(
          (a, b) => (a[key] - b[key]) * (opts?.ascending === false ? -1 : 1),
        );
        return this;
      },
      limit(n) {
        items = items.slice(0, n);
        return this;
      },
      eq(key, val) {
        items = items.filter((row) => row[key] === val);
        return this;
      },
      is(key, val) {
        return this.eq(key, val);
      },
      maybeSingle() {
        return { data: result()[0] };
      },
      single() {
        return {
          data: result()[0],
          error: items.length === 1 ? null : Error("No matching record"),
        };
      },
      then(resolve) {
        resolve({ data: result() });
      },
      insert(row) {
        rows[table].push({
          id: crypto.randomUUID(),
          cast_snapshot: null,
          ...row,
        });
        return {};
      },
      update(row) {
        update = row;
        return this;
      },
    };
  },
};
globalThis.fixture = {
  task: (spec) => spec,
  logger: { info() {}, warn() {} },
  tasks: {
    trigger: async (_, payload) => {
      tasks.push(payload);
    },
  },
  createClient: () => db,
  createAdminClient: () => db,
  NextResponse: Response,
  ensureStoryScenes: async () => {
    if (!rows.story_scenes.length)
      for (let index = 0; index < 2; index++)
        rows.story_scenes.push({
          id: String(index),
          index,
          story_id: "story",
          status: "pending",
          image_path: null,
          approved_path: null,
          characters_present: ["Narrator"],
        });
    return 2;
  },
  generateSceneImage: async (_, opts) => {
    if (interrupt && opts.scene.index === 1) {
      interrupt = false;
      throw Error("Simulated interruption");
    }
    draws.push(opts);
    const scene = rows.story_scenes[opts.scene.index];
    Object.assign(scene, {
      image_path:
        "owner/scenes/story/v" + opts.version + "/" + scene.index + ".jpg",
      status: "done",
      approved_path: null,
      direction: opts.direction,
    });
    return scene.image_path;
  },
  renderStoryVideo: async (_, opts) => {
    renders.push(opts);
    return { videoPath: "v" + opts.version + ".mp4", durationMs: 3000 };
  },
};
(async () => {
  const compiled = await build({
    stdin: {
      contents:
        'export {POST} from "./app/api/stories/[id]/video/request";export {generateStoryVideo} from "./trigger/video"',
      resolveDir: process.cwd(),
    },
    platform: "node",
    format: "cjs",
    bundle: true,
    write: false,
    plugins: [
      {
        name: "isolated",
        setup(b) {
          b.onResolve(
            {
              filter:
                /next\/server|@trigger.dev|supabase\/(admin|server)|pipeline\/(images|render|scenes)/,
            },
            () => ({ path: "fake", namespace: "fake" }),
          );
          b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({
            contents: "module.exports=globalThis.fixture",
          }));
        },
      },
    ],
  });
  const mod = { exports: {} };
  new Function("module", "require", compiled.outputFiles[0].text)(mod, require);
  const { POST, generateStoryVideo } = mod.exports;
  const submit = async (action, fields = {}, status = 200) => {
    const response = await POST(
      new Request("http://localhost/fixture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...fields }),
      }),
      { params: Promise.resolve({ id: "story" }) },
    );
    assert.equal(response.status, status, await response.text());
  };
  const run = () => generateStoryVideo.run(tasks.at(-1));
  viewer = null;
  await submit("auto", {}, 401);
  viewer = "other";
  await submit("auto", {}, 404);
  viewer = "owner";
  await submit("plan");
  await submit("plan", {}, 409);
  await run();
  assert.equal(draws.length, 0);
  await submit("assemble", {}, 409);
  await submit("illustrate");
  await assert.rejects(run(), /interruption/);
  rows.current_story_appearances[0].image_path = "owner/replaced";
  await run();
  assert.equal(draws.length, 2);
  assert.deepEqual(draws[0].examples, []);
  assert.equal(draws[1].examples[0].path, rows.story_scenes[0].image_path);
  for (const opts of draws) {
    assert.equal(opts.characters.length, 1);
    assert.equal(opts.characters[0].reference_image_path, "owner/young");
    assert.match(opts.characters[0].physical_description, /25/);
  }
  assert.equal(renders.length, 0);
  const approve = (s) =>
    submit("approve", { sceneId: s.id, path: s.image_path });
  for (const s of rows.story_scenes) await approve(s);
  await submit("assemble");
  await run();
  assert.equal(renders[0].audioStoragePath, "owner/original");
  const oldPath = rows.story_scenes[0].image_path;
  await submit("redraw", { sceneId: "0", direction: "In the snow." });
  await run();
  assert.equal(draws.length, 3);
  assert.equal(draws[2].examples[0].path, rows.story_scenes[1].image_path);
  assert.equal(draws[2].direction, "In the snow.");
  assert.equal(draws[2].characters[0].reference_image_path, "owner/replaced");
  assert.equal(
    rows.story_scenes[1].approved_path,
    rows.story_scenes[1].image_path,
  );
  await submit("approve", { sceneId: "0", path: oldPath }, 409);
  await submit("assemble", {}, 409);
  await approve(rows.story_scenes[0]);
  await submit("assemble");
  await run();
  assert.equal(renders.length, 2);
  assert.equal(rows.story_videos[2].frame_manifest[0].image_path, oldPath);
  assert.equal((await run()).skipped, true);
  // Simulate a request queued by the previous site during deployment.
  rows.story_videos.length = 0;
  rows.story_videos.push({ id: "legacy", cast_snapshot: null, story_id: "story", render_version: 1, status: "rendering", stage: "auto" });
  await generateStoryVideo.run({ storyId: "story" });
  assert.equal(rows.story_videos[0].status, "ready");
  assert.equal(renders.length, 3);
  console.log(
    "Owner checks, retries, frozen cast, redrawing one scene, immutable manifests and original narration passed",
  );
})();
