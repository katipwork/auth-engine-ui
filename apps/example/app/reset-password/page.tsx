import { ResetPassword } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <ResetPassword auth={auth} />;
}
