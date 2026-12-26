// The Tenant’s `browser_default_return_url`: where a person is once signed in.
import { redirect } from 'next/navigation';
import { auth } from '@/auth';

async function signOut() {
  'use server';
  await auth.signOut();
  redirect('/login');
}

export default async function Page() {
  const session = await auth.getSession();
  if (!session) redirect('/login');

  return (
    <main>
      <h1>Your account</h1>
      <p>Signed in as {session.user_id}</p>
      <form action={signOut}>
        <button type="submit">Sign out</button>
      </form>
    </main>
  );
}
