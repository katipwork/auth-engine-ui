import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs';
import Link from 'next/link';
import { auth } from '@/auth';

// A page with a header of its own: the library draws the card and nothing around it. auth-engine
// sends a browser to the Tenant's `browser_sign_in_url`, so this one is for a flow that has begun.
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header>
        <Link href="/">auth-engine-ui example</Link>
      </header>
      <SignIn auth={auth} searchParams={searchParams} layout="card" />
    </>
  );
}
