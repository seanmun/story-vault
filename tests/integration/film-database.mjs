import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const story = crypto.randomUUID();
await db.exec(`create table story_videos(story_id uuid,render_version int,status text check(status in ('rendering','failed','ready')),unique(story_id,render_version));
create table story_scenes(image_path text);
insert into story_videos values ('${story}',1,'ready');
insert into story_scenes values ('first.jpg');`);
await db.exec(
  readFileSync(
    new URL(
      "../../supabase/migrations/00010_storyboard_review.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const submit = (v) =>
  db.query(
    "insert into story_videos(story_id,render_version,status)values($1,$2,'rendering')",
    [story, v],
  );
await submit(2);
await assert.rejects(submit(3));
await db.exec("update story_videos set status='review' where render_version=2");
await submit(3);
await db.exec("update story_scenes set approved_path='first.jpg'");
await assert.rejects(db.exec("update story_scenes set image_path='next.jpg'"));
await db.exec(
  "update story_scenes set image_path='next.jpg',approved_path=null",
);
assert.equal(
  (await db.query("select status from story_videos where render_version=1"))
    .rows[0].status,
  "ready",
);
await db.close();
console.log("Single active job, approval validation and prior films passed");
