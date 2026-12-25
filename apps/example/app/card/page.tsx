import { SignIn } from '@katipwork/auth-engine-nextjs';
import Link from 'next/link';
import { auth } from '@/auth';

// A page with a header of its own: the library draws the card and nothing around it.
export default function Page() {
  return (
    <>
      <header>
        <Link href="/">auth-engine-ui example</Link>
      </header>
      <SignIn auth={auth} layout="card" />
    </>
  );
}
