import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, Icon, radius, space } from '@sannidhi/ui';
import { LANGUAGES, useLanguage } from '@/i18n';

type HoverState = { pressed: boolean; hovered?: boolean };

/**
 * Every available language as a choice, each written in its own script so anyone can find
 * theirs. Grows with the registry. `size="lg"` for the first open, default for Settings.
 */
export function LanguageChoice({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const { chosen, setLang } = useLanguage();
  const big = size === 'lg';
  return (
    <View accessibilityRole="radiogroup" style={[styles.grid, big && styles.gridBig]}>
      {LANGUAGES.map(({ code, name }) => {
        const selected = chosen === code;
        return (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => setLang(code)}
            style={({ pressed, hovered }: HoverState) => [
              styles.option,
              big && styles.optionBig,
              (hovered || pressed) && !selected && { borderColor: color.primary },
              selected && styles.selected,
            ]}>
            <Text
              style={[styles.label, big && styles.labelBig, selected && { color: color.primaryText }]}>
              {name}
            </Text>
            {selected ? (
              <Icon name="checkmark-circle" size={big ? 26 : 20} color={color.primaryText} />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A header menu: the current language, opening a list of all of them. */
export function LanguageMenu() {
  const { lang, setLang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const current = LANGUAGES.find((l) => l.code === lang);
  return (
    <View style={styles.menuWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.language.menu}: ${current?.name ?? ''}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        hitSlop={6}
        style={({ pressed, hovered }: HoverState) => [
          styles.trigger,
          (pressed || hovered || open) && { backgroundColor: color.primarySoft },
        ]}>
        <Icon name="language-outline" size={18} color={color.primary} />
        <Text style={styles.triggerText}>{current?.name}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={color.primary} />
      </Pressable>
      {open ? (
        <View style={styles.menu} accessibilityRole="menu">
          {LANGUAGES.map(({ code, name }) => (
            <Pressable
              key={code}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: code === lang }}
              onPress={() => {
                setLang(code);
                setOpen(false);
              }}
              style={({ pressed, hovered }: HoverState) => [
                styles.menuItem,
                (pressed || hovered) && { backgroundColor: color.bg },
              ]}>
              <Text style={[styles.menuText, code === lang && { color: color.primary }]}>
                {name}
              </Text>
              {code === lang ? <Icon name="checkmark" size={18} color={color.primary} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  gridBig: { gap: space.lg, justifyContent: 'center', maxWidth: 680 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  optionBig: { minWidth: 200, minHeight: 96, justifyContent: 'center', borderRadius: radius.lg },
  selected: { backgroundColor: color.primary, borderColor: color.primary },
  label: { fontSize: font.body, fontWeight: '700', color: color.text },
  labelBig: { fontSize: font.hero },
  menuWrap: { zIndex: 10 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
  },
  triggerText: { fontSize: font.small, fontWeight: '700', color: color.primary },
  menu: {
    position: 'absolute',
    top: 46,
    right: 0,
    minWidth: 180,
    paddingVertical: space.xs,
    backgroundColor: color.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    shadowColor: '#1F1D1A',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: space.lg,
  },
  menuText: { fontSize: font.body, fontWeight: '600', color: color.text },
});
