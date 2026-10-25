import { expect, it } from "vitest";
import {
  defaultParameterStep,
  intersectParameterDomain,
  snapParameter,
} from "./parameter-domain.js";
it("crops a model grid without shifting its origin or inventing edge stops", () => {
  const domain = intersectParameterDomain({ min: 0, max: 1, step: 0.1 }, { min: 0.03, max: 0.35 });
  expect(domain).toEqual({ min: 0.1, max: 0.3, step: 0.1, origin: 0 });
  expect(snapParameter(-1, domain)).toBe(0.1);
  expect(snapParameter(0.14, domain)).toBe(0.1);
  expect(snapParameter(0.16, domain)).toBe(0.2);
  expect(snapParameter(1, domain)).toBe(0.3);
});
it("rejects cropped ranges without a legal model stop", () => {
  expect(() =>
    intersectParameterDomain({ min: 0, max: 1, step: 0.1 }, { min: 0.03, max: 0.09 }),
  ).toThrow("no legal grid stop");
  expect(() => snapParameter(NaN, { min: 0, max: 1, step: 0 })).toThrow("finite");
});
it("handles negative origins, decimal grids, small scales and continuous values", () => {
  expect(snapParameter(-0.21, { min: -0.3, max: 0.2, step: 0.1 })).toBe(-0.2);
  expect(snapParameter(3.1e-9, { min: 0, max: 1e-8, step: 1e-9 })).toBe(3e-9);
  expect(snapParameter(0.35, { min: 0.2, max: 0.6, step: 0 })).toBe(0.35);
});
it("keeps a default slider's authored initial value on its grid", () => {
  const step = defaultParameterStep(0.2, 0.6, 0.35);
  expect(step).toBeGreaterThan(0);
  expect(snapParameter(0.35, { min: 0.2, max: 0.6, step })).toBe(0.35);
  expect(defaultParameterStep(0, 10, 1)).toBe(0.1);
  expect(defaultParameterStep(1, 1, 1)).toBe(0);
});

it("does not admit an out-of-range stop through a fixed fraction-of-step tolerance", () => {
  expect(() =>
    intersectParameterDomain(
      { min: 0, max: 1, step: 0.1 },
      { min: 0.30000000001, max: 0.30000000002 },
    ),
  ).toThrow("no legal grid stop");
  expect(snapParameter(0.3, { min: 0, max: 0.3, step: 0.1 })).toBe(0.3);
});

it("keeps rounded grid endpoints inside strict numeric bounds", () => {
  const domain = { min: 2.5e-323, max: 999999.9999999999, step: 0.001 };
  const value = snapParameter(6.1035285827575e88, domain);
  expect(value).toBeCloseTo(999999.999, 8);
  expect(value).toBeLessThanOrEqual(domain.max);
  expect(snapParameter(0.3, { min: 0, max: 0.3, step: 0.1 })).toBe(0.3);
});

it("rejects grids whose adjacent indices collapse to an out-of-range float", () => {
  expect(() =>
    snapParameter(1.3715928929197708e167, {
      min: 5.3278401108692686e166,
      max: 1.1429940774331423e167,
      step: 8.203356475569308e150,
    }),
  ).toThrow("numeric precision");
});
