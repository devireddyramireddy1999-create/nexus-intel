import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex max-w-full items-center rounded-[2px] border border-l-2 px-2 py-0.5 text-left font-display text-xs font-semibold leading-tight tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default: "border-nexus-line border-l-primary bg-nexus-raised text-foreground",
        secondary: "border-nexus-line bg-nexus-panel text-muted-foreground",
        success: "border-nexus-good/25 border-l-nexus-good bg-nexus-good/10 text-nexus-good",
        warning: "border-nexus-ember/25 border-l-nexus-ember bg-nexus-ember/10 text-nexus-ember",
        danger: "border-nexus-danger/30 border-l-nexus-danger bg-nexus-danger/10 text-nexus-danger",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
