// The Tenant’s `browser_invitation_url`.
import { AcceptInvitation, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <AcceptInvitation auth={auth} searchParams={searchParams} />;
}
