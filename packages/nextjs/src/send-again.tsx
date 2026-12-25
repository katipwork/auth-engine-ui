'use client';

import type { Messages } from '@katipwork/auth-engine-core';
import { useEffect, useState } from 'react';

/** "Send again", once the wait until `at`, in milliseconds since the epoch, is over. */
export function SendAgain({
  at,
  words,
  busy,
  onAgain,
}: {
  at: number;
  words: Messages;
  busy: boolean;
  onAgain: () => void;
}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= at) clearInterval(timer);
    };
    const timer = setInterval(tick, 500);
    tick();
    return () => clearInterval(timer);
  }, [at]);
  const left = Math.ceil((at - now) / 1000);

  // Not a live region: it would speak every second.
  return left > 0 ? (
    <p className="ae-countdown">{words.sendAgainIn(left)}</p>
  ) : (
    <button type="button" className="ae-link" aria-disabled={busy || undefined} onClick={onAgain}>
      {words.sendAgain}
    </button>
  );
}
