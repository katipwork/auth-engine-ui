/** Why a new password cannot be used. The names are those of auth-engine's refusals. */
export type PasswordRefusal = 'password_too_short' | 'password_too_long' | 'password_breached';

/** The longest password that auth-engine takes, whatever the Tenant. */
export const maxPasswordLength = 256;

export const isPasswordRefusal = (code: string): code is PasswordRefusal =>
  code === 'password_too_short' || code === 'password_too_long' || code === 'password_breached';

/**
 * What can be said of a new password before it is sent. `minLength` is the
 * `min_password_length` of the Tenant.
 */
export function checkNewPassword(password: string, minLength: number): PasswordRefusal | undefined {
  // In code points, as auth-engine counts: `length` counts some characters twice.
  const { length } = [...password];
  if (length < minLength) return 'password_too_short';
  if (length > maxPasswordLength) return 'password_too_long';
  return undefined;
}
