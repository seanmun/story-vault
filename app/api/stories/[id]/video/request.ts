import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { tasks } from "@trigger.dev/sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { generateStoryVideo } from "@/trigger/video";
import { canAssemble, stages, type FilmRequest } from "@/lib/film";
type Context = { params: Promise<{ id: string }> };
const fail = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

export async function POST(request: Request, context: Context) {
  return requestFilm(request, context, false);
}
export async function requestFilm(
  request: Request,
  { params }: Context,
  legacy: boolean,
) {
  const { id } = await params;
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return fail("Please sign in again.", 401);
  const { data: story } = await db
    .from("stories")
    .select("id,status,recording_id")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();
  if (!story || story.status !== "ready")
    return fail("Story unavailable.", 404);
  const body = request.headers.get("content-type")?.includes("application/json")
    ? await request.json().catch(() => null)
    : {};
  if (!body || typeof body !== "object" || Array.isArray(body))
    return fail("Invalid request.");
  const action = legacy
    ? body.all === true
      ? "remake"
      : "redraw"
    : (body.action ?? "auto");
  const { data: latest, error } = await db
    .from("story_videos")
    .select("render_version,status")
    .eq("story_id", id)
    .order("render_version", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return fail("Could not check film status.", 503);
  const version = latest?.render_version ?? 0;
  if (latest?.status === "rendering")
    return fail("Your film is already processing.", 409);
  if (body.version !== undefined && body.version !== version)
    return fail("The storyboard changed. Refresh to see it.", 409);
  const admin = createAdminClient();
  const { data: scenes, error: sceneError } = await db
    .from("story_scenes")
    .select("*")
    .eq("story_id", id)
    .order("index");
  if (sceneError) return fail("Could not load the scenes.", 503);
  const scene = scenes.find((s) =>
    legacy ? s.index === body.sceneIndex : s.id === body.sceneId,
  );
  if (action === "approve" || action === "undo") {
    if (
      !scene?.image_path ||
      scene.status !== "done" ||
      scene.image_path !== body.path
    )
      return fail("Please review the latest picture.", 409);
    const { error } = await admin
      .from("story_scenes")
      .update({ approved_path: action === "approve" ? scene.image_path : null })
      .eq("story_id", id)
      .eq("id", scene.id)
      .eq("image_path", scene.image_path)
      .eq("status", "done")
      .select("id")
      .single();
    if (error)
      return fail("Could not save your choice. Refresh and retry.", 409);
    return NextResponse.json({ saved: true });
  }
  const stage = stages.find((s) => s === action);
  if (!stage) return fail("Unknown step.");
  if (stage === "assemble" && !canAssemble(scenes))
    return fail("Review all the pictures before making your film.", 409);
  if (stage === "redraw" && !scene) return fail("Scene unavailable.", 404);
  if (stage === "illustrate" && !scenes.length)
    return fail("Plan your scenes first.");
  if (stage === "auto" && latest?.status === "ready")
    return NextResponse.json({ status: "ready" });
  if (stage === "plan" && scenes.length)
    return NextResponse.json({ status: "review" });
  if (
    body.direction !== undefined &&
    (typeof body.direction !== "string" || body.direction.length > 500)
  )
    return fail("Use up to 500 characters.");
  const { data: recording } = await db
    .from("recordings")
    .select("transcription_meta")
    .eq("id", story.recording_id)
    .eq("user_id", user.id)
    .single();
  if (
    !(recording?.transcription_meta as { words?: unknown[] } | null)?.words
      ?.length
  )
    return fail(
      "This recording needs word timestamps. Please re-transcribe it first.",
    );
  const job: FilmRequest = { storyId: id, version: version + 1, stage };
  if (stage === "redraw") {
    job.sceneId = scene!.id;
    job.direction = body.direction?.trim();
    job.seed = randomInt(1, 1000000);
  }
  // The unique version and partial active-job indexes serialize duplicate submissions.
  const { error: lock } = await admin
    .from("story_videos")
    .insert({
      story_id: id,
      render_version: job.version,
      status: "rendering",
      stage,
    });
  if (lock)
    return fail(
      lock.code === "23505"
        ? "Another request is underway."
        : "Film review is unavailable. Please try again later.",
      lock.code === "23505" ? 409 : 503,
    );
  try {
    await tasks.trigger<typeof generateStoryVideo>(
      "generate-story-video",
      job,
      { idempotencyKey: "story-film-" + id + "-" + job.version },
    );
  } catch {
    await admin
      .from("story_videos")
      .update({ status: "failed" })
      .eq("story_id", id)
      .eq("render_version", job.version)
      .eq("status", "rendering");
    return fail("Could not queue the film.", 502);
  }
  return NextResponse.json({ status: "rendering" });
}
