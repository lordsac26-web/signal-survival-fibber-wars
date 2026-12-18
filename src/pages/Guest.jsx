import GuestShell from '@/components/game/GuestShell';

// Public Temporary Contractor route. Deliberately outside ProtectedRoute: a
// signed-out visitor lands here directly and the guest shell never touches the
// signed-in profile, storage sync or backend.
export default function Guest() {
  return <GuestShell />;
}