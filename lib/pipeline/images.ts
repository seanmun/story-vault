import { imageBrief, type Example } from "./continuity";
import Replicate from "replicate";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/types";

// Illustrated style — the look Sean approved from the Phase 4 spike (t3).
// Applied to every scene so the video reads as one piece.
const STYLE =
  "Warm storybook illustration, visible painted brushwork, gentle warm " +
  "palette, soft golden light, children's-book quality, no text or lettering " +
  "anywhere in the image";

// One model for every shot, including those without photographed people.
const MODEL = "black-forest-labs/flux-2-klein-9b";

interface SceneRow {
  id: string;
  index: number;
  image_prompt: string | null;
  setting: string | null;
  characters_present: string[];
  status: string;
  seed: number | null;
}

function replicateClient() {
  const auth = process.env.REPLICATE_API_TOKEN;
  if (!auth) throw new Error("REPLICATE_API_TOKEN not configured");
  return new Replicate({ auth });
}

async function outputToBuffer(output: unknown): Promise<Buffer> {
  const first = Array.isArray(output) ? output[0] : output;
  if (first && typeof (first as { blob?: unknown }).blob === "function") {
    const blob = await (first as { blob: () => Promise<Blob> }).blob();
    return Buffer.from(await blob.arrayBuffer());
  }
  if (typeof first === "string") {
    const res = await fetch(first, {
      headers: { "User-Agent": "storyvault/1.0" },
    });
    if (!res.ok) throw new Error(`Image download failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error("Unrecognized Replicate output shape");
}

async function runWithBackoff(
  replicate: Replicate,
  model: `${string}/${string}`,
  input: Record<string, unknown>,
): Promise<Buffer> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const output = await replicate.run(model, { input });
      return await outputToBuffer(output);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // 429 / transient — back off and retry; anything else fails fast.
      if (!/429|rate|timeout|502|503/i.test(msg)) throw err;
      await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export interface CharacterRef {
  name: string;
  aliases: string[];
  reference_image_path: string | null;
  locked_seed: number | null;
  physical_description: string | null;
}

export async function generateSceneImage(
  supabase: SupabaseClient<Database>,
  opts: {
    scene: SceneRow;
    storyId: string;
    userId: string;
    characters: CharacterRef[];
    examples: Example[];
    fallbackSeed: number;
    version: number;
    direction?: string | null;
  },
): Promise<string> {
  const { scene, storyId, userId, characters, fallbackSeed } = opts;
  const replicate = replicateClient();
  const {
    refs,
    primary: referenceImagePath,
    instructions,
  } = imageBrief(scene.characters_present, characters, opts.examples);
  const seed = scene.seed ?? fallbackSeed;
  const bucket = supabase.storage.from("recordings");
  const images = await Promise.all(
    refs.map(async (ref) => {
      const parts = ref.path.split("/");
      if (
        parts[0] !== userId ||
        parts.length < 2 ||
        parts.some((p) => !p || p === "." || p === ".." || /[\\%?#]/.test(p))
      )
        throw Error("Reference unavailable");
      const { data, error } = await bucket.createSignedUrl(ref.path, 3600);
      if (error || !data?.signedUrl) throw Error("Reference unavailable");
      return data.signedUrl;
    }),
  );
  const prompt = [
    "Paint one new cinematic illustration. No panels or captions. Keep identities distinct. Use only the characters and objects in this shot. Change the pose and framing to fit the action.",
    instructions,
    scene.image_prompt || scene.setting || "a quiet moment",
    "Keep the same age, face, body proportions, clothing, colors and recurring objects for matching looks. Never print the look IDs.",
    opts.direction
      ? "Storyteller correction for this shot takes priority: " + opts.direction
      : "",
    STYLE,
  ]
    .filter(Boolean)
    .join("\n");
  const { error: starting } = await supabase
    .from("story_scenes")
    .update({ status: "generating", seed })
    .eq("id", scene.id)
    .eq("story_id", storyId);
  if (starting) throw starting;
  const buffer = await runWithBackoff(replicate, MODEL, {
    prompt,
    images,
    seed,
    aspect_ratio: "16:9",
    output_format: "jpg",
    megapixels: "1",
    output_quality: 95,
  });

  const imagePath = `${userId}/scenes/${storyId}/v${opts.version}/${scene.index}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from("recordings")
    .upload(imagePath, buffer, { contentType: "image/jpeg", upsert: true });
  if (uploadError)
    throw new Error("Scene image upload failed: " + uploadError.message);

  const { error: rowError } = await supabase
    .from("story_scenes")
    .update({
      image_path: imagePath,
      status: "done",
      approved_path: null,
      direction: opts.direction || null,
      seed,
      reference_path: referenceImagePath,
    })
    .eq("id", scene.id)
    .eq("story_id", storyId);
  if (rowError) throw new Error("Scene row update failed: " + rowError.message);

  return imagePath;
}
