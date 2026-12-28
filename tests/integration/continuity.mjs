import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";

const calls = [];
const outfit =
  "forest green jacket, navy and red pom-pom hat, blue jeans, tan boots";
globalThis.planner = async () => ({
  text: JSON.stringify({
    wardrobe: [
      { person: "Narrator", outfit },
      { person: "Narrator", outfit: "wrong hat" },
      { person: "Sam", outfit: "navy coat, grey hat" },
      { person: "Narrator", event: "later", outfit: "grey suit" },
    ],
    scenes: [
      "Kneeling behind the bushes",
      "Watching a truck",
      "Running down the alley",
      "At a reunion",
    ].map((image_prompt, i) => ({
      image_prompt,
      start_word_index: i,
      event: i === 3 ? "later" : i === 1 ? "MAIN" : undefined,
      characters_present: i === 1 ? ["Sam", "narrator"] : ["Narrator"],
    })),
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
const { analyzeScenes, generateSceneImage, dressScene } = mod.exports;
const { scenes } = await analyzeScenes(
  "",
  [0, 1, 2, 3].map((i) => ({ word: "Done.", start: i, end: i + 1 })),
);
const cast = [
  {
    name: "Alex",
    aliases: ["Narrator"],
    reference_image_path: "owner/alex",
    locked_seed: 77,
  },
  { name: "Sam", aliases: [], reference_image_path: "owner/sam" },
];
const db = {
  storage: {
    from: () => ({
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
  characters: cast,
  version: 3,
  fallbackSeed: 42,
};
const shots = scenes.map((s) => ({
  index: s.index,
  id: String(s.index),
  image_prompt: s.imagePrompt,
  characters_present: s.charactersPresent,
}));
for (const scene of shots) await generateSceneImage(db, { ...opts, scene });
assert.equal(calls.length, 4);
for (const [i, { input, model }] of calls.entries()) {
  assert.equal(model, "black-forest-labs/flux-kontext-pro");
  assert.equal(input.input_image, "signed/owner/alex");
  assert.equal(input.images, undefined);
  assert.equal(input.seed, 77 + i);
  assert.match(input.prompt, /Warm storybook illustration/);
  assert.equal(input.prompt.includes(outfit), i < 3);
  assert.equal(input.prompt.includes("navy coat"), i === 1);
  assert.equal(input.prompt.includes("grey suit"), i === 3);
  assert(!input.prompt.includes("wrong hat"));
  assert(
    input.prompt.includes(["Kneeling", "Watching", "Running", "reunion"][i]),
  );
}
await generateSceneImage(db, {
  ...opts,
  scene: shots[2],
  direction: "Use a wider view",
});
assert(calls[4].input.prompt.includes(outfit));
assert.match(calls[4].input.prompt, /Use a wider view/);
assert.equal(
  dressScene("Original", ["Alex"], undefined, undefined),
  "Original",
);
for (const path of [
  "other/photo",
  "owner/../other/photo",
  "owner/%2e%2e/other/photo",
]) {
  await assert.rejects(
    generateSceneImage(db, {
      ...opts,
      scene: shots[0],
      characters: [{ ...cast[0], reference_image_path: path }],
    }),
    /Reference unavailable/,
  );
}
assert.equal(calls.length, 5);
console.log(
  "Original illustrator, selected photo, wardrobe continuity, time changes, redraws and isolation passed",
);
