// The Tenant’s `browser_password_reset_url`.
import { ForgotPassword, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ForgotPassword auth={auth} searchParams={searchParams} />;
}
