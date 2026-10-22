# Local storage and runtime cost

## What is persisted

The stdio server uses `APORIA_HOME`, or `~/.aporia` when that variable is absent.
It does not use browser localStorage or send these files to a hosted Aporia
service. An HTTP deployment uses the filesystem of the server running it.
The AI host still receives tool calls/results and figure context as part of the
conversation; local-first is not a claim that the host sees no project data.

| Location                                | Contents                                                                                                                                    | Retention                                                                         |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `projects/<slug>/project.json`          | Goal, locale, mode history, concepts, quoted reasoning, evidence/provenance, links and latest figure state                                  | Kept until deliberately removed                                                   |
| `projects/<slug>/figures/fig-N/vM.json` | Authored scene/program, question/reveal, last gesture tail, computed readouts and their input snapshot, final presentation/camera/selection | One file per authored version; interaction updates overwrite that version         |
| `projects/<slug>/README.md`             | Generated readable project summary                                                                                                          | Regenerated for summary changes, not camera-only updates                          |
| `logs/server.log` and `.1`              | Request diagnostics with bounded argument summaries; direct quotes are excluded, goal/text summaries can contain up to 80 characters        | Rotation around 1 MB; one prior log retained                                      |
| `.lock` and atomic-write siblings       | Cross-process coordination and durable-write temporary files                                                                                | Removed after normal completion/error; locks older than 30 s are treated as stale |

There is no age-based deletion of projects, source material or authored versions.
The browser keeps the latest 24 gestures for context; the server accepts at most
500 supplied trail entries and 96 readouts per save. Camera motion and animation
frames do not create figure versions or learning evidence. Reported computations
are returned as current only while their rendered params/presentation match.

Atomic writes fsync a temporary file, rename it, then sync the directory. A hard
process/machine failure can leave temporary siblings; there is no background scan
of all history to remove them. Aporia does not silently prune meaningful records.
Development demos/screenshots under `.tmp/` are separate, ignored by Git and not
shipped. Installed plugin files/caches are managed by the host, separately from
Aporia's project store.

## Cost of the complete active path

Let P be project JSON bytes, S scene/version bytes, F figure count, N scene objects,
V vertices, D coordinate dimension, K output samples, A active timelines, R current
readouts and T retained gestures. Costs below exclude GPU/driver and filesystem
latency, which can dominate small scenes.

| Operation                        | Cost and limits                                                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quiet live poll                  | O(P + F) project read/index search. Matching version/revision/state/locale skips figure loading, rendering, serialization of scene and writes; reply is a small unchanged marker |
| Changed poll                     | O(P + S + render/model work). Polls are 1.5 s while active, 5 s after two quiet minutes; stop when the document is hidden and wake on focus                                      |
| Gesture/camera save              | O(P + S + T + R), coalesced into one figure and one project write. Identical snapshots write nothing. README comparison is O(F) for immutable display-only changes               |
| Source retrieval                 | O(P + S + model/render work). Native readouts use actual shown parameters; stale browser results are omitted                                                                     |
| Project discovery/search         | O(total project bytes), retained by the current load-all API. Reads use batches of eight, bounding open-file pressure; this is not indexed/paginated search                      |
| Initial native 3D scene          | O(N + V), bounded by scene object/vertex budgets; creates owned geometry/materials once                                                                                          |
| Native 3D param change           | Dependency index restricts re-resolution to affected objects; geometry rebuild cost depends on changed vertices. Camera-only frames do not rebuild geometry                      |
| Camera framing                   | O(roots × depth + visited objects), plus bounding-box computation for uncached geometry. Nested roots are deduplicated; cached local bounds are transformed to world space       |
| Native 3D frame                  | O(visible render work), including GPU draw calls/vertices. On-demand loop sleeps when settled and pauses offscreen                                                               |
| Path resampling                  | O((input points + K) × D), one monotone pass; K is limited to 4096. Run when correspondence changes, not every frame                                                             |
| Explicit interpolation           | O(moving coordinates), allocates returned numeric topology. Large buffers should use authored in-place attribute updates                                                         |
| Motion management                | O(A) for pause/cancel/dispose; O(1) scheduler bookkeeping per active timeline/frame. Completed timelines are released from the owner's active set                                |
| Theme/representation replacement | May rebuild owned resources. Old scene disposal releases GPU/DOM listeners/observers; no clone of the previous scene is overlaid                                                 |

A general sandbox program can still perform arbitrary expensive work. It must
cache model calculations by inputs, reuse DOM/geometry/materials, resize buffers
only when size changes and keep animation callbacks limited to visual state.
The engine cannot turn an arbitrary authored simulation or dense all-pairs model
into constant-time work. Inspect representative data sizes and profile a real
bottleneck before introducing an unbounded cache.

## Remaining scale boundaries

Project JSON and each authored version still contain complete snapshots. This
keeps files portable and historical states reconstructible, but projects with
large reasoning graphs or many large program revisions grow linearly with that
history. There is no claim of constant-time persistence or unlimited 3D capacity.
For substantially larger workloads, indexed project search and separating static
scene source from mutable view snapshots would require a storage migration.
They should preserve old files and explicit user control over history retention.
