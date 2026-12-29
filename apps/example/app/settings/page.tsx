// The Tenant’s `browser_settings_url`: where a person changes their own Traits.
import { Settings, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Settings auth={auth} searchParams={searchParams} />;
}
