import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, Row, Small, StatusBadge } from '@/components/ui';
import type { CallItem } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { color, font, space } from '@/lib/theme';

function CallRow({ call }: { call: CallItem }) {
  const [open, setOpen] = useState(false);
  const facts = [
    call.mood != null ? `Mood ${call.mood}/10` : null,
    call.sleep_hours != null ? `Sleep ${call.sleep_hours} h` : null,
    call.meds_taken != null ? (call.meds_taken ? 'Medicines taken' : 'Medicines missed') : null,
  ].filter(Boolean);

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Small>
          {relativeDay(call.started_at)} · {Math.round(call.duration_s / 60)} min ·{' '}
          {call.channel === 'app' ? 'App call' : 'Phone call'}
        </Small>
        <StatusBadge value={call.status} />
      </Row>
      {facts.length ? <Body>{facts.join(' · ')}</Body> : null}
      {call.summary ? <Body muted>{call.summary}</Body> : null}
      {call.key_quote ? <Text style={styles.quote}>“{call.key_quote}”</Text> : null}
      {call.transcript ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={styles.toggle}>
          <Text style={styles.toggleText}>{open ? 'Hide transcript' : 'Show transcript'}</Text>
        </Pressable>
      ) : null}
      {open && call.transcript ? (
        <View style={{ gap: space.sm }}>
          {call.transcript.map((t, i) => (
            <Text key={i} style={styles.line}>
              <Text style={{ fontWeight: '700' }}>{t.who === 'sannidhi' ? 'Sannidhi' : 'Member'}: </Text>
              {t.text}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function CallList({ calls, limit = 5 }: { calls: CallItem[]; limit?: number }) {
  const [all, setAll] = useState(false);
  if (!calls.length) return <Small>No calls yet.</Small>;
  const shown = all ? calls : calls.slice(0, limit);
  return (
    <View style={{ gap: space.md }}>
      {shown.map((c) => (
        <CallRow key={c.id} call={c} />
      ))}
      {calls.length > limit ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={styles.toggle}>
          <Text style={styles.toggleText}>
            {all ? 'Show fewer calls' : `Show all ${calls.length} calls`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  quote: { fontSize: font.body, fontStyle: 'italic', color: color.text },
  toggle: { minHeight: 44, justifyContent: 'center' },
  toggleText: { color: color.primary, fontWeight: '700', fontSize: font.small },
  line: { fontSize: font.small, color: color.text, lineHeight: 22 },
});
