import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * shadcn/ui-style button. Every size keeps a 48px minimum touch target (WCAG 2.5.5 AAA,
 * comfortably above AA) because users are children on small, cheap touchscreens.
 */
export const buttonVariants = cva(
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-ink text-page hover:bg-ink-strong",
        secondary: "border-2 border-ink bg-page text-ink hover:bg-rule-soft",
        quiet: "text-ink underline-offset-4 hover:underline",
        danger: "bg-margin text-page hover:opacity-90",
      },
      size: {
        md: "",
        lg: "min-h-14 px-6 text-lg",
        full: "w-full min-h-14 text-lg",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
