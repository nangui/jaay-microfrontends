// The signed-in shop: the home and the module tabs. Services come in as props (ADR 0011).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, space } from '../theme/tokens';
import { text } from '../ui/styles';
import { useReducedMotion } from '../ui/reduced-motion';
import { AccountSheet } from './AccountSheet';
import { ArrivalBanner } from './ArrivalBanner';
import { HomeScreen } from './HomeScreen';
import type { HomeService, ShopModule } from './home-service';
import { ModuleRemoved } from './ModuleRemoved';
import { RemoteModule, type Remotes } from './RemoteModule';
import { TAB_BAR_SPACE, TabBar, type Tab } from './TabBar';
import { useHome } from './useHome';
import { useShopModules, type ShopModulesDeps } from '../realtime/useShopModules';

interface Props extends Omit<ShopModulesDeps, 'home'> {
  home: HomeService;
  shopName: string;
  login: string;
  onSignOut(): void;
  /** The modules served as remotes, loaded once their tab opens (plan task 12). */
  remotes?: Remotes;
}

export function ShopShell({ home, realtime, monitor, clock, shopName, login, onSignOut, remotes }: Props) {
  const shop = useShopModules({ home, realtime, monitor, clock });
  const { state, refreshing, refresh, retry } = useHome(home, shop);
  const [tab, setTab] = useState<Tab>('home');
  const [account, setAccount] = useState(false);
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const modules = state.status === 'ready' ? state.modules : [];
  const open = modules.find((m) => m.key === tab);
  // A module deactivated while its tab is open says so (no tab is selected) until « Retour à l'accueil ».
  const removed = !open && tab !== 'home' && shop.state.status === 'ready' ? shop.state.all.find((m) => m.key === tab) : undefined;
  const current: Tab = open ? open.key : removed ? removed.key : 'home';
  const select = (next: Tab) => {
    setTab(next);
    if (next !== 'home') shop.seen(next);
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        {open ? <ModuleScreen module={open} remotes={remotes} /> : removed ? <ModuleRemoved name={removed.name} onHome={() => setTab('home')} /> : (
          <HomeScreen
            state={state}
            refreshing={refreshing}
            shopName={shopName}
            bottomSpace={TAB_BAR_SPACE}
            fresh={shop.fresh}
            reduced={reduced}
            onRefresh={refresh}
            onRetry={retry}
            onOpen={select}
            onAccount={() => setAccount(true)}
          />
        )}
      </SafeAreaView>
      <ArrivalBanner arrival={shop.arrival} reduced={reduced} bottom={Math.max(insets.bottom, space.s4) + space.s7 + space.s4 + space.s3} />
      {state.status === 'ready' && <TabBar modules={modules} current={current} fresh={shop.fresh} reduced={reduced} onSelect={select} />}
      <AccountSheet visible={account} login={login} onClose={() => setAccount(false)} onSignOut={() => { setAccount(false); onSignOut(); }} />
    </View>
  );
}

/** An open module: its remote if it has one, else its title until its remote lands (plan tasks 13, 14). */
function ModuleScreen({ module, remotes }: { module: ShopModule; remotes?: Remotes }) {
  const load = remotes?.load[module.key];
  if (remotes && load) return <RemoteModule key={module.key} name={module.name} load={load} api={remotes.api} />;
  return (
    <View style={styles.module}>
      <Text style={text.title} accessibilityRole="header">{module.name}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
  module: { padding: space.s4 },
});
