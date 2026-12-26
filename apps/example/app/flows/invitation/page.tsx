// `browser_invitation_url` of a Tenant that has Browser Flows.
import { AcceptInvitation, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <AcceptInvitation auth={auth} searchParams={searchParams} />;
}
