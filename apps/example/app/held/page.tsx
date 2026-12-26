// The sign-in page with what an application may put around it: a `<Suspense>` of its own that
// waits for something, a `loading.tsx` beside it, and links made with `next/link`. For the browser
// tests; no Tenant names this page.
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs';
import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { auth } from '@/auth';

async function Later({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  return <SignIn auth={auth} searchParams={searchParams} />;
}

export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <nav>
        <Link href="/login">To sign in</Link> <Link href="/signup">To sign up</Link>
      </nav>
      <Suspense>
        <Later searchParams={searchParams} />
      </Suspense>
    </>
  );
}
