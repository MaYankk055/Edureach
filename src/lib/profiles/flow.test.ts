import { describe, expect, it } from "vitest";
import { nextStep, onboardingSteps } from "./flow";

describe("onboardingSteps", () => {
  it("guest: no role or consent step (data never leaves the device)", () => {
    expect(onboardingSteps({ signedIn: false, hasClassCode: false })).toEqual([
      "language",
      "name",
      "avatar",
      "grade",
      "board",
      "pin",
      "class",
    ]);
  });

  it("signed in: asks role first and guardian consent last", () => {
    const steps = onboardingSteps({ signedIn: true, hasClassCode: false });
    expect(steps[1]).toBe("role");
    expect(steps.at(-1)).toBe("consent");
  });

  it("skips the class step when a code was typed on the sign-in screen", () => {
    expect(onboardingSteps({ signedIn: true, hasClassCode: true })).not.toContain("class");
  });
});

describe("nextStep", () => {
  const steps = onboardingSteps({ signedIn: false, hasClassCode: true });
  it("walks forward and ends with null", () => {
    expect(nextStep(steps, "language")).toBe("name");
    expect(nextStep(steps, "pin")).toBeNull();
  });
  it("returns null for a step not in the flow", () => {
    expect(nextStep(steps, "consent")).toBeNull();
  });
});
