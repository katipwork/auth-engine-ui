// `browser_sign_up_url` of a Tenant that has Browser Flows.
import { SignUp, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignUp auth={auth} searchParams={searchParams} />;
}
