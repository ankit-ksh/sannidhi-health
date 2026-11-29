import { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, Card, ErrorText, FormActions, Pager, SearchField, Small, space, TextField } from '@sannidhi/ui';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useAddObservation, useObservations } from '@/lib/queries';
import { useListState } from '@/lib/use-list';

/** Notes from family or the Care Lead ("He sounded very quiet on Sunday"). */
export function Observations({ memberId, canAdd }: { memberId: string; canAdd: boolean }) {
  const t = useT();
  const { relativeDay } = useFormat();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const paging = useListState({ size: 5 });
  const list = useObservations(memberId, paging.params);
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
          <FormActions>
            <Button
              label={t.notes.add}
              loading={add.isPending}
              onPress={() =>
                text.trim()
                  ? add.mutate(text, { onSuccess: () => setText('') })
                  : setError(t.notes.empty)
              }
            />
          </FormActions>
        </Card>
      ) : null}
      {list.data && (list.data.total > paging.size || paging.search) ? (
        <SearchField value={paging.search} onChange={paging.setSearch} placeholder={t.tables.searchNotes} />
      ) : null}
      {list.data?.items.length ? (
        list.data.items.map((o) => (
          <Card key={o.id}>
            <Body>{o.text}</Body>
            <Small>
              {o.author_name} · {relativeDay(o.created_at)}
            </Small>
          </Card>
        ))
      ) : (
        <Small>{paging.search ? t.list.noResults : t.notes.none}</Small>
      )}
      {list.data ? (
        <Pager
          page={paging.page}
          size={paging.size}
          total={list.data.total}
          onPage={paging.setPage}
          busy={list.isFetching}
        />
      ) : null}
    </View>
  );
}
