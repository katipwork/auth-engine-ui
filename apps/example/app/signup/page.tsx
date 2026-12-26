// The Tenant’s `browser_sign_up_url`.
import { SignUp, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignUp auth={auth} searchParams={searchParams} />;
}
