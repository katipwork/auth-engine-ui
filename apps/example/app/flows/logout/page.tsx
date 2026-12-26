// `oauth2_logout_url` of a Tenant that is an OAuth2 provider.
import { SignOut, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <SignOut auth={auth} searchParams={searchParams} />;
}
