import { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, ErrorText, Small, space, TextField } from '@sannidhi/ui';
import { relativeDay } from '@/lib/format';
import { useAddObservation, useObservations } from '@/lib/queries';

/** Notes from family or the Care Lead ("He sounded very quiet on Sunday"). */
export function Observations({ memberId, canAdd }: { memberId: string; canAdd: boolean }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useObservations(memberId);
  const add = useAddObservation(memberId);

  return (
    <View style={{ gap: space.md }}>
      {canAdd ? (
        <Card>
          <TextField
            accessibilityLabel="Add a note"
            multiline
            value={text}
            onChangeText={(t) => {
              setText(t);
              setError(null);
            }}
            placeholder="Anything you noticed? Speak it with Wispr Flow or type it."
          />
          <ErrorText>{error ?? add.error?.message}</ErrorText>
          <Button
            label="Add note"
            loading={add.isPending}
            onPress={() =>
              text.trim()
                ? add.mutate(text, { onSuccess: () => setText('') })
                : setError('Write or speak a note first.')
            }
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
