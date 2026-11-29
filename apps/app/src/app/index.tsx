import { Redirect, router } from 'expo-router';
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Body,
  Brand,
  Button,
  Card,
  color,
  font,
  H2,
  Icon,
  type IconName,
  Logo,
  radius,
  space,
  StatusBadge,
} from '@sannidhi/ui';
import { LanguageChoice, LanguageMenu } from '@/components/language-choice';
import { useLanguage } from '@/i18n';
import { homeFor, useSession } from '@/lib/session';

const MAX = 1160;

/**
 * The front door. First open asks for the language, before anything else.
 * Web: the marketing page with "Open app" (log in and sign up will sit there later).
 * Phone app: no marketing page; straight into the app.
 */
export default function Landing() {
  const { chosen } = useLanguage();
  const { user } = useSession();
  if (!chosen) return <FirstLanguage />;
  if (Platform.OS !== 'web') return <Redirect href={user ? homeFor(user.role) : '/start'} />;
  return <Marketing />;
}

function FirstLanguage() {
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.firstWrap}>
        <Logo size={96} />
        <Icon name="language-outline" size={36} color={color.primary} />
        <LanguageChoice size="lg" />
      </View>
    </SafeAreaView>
  );
}

function Marketing() {
  const { t } = useLanguage();
  const { user } = useSession();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const openApp = () => router.push(user ? homeFor(user.role) : '/start');
  const l = t.landing;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <Brand />
          <View style={styles.headerActions}>
            <LanguageMenu />
            {/* Phones: the hero's own button is right below; the header keeps the name. */}
            {width >= 600 ? (
              <Button label={user ? l.continueApp : l.openApp} onPress={openApp} />
            ) : null}
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ alignItems: 'center' }}>
        {/* Hero */}
        <View style={[styles.band, styles.hero, wide && styles.heroWide]}>
          <View style={[styles.heroText, wide && { flex: 1 }]}>
            <Text style={styles.eyebrow}>{l.eyebrow}</Text>
            <Text style={[styles.title, !wide && { fontSize: 34, lineHeight: 42 }]}>{l.title}</Text>
            <Body muted>{l.lead}</Body>
            <View style={styles.ctaRow}>
              <Button label={user ? l.continueApp : l.openApp} onPress={openApp} />
            </View>
          </View>
          <HeroVisual wide={wide} />
        </View>

        {/* How it works */}
        <View style={styles.band}>
          <H2>{l.howTitle}</H2>
          <View style={[styles.grid, wide && styles.gridRow]}>
            {l.how.map((step, i) => (
              <Card key={step.title} style={[styles.step, wide && { flex: 1 }]}>
                <View style={styles.stepIcon}>
                  <Icon name={HOW_ICONS[i]} size={26} color={color.primary} />
                </View>
                <Text style={styles.stepNo}>{i + 1}</Text>
                <Text style={styles.cardTitle}>{step.title}</Text>
                <Body muted>{step.body}</Body>
              </Card>
            ))}
          </View>
        </View>

        {/* Roles */}
        <View style={[styles.band, styles.tint]}>
          <H2>{l.rolesTitle}</H2>
          <View style={[styles.grid, wide && styles.gridRow]}>
            {ROLES.map(({ role, icon }) => (
              <View key={role} style={[styles.role, wide && { flex: 1 }]}>
                <Icon name={icon} size={30} color={color.primaryText} />
                <Text style={styles.roleTitle}>{t.role[role]}</Text>
                <Text style={styles.roleBody}>{l.roles[role]}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Trust */}
        <View style={styles.band}>
          <H2>{l.trustTitle}</H2>
          <View style={[styles.grid, wide && styles.gridRow]}>
            {l.trust.map((line, i) => (
              <View key={line} style={[styles.trust, wide && { flex: 1 }]}>
                <Icon name={TRUST_ICONS[i]} size={24} color={color.primary} />
                <Body>{line}</Body>
              </View>
            ))}
          </View>
          <View style={[styles.ctaRow, { justifyContent: 'center', marginTop: space.lg }]}>
            <Button label={user ? l.continueApp : l.openApp} onPress={openApp} />
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>{l.footer}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const HOW_ICONS: IconName[] = ['create-outline', 'call-outline', 'notifications-outline'];
const TRUST_ICONS: IconName[] = ['shield-checkmark-outline', 'pulse-outline', 'lock-closed-outline'];
const ROLES = [
  { role: 'member', icon: 'mic-outline' },
  { role: 'care_lead', icon: 'medkit-outline' },
  { role: 'care_circle', icon: 'heart-outline' },
] as const satisfies readonly { role: string; icon: IconName }[];

/** The product itself as the picture: a phone on a call, and the alert family receives. */
function HeroVisual({ wide }: { wide: boolean }) {
  const { t } = useLanguage();
  const l = t.landing;
  return (
    <View style={[styles.visual, wide && { flex: 1, marginBottom: 64 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.glow} />
      <View style={styles.phone}>
        <View style={styles.notch} />
        <Text style={styles.phoneStatus}>{t.call.phase.listening}</Text>
        <View style={styles.orbRing}>
          <View style={styles.orb}>
            <Icon name="mic" size={44} color={color.primary} />
          </View>
        </View>
        <View style={[styles.bubble, styles.bubbleTheirs]}>
          <Text style={styles.bubbleText}>{l.mockCaptionSannidhi}</Text>
        </View>
        <View style={[styles.bubble, styles.bubbleMine]}>
          <Text style={styles.bubbleText}>{l.mockCaptionMember}</Text>
        </View>
        <View style={styles.endPill}>
          <Icon name="call" size={18} color={color.primaryText} />
          <Text style={styles.endText}>{t.call.end}</Text>
        </View>
      </View>
      <View style={[styles.alertCard, !wide && styles.alertCardNarrow]}>
        <View style={styles.alertTop}>
          <StatusBadge value="amber" />
          <Text style={styles.alertWho}>{l.mockAlertMember}</Text>
        </View>
        <Text style={styles.alertText}>{l.mockAlert}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  firstWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl, padding: space.xl },
  header: {
    zIndex: 10,
    backgroundColor: color.surface,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
    alignItems: 'center',
  },
  headerInner: {
    width: '100%',
    maxWidth: MAX,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  band: { width: '100%', maxWidth: MAX, paddingHorizontal: space.lg, paddingVertical: 48, gap: space.xl },
  tint: { backgroundColor: color.primary, borderRadius: radius.lg, maxWidth: MAX - 2 * space.lg },
  hero: { gap: 40, paddingTop: 56 },
  heroWide: { flexDirection: 'row', alignItems: 'center' },
  heroText: { gap: space.lg },
  eyebrow: {
    alignSelf: 'flex-start',
    fontSize: font.small,
    fontWeight: '700',
    color: color.primary,
    backgroundColor: color.primarySoft,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  title: { fontSize: 46, lineHeight: 56, fontWeight: '800', color: color.text },
  ctaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  grid: { gap: space.lg },
  gridRow: { flexDirection: 'row' },
  step: { gap: space.sm },
  stepIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNo: { fontSize: font.small, fontWeight: '800', color: color.textMuted },
  cardTitle: { fontSize: font.large, fontWeight: '700', color: color.text },
  role: {
    gap: space.sm,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  roleTitle: { fontSize: font.large, fontWeight: '800', color: color.primaryText },
  roleBody: { fontSize: font.body, lineHeight: 26, color: color.primaryText, opacity: 0.9 },
  trust: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.border,
  },
  footer: { width: '100%', alignItems: 'center', padding: space.xl },
  footerText: { fontSize: font.small, color: color.textMuted, textAlign: 'center' },

  // Hero visual
  visual: { alignItems: 'center', justifyContent: 'center', minHeight: 560 },
  glow: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 210,
    backgroundColor: color.primarySoft,
  },
  phone: {
    width: 280,
    height: 540,
    borderRadius: 40,
    borderWidth: 10,
    borderColor: '#1F1D1A',
    backgroundColor: color.bg,
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    gap: space.lg,
    shadowColor: '#1F1D1A',
    shadowOpacity: 0.2,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
  },
  notch: { width: 90, height: 18, borderRadius: 9, backgroundColor: '#1F1D1A', marginTop: -space.sm },
  phoneStatus: { fontSize: font.body, fontWeight: '700', color: color.text, textAlign: 'center' },
  orbRing: {
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(47,93,80,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {
    width: 116,
    height: 116,
    borderRadius: 58,
    borderWidth: 4,
    borderColor: color.primary,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: { paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, maxWidth: '90%' },
  bubbleTheirs: { alignSelf: 'flex-start', backgroundColor: color.surface, borderWidth: 1, borderColor: color.border },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: color.primarySoft },
  bubbleText: { fontSize: font.small, color: color.text },
  endPill: {
    marginTop: 'auto',
    marginBottom: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: color.danger,
  },
  endText: { color: color.primaryText, fontWeight: '700', fontSize: font.small },
  alertCard: {
    position: 'absolute',
    // Hangs off the phone's lower corner, clear of its End button.
    right: 0,
    bottom: -88,
    width: 260,
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    borderWidth: 2,
    borderColor: '#F2C46D',
    shadowColor: '#1F1D1A',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  alertCardNarrow: { position: 'relative', right: undefined, bottom: undefined, marginTop: -60 },
  alertTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  alertWho: { fontSize: font.small, fontWeight: '700', color: color.text },
  alertText: { fontSize: font.small, lineHeight: 22, color: color.text },
});
