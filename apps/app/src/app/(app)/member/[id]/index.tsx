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
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useMember, useMemberCalls } from '@/lib/queries';
import { homeFor, useSession } from '@/lib/session';

/** One member, shown according to what the viewer is allowed to see. */
export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { relativeDay } = useFormat();
  const { user } = useSession();
  const member = useMember(id);
  const level = t.member.level as Record<string, string>;
  const rootCrumb = {
    label: user?.role === 'care_circle' ? t.nav.people : t.nav.members,
    onPress: () => user && router.navigate(homeFor(user.role)),
  };
  const calls = useMemberCalls(id);

  return (
    <QueryView query={member}>
      {(m) => {
        const p = m.permissions;
        const subtitle = [m.age, m.city, m.condition].filter(Boolean).join(' · ');
        return (
          <Page
            crumbs={[rootCrumb, { label: m.name }]}
            title={m.name}
            subtitle={subtitle}
            actions={
              user?.role === 'care_lead' ? (
                <Button
                  label={t.member.startCall}
                  variant="secondary"
                  accessibilityHint={t.member.startCallHint}
                  onPress={() => router.push({ pathname: '/call', params: { id: m.id } })}
                />
              ) : null
            }>
            <View style={{ gap: space.sm }}>
              <Row>
                <StatusBadge value={m.status} size="lg" />
                {m.next_call ? <Small>{t.member.nextCall(relativeDay(m.next_call))}</Small> : null}
              </Row>
              {m.status_reasons.map((r) => (
                <Body key={r}>• {r}</Body>
              ))}
            </View>

            <Columns
              main={
                <>
                  {p.see_scores && calls.data ? (
                    <Section title={t.member.last30}>
                      <Card>
                        <MoodTimeline calls={calls.data} />
                        {p.see_speech_markers ? <SpeechPace calls={calls.data} /> : null}
                      </Card>
                    </Section>
                  ) : null}

                  {p.see_summaries || p.see_status ? (
                    <Section title={t.member.recentCalls}>
                      <QueryView query={calls} loadingLabel={t.member.loadingCalls}>
                        {(list) => <CallList calls={list} />}
                      </QueryView>
                    </Section>
                  ) : null}

                  {p.edit_plan || m.plan ? (
                    <Section title={t.member.carePlan}>
                      <PlanEditor memberId={m.id} plan={m.plan} canEdit={!!p.edit_plan} />
                    </Section>
                  ) : null}
                </>
              }
              side={
                <>
                  {p.see_alerts ? (
                    <Section title={t.member.alerts}>
                      <AlertList memberId={m.id} emptyText={t.alerts.noneForMember} />
                    </Section>
                  ) : null}

                  <Section title={t.member.notes}>
                    <Observations memberId={m.id} canAdd={!!p.add_observation} />
                  </Section>

                  {m.circle.length ? (
                    <Section title={t.member.careCircle}>
                      <Card>
                        {m.circle.map((c) => (
                          <Row key={c.user_id} style={{ justifyContent: 'space-between' }}>
                            <Body>
                              {c.name} · {c.relation}
                            </Body>
                            <Small>{level[c.access_level] ?? c.access_level}</Small>
                          </Row>
                        ))}
                        <Small>
                          {t.member.careLead(m.care_lead.name)}
                          {m.care_lead.verified ? ` · ${t.common.verified}` : ''}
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
