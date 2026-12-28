"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  chooseReference,
  findPerson,
  matchingPeople,
  nameKey,
} from "@/lib/characters";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Users } from "lucide-react";
import { toast } from "sonner";

type Person = {
  id: string;
  name: string;
  aliases: string[] | null;
  physical_description: string | null;
  reference_image_path: string | null;
};

type Photo = {
  id: string;
  characterId: string;
  path: string;
  url: string;
  era: string | null;
};
type Pin = {
  character_id: string;
  image_path: string | null;
  era: string | null;
};
type Cast = {
  canPin: boolean;
  pins: Pin[];
  people: Person[];
  names: string[];
  photos: Photo[];
};

export function StoryCast({
  storyId,
  metadataCharacters,
}: {
  storyId: string;
  metadataCharacters: { name: string; relationship?: string }[];
}) {
  const db = useRef(createClient()).current;
  const [cast, setCast] = useState<Cast | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [era, setEra] = useState("");
  const [choice, setChoice] = useState("");
  const [link, setLink] = useState("");
  const request = useRef(0);

  const load = useCallback(async () => {
    const version = ++request.current;
    try {
      const [roster, scenes, pins] = await Promise.all([
        db
          .from("characters")
          .select("id,name,aliases,physical_description,reference_image_path")
          .order("name"),
        db
          .from("story_scenes")
          .select("characters_present")
          .eq("story_id", storyId),
        db
          .from("current_story_appearances")
          .select("character_id,image_path,era")
          .eq("story_id", storyId),
      ]);
      // During rollout older Supabase projects may not have migration 00009 yet.
      if (pins.error && pins.error.code !== "PGRST205") throw pins.error;
      const selections = pins.data ?? [];
      if (roster.error || scenes.error) throw new Error();
      const labels = new Map([["narrator", "Narrator"]]);
      for (const name of [
        ...metadataCharacters.map((c) => c?.name),
        ...scenes.data.flatMap((s) => s.characters_present ?? []),
      ]) {
        if (typeof name !== "string") continue;
        const key = nameKey(name);
        if (key && !labels.has(key)) labels.set(key, name.trim());
      }
      const names = [...labels.values()];
      const ids = new Set(
        names
          .map((name) => findPerson(roster.data, name)?.id)
          .filter((id): id is string => !!id),
      );
      const photos: Photo[] = [];
      if (ids.size) {
        const { data, error } = await db
          .from("character_photos")
          .select("id,character_id,image_path,era_label")
          .in("character_id", [...ids])
          .order("created_at");
        if (error) throw error;
        const candidates = data.map((p) => ({
          id: p.id,
          characterId: p.character_id,
          path: p.image_path,
          era: p.era_label,
        }));
        for (const person of roster.data) {
          const path =
            selections.find((p) => p.character_id === person.id)?.image_path ??
            person.reference_image_path;
          if (
            ids.has(person.id) &&
            path &&
            !candidates.some(
              (c) => c.characterId === person.id && c.path === path,
            )
          ) {
            candidates.push({
              id: person.id,
              characterId: person.id,
              path,
              era: null,
            });
          }
        }
        if (candidates.length) {
          const signed = await db.storage.from("recordings").createSignedUrls(
            candidates.map((c) => c.path),
            3600,
          );
          if (signed.error) throw signed.error;
          candidates.forEach((c, i) =>
            photos.push({ ...c, url: signed.data[i]?.signedUrl ?? "" }),
          );
        }
      }
      if (version === request.current) {
        setCast({
          canPin: !pins.error,
          pins: selections,
          people: roster.data,
          names,
          photos,
        });
        setError("");
      }
    } catch {
      if (version === request.current)
        setError("We couldn’t load the people in this story.");
    }
  }, [db, metadataCharacters, storyId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(action: () => Promise<string>, stayOpen = false) {
    setBusy(true);
    try {
      const message = await action();
      if (!stayOpen) setEditing("");
      await load();
      toast.success(message);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Could not save. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveAppearance(
    character_id: string,
    image_path: string | null,
    label: string,
  ) {
    const { error } = await db.from("story_appearances").insert({
      story_id: storyId,
      character_id,
      image_path,
      era: label.trim() || null,
    });
    if (error) throw new Error("Could not save this story’s photo.");
    return image_path
      ? "Photo chosen for this story."
      : "Using the default for this story.";
  }

  async function owner() {
    const { data } = await db.auth.getUser();
    if (!data.user) throw new Error("Please sign in again to save.");
    return data.user.id;
  }

  async function upload(person: Person, file: File) {
    const userId = await owner();
    const ext = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    }[file.type];
    if (!ext) throw new Error("Please choose a JPEG, PNG or WebP photo.");
    const path =
      userId +
      "/characters/" +
      person.id +
      "/" +
      crypto.randomUUID() +
      "." +
      ext;
    const bucket = db.storage.from("recordings");
    const uploaded = await bucket.upload(path, file);
    if (uploaded.error)
      throw new Error("Could not upload this photo. Please try again.");
    const added = await db
      .from("character_photos")
      .insert({
        character_id: person.id,
        user_id: userId,
        image_path: path,
      })
      .select("id")
      .single();
    if (added.error) {
      await bucket.remove([path]);
      throw new Error("Could not save this photo.");
    }
    setEra("");
    setChoice(added.data.id);
    return "Photo added. Confirm it below for this story.";
  }

  if (error)
    return (
      <p role="alert">
        {error} <Button onClick={load}>Try again</Button>
      </p>
    );
  if (!cast) return <p role="status">Finding people in this story…</p>;

  return (
    <section className="mb-8" aria-label="People in this story">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <h2 className="label text-foreground">People in this story</h2>
        <Link href="/characters" className="text-gold-dark underline">
          All people
        </Link>
      </div>
      <p className="mb-4 text-muted-foreground">
        Choose how people looked at the time of this story, or skip ahead.
        Photos and names stay in All people. Your choices here apply only to new
        illustrations for this story.
      </p>
      {!cast.canPin && (
        <p role="status" className="mb-4">
          Story photo selection is not available yet. You can still set a
          default in All people.
        </p>
      )}
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        {cast.names.map((name) => {
          const matches = matchingPeople(cast.people, name);
          const person = matches.length === 1 ? matches[0] : null;
          const narrator = name === "Narrator";
          const title = narrator ? "You, the storyteller" : name;
          const photos = cast.photos.filter(
            (p) => p.characterId === person?.id,
          );
          const pin = cast.pins.find(
            (p) => p.character_id === person?.id && p.image_path,
          );
          const active = photos.find(
            (p) => p.path === (pin?.image_path ?? person?.reference_image_path),
          );
          const open = editing === name;
          return (
            <div
              key={name}
              className="rounded-lg border border-border bg-card p-4"
            >
              <div className="flex flex-wrap items-center gap-3">
                {active?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="size-16 rounded-md object-cover"
                    src={active.url}
                    alt={title}
                  />
                ) : (
                  <Users
                    className="size-10 text-muted-foreground"
                    aria-hidden
                  />
                )}
                <div className="flex-1 min-w-32 break-words">
                  <p className="font-medium">{title}</p>
                  {person && person.name !== name && (
                    <p>Linked to {person.name}</p>
                  )}
                  {matches.length > 1 ? (
                    <p role="alert">
                      This name matches multiple people (
                      {matches.map((p) => p.name).join(", ")}). No photo will be
                      used for this name.
                    </p>
                  ) : (
                    <p className="text-muted-foreground">
                      {active
                        ? !active.url
                          ? "Photo unavailable"
                          : pin
                            ? "Chosen for this story" +
                              (pin.era ? " · " + pin.era : "")
                            : "Using default photo"
                        : person?.physical_description ||
                          (person || narrator
                            ? "No photo selected"
                            : "Who is this?")}
                    </p>
                  )}
                </div>
                <Button
                  disabled={matches.length > 1 || (!!person && !cast.canPin)}
                  variant="outline"
                  size="lg"
                  aria-expanded={open}
                  onClick={() => {
                    setEditing(open ? "" : name);
                    setChoice(active?.id ?? "");
                    setEra(pin?.era ?? active?.era ?? "");
                    setLink("");
                  }}
                >
                  {open
                    ? "Close"
                    : person
                      ? "Choose photo"
                      : narrator
                        ? "Add my photo"
                        : "Identify"}
                </Button>
              </div>
              {open &&
                matches.length < 2 &&
                (person ? (
                  <div className="mt-4 space-y-4 border-t border-border pt-4">
                    <div className="flex flex-wrap gap-3">
                      {photos.map((p, i) => (
                        <button
                          key={p.id}
                          disabled={!p.url}
                          aria-pressed={choice === p.id}
                          onClick={() => {
                            setChoice(p.id);
                            setEra(
                              (p.id === active?.id ? pin?.era : null) ??
                                p.era ??
                                "",
                            );
                          }}
                          className="rounded-lg border border-border p-2 aria-pressed:ring-2 ring-gold-dark aria-pressed:bg-muted"
                        >
                          {p.url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.url}
                              alt=""
                              className="mb-2 size-28 rounded object-cover"
                            />
                          )}
                          {p.url ? p.era || "Photo " + (i + 1) : "Unavailable"}
                        </button>
                      ))}
                    </div>
                    <label className="block">
                      Add a photo
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="block w-full file:underline file:mr-2"
                        onChange={(ev) => {
                          const file = ev.target.files?.[0];
                          ev.target.value = "";
                          if (file) void save(() => upload(person, file), true);
                        }}
                      />
                    </label>
                    {choice && (
                      <label className="block">
                        Age or time period (optional)
                        <input
                          className="mt-2 block w-full rounded-md border border-border bg-background p-3"
                          maxLength={80}
                          placeholder="About 25, summer of 1968"
                          value={era}
                          onChange={(e) => setEra(e.target.value)}
                        />
                      </label>
                    )}
                    <div className="flex flex-wrap gap-3">
                      <Button
                        size="lg"
                        disabled={
                          !choice ||
                          (choice === active?.id &&
                            !!pin &&
                            era.trim() === (pin.era ?? ""))
                        }
                        onClick={() =>
                          save(async () => {
                            const photo = chooseReference(
                              photos,
                              person.id,
                              choice,
                            );
                            if (!photo.url)
                              throw new Error("This photo is unavailable.");
                            return saveAppearance(person.id, photo.path, era);
                          })
                        }
                      >
                        Use for this story
                      </Button>
                      {pin && (
                        <Button
                          variant="outline"
                          size="lg"
                          onClick={() =>
                            save(() => saveAppearance(person.id, null, ""))
                          }
                        >
                          Use default instead
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {!narrator && cast.people.length > 0 && (
                      <>
                        <select
                          value={link}
                          onChange={(e) => setLink(e.target.value)}
                          aria-label={"Match " + name}
                          className="block w-full h-12 rounded border bg-background px-2"
                        >
                          <option value="">Choose a person you’ve added</option>
                          {cast.people.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        <Button
                          size="lg"
                          disabled={!link}
                          onClick={() =>
                            save(async () => {
                              const target = cast.people.find(
                                (p) => p.id === link,
                              );
                              if (!target) throw new Error("Choose a person.");
                              const aliases = [
                                ...new Set([...(target.aliases ?? []), name]),
                              ];
                              const result = await db
                                .from("characters")
                                .update({ aliases })
                                .eq("id", link)
                                .select("id")
                                .single();
                              if (result.error)
                                throw new Error("Could not link this person.");
                              return name + " is now linked to " + target.name;
                            })
                          }
                        >
                          Confirm match
                        </Button>
                      </>
                    )}
                    <div>
                      <Button
                        size="lg"
                        variant="outline"
                        className="px-3"
                        onClick={() =>
                          save(async () => {
                            const result = await db.from("characters").insert({
                              user_id: await owner(),
                              name,
                              role: narrator ? "storyteller" : null,
                            });
                            if (result.error)
                              throw new Error(
                                "Could not add this person. Check All people for an existing name.",
                              );
                            return "Added. You can now choose a photo.";
                          }, true)
                        }
                      >
                        {narrator
                          ? "Add me as storyteller"
                          : "Add as a new person"}
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          );
        })}
      </fieldset>
      {busy && <p role="status">Saving…</p>}
    </section>
  );
}
