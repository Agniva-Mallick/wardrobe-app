/** A small colour circle. The ring keeps white and cream visible on a white page. */
export function ColorDot({ hex, className = 'size-4' }: { hex: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 rounded-full ring-1 ring-black/15 ring-inset ${className}`}
      style={{ backgroundColor: hex }}
    />
  );
}
