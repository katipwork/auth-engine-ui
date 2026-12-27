'use client';

import { Children, isValidElement, type ReactNode } from 'react';

/**
 * Holds a page back until all of it is there, so that React writes it into the HTML as one piece.
 *
 * What a server component renders reaches the writer of the HTML in parts: React cuts a large
 * answer into several, and its limit is one of size, so any page can pass it. A part that is late
 * is left open in the page and sent after it, and only a script puts it in its place. Without one,
 * a part would be missing: a field, or the button of a form.
 *
 * It does its work where the HTML is written. A client component is what runs there.
 */
export function Whole({ children }: { children: ReactNode }) {
  // In the browser a part that is late holds nothing back.
  if (typeof window === 'undefined') awaitParts(children);
  return children;
}

/**
 * Throws what React is to await, for the first part that is not there yet. A part may stand in any
 * property of an element, not only among its children.
 */
function awaitParts(value: unknown) {
  if (typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    value.forEach(awaitParts);
  } else if (isLate(value)) {
    // React opens such a part where it is one of the children.
    Children.forEach(value as ReactNode, awaitParts);
  } else if (isValidElement(value)) {
    awaitComponent(value.type);
    awaitParts(value.props);
  } else {
    Object.values(value).forEach(awaitParts);
  }
}

/** A client component may be late as well, as the file it is in may not be loaded. */
function awaitComponent(type: unknown) {
  if (!isLate(type)) return;
  try {
    Children.forEach(type as ReactNode, () => {});
  } catch (error) {
    // A component that is there but is no function is not a child, which React says by throwing.
    if (typeof (error as { then?: unknown }).then === 'function') throw error;
  }
}

function isLate(value: unknown) {
  return (value as { $$typeof?: unknown } | null)?.$$typeof === Symbol.for('react.lazy');
}
