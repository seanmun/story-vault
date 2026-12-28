// Run with PGlite installed in an isolated test environment, never a live database.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const [a, b, one, two, other, person, stranger] = Array.from(
  { length: 7 },
  () => crypto.randomUUID(),
);
await db.exec(`create role authenticated; create role anon; create role service_role bypassrls;
create schema auth; grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql as $$ select current_setting('test.viewer')::uuid $$;
create table profiles(id uuid primary key);
create table stories(id uuid primary key,user_id uuid);
create table characters(id uuid primary key,user_id uuid, reference_image_path text);
create table character_photos(character_id uuid,user_id uuid,image_path text);
grant select on stories,characters,character_photos to authenticated;
insert into profiles values ('${a}'),('${b}');
insert into stories values ('${one}','${a}'), ('${two}','${a}'), ('${other}','${b}');
insert into characters values ('${person}','${a}','${a}/default'),('${stranger}','${b}',null);
insert into character_photos values ('${person}','${a}','${a}/young');`);
await db.exec(
  readFileSync(
    new URL(
      "../../supabase/migrations/00009_story_appearances.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(`set role authenticated;set test.viewer='${a}'`);
const save = (story, who, path, era = null) =>
  db.query(
    "insert into story_appearances(story_id,character_id,image_path,era) values ($1,$2,$3,$4)",
    [story, who, path, era],
  );
const read = async () =>
  (
    await db.query(
      "select story_id,image_path,era from current_story_appearances order by revision",
    )
  ).rows;
await save(one, person, a + "/young", "About 25");
await save(two, person, a + "/default");
assert.deepEqual(await read(), [
  { story_id: one, image_path: a + "/young", era: "About 25" },
  { story_id: two, image_path: a + "/default", era: null },
]);
await assert.rejects(save(other, person, null));
await assert.rejects(save(one, stranger, null));
await assert.rejects(save(one, person, b + "/young"));
await assert.rejects(save(one, person, a + "/unknown"));
await assert.rejects(db.exec("delete from story_appearances"));
await save(one, person, null);
assert.equal((await read())[1].image_path, null);
assert.equal(
  (await db.query("select * from story_appearances")).rows.length,
  3,
);
await db.exec(`set test.viewer='${b}'`);
assert.deepEqual(await read(), []);
await db.close();
console.log("Appearance history, defaults, ownership and isolation passed");
