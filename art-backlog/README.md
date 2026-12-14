# Art rework backlog

The local review app writes one `<scene>.json` file per background asset here.
Requests contain the room and state, `revert` or `regenerate`, the Git blob SHA-1
of the exact source image, additional instructions, and an update timestamp.
The source image is copied to `sources/<hash>.webp`, preserving it even if the
working image changes or the repository later loses its history.

Saving only queues work. When Mike asks to process the backlog, read these
files, use the pinned source, and apply the instructions. For a revert, copy
that source to `public/rooms/<scene>.webp`. For regeneration, use it as the
reference image. Remove completed JSON requests only after verifying the work.
Do not delete sources still referenced by requests. Include requests and their
sources in Git when transferring work between machines.

Scene states that share the same background share a request. Object overlays
are not changed by this background review queue. Unsaved browser drafts survive
room navigation but not closing/reloading the page. Save each request explicitly.
