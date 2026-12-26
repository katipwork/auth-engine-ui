// A page of the application that waits for something before it draws the component, so that the
// `loading.tsx` above it is what stands in its place. For the browser tests.
import { SignIn, type SearchParams } from '@katipwork/auth-engine-nextjs';
import { connection } from 'next/server';
import { auth } from '@/auth';

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  return <SignIn auth={auth} searchParams={searchParams} />;
}
