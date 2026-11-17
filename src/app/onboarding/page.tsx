import { Suspense } from "react";
import { Onboarding } from "./onboarding";

export const metadata = { title: "Get started" };

export default function OnboardingPage() {
  // useSearchParams needs a Suspense boundary so the page can still be prerendered.
  return (
    <Suspense fallback={<div className="bg-bg flex-1" aria-busy="true" />}>
      <Onboarding />
    </Suspense>
  );
}
