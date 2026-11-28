import { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, ErrorText, Small, space, TextField } from '@sannidhi/ui';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useAddObservation, useObservations } from '@/lib/queries';

/** Notes from family or the Care Lead ("He sounded very quiet on Sunday"). */
export function Observations({ memberId, canAdd }: { memberId: string; canAdd: boolean }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useObservations(memberId);
  const add = useAddObservation(memberId);

  return (
    <View style={{ gap: space.md }}>
      {canAdd ? (
        <Card>
          <TextField
            accessibilityLabel={t.notes.a11y}
            multiline
            value={text}
            onChangeText={(value) => {
              setText(value);
              setError(null);
            }}
            placeholder={t.notes.placeholder}
          />
          <ErrorText>{error ?? add.error?.message}</ErrorText>
          <Button
            label={t.notes.add}
            loading={add.isPending}
            onPress={() =>
              text.trim()
                ? add.mutate(text, { onSuccess: () => setText('') })
                : setError(t.notes.empty)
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
        <Small>{t.notes.none}</Small>
      )}
    </View>
  );
}
