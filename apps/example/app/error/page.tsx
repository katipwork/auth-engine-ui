// The Tenant’s `browser_error_url`.
import { FlowError, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <FlowError auth={auth} searchParams={searchParams} />;
}
