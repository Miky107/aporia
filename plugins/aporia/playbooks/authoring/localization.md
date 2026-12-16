# Localized controls

Pass `locale` and `messages` to `aporia_begin` when starting or reopening a
project. Messages merge within the same locale and persist on reopen. A locale
change clears older translations. Supply only the keys the current figure uses;
do not build a complete language catalog before explaining something.

The repository contains English fallback strings. The model supplies their
translations as project data, in the person's language. Preserve placeholders
such as `{n}`, `{target}` and `{reason}` exactly. Keys and code stay English.

| Key                     | English fallback                                                       |
| ----------------------- | ---------------------------------------------------------------------- |
| `widget.figure`         | Fig. {n}                                                               |
| `widget.expand`         | Expand                                                                 |
| `widget.inline`         | Back to chat                                                           |
| `widget.resetView`      | Reset view                                                             |
| `widget.controls`       | Figure controls                                                        |
| `widget.precise`        | Precise values and keyboard controls                                   |
| `widget.decrease`       | Decrease                                                               |
| `widget.increase`       | Increase                                                               |
| `widget.play`           | Play                                                                   |
| `widget.pause`          | Pause                                                                  |
| `widget.directHint`     | Explore the figure · ⋯ for precise values                              |
| `widget.manipulateHint` | Explore the figure or use the controls.                                |
| `widget.selected`       | Selected: {target}                                                     |
| `widget.error`          | The figure could not be shown.                                         |
| `widget.updateFailed`   | The update could not be shown. The previous figure is still available. |
| `widget.newer`          | There is a newer version (v{n}).                                       |
| `widget.continues`      | This figure continues below.                                           |
| `widget.degraded`       | Simplified view: {reason}                                              |
| `view.reset`            | Reset view (legacy 3D view)                                            |

Use `widget.play` and `widget.pause` only for meaningful time-dependent processes.
Translate all authored labels, descriptions, fallbacks and gesture hints directly
in the scene. A localized shell does not translate previously authored content.
Inspect visible and accessible names in the actual host at narrow widths too.
Updating messages also refreshes figures that are already open, including changes
within the same locale. It preserves their parameters, presentation and camera.
Host diagnostics report missing widget translations that the figure actually
uses. Add those stable keys to the project messages and inspect the view again;
do not translate an unused catalog or show diagnostics as figure content.
