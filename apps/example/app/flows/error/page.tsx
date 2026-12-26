// `browser_error_url` of a Tenant that has Browser Flows.
import { FlowError, type SearchParams } from '@katipwork/auth-engine-nextjs/flows';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <FlowError auth={auth} searchParams={searchParams} />;
}
