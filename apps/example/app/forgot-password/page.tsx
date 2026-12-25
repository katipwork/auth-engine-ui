import { ForgotPassword } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <ForgotPassword auth={auth} />;
}
