import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  color,
  Columns,
  Dialog,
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
import { useTalk } from '@/components/talk';
import { QueryView } from '@/components/query-view';
import { useT } from '@/i18n';
import { useFormat } from '@/lib/format';
import { useAlerts, useContacts, useMember, useMemberCalls } from '@/lib/queries';

/**
 * A member at a glance: how they are and why, and rows that open the details (calls,
 * plan, notes, alerts, circle) on their own pages. The summary over time has its own page.
 */
export default function MemberOverview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const { relativeDay } = useFormat();
  const member = useMember(id);
  const latest = useMemberCalls(id, { size: 1 }).data;
  const callCount = latest?.total;
  const last = latest?.items[0];
  const newAlerts = useAlerts({ member_id: id, state: 'new', size: 1 }).data?.total ?? 0;
  const crumbs = useMemberCrumbs();
  const { call } = useTalk();
  const contacts = useContacts().data;
  // A member without the app: show their number to dial (a tel: link alone does nothing
  // on a computer).
  const [dial, setDial] = useState<{ name: string; phone: string } | null>(null);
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
              <Row>
                {p.see_scores || p.see_summaries ? (
                  <Button
                    label={t.summary.button}
                    icon="document-text-outline"
                    variant="secondary"
                    accessibilityHint={t.summary.hint}
                    onPress={() => open('summary')}
                  />
                ) : null}
                {(() => {
                  // Ring the member themselves: in the app if they have it, else their phone.
                  const them = m.user_id ? contacts?.find((c) => c.user_id === m.user_id) : null;
                  const tel = m.phone?.replace(/\s/g, '');
                  if (!them && !tel) return null;
                  return (
                    <Button
                      label={t.member.call}
                      icon="call-outline"
                      variant="primary"
                      accessibilityHint={t.member.callHint(m.preferred_name)}
                      onPress={() =>
                        them ? call(them) : setDial({ name: m.preferred_name, phone: m.phone! })
                      }
                    />
                  );
                })()}
              </Row>
            }>
            <Columns
              main={
                <View style={{ gap: space.lg }}>
                  <Card style={styles.status}>
                    <Row style={{ justifyContent: 'space-between' }}>
                      <StatusBadge value={m.status} size="lg" />
                      {m.next_call ? (
                        <Small>{t.member.nextCall(relativeDay(m.next_call))}</Small>
                      ) : null}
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
                  {last && (p.see_scores || p.see_summaries) ? (
                    <Section title={t.member.lastCallTitle}>
                      <Card style={{ gap: space.sm }}>
                        <Text style={styles.lastWhen}>{relativeDay(last.started_at)}</Text>
                        {p.see_scores ? (
                          <Small>
                            {[
                              last.mood != null ? t.calls.mood(last.mood) : null,
                              last.sleep_hours != null ? t.calls.sleep(last.sleep_hours) : null,
                              last.meds_taken != null
                                ? last.meds_taken
                                  ? t.calls.medsTaken
                                  : t.calls.medsMissed
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Small>
                        ) : null}
                        {p.see_summaries && last.summary ? (
                          <Text style={styles.reason} numberOfLines={3}>
                            {last.summary}
                          </Text>
                        ) : null}
                      </Card>
                    </Section>
                  ) : null}
                </View>
              }
              side={
                <Section title={t.member.sections}>
                  <LinkList>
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
                    {m.circle.length || p.manage_circle ? (
                      <LinkRow
                        icon="people-outline"
                        title={t.member.careCircle}
                        hint={
                          m.circle.length
                            ? t.member.circleHint(m.circle.length)
                            : t.circleManage.nobody
                        }
                        onPress={() => open('circle')}
                      />
                    ) : null}
                  </LinkList>
                </Section>
              }
            />
            <Dialog
              visible={!!dial}
              title={dial ? t.member.phoneTitle(dial.name) : ''}
              onClose={() => setDial(null)}
              actions={
                <>
                  <Button
                    label={t.member.close}
                    variant="secondary"
                    onPress={() => setDial(null)}
                  />
                  <Button
                    label={t.member.dialNow}
                    icon="call-outline"
                    onPress={() => {
                      if (dial)
                        void Linking.openURL(`tel:${dial.phone.replace(/\s/g, '')}`).catch(
                          () => {},
                        );
                    }}
                  />
                </>
              }>
              {dial ? (
                <View style={{ gap: space.sm }}>
                  <Text selectable style={styles.number}>
                    {dial.phone}
                  </Text>
                  <Small>{t.member.phoneHint(dial.name)}</Small>
                </View>
              ) : null}
            </Dialog>
          </Page>
        );
      }}
    </QueryView>
  );
}

const styles = StyleSheet.create({
  number: { fontSize: font.hero, fontWeight: '700', color: color.text, letterSpacing: 0.5 },
  status: { gap: space.md },
  reason: { fontSize: font.body, color: color.text, lineHeight: 26 },
  lastWhen: { fontSize: font.body, fontWeight: '600', color: color.text },
});
