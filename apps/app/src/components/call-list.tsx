import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Body, Card, color, font, Row, Small, space, StatusBadge } from '@sannidhi/ui';
import type { CallItem } from '@/lib/api';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';

function CallRow({ call }: { call: CallItem }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const [open, setOpen] = useState(false);
  const facts = [
    call.mood != null ? t.calls.mood(call.mood) : null,
    call.sleep_hours != null ? t.calls.sleep(call.sleep_hours) : null,
    call.meds_taken != null ? (call.meds_taken ? t.calls.medsTaken : t.calls.medsMissed) : null,
  ].filter(Boolean);

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Small>
          {relativeDay(call.started_at)} · {t.calls.minutes(Math.round(call.duration_s / 60))} ·{' '}
          {call.channel === 'app' ? t.calls.app : t.calls.phone}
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
          <Text style={styles.toggleText}>{open ? t.calls.hideTranscript : t.calls.showTranscript}</Text>
        </Pressable>
      ) : null}
      {open && call.transcript ? (
        <View style={{ gap: space.sm }}>
          {call.transcript.map((line, i) => (
            <Text key={i} style={styles.line}>
              <Text style={{ fontWeight: '700' }}>{line.who === 'sannidhi' ? t.calls.sannidhi : t.calls.memberSpeaker}: </Text>
              {line.text}
            </Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function CallList({ calls, limit = 5 }: { calls: CallItem[]; limit?: number }) {
  const t = useT();
  const [all, setAll] = useState(false);
  if (!calls.length) return <Small>{t.calls.none}</Small>;
  const shown = all ? calls : calls.slice(0, limit);
  return (
    <View style={{ gap: space.md }}>
      {shown.map((c) => (
        <CallRow key={c.id} call={c} />
      ))}
      {calls.length > limit ? (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} style={styles.toggle}>
          <Text style={styles.toggleText}>
            {all ? t.calls.showFewer : t.calls.showAll(calls.length)}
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
