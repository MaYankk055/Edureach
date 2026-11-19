import {
  Bird,
  Cat,
  Fish,
  Flower2,
  Leaf,
  Rabbit,
  Star,
  TreePine,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Keys are stored in profiles, so they never change. "sun" and "moon" now draw a cat and a
 * rabbit: a sun or moon next to the dark-mode switch looked like part of it.
 */
export const AVATAR_ICONS: Record<string, LucideIcon> = {
  sun: Cat,
  moon: Rabbit,
  star: Star,
  leaf: Leaf,
  fish: Fish,
  bird: Bird,
  flower: Flower2,
  tree: TreePine,
};

/** Each picture has its own colour pair so siblings can tell profiles apart without reading. */
const TINTS: Record<string, string> = {
  sun: "bg-accent-soft text-accent-ink",
  moon: "bg-primary-soft text-primary-strong",
  star: "bg-accent-soft text-accent-ink",
  leaf: "bg-success-soft text-success",
  fish: "bg-teal-soft text-teal",
  bird: "bg-primary-soft text-primary",
  flower: "bg-danger-soft text-danger",
  tree: "bg-success-soft text-success",
};

const SIZES = {
  sm: "size-10 rounded-xl [&_svg]:size-5",
  md: "size-14 rounded-2xl [&_svg]:size-7",
  lg: "size-24 rounded-[28px] [&_svg]:size-12",
};

export function Avatar({
  avatar,
  size = "md",
  className,
}: {
  avatar: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const Icon = AVATAR_ICONS[avatar] ?? Cat;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center",
        TINTS[avatar] ?? TINTS.sun,
        SIZES[size],
        className,
      )}
    >
      <Icon strokeWidth={2.2} />
    </span>
  );
}
