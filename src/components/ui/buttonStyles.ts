export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';
export type ButtonSize = 'md' | 'sm';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-700 text-white hover:bg-brand-800 disabled:bg-stone-300',
  secondary:
    'border border-stone-300 bg-white text-stone-900 hover:bg-stone-50 disabled:text-stone-400',
  ghost: 'text-stone-700 hover:bg-stone-100 disabled:text-stone-400',
  // Destructive actions (delete, remove demo items).
  danger: 'bg-red-700 text-white hover:bg-red-800 disabled:bg-stone-300',
  'danger-ghost': 'text-red-700 hover:bg-red-50 disabled:text-stone-400',
};

/**
 * Sizes are a prop, not className overrides: Tailwind orders its CSS by utility, not by the order
 * of classes in the attribute, so `px-3` passed next to the built-in `px-5` silently loses.
 * Both keep tap targets at least 44px tall.
 */
const sizes: Record<ButtonSize, string> = {
  md: 'min-h-12 px-5 text-base',
  sm: 'min-h-11 px-3 text-sm',
};

/** Shared by <Button> and <ButtonLink>, so a link that acts like a button looks like one. */
export function buttonClassName({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}): string {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`;
}
