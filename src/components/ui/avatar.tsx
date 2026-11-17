import {
  Bird,
  Fish,
  Flower2,
  Leaf,
  Moon,
  Star,
  Sun,
  TreePine,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  sun: Sun,
  moon: Moon,
  star: Star,
  leaf: Leaf,
  fish: Fish,
  bird: Bird,
  flower: Flower2,
  tree: TreePine,
};

/** Each avatar has its own ink colour so siblings can tell profiles apart without reading. */
const TINTS: Record<string, string> = {
  sun: "text-[#B4670A]",
  moon: "text-[#3D4A8F]",
  star: "text-[#8A6A00]",
  leaf: "text-[#2E6B2F]",
  fish: "text-[#0B6A7A]",
  bird: "text-[#9B2F5E]",
  flower: "text-[#A1371F]",
  tree: "text-[#245C3A]",
};

export function AvatarIcon({
  name,
  className,
  label,
}: {
  name: string;
  className?: string;
  label?: string;
}) {
  const Icon = ICONS[name] ?? Sun;
  return (
    <Icon
      className={cn("size-8", TINTS[name], className)}
      strokeWidth={2.25}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
    />
  );
}
