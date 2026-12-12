import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export default function CreditScreen({ shop }) {
  const [count, setCount] = useState(0);
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Crédit client</Text>
      <Text>{shop} · écran chargé depuis le remote</Text>
      <Pressable testID="credit-button" style={styles.button} onPress={() => setCount((c) => c + 1)}>
        <Text style={styles.buttonText}>Mettre sur le carnet ({count})</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fffdf8', borderRadius: 18, padding: 16, gap: 8 },
  title: { fontSize: 20, fontWeight: '700' },
  button: { backgroundColor: '#1f6b4f', borderRadius: 999, padding: 14, alignItems: 'center' },
  buttonText: { color: '#ffffff', fontWeight: '600' },
});
