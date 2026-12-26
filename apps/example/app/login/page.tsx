// The Tenant’s `browser_sign_in_url`.
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignIn auth={auth} searchParams={searchParams} />;
}
