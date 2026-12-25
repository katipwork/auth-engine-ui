import { SignIn } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <SignIn auth={auth} />;
}
