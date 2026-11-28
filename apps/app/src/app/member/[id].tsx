import { useQuery } from '@tanstack/react-query';
import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { AlertList } from '@/components/alert-list';
import { CallList } from '@/components/call-list';
import { SwitchUser } from '@/components/header-user';
import { Observations } from '@/components/observations';
import { PlanEditor } from '@/components/plan-editor';
import { MoodTimeline, SpeechPace } from '@/components/timeline';
import { Body, Card, ErrorState, H1, H2, Loading, Row, Screen, Small, StatusBadge } from '@/components/ui';
import { api, type CallItem, type MemberDetail } from '@/lib/api';
import { relativeDay } from '@/lib/format';
import { useSession } from '@/lib/session';
import { space } from '@/lib/theme';

const LEVEL_LABEL: Record<string, string> = {
  alerts: 'Alerts only',
  updates: 'Updates',
  primary: 'Primary caregiver',
};

/** One member, shown according to what the viewer is allowed to see. */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const member = useQuery({
    queryKey: ['member', id],
    queryFn: () => api<MemberDetail>(`/api/members/${id}`),
    enabled: !!user,
  });
  const calls = useQuery({
    queryKey: ['member', id, 'calls'],
    queryFn: () => api<CallItem[]>(`/api/members/${id}/calls`),
    enabled: !!user,
  });
  if (!user) return <Redirect href="/" />;

  const m = member.data;
  const p = m?.permissions ?? {};

  return (
    <Screen>
      <Stack.Screen options={{ title: m?.name ?? 'Member', headerRight: () => <SwitchUser /> }} />
      {member.isPending ? <Loading /> : null}
      {member.isError ? <ErrorState message={member.error.message} onRetry={member.refetch} /> : null}

      {m ? (
        <>
          <View style={{ gap: space.sm }}>
            <H1>{m.name}</H1>
            <Small>
              {m.age} · {m.city}
              {m.condition ? ` · ${m.condition}` : ''}
            </Small>
            <Row>
              <StatusBadge value={m.status} size="lg" />
              {m.next_call ? <Small>Next call: {relativeDay(m.next_call)}</Small> : null}
            </Row>
            {m.status_reasons.map((r) => (
              <Body key={r}>• {r}</Body>
            ))}
          </View>

          {p.see_alerts ? (
            <View style={{ gap: space.md }}>
              <H2>Alerts</H2>
              <AlertList memberId={m.id} emptyText="No alerts for this member." />
            </View>
          ) : null}

          {p.see_scores && calls.data ? (
            <View style={{ gap: space.md }}>
              <H2>Last 30 days</H2>
              <Card>
                <MoodTimeline calls={calls.data} />
                {p.see_speech_markers ? <SpeechPace calls={calls.data} /> : null}
              </Card>
            </View>
          ) : null}

          {p.see_summaries || p.see_status ? (
            <View style={{ gap: space.md }}>
              <H2>Recent calls</H2>
              {calls.isPending ? <Loading label="Loading calls…" /> : null}
              {calls.isError ? <ErrorState message={calls.error.message} onRetry={calls.refetch} /> : null}
              {calls.data ? <CallList calls={calls.data} /> : null}
            </View>
          ) : null}

          {p.edit_plan || m.plan ? (
            <View style={{ gap: space.md }}>
              <H2>Care plan</H2>
              <PlanEditor memberId={m.id} plan={m.plan} canEdit={!!p.edit_plan} />
            </View>
          ) : null}

          <View style={{ gap: space.md }}>
            <H2>Notes</H2>
            <Observations memberId={m.id} canAdd={!!p.add_observation} />
          </View>

          {m.circle.length ? (
            <View style={{ gap: space.md }}>
              <H2>Care Circle</H2>
              <Card>
                {m.circle.map((c) => (
                  <Row key={c.user_id} style={{ justifyContent: 'space-between' }}>
                    <Body>
                      {c.name} · {c.relation}
                    </Body>
                    <Small>{LEVEL_LABEL[c.access_level] ?? c.access_level}</Small>
                  </Row>
                ))}
                <Small>Care Lead: {m.care_lead.name}{m.care_lead.verified ? ' ✓ verified' : ''}</Small>
              </Card>
            </View>
          ) : null}

          {m.access_level !== 'full' ? (
            <Small>
              You see what {m.preferred_name} chose to share with you (
              {LEVEL_LABEL[m.access_level] ?? m.access_level}).
            </Small>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
