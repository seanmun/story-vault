"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Film, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { pendingFrames, timecode } from "@/lib/storyboard";
import { canAssemble, type Stage } from "@/lib/film";
import type { Database } from "@/lib/supabase/types";

type Row = Database["public"]["Tables"];
type Scene = Pick<
  Row["story_scenes"]["Row"],
  | "id"
  | "index"
  | "start_ms"
  | "end_ms"
  | "setting"
  | "image_path"
  | "approved_path"
  | "direction"
  | "status"
  | "characters_present"
>;
type Film = Pick<
  Row["story_videos"]["Row"],
  "id" | "status" | "render_version" | "stage" | "video_path" | "created_at"
>;
type Board = { scenes: Scene[]; films: Film[]; urls: Record<string, string> };
type Action = Stage | "approve" | "undo";
const progress: Record<Stage, string> = {
  plan: "Finding moments in your recording",
  auto: "Making your film",
  remake: "Making a new version",
  redraw: "Drawing a new picture",
  illustrate: "Illustrating your story",
  assemble: "Putting your film together",
};
const confirmation: Partial<Record<Action, string>> = {
  plan: "Use the story service to plan scenes from your recording? This may incur a charge.",
  auto: "Create pictures and a film automatically with your original recording? This uses paid services.",
  illustrate:
    "Create the missing pictures with the illustration service? This may incur a charge.",
  redraw:
    "Draw a new version of this picture? This uses the illustration service and may incur a charge.",
  remake:
    "Redraw every picture with your current photos and make a new film? This uses paid services.",
  assemble:
    "Make a film with the approved pictures and your original recording? This uses rendering services.",
};

export function StoryVideo({
  storyId,
  onPlanned,
}: {
  storyId: string;
  onPlanned?: () => void;
}) {
  const db = useRef(createClient()).current;
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [selected, select] = useState("");
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState("");
  const [direction, setDirection] = useState("");
  const sequence = useRef<symbol | null>(null);
  const previous = useRef<string | undefined>(undefined);
  const load = useCallback(async () => {
    const seq = Symbol();
    sequence.current = seq;
    try {
      const [jobs, frames] = await Promise.all([
        db
          .from("story_videos")
          .select("id,status,render_version,stage,video_path,created_at")
          .eq("story_id", storyId)
          .order("render_version", { ascending: false }),
        db
          .from("story_scenes")
          .select("*")
          .eq("story_id", storyId)
          .order("index"),
      ]);
      if (jobs.error || frames.error) throw Error();
      const films = jobs.data,
        scenes = frames.data;
      const paths = [
        ...new Set(
          [
            ...scenes.map((s) => s.image_path),
            ...films.map((f) => f.video_path),
          ].filter((v): v is string => !!v),
        ),
      ];
      const urls: Record<string, string> = {};
      if (paths.length) {
        const signed = await db.storage
          .from("recordings")
          .createSignedUrls(paths, 3600);
        if (signed.error) throw Error();
        signed.data.forEach((item, i) => {
          if (item.signedUrl) urls[paths[i]] = item.signedUrl;
        });
      }
      if (seq !== sequence.current) return;
      if (previous.current === "rendering" && films[0]?.status !== "rendering")
        onPlanned?.();
      previous.current = films[0]?.status;
      setBoard({ scenes, films, urls });
      setError("");
    } catch {
      if (seq === sequence.current)
        setError("We couldn’t load your film. Please try again.");
    }
  }, [db, storyId, onPlanned]);
  const latest = board?.films[0];
  const running = latest?.status === "rendering";
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => {
      clearTimeout(timer);
      sequence.current = null;
    };
  }, [load]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), 8000);
    return () => clearInterval(timer);
  }, [load, running]);
  async function send(action: Action, scene?: Scene) {
    if (saving || running || !board) return;
    if (confirmation[action] && !window.confirm(confirmation[action])) return;
    setSaving(true);
    try {
      const res = await fetch("/api/stories/" + storyId + "/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          version: latest?.render_version ?? 0,
          sceneId: scene?.id,
          path: scene?.image_path,
          direction: action === "redraw" ? direction.trim() : undefined,
        }),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || "Please try again.");
      setEdit("");
      setDirection("");
      select("");
      if (result.status === "rendering") previous.current = "rendering";
      if (action === "assemble" || action === "auto" || action === "remake")
        setShow(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start.");
    } finally {
      setSaving(false);
    }
  }
  const scenes = board?.scenes ?? [];
  const ready =
    board?.films.filter((f) => f.status === "ready" && f.video_path) ?? [];
  const film = ready.find((f) => f.id === selected) ?? ready[0];
  const done = scenes.filter((s) => s.image_path && s.status === "done").length;
  const pending = pendingFrames(
    scenes.map((s) => ({ id: s.id, path: s.image_path })),
    Object.fromEntries(scenes.map((s) => [s.id, s.approved_path ?? ""])),
  );
  const review =
    show || latest?.status === "review" || latest?.status === "failed" || !film;
  return (
    <section
      id="film"
      className="my-10 space-y-5 border-y border-border py-7"
      aria-label="Your story film"
    >
      <div className="flex items-center gap-3">
        <Film aria-hidden className="text-gold-dark" />
        <h2>Your story film</h2>
      </div>
      {error && (
        <div role="alert">
          {error}{" "}
          <Button variant="outline" onClick={load}>
            Refresh
          </Button>
        </div>
      )}
      {!board && !error && <p role="status">Finding your film…</p>}
      {film?.video_path && (
        <div className="space-y-3">
          {ready.length > 1 && (
            <label>
              Finished films{" "}
              <select
                className="rounded-md border p-2 bg-background"
                value={film.id}
                onChange={(e) => select(e.target.value)}
              >
                {ready.map((f, i) => (
                  <option key={f.id} value={f.id}>
                    Film {ready.length - i} ·{" "}
                    {new Date(f.created_at).toLocaleDateString()}
                  </option>
                ))}
              </select>
            </label>
          )}
          {board?.urls[film.video_path] ? (
            <video
              key={film.id}
              controls
              src={board.urls[film.video_path]}
              className="w-full rounded-lg"
              preload="metadata"
            />
          ) : (
            <Button variant="outline" onClick={load}>
              Reload film
            </Button>
          )}
          {!review && !running && (
            <Button size="lg" variant="outline" onClick={() => setShow(true)}>
              Review pictures or make changes
            </Button>
          )}
        </div>
      )}
      {running && (
        <div role="status" className="flex gap-3">
          <Loader2 className="animate-spin" />
          <div>
            {progress[latest.stage as Stage] ?? "Making your film"}…{" "}
            {scenes.length > 0 && (
              <p>
                {done} of {scenes.length} pictures ready.
              </p>
            )}
            <p>You can leave this page and come back.</p>
          </div>
        </div>
      )}
      {board && !running && review && (
        <fieldset disabled={saving} className="space-y-5 min-w-0">
          {latest?.status === "failed" && (
            <p role="alert">
              We couldn’t finish that step. Your story and earlier films are
              safe.
            </p>
          )}
          {!scenes.length ? (
            <>
              <p>
                See the scenes first and choose your pictures, or let us make
                the whole film with your original voice.
              </p>
              <div className="flex gap-3 flex-wrap">
                <Button size="lg" onClick={() => send("plan")}>
                  Plan my scenes
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => send("auto")}
                >
                  Make it for me
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <h3>Review the pictures</h3>
                <p>
                  Look through each moment. Choose the pictures you like or tell
                  us what to change. Your original voice stays the same.
                </p>
                <progress
                  className="w-full h-2 rounded-full overflow-hidden [&::-webkit-progress-value]:bg-primary [&::-webkit-progress-bar]:bg-muted"
                  max={scenes.length}
                  value={scenes.length - pending.length}
                  aria-label="Pictures approved"
                />
                <p>
                  {scenes.length - pending.length} of {scenes.length} approved
                </p>
              </div>
              {done < scenes.length && (
                <Button size="lg" onClick={() => send("illustrate")}>
                  Draw missing pictures
                </Button>
              )}
              {scenes.map((s, i) => {
                const path = s.image_path,
                  url = path && board.urls[path],
                  ok =
                    !!path && s.approved_path === path && s.status === "done";
                return (
                  <article
                    key={s.id}
                    className="rounded-xl border border-border bg-card overflow-hidden"
                  >
                    {/* Private signed URLs are short lived and bypass the shared image cache. */}
                    {url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        alt={s.setting || "Picture " + (i + 1)}
                        className="aspect-video w-full object-contain bg-muted"
                        src={url}
                      />
                    )}
                    <div className="p-5 space-y-3">
                      <p className="label text-gold-dark">
                        Moment {i + 1} · {timecode(s.start_ms / 1000)} –{" "}
                        {timecode(s.end_ms / 1000)}
                      </p>
                      <h3>{s.setting || "Scene " + (i + 1)}</h3>
                      {!!s.characters_present?.length && (
                        <p className="text-muted-foreground">
                          {s.characters_present.join(", ")}
                        </p>
                      )}
                      {s.direction && <p>“{s.direction}”</p>}
                      {path && !url && (
                        <Button variant="outline" onClick={load}>
                          Reload picture
                        </Button>
                      )}
                      <div className="flex flex-wrap gap-3 items-center">
                        {ok ? (
                          <>
                            <span className="flex items-center gap-2">
                              <Check />
                              Approved
                            </span>
                            <Button
                              variant="outline"
                              onClick={() => send("undo", s)}
                            >
                              Undo
                            </Button>
                          </>
                        ) : url && s.status === "done" ? (
                          <Button size="lg" onClick={() => send("approve", s)}>
                            Looks good
                          </Button>
                        ) : null}
                        <Button
                          variant="outline"
                          size="lg"
                          onClick={() => {
                            setEdit(edit === s.id ? "" : s.id);
                            setDirection(s.direction ?? "");
                          }}
                        >
                          {edit === s.id
                            ? "Cancel"
                            : url
                              ? "Change picture"
                              : "Draw this picture"}
                        </Button>
                      </div>
                      {edit === s.id && (
                        <div className="space-y-3">
                          <label className="block">
                            What should we show? (optional)
                            <textarea
                              className="mt-2 w-full bg-background rounded-lg border p-3"
                              maxLength={500}
                              value={direction}
                              onChange={(e) => setDirection(e.target.value)}
                              placeholder="The car was blue and it was snowing."
                            />
                          </label>
                          <Button size="lg" onClick={() => send("redraw", s)}>
                            <RefreshCw /> Draw this moment
                          </Button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              <Button
                size="lg"
                disabled={!canAssemble(scenes)}
                onClick={() => send("assemble")}
              >
                Make my film with these pictures
              </Button>
              {!canAssemble(scenes) && (
                <p>Approve each picture to finish your film.</p>
              )}
              {film && (
                <details>
                  <summary className="cursor-pointer">More options</summary>
                  <Button
                    variant="outline"
                    className="mt-4"
                    onClick={() => send("remake")}
                  >
                    Redraw all and make a new film
                  </Button>
                </details>
              )}
            </>
          )}
        </fieldset>
      )}
      {saving && <p role="status">Saving…</p>}
    </section>
  );
}
