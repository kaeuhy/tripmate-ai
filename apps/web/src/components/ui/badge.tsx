import { cva } from 'class-variance-authority';

import { cn } from '@/lib/utils';

import type { VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium border',
  {
    variants: {
      variant: {
        default: 'border-white/[0.08] bg-white/[0.04] text-[#b4b3ad]',
        accent: 'border-[#d97757]/30 bg-[#d97757]/12 text-[#e69a80]',
        danger: 'border-[#d66565]/30 bg-[#d66565]/12 text-[#e68e8e]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
