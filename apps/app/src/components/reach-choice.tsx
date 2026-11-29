import { useState } from 'react';
import { View } from 'react-native';

import {
  Button,
  ErrorText,
  FieldLabel,
  FormActions,
  Segmented,
  Small,
  space,
  TextField,
} from '@sannidhi/ui';
import { useT } from '@/i18n';
import type { Reach } from '@/lib/api';
import { useReach } from '@/lib/queries';

/** In the app, or on my phone (no internet, or a basic phone): how people call you. */
export function ReachChoice() {
  const { reach } = useReach();
  return reach.data ? <ReachForm initial={reach.data} /> : null;
}

function ReachForm({ initial }: { initial: Reach }) {
  const t = useT();
  const { save } = useReach();
  const [by, setBy] = useState(initial.reach_by);
  const [phone, setPhone] = useState(initial.phone);
  const changed = by !== initial.reach_by || phone !== initial.phone;
  return (
    <View style={{ gap: space.md }}>
      <Segmented
        label={t.talk.reachTitle}
        value={by}
        onChange={setBy}
        options={[
          { value: 'app', label: t.talk.reachApp },
          { value: 'phone', label: t.talk.reachPhone },
        ]}
      />
      {by === 'phone' ? (
        <View style={{ gap: space.xs }}>
          <FieldLabel>{t.talk.phone}</FieldLabel>
          <TextField
            accessibilityLabel={t.talk.phone}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+91"
          />
        </View>
      ) : null}
      <ErrorText>{save.error?.message}</ErrorText>
      <FormActions>
        {save.isSuccess && !changed ? <Small>{t.talk.saved}</Small> : null}
        <Button
          label={t.talk.save}
          icon="checkmark"
          disabled={!changed}
          loading={save.isPending}
          onPress={() => save.mutate({ reach_by: by, phone: phone.trim() })}
        />
      </FormActions>
    </View>
  );
}
