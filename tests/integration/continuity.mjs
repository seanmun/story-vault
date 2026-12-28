import sharp from "sharp";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

const calls = [];
const guide = [
  { id: "alex_teen", description: "Narrator, 15, green parka." },
  { id: "pickup", description: "Dark red pickup with silver rims." },
  { id: "alex_later", description: "Narrator, 42, grey suit." },
];
globalThis.planner = async () => ({
  text: JSON.stringify({
    looks: guide,
    scenes: [
      {
        start_word_index: 0,
        characters_present: ["Narrator"],
        image_prompt: "Leaves home",
        look_ids: ["alex_teen"],
      },
      {
        start_word_index: 1,
        characters_present: ["Narrator", "Sam"],
        image_prompt: "Crossing",
        look_ids: ["alex_teen", "pickup"],
      },
      {
        start_word_index: 2,
        characters_present: ["Narrator"],
        image_prompt: "Reunion",
        look_ids: ["alex_later"],
      },
    ],
  }),
});
globalThis.fakeReplicate = class {
  async run(model, { input }) {
    calls.push({ model, input });
    return { blob: async () => new Blob(["test"]) };
  }
};
process.env.REPLICATE_API_TOKEN = "fixture";
const bundle = await build({
  stdin: {
    contents:
      'export * from "./lib/pipeline/continuity";export * from "./lib/pipeline/images";export * from "./lib/pipeline/scenes"',
    resolveDir: process.cwd(),
  },
  platform: "node",
  external: ["sharp"],
  bundle: true,
  write: false,
  plugins: [
    {
      name: "offline",
      setup(b) {
        b.onResolve({ filter: /^replicate$|ai\/provider$/ }, (args) => ({
          path: args.path,
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
          contents:
            args.path === "replicate"
              ? "export default globalThis.fakeReplicate"
              : "export const generateWithLLM=globalThis.planner",
        }));
      },
    },
  ],
});
const mod = { exports: {} };
new Function("module", "require", bundle.outputFiles[0].text)(
  mod,
  createRequire(import.meta.url),
);
const {
  analyzeScenes,
  examplesFor,
  generateSceneImage,
  imageBrief,
  withLooks,
} = mod.exports;
const { scenes } = await analyzeScenes(
  "",
  [0, 1, 2].map((i) => ({ word: "Done.", start: i, end: i + 1 })),
);
const cast = [
  { name: "Alex", aliases: ["Narrator"], reference_image_path: "owner/alex" },
  { name: "Sam", aliases: [], reference_image_path: "owner/sam" },
];
const frames = scenes.map((s) => ({
  index: s.index,
  id: String(s.index),
  image_prompt: s.imagePrompt,
  characters_present: s.charactersPresent,
  status: "done",
  image_path: "owner/scenes/story/v2/" + s.index + ".jpg",
  approved_path: null,
}));
const [a, b, c] = frames;
for (const shot of [a, b]) assert.match(shot.image_prompt, /green parka/);
assert.doesNotMatch(c.image_prompt, /green parka/);
assert.doesNotMatch(a.image_prompt, /pickup/);
assert.deepEqual(examplesFor(c, [a, b], cast, 2, false), []);
assert.deepEqual(examplesFor(b, [a], cast, 3, false), []);
a.approved_path = a.image_path;
assert.deepEqual(examplesFor(b, [a], cast, 3, true), []);
const examples = examplesFor(b, frames, cast, 3, false);
assert.equal(examples[0].path, a.image_path);
const truck = {
  ...c,
  characters_present: [],
  image_prompt: withLooks("Parking lot", ["pickup"], guide),
};
assert.equal(examplesFor(truck, [a, b], cast, 2, false)[0].path, b.image_path);
assert.equal(imageBrief(["Alex", "Narrator"], cast).refs.length, 1);
assert.equal(
  imageBrief(["Narrator"], [...cast, { name: "Other", aliases: ["Narrator"] }])
    .refs.length,
  0,
);
const db = {
  storage: {
    from: () => ({
      download: async () => ({
        data: new Blob([
          await sharp({
            create: {
              width: 32,
              height: 18,
              channels: 3,
              background: "#234423",
            },
          })
            .png()
            .toBuffer(),
        ]),
      }),
      createSignedUrl: async (path) => ({
        data: { signedUrl: "signed/" + path },
      }),
      upload: async () => ({}),
    }),
  },
  from: () => ({
    update() {
      return this;
    },
    eq() {
      return this;
    },
  }),
};
const opts = {
  storyId: "story",
  userId: "owner",
  scene: b,
  characters: cast,
  examples,
  version: 3,
  fallbackSeed: 456,
};
await generateSceneImage(db, opts);
assert.equal(calls.length, 1);
const { input, model } = calls[0];
assert.equal(model, "black-forest-labs/flux-2-klein-9b");
assert.deepEqual(input.images, ["signed/owner/alex", "signed/owner/sam"]);
assert.match(input.prompt, /Image 1: Face and identity of Narrator/);
assert.match(input.prompt, /Image 2: Face and identity of Sam/);
assert.match(input.prompt, /green parka/);
assert.match(input.prompt, /silver rims/);
assert.match(input.prompt, /palette colors.*#305030/);
assert.notEqual(input.seed, 456);
await generateSceneImage(db, { ...opts, scene: a, examples: [] });
assert.notEqual(calls[1].input.seed, input.seed);
await generateSceneImage(db, { ...opts, scene: { ...b, seed: input.seed } });
assert.equal(calls[2].input.seed, input.seed);
for (const path of [
  "other/photo",
  "owner/../other/photo",
  "owner/%2e%2e/other/photo",
]) {
  await assert.rejects(
    generateSceneImage(db, { ...opts, examples: [{ path, purpose: "style" }] }),
    /Reference unavailable/,
  );
}
assert.equal(calls.length, 3);
console.log(
  "Continuity passed for shared outfits, ages, props, cast photos, remakes, isolation and model inputs",
);

const replaced = [
  { ...cast[0], reference_image_path: "owner/replacement" },
  cast[1],
];
assert.deepEqual(
  examplesFor(b, [{ ...a, reference_path: "owner/alex" }], replaced, 3, false),
  [],
);
const crowd = Array.from({ length: 7 }, (_, i) => ({
  name: "Person" + i,
  aliases: [],
  reference_image_path: "owner/" + i,
}));
assert.equal(
  imageBrief(
    crowd.map((c) => c.name),
    crowd,
  ).refs.length,
  5,
);
const retry = examplesFor(
  b,
  [{ ...a, reference_path: "owner/alex" }],
  cast,
  2,
  true,
);
assert.equal(retry[0].path, a.image_path);
