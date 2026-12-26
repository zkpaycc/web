import { useEffect } from 'react';
import { useNavigate, type RouteName } from '../router.ts';

export function Redirect({ to }: { readonly to: RouteName }): null {
  const navigate = useNavigate();
  useEffect(() => {
    navigate({ to }, { replace: true });
  }, [navigate, to]);
  return null;
}
