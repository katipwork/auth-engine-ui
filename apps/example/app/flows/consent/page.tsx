// `oauth2_consent_url` of a Tenant that is an OAuth2 provider.
import { Consent, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Consent auth={auth} searchParams={searchParams} />;
}
