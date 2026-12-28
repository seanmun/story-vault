"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, AudioLines, Film } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Letter = {
  id: string;
  title: string;
  summary: string;
  themes: string[];
  life_chapter: string;
  created_at: string;
  story_videos?: { status: string }[] | null;
};

// Only fetch paths for visible letters. Private media stays behind signed URLs.
export function useCovers(ids: string[]) {
  const [covers, set] = useState<Record<string, string>>({});
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    let active = true;
    async function load() {
      const db = createClient();
      const paths = new Map<string, string>();
      const list = key.split(",");
      for (let i = 0; i < list.length && active; i += 40) {
        const { data } = await db
          .from("story_scenes")
          .select("story_id,image_path,approved_path")
          .in("story_id", list.slice(i, i + 40))
          .eq("status", "done")
          .order("index");
        for (const scene of data ?? []) {
          if (scene.image_path && !paths.has(scene.story_id))
            paths.set(scene.story_id, scene.approved_path ?? scene.image_path);
        }
      }
      if (!active || !paths.size) return;
      const { data } = await db.storage
        .from("recordings")
        .createSignedUrls([...paths.values()], 3600);
      if (active && data)
        set(
          Object.fromEntries(
            [...paths.keys()].map((id, i) => [id, data[i]?.signedUrl || ""]),
          ),
        );
    }
    void load();
    const timer = setInterval(load, 3300000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [key]);
  return covers;
}
export function LetterCard({
  story,
  cover,
  seconds,
  actions,
  index,
  compact = false,
}: {
  story: Letter;
  cover?: string;
  seconds?: number;
  actions?: React.ReactNode;
  index: number;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState("");
  const fallback = "/memories/" + (index % 4) + ".webp";
  const src = cover && cover !== failed ? cover : fallback;
  const date = new Date(story.created_at).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return (
    <article className="tp-letter">
      <Link href={"/stories/" + story.id}>
        <div className="tp-photo">
          <Image
            fill
            unoptimized
            src={src}
            onError={() => setFailed(src)}
            alt=""
          />
          <span>
            <AudioLines size={15} />
            {seconds
              ? Math.floor(seconds / 60) +
                ":" +
                String(seconds % 60).padStart(2, "0")
              : "Letter"}
          </span>
          {story.story_videos?.some((v) => v.status === "ready") && (
            <span className="tp-film">
              <Film size={15} />
              Film
            </span>
          )}
        </div>
        <h3>{story.title}</h3>
        <p>
          {story.themes?.[0] || story.life_chapter} &nbsp;·&nbsp; {date}
        </p>
        {!compact && <p className="tp-summary">{story.summary}</p>}
      </Link>
      {actions && <div className="tp-actions">{actions}</div>}
    </article>
  );
}
export function RecentLetters({ owner }: { owner: string }) {
  const [letters, set] =
    useState<
      (Letter & { recordings: { duration_seconds: number } | null })[]
    >();
  const [failed, error] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      const result = await createClient()
        .from("stories")
        .select(
          "id,title,summary,themes,life_chapter,created_at,recordings(duration_seconds)",
        )
        .eq("user_id", owner)
        .eq("status", "ready")
        .order("created_at", { ascending: false })
        .limit(3);
      if (active) {
        error(!!result.error);
        set(result.data ?? []);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [owner]);
  const covers = useCovers(letters?.map((l) => l.id) ?? []);
  return (
    <section className="tp-shelf">
      <div className="tp-row">
        <h2>Recent letters</h2>
        <Link href="/stories">
          View all letters <ArrowRight size={18} />
        </Link>
      </div>
      {!letters ? (
        <p role="status">Loading your letters…</p>
      ) : failed ? (
        <p>
          Couldn’t load your letters.{" "}
          <Link href="/stories">Open the archive</Link>
        </p>
      ) : letters.length ? (
        <div className="tp-grid">
          {letters.map((story, i) => (
            <LetterCard
              key={story.id}
              story={story}
              cover={covers[story.id]}
              seconds={story.recordings?.duration_seconds}
              index={i}
              compact
            />
          ))}
        </div>
      ) : (
        <p>
          Your first letter will appear here. Start with the question above or
          tell a story of your own.
        </p>
      )}
    </section>
  );
}
