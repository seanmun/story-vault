import { createClient } from "@/lib/supabase/client";
import type { Draft } from "./recording-drafts";
import { toast } from "sonner";

export async function uploadLetter(draft: Draft) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || draft.owner !== user.id)
    throw new Error("Sign back into the same account to save this recording.");
  const { blob, id } = draft;
  const base = blob.type.split(";")[0] || "audio/webm";
  const ext = base.includes("mp4")
    ? "mp4"
    : base.includes("ogg")
      ? "ogg"
      : "webm";
  const path = user.id + "/" + id + "." + ext;
  const { error } = await supabase.storage
    .from("recordings")
    .upload(path, blob.slice(0, blob.size, base), {
      contentType: base,
      upsert: true,
    });
  if (error)
    throw new Error(
      "Couldn’t upload. Try again when your connection is stable.",
    );
  const res = await fetch("/api/recordings/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      storagePath: path,
      draftId: id,
      durationSeconds: draft.seconds,
      mimeType: base,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Couldn’t save your letter.");
  if (!data.queued) {
    // Fallback: drive the pipeline from the client (works without
    // Trigger.dev; the reaper also re-queues anything stranded).
    fetch("/api/transcribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordingId: data.id }),
    })
      .then((r) => r.json())
      .then((result) => {
        if (result.transcription) {
          toast.success("Transcription complete! Generating your story...");

          fetch("/api/stories/generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ recordingId: data.id }),
          })
            .then((r) => r.json())
            .then((storyResult) => {
              if (storyResult.title) {
                toast.success(`Story ready: "${storyResult.title}"`);
              } else if (storyResult.error) {
                toast.error("Story generation failed: " + storyResult.error);
              }
            })
            .catch(() => {
              toast.error("Story generation failed.");
            });
        } else if (result.error) {
          toast.error("Transcription failed: " + result.error);
        }
      })
      .catch(() => {
        toast.error("Transcription failed.");
      });
  }
}
