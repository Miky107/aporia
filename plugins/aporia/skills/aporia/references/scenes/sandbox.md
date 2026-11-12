# Sandbox (scenes.sandbox, layer 3)

When: A responsive custom composition, linked SVG/canvas/3D views, direct manipulation or a simulation needing a program.

- For cinematic 2D/3D handoffs, read aporia_guide motion for ctx.presentation, ctx.motion, persistence and cleanup. Author explicit correspondences and absolute final states.
- Use native primitives when they express the mechanism faithfully. Use a sandbox for a custom linked composition, crafted geometry or behavior that those primitives cannot express; inspect the real browser output.

Ready in the library (aporia_show scene=<id> shows it with no composing):
- `pendulum-sandbox`: Pendulum in a sandbox

API example (A bouncing ball that loses height); accepted as written. Adapt its composition to the current evidence, not just its labels:

```json
{"model":{"kind":"custom","params":{"e":{"init":0.7,"range":[0.3,0.95],"step":0.05}},"derived":{"third":"2 * $e^6"},"checks":[{"invariant":"$third > 0"}]},"primitives":[{"type":"sandbox","id":"ball","aspect":1.5,"libs":[],"code":"export default function setup(ctx) { function draw() { const heights=[0,1,2,3].map(n=>2*Math.pow(ctx.params.e,2*n)),ink=ctx.theme.mode==='dark'?'#edf2f5':'#17212b'; ctx.root.innerHTML='<svg viewBox=\"0 0 400 250\" role=\"img\" aria-label=\"Successive bounce heights\"><path d=\"M20 215H380\" stroke=\"'+ink+'\"/>'+heights.map((h,i)=>'<line x1=\"'+(60+90*i)+'\" x2=\"'+(60+90*i)+'\" y1=\"215\" y2=\"'+(215-80*h)+'\" stroke=\"#159987\" stroke-width=\"3\"/><circle cx=\"'+(60+90*i)+'\" cy=\"'+(215-80*h)+'\" r=\"9\" fill=\"#159987\"/><text x=\"'+(35+90*i)+'\" y=\"240\" fill=\"'+ink+'\" font-family=\"system-ui\" font-size=\"13\">'+h.toFixed(2)+' m</text>').join('')+'</svg>';ctx.setReadout('third',heights[3]); } ctx.onParams(draw);ctx.onTheme(draw);draw(); }","readouts":[{"key":"third","label":"Height after 3 bounces","unit":"m"}],"fallback":"A ball dropped from 2 m bounces; each bounce keeps a fixed fraction of its speed."},{"type":"label-readout","id":"h3","value":"$third","label":"After 3 bounces","unit":"m","corner":"top-left"}],"interaction":[{"kind":"slider","label":"Bounciness","sets":"e"}]}
```

Primitives (from the catalog; `?` marks an optional field):
- `sandbox` (sandbox, layer 3, structure): A custom programmed composition for responsive layouts, linked SVG/canvas/3D views, direct manipulation or simulations whose behavior needs code. The module default-exports setup(ctx) and reads ctx.params, writes ctx.setReadout(key, value); controls stay scene interactions. Runs with no network, storage, host or shell access; its readouts are hidden until revealed and marked as computed by the figure's code (not verified). scene-runtime draws nothing: it reserves the region; if the code fails or is slow the figure falls back to `fallback`.
  Props: type, id; aspect: number; assets: [string] ≤16; caption: string ≤140; code: string ≤30000; fallback: string|object; libs: [three|d3|stage|math|stage3d] ≤5; readouts: [{key, label: string ≤40, unit?: string ≤20}] ≤3
