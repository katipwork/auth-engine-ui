// The Tenant’s `browser_recovery_url`.
import { Recovery, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Recovery auth={auth} searchParams={searchParams} />;
}
