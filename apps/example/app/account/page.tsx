// The Tenant’s `browser_default_return_url`: where a person is once signed in.
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { auth } from '@/auth';
import './account.css';

async function signOut() {
  'use server';
  await auth.signOut();
  redirect('/login');
}

async function Account() {
  const session = await auth.getSession();
  if (!session) redirect('/login');

  return (
    <main className="account">
      <h1>Your account</h1>
      <p>Signed in as {session.user_id}</p>
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}

// The `<Suspense>` is for an application with Cache Components on.
export default function Page() {
  return (
    <Suspense>
      <Account />
    </Suspense>
  );
}
