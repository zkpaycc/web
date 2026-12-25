import type { PayRoute } from '../router.ts';
import { AddressScreen } from './AddressScreen.tsx';
import { ExplorerHome } from './ExplorerHome.tsx';
import { RecordScreen } from './record/RecordScreen.tsx';

type ExplorerRoute = Extract<
  PayRoute,
  { readonly kind: 'home' | 'explorer_home' | 'explorer_record' | 'explorer_address' }
>;

export default function ExplorerScreen({ route }: { readonly route: ExplorerRoute }) {
  switch (route.kind) {
    case 'explorer_record':
      return <RecordScreen id={route.id} state={route.state} />;
    case 'explorer_address':
      return <AddressScreen family={route.family} address={route.address} />;
    default:
      return <ExplorerHome isMerchantMode={route.state.mode === 'merchant'} />;
  }
}
