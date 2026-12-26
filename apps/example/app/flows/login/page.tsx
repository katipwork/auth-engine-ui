// `browser_sign_in_url` of a Tenant that has Browser Flows.
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignIn auth={auth} searchParams={searchParams} />;
}
