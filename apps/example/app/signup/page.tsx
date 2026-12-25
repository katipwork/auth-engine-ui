import { SignUp } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <SignUp auth={auth} />;
}
