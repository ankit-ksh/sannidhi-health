import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  color,
  Columns,
  font,
  LinkList,
  LinkRow,
  Page,
  Row,
  Section,
  Small,
  space,
  StatusBadge,
} from '@sannidhi/ui';
import { useMemberCrumbs } from '@/components/member-frame';
import { QueryView } from '@/components/query-view';
import { MoodTimeline, SpeechPace } from '@/components/timeline';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useAlerts, useMember, useMemberCalls, useTrend } from '@/lib/queries';
import { useSession } from '@/lib/session';

/**
 * A member at a glance: how they are and why, the mood trend, and rows that open the
 * details (calls, plan, notes, alerts, circle) on their own pages.
 */
export default function MemberOverview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { relativeDay } = useFormat();
  const { user } = useSession();
  const member = useMember(id);
  const trend = useTrend(id);
  const callCount = useMemberCalls(id, { size: 1 }).data?.total;
  const newAlerts = useAlerts({ member_id: id, state: 'new', size: 1 }).data?.total ?? 0;
  const crumbs = useMemberCrumbs();
  const open = (section: string) => router.push(`/member/${id}/${section}` as never);

  return (
    <QueryView query={member}>
      {(m) => {
        const p = m.permissions;
        return (
          <Page
            crumbs={crumbs(m)}
            title={m.name}
            subtitle={[m.age, m.city, m.condition].filter(Boolean).join(' · ')}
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
            <Card style={styles.status}>
              <Row style={{ justifyContent: 'space-between' }}>
                <StatusBadge value={m.status} size="lg" />
                {m.next_call ? <Small>{t.member.nextCall(relativeDay(m.next_call))}</Small> : null}
              </Row>
              {m.status_reasons.length ? (
                <View style={{ gap: space.xs }}>
                  {m.status_reasons.map((r) => (
                    <Text key={r} style={styles.reason}>
                      • {r}
                    </Text>
                  ))}
                </View>
              ) : null}
            </Card>

            <Columns
              main={
                p.see_scores && trend.data ? (
                  <Section title={t.member.last30}>
                    <Card>
                      <MoodTimeline calls={trend.data} />
                      {p.see_speech_markers ? <SpeechPace calls={trend.data} /> : null}
                    </Card>
                  </Section>
                ) : null
              }
              side={
                <Section title={t.member.sections}>
                  <LinkList>
                    {p.see_scores || p.see_summaries ? (
                      <LinkRow
                        icon="stats-chart-outline"
                        title={t.summary.title}
                        hint={t.summary.hint}
                        onPress={() => open('summary')}
                      />
                    ) : null}
                    {p.see_summaries || p.see_status ? (
                      <LinkRow
                        icon="call-outline"
                        title={t.member.recentCalls}
                        hint={callCount != null ? t.member.callsCount(callCount) : undefined}
                        onPress={() => open('calls')}
                      />
                    ) : null}
                    {p.see_alerts ? (
                      <LinkRow
                        icon="notifications-outline"
                        title={t.member.alerts}
                        hint={t.member.alertsOpen(newAlerts)}
                        emphasis={newAlerts > 0}
                        onPress={() => open('alerts')}
                      />
                    ) : null}
                    {p.edit_plan || m.plan ? (
                      <LinkRow
                        icon="calendar-outline"
                        title={t.member.carePlan}
                        hint={t.member.planSummary}
                        onPress={() => open('plan')}
                      />
                    ) : null}
                    <LinkRow
                      icon="document-text-outline"
                      title={t.member.notes}
                      hint={t.member.notesHint}
                      onPress={() => open('notes')}
                    />
                    {m.circle.length ? (
                      <LinkRow
                        icon="people-outline"
                        title={t.member.careCircle}
                        hint={t.member.circleHint(m.circle.length)}
                        onPress={() => open('circle')}
                      />
                    ) : null}
                  </LinkList>
                </Section>
              }
            />
          </Page>
        );
      }}
    </QueryView>
  );
}

const styles = StyleSheet.create({
  status: { gap: space.md },
  reason: { fontSize: font.body, color: color.text, lineHeight: 26 },
});
