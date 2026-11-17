/** localStorage key: a device-only learner to save to the account right after sign-in. */
export const SAVE_AFTER_LOGIN = "edureach-save-after-login";

export type OnboardingStep =
  "language" | "role" | "name" | "avatar" | "grade" | "board" | "pin" | "class" | "consent";

/**
 * Order of onboarding steps. Signed-in users also choose a role and, at the end, a
 * guardian gives consent. A class code typed on the sign-in screen skips the class step.
 */
export function onboardingSteps(opts: {
  signedIn: boolean;
  hasClassCode: boolean;
}): OnboardingStep[] {
  const steps: OnboardingStep[] = ["language"];
  if (opts.signedIn) steps.push("role");
  steps.push("name", "avatar", "grade", "board", "pin");
  if (!opts.hasClassCode) steps.push("class");
  if (opts.signedIn) steps.push("consent");
  return steps;
}

/** Next step after `current`, or null when onboarding is complete. */
export function nextStep(steps: OnboardingStep[], current: OnboardingStep): OnboardingStep | null {
  const i = steps.indexOf(current);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
}
