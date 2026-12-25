import type { ReactNode } from 'react';

/**
 * The words under a field. They are in the page from the start, so that what auth-engine says of
 * a field later is announced.
 */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span className="ae-field-error" id={id} aria-live="polite">
      {children}
    </span>
  );
}
