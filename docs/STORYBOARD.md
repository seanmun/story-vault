# Story film review

## Safe local preview

Use Node 24 with dependencies installed, FFmpeg, FFprobe and Chromium for
Playwright. Run `npm run preview:film` and open http://127.0.0.1:3010.
The isolated harness loads StoryCast and StoryVideo with in-memory fixtures.
Three original geometric drawings replace model output. Changing a picture
alternates day and night. Inputs never leave the browser. Reloading resets it.
Run `npm run test:film` for stage logic, a simulated worker interruption, database
fixtures, photo selection and mobile browser verification. Use `npm run lint` and
`npm run build` for the application checks.

## Staging checklist

The integrated application still uses Supabase, Trigger.dev and paid providers.
The offline preview is the safe place to explore without those connections.
Production schema includes 00009 and 00010 as of 2026-12-27.

1. Start with a separate staging project and compare its actual schema, storage
   policies and MIME limits to migrations 00001–00008. Confirm ownership, backups
   and age of existing rendering rows. Resolve stranded jobs before installing
   the partial unique index. Drain existing tasks before switching worker payloads.
2. Apply 00009 for append-only story appearance choices. A null selection returns
   to the account default. The current view uses the viewer's RLS permissions.
   Then apply 00010 for cast snapshots, frame manifests, scene approval paths,
   distinct stages and one active job per story. The new web app and worker need
   the same schema. Keep Trigger environment variables separate from production.
3. Test through two isolated accounts. Check photo ownership, aliases, old uploads,
   changing the default, prior ready films and denied cross-account access.
4. With explicit provider authorization, test plan → illustrate → approve →
   assemble, a single correction, resume after interruption, and auto. The worker
   reads only the recording owner's audio. Approved picture paths must match the
   current files. Earlier film files are retained. A new cast decision affects
   newly drawn scenes. It does not redraw approved scenes automatically.
5. Verify playback and timing against a real test recording. Inspect signed URL
   expiry and provider failures. New paths include the job version. Extend object
   cleanup and retention before broad rollout, accounting for all versions and
   any photos still referenced. Database deletion alone does not purge objects.

## Operational limits

A saved job version, unique active index, Trigger idempotency key, cast snapshot
and versioned output paths prevent repeated work for completed stages. A provider
that accepts a billable request but loses the response can still bill twice on
retry. Add provider-level reconciliation and spending controls before scaling.
An interrupted worker without a terminal callback can leave a rendering lock.
Check its Trigger run before clearing the row. Saved photo references point to
paths, so deleting underlying objects may break future redraws. The current
illustration adapter supports one reference identity per picture.
