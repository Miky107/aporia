import type { SceneSpec } from "@aporia/core/generated";

type Spec = SceneSpec;
type Primitive = Spec["primitives"][number];
type Interaction = NonNullable<Spec["interaction"]>[number];
type Binding = NonNullable<Spec["bindings"]>[number];
type Claim = NonNullable<Spec["claims"]>[number];
type Layout = NonNullable<Spec["layout"]>;
type Question = NonNullable<Spec["question"]>;

/** The ids a reference may still name after primitives were dropped. */
export interface LiveIds {
  readonly primitives: ReadonlySet<string>;
  readonly events: ReadonlySet<string>;
  readonly citations: ReadonlySet<string>;
}

/** Keys the rules read as a primitive id: a mark's frame (`on`) and a curve's host (`under`). */
const HOST_KEYS = ["on", "under"] as const;
const EVENT_PREFIX = "event:";

const hostsOf = (p: Primitive): string[] =>
  HOST_KEYS.flatMap((key) => {
    const host = p[key];
    return typeof host === "string" ? [host] : [];
  });

/** The primitive id that a `<primitiveId>` or `<primitiveId>.<prop>` reference starts with. */
const primaryId = (ref: string): string => ref.split(".")[0] ?? "";

const knows = (id: string, ids: LiveIds): boolean => ids.primitives.has(id) || ids.events.has(id);

/** A claim target: `event:<id>` names an event, `<primitiveId>[.prop]` names a primitive. */
const targetLive = (target: string, ids: LiveIds): boolean =>
  target.startsWith(EVENT_PREFIX)
    ? ids.events.has(target.slice(EVENT_PREFIX.length))
    : ids.primitives.has(primaryId(target));

const omit = <T extends object>(value: T, key: string): T =>
  Object.fromEntries(Object.entries(value).filter(([k]) => k !== key)) as T;

/** Drops primitives whose frame or host is gone, repeatedly, so that no kept primitive points at a missing one. */
function dropOrphans(primitives: readonly Primitive[]): Primitive[] {
  const ids = new Set(primitives.map((p) => p.id));
  const kept = primitives.filter((p) => hostsOf(p).every((id) => ids.has(id)));
  return kept.length === primitives.length ? kept : dropOrphans(kept);
}

/** Interaction capture and items: a reference to a primitive or event; an interaction left without its items goes. */
function keptInteractions(list: readonly Interaction[], ids: LiveIds): Interaction[] {
  return list.flatMap((it) => {
    if (it.capture !== undefined && !knows(it.capture, ids)) return [];
    if (it.items === undefined) return [it];
    const items = it.items.filter((id) => knows(id, ids));
    return items.length === 0 && it.items.length > 0 ? [] : [{ ...it, items }];
  });
}

/** A binding keeps the targets that still name a primitive; one left with no target goes. */
function keptBindings(list: readonly Binding[], ids: LiveIds): Binding[] {
  return list.flatMap((b) => {
    const to = b.to.filter((ref) => ids.primitives.has(primaryId(ref)));
    return to.length === 0 && b.to.length > 0 ? [] : [{ ...b, to }];
  });
}

/** A claim keeps the citations and targets that still exist; a claim left with no target, or citing nothing, goes. */
function keptClaims(list: readonly Claim[], ids: LiveIds): Claim[] {
  return list.flatMap((claim) => {
    const cited = claim.grounding.citations ?? [];
    if (cited.some((id) => !ids.citations.has(id))) return [];
    if (claim.targets === undefined) return [claim];
    const targets = claim.targets.filter((t) => targetLive(t, ids));
    return targets.length === 0 && claim.targets.length > 0 ? [] : [{ ...claim, targets }];
  });
}

/** The probe reads a primitive through `readout`; without that primitive the probe goes and the question stays. */
function keptQuestion(question: Question, ids: LiveIds): Question {
  const readout = question.probe?.readout;
  return readout === undefined || ids.primitives.has(readout) ? question : omit(question, "probe");
}

function keptLayout(layout: Layout, ids: LiveIds): Layout {
  const live = (id: string): boolean => ids.primitives.has(id);
  return {
    ...layout,
    ...(layout.regions
      ? {
          regions: layout.regions.flatMap((region) => {
            const primitives = region.primitives.filter(live);
            return primitives.length === 0 ? [] : [{ ...region, primitives }];
          }),
        }
      : {}),
    ...(layout.constraints
      ? { constraints: layout.constraints.filter((c) => live(c.a) && live(c.b)) }
      : {}),
  };
}

/** Sections that name primitives by position or host: annotations, bindings, tour and layout. */
function placement(spec: Spec, ids: LiveIds): Partial<Spec> {
  return {
    ...(spec.annotations
      ? {
          annotations: spec.annotations.filter(
            (a) => a.on === undefined || ids.primitives.has(a.on),
          ),
        }
      : {}),
    ...(spec.bindings ? { bindings: keptBindings(spec.bindings, ids) } : {}),
    ...(spec.tour ? { tour: spec.tour.filter((step) => ids.primitives.has(step.focus)) } : {}),
    ...(spec.layout ? { layout: keptLayout(spec.layout, ids) } : {}),
  };
}

/** Sections that name primitives or events as what they capture, order or ground: interaction, claims and question. */
function links(spec: Spec, ids: LiveIds): Partial<Spec> {
  return {
    ...(spec.interaction ? { interaction: keptInteractions(spec.interaction, ids) } : {}),
    ...(spec.claims ? { claims: keptClaims(spec.claims, ids) } : {}),
    ...(spec.question ? { question: keptQuestion(spec.question, ids) } : {}),
  };
}

/**
 * The spec with every reference rewritten to an id it still has. Dropping primitives cascades to the frames and
 * curves that hosted them; a section left with nothing to point at is dropped, never kept dangling.
 */
export function pruneDangling(spec: Spec): Spec {
  const primitives = dropOrphans(spec.primitives);
  const ids: LiveIds = {
    primitives: new Set(primitives.map((p) => p.id)),
    events: new Set(
      (spec.model.data?.events ?? []).flatMap((e) => (e.id === undefined ? [] : [e.id])),
    ),
    citations: new Set((spec.citations ?? []).map((c) => c.id)),
  };
  return { ...spec, primitives, ...placement(spec, ids), ...links(spec, ids) };
}
