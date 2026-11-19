import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/** All buttons are at least 48 px tall (touch targets for small hands). */
export const buttonVariants = cva(
  "inline-flex min-h-12 items-center justify-center gap-2.5 rounded-2xl px-5 font-bold transition-[transform,box-shadow,background-color] select-none active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-on-solid shadow-[0_3px_0_var(--primary-strong)] hover:bg-primary-strong active:shadow-[0_1px_0_var(--primary-strong)]",
        soft: "border-primary bg-primary-soft text-primary-strong border-[1.5px] border-dashed hover:border-solid",
        outline: "border-line bg-card text-ink hover:bg-wash border-[1.5px]",
        ghost: "text-primary-strong hover:bg-primary-soft",
        danger: "bg-danger text-on-solid hover:opacity-90",
      },
      size: {
        md: "text-base",
        lg: "min-h-14 text-[17px]",
        sm: "min-h-10 rounded-xl px-3 text-sm",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, block, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size, block }), className)}
      {...props}
    />
  );
});
