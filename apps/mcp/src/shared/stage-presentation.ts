import { presentationOf } from "@aporia/scene-runtime";
import { parseMotionPlan, type MotionPlan, type MotionFrame } from "@aporia/scene-runtime/motion";
import type { StagePresentation } from "@aporia/scene-stage";
/** Qualify identities once on the wire; every stage receives only its own visual properties. */
export function stagePresentation(
  spec: unknown,
  slot: string,
  initial?: string,
): StagePresentation | undefined {
  const presentation = presentationOf(spec);
  if (!presentation) return undefined;
  const prefix = `${slot}.`;
  const states = Object.fromEntries(
    Object.entries(presentation.states).map(([id, state]) => {
      const objects: Record<string, MotionFrame[string]> = Object.fromEntries(
        Object.entries(state.objects ?? {})
          .filter(([ref]) => ref.startsWith(prefix))
          .map(([ref, props]) => [ref.slice(prefix.length), props]),
      );
      for (const [ref, camera] of Object.entries(state.stageCameras ?? {}))
        if (ref.startsWith(prefix))
          objects[`_camera.${ref.slice(prefix.length)}`] = cameraFrame(camera);
      return [id, objects];
    }),
  );
  return {
    initial: initial ?? presentation.initial,
    states,
    transitions: (presentation.transitions ?? []).map((t) => ({
      from: t.from,
      to: t.to,
      clips: localPlan(parseMotionPlan(t.clips), prefix),
    })),
  };
}
function localPlan(plan: MotionPlan, prefix: string): MotionPlan {
  if (plan.kind === "tween")
    return plan.target.startsWith(prefix)
      ? { ...plan, target: plan.target.slice(prefix.length) }
      : { kind: "pause", duration: plan.duration };
  return "clips" in plan
    ? { ...plan, clips: plan.clips.map((clip) => localPlan(clip, prefix)) }
    : plan;
}

function cameraFrame(
  camera: NonNullable<
    NonNullable<ReturnType<typeof presentationOf>>["states"][string]["stageCameras"]
  >[string],
): MotionFrame[string] {
  return {
    ...(camera.center ? { value: camera.center } : {}),
    ...(camera.scale === undefined ? {} : { scaleX: camera.scale }),
    ...(camera.position ? { position: camera.position } : {}),
    ...(camera.target ? { target: camera.target } : {}),
    ...(camera.quaternion ? { quaternion: camera.quaternion } : {}),
    ...(camera.distance === undefined ? {} : { distance: camera.distance }),
  };
}
