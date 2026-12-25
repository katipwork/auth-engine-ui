import type { Layout } from './card.js';
import { ForgotPasswordForm } from './forgot-password-form.js';
import type { AuthEngine } from './server.js';
import { tenantPage } from './tenant-page.js';

/** The page that asks for a link to set a new password, for a server component. */
export async function ForgotPassword({
  auth,
  layout = 'page',
}: {
  auth: AuthEngine;
  layout?: Layout;
}) {
  const { tenant, pages, language, brand } = await tenantPage(auth);
  return (
    <ForgotPasswordForm
      layout={layout}
      language={language}
      // Unknown where the options could not be read: the form is shown, and sending says more.
      byEmail={tenant?.identifier_kinds.includes('email') ?? true}
      {...(pages.signIn ? { signIn: pages.signIn } : {})}
      {...brand}
    />
  );
}
