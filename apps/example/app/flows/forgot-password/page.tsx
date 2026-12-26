// `browser_password_reset_url` of a Tenant that has Browser Flows.
import { ForgotPassword, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <ForgotPassword auth={auth} searchParams={searchParams} />;
}
