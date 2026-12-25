import type { Layout } from './card.js';
import { NewPasswordForm } from './new-password-form.js';
import type { PasswordSetBy } from './password-set-notice.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';

/** What auth-engine asks for unless a Tenant asks for more, and where the options are unread. */
const usualMinLength = 8;

const page = async (by: PasswordSetBy, auth: AuthEngine, layout: Layout) => {
  const { tenant, pages, language, brand } = await tenantPage(auth);
  return (
    <>
      {/* The address of this page holds a token until the script has run. */}
      <meta name="referrer" content="no-referrer" />
      <NewPasswordForm
        layout={layout}
        by={by}
        language={language}
        minLength={tenant?.min_password_length ?? usualMinLength}
        {...(pages.signIn ? { signIn: pages.signIn } : {})}
        {...(pages.forgotPassword ? { forgotPassword: pages.forgotPassword } : {})}
        {...brand}
      />
    </>
  );
};

/** The page that the link of a password reset opens, for a server component. */
export function ResetPassword({ auth, layout = 'page' }: { auth: AuthEngine; layout?: Layout }) {
  return page('reset', auth, layout);
}

/** The welcome page that the link of an invitation opens, for a server component. */
export function AcceptInvitation({ auth, layout = 'page' }: { auth: AuthEngine; layout?: Layout }) {
  return page('invitation', auth, layout);
}
