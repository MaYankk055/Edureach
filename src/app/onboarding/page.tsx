import { Suspense } from "react";
import { Onboarding } from "./onboarding";

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="ruled flex-1" aria-busy="true" />}>
      <Onboarding />
    </Suspense>
  );
}
