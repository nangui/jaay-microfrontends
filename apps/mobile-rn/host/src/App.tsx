// Placeholder root until the sign-in and home screens land (plan task 10, step 3).
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { color, fontSize } from './theme/tokens';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <View style={styles.screen}>
        <Text style={styles.title}>Jaay</Text>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.paper },
  title: { color: color.ink, fontSize: fontSize.t3xl, fontWeight: '700' },
});
