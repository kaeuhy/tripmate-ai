import { cva } from 'class-variance-authority';

import { cn } from '@/lib/utils';

import type { VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d97757]/60 disabled:pointer-events-none disabled:opacity-40 active:scale-[0.98] cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-[#ecebe6] text-[#141413] hover:bg-white',
        accent: 'bg-[#d97757] text-[#141413] hover:bg-[#e18668]',
        ghost: 'text-[#9b9a94] hover:bg-white/[0.06] hover:text-[#ecebe6]',
        outline: 'border border-white/[0.1] bg-transparent text-[#d6d5cf] hover:bg-white/[0.05]',
        destructive: 'text-[#8e8d87] hover:bg-red-500/10 hover:text-[#e07a7a]',
      },
      size: {
        default: 'h-9 px-3.5',
        sm: 'h-8 px-2.5 text-xs',
        icon: 'h-8 w-8 rounded-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
