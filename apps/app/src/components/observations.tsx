import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Body, Button, Card, Small } from '@/components/ui';
import { api, type Observation } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { color, font, radius, space } from '@/lib/theme';

/** Notes from family or the Care Lead ("He sounded very quiet on Sunday"). */
export function Observations({ memberId, canAdd }: { memberId: string; canAdd: boolean }) {
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ['observations', memberId],
    queryFn: () => api<Observation[]>(`/api/members/${memberId}/observations`),
  });
  const add = useMutation({
    mutationFn: (body: string) =>
      api<Observation>(`/api/members/${memberId}/observations`, {
        method: 'POST',
        body: JSON.stringify({ text: body }),
      }),
    onSuccess: () => {
      setText('');
      qc.invalidateQueries({ queryKey: ['observations', memberId] });
    },
  });

  return (
    <View style={{ gap: space.md }}>
      {canAdd ? (
        <Card>
          <TextInput
            accessibilityLabel="Add a note"
            multiline
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            placeholder="Anything you noticed? Speak it with Wispr Flow or type it."
            placeholderTextColor={color.textMuted}
            style={styles.input}
          />
          {error ? <Small style={{ color: color.danger }}>{error}</Small> : null}
          <Button
            label="Add note"
            loading={add.isPending}
            onPress={() => (text.trim() ? add.mutate(text) : setError('Write or speak a note first.'))}
          />
        </Card>
      ) : null}
      {list.data?.length ? (
        list.data.map((o) => (
          <Card key={o.id}>
            <Body>{o.text}</Body>
            <Small>
              {o.author_name} · {relativeDay(o.created_at)}
            </Small>
          </Card>
        ))
      ) : (
        <Small>No notes yet.</Small>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 90,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    padding: space.md,
    fontSize: font.body,
    color: color.text,
    textAlignVertical: 'top',
  },
});
