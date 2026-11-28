import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import {
  Body,
  Button,
  Card,
  Columns,
  Page,
  Row,
  Section,
  Small,
  space,
  StatusBadge,
} from '@sannidhi/ui';
import { AlertList } from '@/components/alert-list';
import { CallList } from '@/components/call-list';
import { Observations } from '@/components/observations';
import { PlanEditor } from '@/components/plan-editor';
import { QueryView } from '@/components/query-view';
import { MoodTimeline, SpeechPace } from '@/components/timeline';
import { relativeDay } from '@/lib/format';
import { useMember, useMemberCalls } from '@/lib/queries';
import { useSession } from '@/lib/session';

const LEVEL_LABEL: Record<string, string> = {
  alerts: 'Alerts only',
  updates: 'Updates',
  primary: 'Primary caregiver',
};

/** One member, shown according to what the viewer is allowed to see. */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useSession();
  const member = useMember(id);
  const calls = useMemberCalls(id);

  return (
    <QueryView query={member}>
      {(m) => {
        const p = m.permissions;
        const subtitle = [m.age, m.city, m.condition].filter(Boolean).join(' · ');
        return (
          <Page
            wide
            title={m.name}
            subtitle={subtitle}
            actions={
              <>
                <Button label="← Back" variant="ghost" onPress={() => router.back()} />
                {user?.role === 'care_lead' ? (
                  <Button
                    label="Start a call"
                    variant="secondary"
                    accessibilityHint="Runs a check-in call now, for a demo"
                    onPress={() => router.push({ pathname: '/call', params: { id: m.id } })}
                  />
                ) : null}
              </>
            }>
            <View style={{ gap: space.sm }}>
              <Row>
                <StatusBadge value={m.status} size="lg" />
                {m.next_call ? <Small>Next call: {relativeDay(m.next_call)}</Small> : null}
              </Row>
              {m.status_reasons.map((r) => (
                <Body key={r}>• {r}</Body>
              ))}
            </View>

            <Columns
              main={
                <>
                  {p.see_scores && calls.data ? (
                    <Section title="Last 30 days">
                      <Card>
                        <MoodTimeline calls={calls.data} />
                        {p.see_speech_markers ? <SpeechPace calls={calls.data} /> : null}
                      </Card>
                    </Section>
                  ) : null}

                  {p.see_summaries || p.see_status ? (
                    <Section title="Recent calls">
                      <QueryView query={calls} loadingLabel="Loading calls…">
                        {(list) => <CallList calls={list} />}
                      </QueryView>
                    </Section>
                  ) : null}

                  {p.edit_plan || m.plan ? (
                    <Section title="Care plan">
                      <PlanEditor memberId={m.id} plan={m.plan} canEdit={!!p.edit_plan} />
                    </Section>
                  ) : null}
                </>
              }
              side={
                <>
                  {p.see_alerts ? (
                    <Section title="Alerts">
                      <AlertList memberId={m.id} emptyText="No alerts for this member." />
                    </Section>
                  ) : null}

                  <Section title="Notes">
                    <Observations memberId={m.id} canAdd={!!p.add_observation} />
                  </Section>

                  {m.circle.length ? (
                    <Section title="Care Circle">
                      <Card>
                        {m.circle.map((c) => (
                          <Row key={c.user_id} style={{ justifyContent: 'space-between' }}>
                            <Body>
                              {c.name} · {c.relation}
                            </Body>
                            <Small>{LEVEL_LABEL[c.access_level] ?? c.access_level}</Small>
                          </Row>
                        ))}
                        <Small>
                          Care Lead: {m.care_lead.name}
                          {m.care_lead.verified ? ' ✓ verified' : ''}
                        </Small>
                      </Card>
                    </Section>
                  ) : null}
                </>
              }
            />
          </Page>
        );
      }}
    </QueryView>
  );
}
