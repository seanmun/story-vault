-- Append a decision, including a null path when returning to the account default.
create table public.story_appearances (
  revision bigint generated always as identity primary key,
  story_id uuid not null references public.stories(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  image_path text,
  era text check (length(era) <= 80),
  created_at timestamptz not null default now(),
  check (image_path is not null or era is null)
);
create index story_appearance_lookup on public.story_appearances(story_id,character_id,revision desc);
alter table public.story_appearances enable row level security;
revoke all on public.story_appearances from anon, authenticated;
grant select, insert(story_id, character_id, image_path, era) on public.story_appearances to authenticated;
create policy read_appearances on public.story_appearances for select to authenticated
  using (user_id = auth.uid());
create policy save_appearance on public.story_appearances for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select from public.stories s where s.id = story_id and s.user_id = auth.uid())
    and exists (select from public.characters c where c.id = character_id and c.user_id = auth.uid()
      and (story_appearances.image_path is null or (
        split_part(story_appearances.image_path,'/',1) = auth.uid()::text
        and (c.reference_image_path = story_appearances.image_path or exists (
          select from public.character_photos p where p.character_id = c.id
          and p.user_id = auth.uid() and p.image_path = story_appearances.image_path
        ))
      )))
  );
create view public.current_story_appearances with (security_invoker = true) as
  select distinct on (story_id,character_id) story_id,character_id,user_id,image_path,era,revision
  from public.story_appearances order by story_id,character_id,revision desc;
grant select on public.current_story_appearances to authenticated, service_role;
