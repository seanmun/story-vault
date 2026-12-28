"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Film,
  Loader2,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Expand,
  X,
} from "lucide-react";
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
  const [position, setPosition] = useState("");
  const [loaded, setLoaded] = useState("");
  const [broken, setBroken] = useState("");
  const zoom = useRef<HTMLDialogElement>(null);
  const anchor = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const landed = useRef(false);
  const focusPicture = useRef(false);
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
      if (action === "approve" && scene) {
        const index = scenes.findIndex((s) => s.id === scene.id);
        const next = [
          ...scenes.slice(index + 1),
          ...scenes.slice(0, index),
        ].find((s) => !s.image_path || s.approved_path !== s.image_path);
        setPosition(next?.id ?? scene.id);
        focusPicture.current = true;
      } else if (scene) setPosition(scene.id);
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
  const index = Math.max(
    0,
    scenes.findIndex((s) => s.id === (position || pending[0]?.id)),
  );
  const scene = scenes[index];
  const path = scene?.image_path;
  const url = path && board?.urls[path];
  const approved =
    !!path && scene.approved_path === path && scene.status === "done";
  const complete = canAssemble(scenes);
  const editing = !!edit && edit === scene?.id;
  function move(i: number) {
    if (!scenes[i]) return;
    focusPicture.current = true;
    setPosition(scenes[i].id);
    setEdit("");
    setDirection("");
  }
  useEffect(() => {
    if (!board) return;
    if (!landed.current) {
      landed.current = true;
      if (location.hash === "#film") anchor.current?.scrollIntoView();
    }
    if (focusPicture.current && !saving && heading.current) {
      focusPicture.current = false;
      heading.current.focus({ preventScroll: true });
      heading.current.scrollIntoView({ block: "nearest" });
    }
  }, [board, index, saving]);
  return (
    <section
      ref={anchor}
      id="film"
      className="my-10 space-y-5 border-y border-border py-7"
      aria-label="Your story film"
    >
      <div className="flex items-center gap-3">
        <Film aria-hidden className="text-gold-dark" />
        <h2>
          {review && scenes.length && !running
            ? "Choose your pictures"
            : "Your story film"}
        </h2>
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
              <div className="tp-review">
                <div className="tp-count" role="status">
                  <strong>
                    Picture {index + 1} of {scenes.length}
                  </strong>
                  <span>
                    {scenes.length - pending.length} of {scenes.length} approved
                  </span>
                </div>
                <progress
                  max={scenes.length}
                  value={scenes.length - pending.length}
                  aria-label="Pictures approved"
                />
                <h3 ref={heading} tabIndex={-1}>
                  {scene.setting || "Picture " + (index + 1)}
                </h3>
                {url && broken !== url ? (
                  <>
                    <button
                      className="tp-enlarge"
                      aria-label="Enlarge picture"
                      onClick={() => zoom.current?.showModal()}
                    >
                      {/* Signed private images must bypass the shared cache. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        key={url}
                        src={url}
                        alt={scene.setting || "Story illustration"}
                        onLoad={() => setLoaded(url)}
                        onError={() => setBroken(url)}
                      />
                      <span>
                        <Expand size={20} />
                        Enlarge
                      </span>
                    </button>
                    <dialog
                      ref={zoom}
                      aria-label="Enlarged picture"
                      onClick={(e) => {
                        if (e.target === e.currentTarget) zoom.current?.close();
                      }}
                    >
                      <Button onClick={() => zoom.current?.close()}>
                        <X /> Close
                      </Button>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={scene.setting || "Story illustration"}
                      />
                    </dialog>
                  </>
                ) : path ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setBroken("");
                      void load();
                    }}
                  >
                    Reload picture
                  </Button>
                ) : (
                  <p>No picture yet for this part of your story.</p>
                )}
                {editing ? (
                  <div className="space-y-4">
                    <label>
                      What would you like to change?
                      <textarea
                        autoFocus
                        rows={3}
                        maxLength={500}
                        value={direction}
                        onChange={(e) => setDirection(e.target.value)}
                        placeholder="For example, the truck was blue."
                      />
                    </label>
                    <p>
                      Drawing a new picture may cost money. Your other pictures
                      stay the same.
                    </p>
                    <div className="tp-choices">
                      <Button onClick={() => send("redraw", scene)}>
                        <RefreshCw />
                        Draw this moment
                      </Button>
                      <Button variant="outline" onClick={() => setEdit("")}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    {complete ? (
                      <div className="tp-finish" role="status">
                        <p>
                          All pictures approved. Your film will use your
                          original voice.
                        </p>
                        <Button onClick={() => send("assemble")}>
                          Make my film with these pictures
                        </Button>
                      </div>
                    ) : (
                      approved &&
                      pending.length > 0 && (
                        <Button
                          onClick={() =>
                            move(
                              scenes.findIndex((s) => s.id === pending[0].id),
                            )
                          }
                        >
                          Continue review
                        </Button>
                      )
                    )}
                    <div className="tp-choices">
                      {approved ? (
                        <Button
                          variant="outline"
                          onClick={() => send("undo", scene)}
                        >
                          Undo approval
                        </Button>
                      ) : url && broken !== url && scene.status === "done" ? (
                        <Button
                          disabled={loaded !== url}
                          onClick={() => send("approve", scene)}
                        >
                          <Check />
                          Looks good
                        </Button>
                      ) : null}
                      <Button
                        variant="outline"
                        onClick={() => {
                          setEdit(scene.id);
                          setDirection(scene.direction ?? "");
                        }}
                      >
                        {path ? "Change picture" : "Draw this picture"}
                      </Button>
                    </div>
                    <p role="status">
                      {approved
                        ? "Saved. You can change your mind later."
                        : path
                          ? "Choose “Looks good” to save and move on."
                          : "You can draw one picture or all the missing ones."}
                    </p>
                    <div className="tp-turn">
                      <Button
                        variant="outline"
                        disabled={!index}
                        onClick={() => move(index - 1)}
                      >
                        <ArrowLeft />
                        Back
                      </Button>
                      <span>{timecode(scene.start_ms / 1000)}</span>
                      <Button
                        variant="outline"
                        disabled={index === scenes.length - 1}
                        onClick={() => move(index + 1)}
                      >
                        Next
                        <ArrowRight />
                      </Button>
                    </div>
                    {done < scenes.length && (
                      <Button onClick={() => send("illustrate")}>
                        Draw missing pictures
                      </Button>
                    )}
                  </>
                )}
              </div>
              {film && !editing && (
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
      {film?.video_path && (
        <div className="space-y-3">
          {review && <h3>Finished films</h3>}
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
    </section>
  );
}
