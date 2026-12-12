import React from 'react';
import { SafeAreaView, StyleSheet, Text } from 'react-native';

const CreditScreen = React.lazy(() => import('credit/CreditScreen'));

class RemoteBoundary extends React.Component<{ children: React.ReactNode }, { error?: string }> {
  state: { error?: string } = {};
  static getDerivedStateFromError(e: Error) { return { error: String(e) }; }
  render() {
    return this.state.error ? <Text testID="remote-error">Module indisponible : {this.state.error}</Text> : this.props.children;
  }
}

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <Text style={styles.title}>Hôte Jaay (Re.Pack)</Text>
      <RemoteBoundary>
        <React.Suspense fallback={<Text>Chargement du module…</Text>}>
          <CreditScreen shop="Boutique Ndiaye" />
        </React.Suspense>
      </RemoteBoundary>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, backgroundColor: '#f5f1e8' },
  title: { fontSize: 24, fontWeight: '700', marginVertical: 16 },
});
