import { notFound } from "next/navigation";
import { COMING_SOON, HISTORY_TOOLS, type ComingSoonSlug } from "@/components/shell/nav-items";
import { ComingSoon } from "./coming-soon";
import { ToolLanding } from "./tool-landing";

/** Routes for features built in later phases. Each is a real, prerenderable page. */
export function generateStaticParams() {
  return COMING_SOON.map((feature) => ({ feature }));
}
export const dynamicParams = false;

export default async function FeaturePage({ params }: PageProps<"/[feature]">) {
  const { feature } = await params;
  if (!(COMING_SOON as readonly string[]).includes(feature)) notFound();
  const slug = feature as ComingSoonSlug;
  return (HISTORY_TOOLS as readonly string[]).includes(slug) ? (
    <ToolLanding slug={slug} />
  ) : (
    <ComingSoon slug={slug} />
  );
}
