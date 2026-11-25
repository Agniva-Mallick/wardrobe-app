import type { ReactNode } from 'react';
import { Spinner } from './Spinner';

interface FullScreenStatusProps {
  /** Screen-reader and visible text, e.g. "Signing you in…". */
  label: string;
  /** Show a spinner (loading) or not (message only). */
  busy?: boolean;
  children?: ReactNode;
}

/** Centered status for whole-screen states: auth loading, sign-in callback, fatal errors. */
export function FullScreenStatus({ label, busy = true, children }: FullScreenStatusProps) {
  return (
    <div
      role="status"
      className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center"
    >
      {busy ? <Spinner className="size-8 text-brand-700" /> : null}
      <p className="text-base text-stone-700">{label}</p>
      {children}
    </div>
  );
}
