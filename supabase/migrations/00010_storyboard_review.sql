-- New requests append a render version. Existing ready films stay readable.
alter table public.story_videos drop constraint story_videos_status_check;
alter table public.story_videos add constraint story_videos_status_check
 check (status in ('rendering','ready','failed','review'));
alter table public.story_videos add column stage text not null default 'auto'
 check (stage in ('auto','plan','illustrate','redraw','assemble','remake')),
 add column cast_snapshot jsonb check(jsonb_typeof(cast_snapshot)='array'),
 add column frame_manifest jsonb;
create unique index one_active_film_job on public.story_videos(story_id)
 where status='rendering';
alter table public.story_scenes add column approved_path text,
 add column direction text check(length(direction)<=500),
 add column reference_path text;
-- Each approval belongs to one specific file. Replacing it invalidates approval.
alter table public.story_scenes add constraint approval_matches_frame
 check (approved_path is null or (image_path is not null and approved_path = image_path));
