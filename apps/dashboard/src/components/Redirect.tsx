import { useEffect } from 'react';
import { useNavigate, type RouteName } from '../router.ts';

/** Puts another page in the place of this one, also in the browser's history. */
export function Redirect({ to }: { readonly to: RouteName }): null {
  const navigate = useNavigate();
  useEffect(() => {
    navigate({ to }, { replace: true });
  }, [navigate, to]);
  return null;
}
