// The signed-in shop: the home and the module tabs. Services come in as props (ADR 0011).
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, space } from '../theme/tokens';
import { text } from '../ui/styles';
import { AccountSheet } from './AccountSheet';
import { HomeScreen } from './HomeScreen';
import type { HomeService, ShopModule } from './home-service';
import { TAB_BAR_SPACE, TabBar, type Tab } from './TabBar';
import { useHome } from './useHome';

interface Props {
  home: HomeService;
  shopName: string;
  login: string;
  onSignOut(): void;
}

export function ShopShell({ home, shopName, login, onSignOut }: Props) {
  const { state, refreshing, refresh, retry } = useHome(home);
  const [tab, setTab] = useState<Tab>('home');
  const [account, setAccount] = useState(false);
  const modules = state.status === 'ready' ? state.modules : [];
  // A module that left the shop takes its tab with it: back to the home.
  const open = modules.find((m) => m.key === tab);
  const current: Tab = open ? open.key : 'home';

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
        {open ? <ModulePlaceholder module={open} /> : (
          <HomeScreen
            state={state}
            refreshing={refreshing}
            shopName={shopName}
            bottomSpace={TAB_BAR_SPACE}
            onRefresh={refresh}
            onRetry={retry}
            onOpen={setTab}
            onAccount={() => setAccount(true)}
          />
        )}
      </SafeAreaView>
      {state.status === 'ready' && <TabBar modules={modules} current={current} onSelect={setTab} />}
      <AccountSheet visible={account} login={login} onClose={() => setAccount(false)} onSignOut={() => { setAccount(false); onSignOut(); }} />
    </View>
  );
}

/** A module's tab until its remote lands (plan tasks 12 to 14). */
function ModulePlaceholder({ module }: { module: ShopModule }) {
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
