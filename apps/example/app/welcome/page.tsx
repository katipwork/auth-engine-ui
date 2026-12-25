import { AcceptInvitation } from '@katipwork/auth-engine-nextjs';
import { auth } from '@/auth';

export default function Page() {
  return <AcceptInvitation auth={auth} />;
}
