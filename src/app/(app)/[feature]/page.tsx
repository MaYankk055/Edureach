import { notFound } from "next/navigation";
import { COMING_SOON } from "@/components/shell/nav-items";
import { ComingSoon } from "./coming-soon";

// Every menu destination exists as a real, precacheable route now; each one is replaced
// by its real feature in its phase (tools: Phase 4, courses: Phase 2, downloads: Phase 5…).
export const dynamicParams = false;

export function generateStaticParams() {
  return COMING_SOON.map((feature) => ({ feature }));
}

export default async function FeaturePage({ params }: PageProps<"/[feature]">) {
  const { feature } = await params;
  if (!COMING_SOON.includes(feature)) notFound();
  return <ComingSoon feature={feature} />;
}
