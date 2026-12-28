import { examplesFor } from "../lib/pipeline/continuity";
import { canAssemble, shouldDraw, type FilmRequest } from "../lib/film";
import { findPerson, matchingPeople } from "../lib/characters";
import { task, logger } from "@trigger.dev/sdk";
import { randomInt } from "node:crypto";
import { createAdminClient } from "../lib/supabase/admin";
import { ensureStoryScenes } from "../lib/pipeline/scenes";
import { generateSceneImage } from "../lib/pipeline/images";
import { renderStoryVideo } from "../lib/pipeline/render";
import type { TranscriptWord } from "../lib/pipeline/transcription";

/**
 * Story → illustrated video (spec Stages 2, 4, 5). Resumable: scenes and
 * images are persisted per-step, so a retry picks up where it died instead
 * of re-billing Replicate.
 */
export const generateStoryVideo = task({
  id: "generate-story-video",
  maxDuration: 1800,
  // large-1x: the ffmpeg xfade chain decodes every clip concurrently —
  // medium-1x OOMs on ~12-scene renders.
  machine: { preset: "large-1x" },
  retry: {
    maxAttempts: 2,
    minTimeoutInMs: 30_000,
    maxTimeoutInMs: 120_000,
    factor: 2,
  },
  onFailure: async ({ payload }) => {
    const db = createAdminClient();
    await db
      .from("story_videos")
      .update({ status: "failed" })
      .eq("story_id", payload.storyId)
      .eq("render_version", payload.version ?? 1)
      .eq("status", "rendering");
  },
  run: async (request: FilmRequest | { storyId: string; version?: never }) => {
    // The previous production routes queued version 1 with only a story ID.
    const payload: FilmRequest =
      request.version === undefined
        ? { storyId: request.storyId, version: 1, stage: "auto" }
        : request;
    const supabase = createAdminClient();

    const { data: job, error: jobError } = await supabase
      .from("story_videos")
      .select("id,status,stage,cast_snapshot")
      .eq("story_id", payload.storyId)
      .eq("render_version", payload.version)
      .maybeSingle();
    if (jobError) throw jobError;
    if (!job || job.status !== "rendering" || job.stage !== payload.stage)
      return { skipped: true };
    const pause = async () => {
      const { error } = await supabase
        .from("story_videos")
        .update({ status: "review" })
        .eq("id", job.id);
      if (error) throw error;
      return { review: true };
    };

    const { data: story } = await supabase
      .from("stories")
      .select("id, user_id, recording_id, title, time_period, status")
      .eq("id", payload.storyId)
      .single();
    if (!story || story.status !== "ready") {
      logger.warn("Story not found or not ready — skipping", payload);
      throw new Error("Story unavailable");
    }

    const { data: recording } = await supabase
      .from("recordings")
      .select("id, storage_path, transcription, transcription_meta")
      .eq("id", story.recording_id)
      .eq("user_id", story.user_id)
      .single();
    const meta = recording?.transcription_meta as {
      words?: TranscriptWord[];
    } | null;
    if (!recording?.transcription || !meta?.words?.length) {
      throw new Error(
        "Recording lacks word-level timestamps — re-transcribe first",
      );
    }

    // Stage 2 — scene analysis (idempotent; also persists discovered characters)
    if (payload.stage === "plan" || payload.stage === "auto") {
      const sceneCount = await ensureStoryScenes(
        supabase,
        story.id,
        story.user_id,
        recording.transcription,
        meta.words,
      );
      logger.info(`Scenes ready: ${sceneCount}`);

      if (payload.stage === "plan") return pause();
    }
    const { data: scenes } = await supabase
      .from("story_scenes")
      .select(
        "id, index, image_prompt, setting, characters_present, image_path, status, start_ms, end_ms, seed, direction,approved_path,reference_path",
      )
      .eq("story_id", story.id)
      .order("index");
    if (!scenes?.length) throw new Error("No scenes found after analysis");

    // Freeze only people present in these scenes before the first paid image.
    // A retry reads the same names, descriptions and image paths.
    const snapshot = async () => {
      const fields =
        "id, name, aliases, reference_image_path, locked_seed, physical_description";
      const loadRoster = async () => {
        const { data, error } = await supabase
          .from("characters")
          .select(fields)
          .eq("user_id", story.user_id);
        if (error) throw error;
        return data;
      };
      let roster = await loadRoster();

      // A direct Narrator row would shadow an existing storyteller alias.
      if (!matchingPeople(roster, "Narrator").length) {
        const { error } = await supabase.from("characters").upsert(
          {
            user_id: story.user_id,
            name: "Narrator",
            role: "storyteller",
            locked_seed: randomInt(1, 1_000_000),
          },
          { onConflict: "user_id,name", ignoreDuplicates: true },
        );
        if (error) throw error;
        roster = await loadRoster();
      }
      const { data: pins, error: pinError } = await supabase
        .from("current_story_appearances")
        .select("character_id,image_path,era")
        .eq("story_id", story.id)
        .eq("user_id", story.user_id);
      if (pinError) throw pinError;
      roster = roster.map((person) => {
        const pin = pins?.find((p) => p.character_id === person.id);
        if (!pin?.image_path) return person;
        return {
          ...person,
          reference_image_path: pin.image_path,
          physical_description: pin.era
            ? [
                person.physical_description,
                "Age or era in this scene: " + pin.era,
              ]
                .filter(Boolean)
                .join(". ")
            : person.physical_description,
        };
      });

      const castIds = new Set(
        scenes
          .flatMap((s) => s.characters_present)
          .flatMap((label) => matchingPeople(roster, label).map((c) => c.id)),
      );
      const cast = roster.filter((c) => castIds.has(c.id));
      const { error } = await supabase
        .from("story_videos")
        .update({ cast_snapshot: cast })
        .eq("id", job.id)
        .eq("status", "rendering")
        .is("cast_snapshot", null)
        .select("id")
        .single();
      if (error) throw error;
      return cast;
    };
    const roster =
      payload.stage === "assemble"
        ? []
        : Array.isArray(job.cast_snapshot)
          ? (job.cast_snapshot as Awaited<ReturnType<typeof snapshot>>)
          : await snapshot();
    const narrator = findPerson(roster, "Narrator");

    // Enrichment queue: faceless, description-less characters become
    // questions for the storyteller (answers persist on the character).
    const askable = roster.filter(
      (c) =>
        !c.reference_image_path &&
        !c.physical_description &&
        c.id !== narrator?.id,
    );
    if (askable.length > 0) {
      const { data: openQs } = await supabase
        .from("story_questions")
        .select("character_id")
        .eq("user_id", story.user_id)
        .eq("status", "pending");
      const alreadyAsked = new Set((openQs ?? []).map((q) => q.character_id));
      const fresh = askable.filter((c) => !alreadyAsked.has(c.id));
      if (fresh.length > 0) {
        await supabase.from("story_questions").insert(
          fresh.map((c) => ({
            user_id: story.user_id,
            story_id: story.id,
            character_id: c.id,
            question_text: `You mentioned ${c.name} — what did they look like?`,
          })),
        );
        logger.info(`Queued ${fresh.length} character question(s)`);
      }
    }

    // Stage 4 — images, sequential (Replicate rate limits), resumable
    for (const scene of scenes) {
      if (!shouldDraw(payload, scene)) continue;
      logger.info(`Illustrating scene ${scene.index + 1}/${scenes.length}`);
      const imagePath = await generateSceneImage(supabase, {
        examples: examplesFor(
          scene,
          scenes,
          roster,
          payload.version,
          payload.stage === "remake",
        ),
        scene:
          payload.stage === "redraw" || payload.stage === "remake"
            ? { ...scene, seed: payload.seed ?? null }
            : scene,
        direction:
          payload.stage === "redraw"
            ? (payload.direction ?? scene.direction)
            : scene.direction,
        version: payload.version,
        storyId: story.id,
        userId: story.user_id,
        characters: roster,
        fallbackSeed: narrator?.locked_seed ?? 42,
      });
      // Make this illustration available to the rest of the same pass.
      Object.assign(scene, {
        status: "done",
        image_path: imagePath,
        approved_path: null,
        reference_path: null,
      });
    }

    if (payload.stage === "illustrate" || payload.stage === "redraw")
      return pause();

    // Stage 5 — assemble
    const { data: freshScenes } = await supabase
      .from("story_scenes")
      .select(
        "id,index, start_ms, end_ms, image_path, approved_path,status,seed,reference_path,direction",
      )
      .eq("story_id", story.id)
      .order("index");
    if (payload.stage === "assemble" && !canAssemble(freshScenes ?? []))
      throw new Error("Scene approval changed");
    const renderScenes = (freshScenes ?? [])
      .filter((s): s is typeof s & { image_path: string } => !!s.image_path)
      .map((s) => ({
        index: s.index,
        startMs: s.start_ms,
        endMs: s.end_ms,
        imagePath: s.image_path,
      }));
    if (renderScenes.length !== scenes.length) {
      throw new Error(
        `Only ${renderScenes.length}/${scenes.length} scenes have images`,
      );
    }

    logger.info("Rendering video");
    const { videoPath, durationMs } = await renderStoryVideo(supabase, {
      storyId: story.id,
      userId: story.user_id,
      version: payload.version,
      title: story.title,
      era: story.time_period,
      audioStoragePath: recording.storage_path,
      scenes: renderScenes,
    });

    const { error: doneError } = await supabase
      .from("story_videos")
      .update({
        frame_manifest: freshScenes,
        video_path: videoPath,
        thumbnail_path: renderScenes[0].imagePath,
        duration_ms: durationMs,
        status: "ready",
      })
      .eq("id", job.id)
      .eq("status", "rendering")
      .select("id")
      .single();
    if (doneError)
      throw new Error("Video finalize failed: " + doneError.message);

    logger.info("Video ready", { videoPath, durationMs });
    return { videoPath, durationMs, scenes: renderScenes.length };
  },
});
