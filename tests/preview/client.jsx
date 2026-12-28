import { createRoot } from "react-dom/client";
import { StoryVideo } from "../../components/StoryVideo";
import { StoryCast } from "../../components/StoryCast";
import { Toaster } from "sonner";
import { canAssemble } from "../../lib/film";
const people = [
  { id: "a", name: "Narrator", aliases: [] },
  { id: "b", name: "Pat", aliases: ["Dad"] },
];
const photos = [],
  pins = [],
  scenes = [],
  films = [],
  files = {};
const db = {
  auth: { getUser: async () => ({ data: { user: { id: "test" } } }) },
  storage: {
    from: () => ({
      upload: async (path, file) => {
        files[path] = URL.createObjectURL(file);
        return {};
      },
      createSignedUrls: async (paths) => ({
        data: paths.map((path) => ({ signedUrl: files[path] ?? path })),
      }),
    }),
  },
  from(table) {
    const data = {
      characters: people,
      character_photos: photos,
      current_story_appearances: pins,
      story_scenes: scenes,
      story_videos: films,
    }[table];
    return {
      select() {
        return this;
      },
      eq() {
        return this;
      },
      in() {
        return this;
      },
      order() {
        return { data: [...data] };
      },
      then(resolve) {
        resolve({ data: [...data] });
      },
      insert(row) {
        const id = crypto.randomUUID();
        if (table === "story_appearances") {
          pins.splice(
            0,
            pins.length,
            ...pins.filter((x) => x.character_id !== row.character_id),
            row,
          );
        }
        if (table === "character_photos") photos.push({ ...row, id });
        return { select: () => ({ single: () => ({ data: { id } }) }) };
      },
    };
  },
};
export const createClient = () => db;
window.fetch = async (path, opts) => {
  if (path !== "/api/stories/fixture/video")
    throw Error("External requests disabled.");
  const { action, sceneId, direction } = JSON.parse(opts.body);
  if (action === "assemble" && !canAssemble(scenes))
    return Response.json({ error: "Review first" }, { status: 409 });
  if (!scenes.length)
    [
      "Morning on the lake",
      "Out on the water",
      "Setting sail for home",
    ].forEach((setting, index) =>
      scenes.push({
        id: "scene-" + index,
        index,
        setting,
        start_ms: index * 3000,
        end_ms: index * 3000 + 3000,
        status: "pending",
        image_path: null,
        characters_present: ["Dad", "Narrator"],
      }),
    );
  const scene = scenes.find((s) => s.id === sceneId);
  if (action === "approve" || action === "undo") {
    scene.approved_path = action === "approve" ? scene.image_path : null;
    return Response.json({ saved: true });
  }
  const version = films.length + 1;
  for (const s of scenes) {
    if (
      action === "remake" ||
      (action === "redraw" && s === scene) ||
      (["illustrate", "auto"].includes(action) && !s.image_path)
    ) {
      const alternate = s.image_path && !s.image_path.startsWith("/night");
      Object.assign(s, {
        direction,
        image_path:
          (alternate ? "/night" : "/day") + s.index + ".jpg?v=" + version,
        status: "done",
        approved_path: null,
      });
    }
  }
  const ready = ["auto", "assemble", "remake"].includes(action);
  const variant = scenes
    .map((s) => Number(s.image_path?.startsWith("/night") ?? false))
    .join("");
  films.unshift({
    id: String(version),
    render_version: version,
    created_at: new Date().toISOString(),
    status: ready ? "ready" : "review",
    stage: action,
    video_path: ready ? "/film-" + variant + ".mp4" : null,
  });
  return Response.json({ status: "rendering" });
};
const originalConfirm = window.confirm;
window.confirm = () =>
  originalConfirm(
    "Run this simulated step? No paid services or external requests.",
  );
createRoot(document.getElementById("root")).render(
  <main className="tp-studio px-6 py-8 max-w-3xl mx-auto">
    <p className="label text-gold-dark">To Posterity · Isolated preview</p>
    <h1 className="my-6">A day on the lake</h1>
    <p className="lead mb-4">
      I remember the little sailboat Dad and I took out one summer morning.
    </p>
    <p className="mb-8 rounded-lg bg-muted p-4">
      Fictional sample. Redrawing switches between day and night. Photos and
      notes test the controls only. Films are silent. Reload to reset.
    </p>
    <StoryCast storyId="fixture" metadataCharacters={[{ name: "Dad" }]} />
    <StoryVideo storyId="fixture" />
    <Toaster />
  </main>,
);
