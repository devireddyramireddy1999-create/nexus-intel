import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex h-10 min-w-0 shrink-0 touch-manipulation items-center justify-center gap-2 whitespace-nowrap rounded-[2px] px-4 py-2 font-display text-base font-semibold tracking-wide transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 sm:text-sm [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-white [clip-path:polygon(8px_0,100%_0,calc(100%-8px)_100%,0_100%)] px-5 hover:bg-[#ee1427] active:translate-y-px",
        secondary:
          "border border-nexus-line bg-nexus-raised text-secondary-foreground shadow-none hover:border-[#2f3848] hover:bg-[#182029]",
        ghost: "text-muted-foreground hover:bg-white/[0.04] hover:text-foreground",
        outline:
          "border border-nexus-line bg-transparent text-foreground shadow-none hover:border-primary/60 hover:text-white",
        danger: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 px-3",
        lg: "h-11 px-5",
        icon: "h-10 w-10 px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
