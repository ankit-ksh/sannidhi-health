import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Body, Button, Card, Screen, Small } from '@/components/ui';
import { color, font, space } from '@/lib/theme';

/**
 * The voice check-in. Placeholder until the voice service lands (next build):
 * browser mic → WebSocket → Pipecat bot, with a no-key demo mode.
 */
export default function CallScreen() {
  return (
    <Screen>
      <View style={styles.wrap}>
        <Text style={styles.title}>Sannidhi</Text>
        <Card style={{ width: '100%', maxWidth: 520 }}>
          <Body>The voice call arrives in the next build.</Body>
          <Small>
            You will tap "Baat karein", and Sannidhi will check in with you in Hindi: sleep,
            medicines, mood, and anything on your mind.
          </Small>
        </Card>
        <Button label="Wapas jaayein · Go back" variant="secondary" onPress={() => router.back()} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.xl, paddingTop: space.xxl },
  title: { fontSize: font.hero, fontWeight: '800', color: color.primary },
});
