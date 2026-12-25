'use client';

import { passwordResetMessages, type Language } from '@katipwork/auth-engine-core';
import { useEffect, useState } from 'react';

/** Which page set the password: that of a reset or that of an invitation. */
export type PasswordSetBy = 'reset' | 'invitation';

// In sessionStorage, which only this origin writes: no link of anybody's can make the notice
// appear. It holds no secret.
const mark = 'auth-engine:password-set';

/** For the sign-in page to say it. `false` where the browser keeps nothing. */
export function leaveNotice(by: PasswordSetBy): boolean {
  try {
    window.sessionStorage.setItem(mark, by);
    return true;
  } catch {
    return false;
  }
}

const takeNotice = (): PasswordSetBy | undefined => {
  try {
    const by = window.sessionStorage.getItem(mark);
    window.sessionStorage.removeItem(mark);
    return by === 'reset' || by === 'invitation' ? by : undefined;
  } catch {
    return undefined;
  }
};

/** Says once, on the sign-in page, that a password was just set. */
export function PasswordSetNotice({ language }: { language: Language }) {
  const [by, setBy] = useState<PasswordSetBy>();
  useEffect(() => {
    const found = takeNotice();
    // Not cleared where nothing is found, as when React runs the effect a second time.
    if (found) setBy(found);
  }, []);
  const words = passwordResetMessages[language];
  // In the page from the start, so that what appears in it is announced.
  return (
    <div className="ae-notice" role="status">
      {by ? (by === 'invitation' ? words.invitationDone : words.resetDone) : null}
    </div>
  );
}
