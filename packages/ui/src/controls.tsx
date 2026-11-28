import { createElement } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { color, font, radius, space, touch } from './tokens';

type HoverState = { pressed: boolean; hovered?: boolean };

/** One of a few choices, side by side (scrolls sideways when narrow). */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerStyle={styles.row}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={({ hovered }: HoverState) => [
              styles.option,
              hovered && !on && { borderColor: color.textMuted },
              on && styles.optionOn,
            ]}>
            <Text style={[styles.optionText, on && styles.optionTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * A calendar day as YYYY-MM-DD. On the web it is the browser's own date picker; on phones
 * a plain field that takes the same format.
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {Platform.OS === 'web' ? (
        createElement('input', {
          type: 'date',
          value,
          min,
          max,
          'aria-label': label,
          onChange: (e: { target: { value: string } }) => onChange(e.target.value),
          style: webInput,
        })
      ) : (
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChange}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={color.textMuted}
          inputMode="numeric"
          maxLength={10}
          style={styles.input}
        />
      )}
    </View>
  );
}

const webInput = {
  minHeight: touch,
  boxSizing: 'border-box',
  border: `1px solid ${color.border}`,
  borderRadius: radius.md,
  padding: `${space.sm}px ${space.md}px`,
  fontSize: font.body,
  fontFamily: 'inherit',
  color: color.text,
  backgroundColor: color.surface,
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  option: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  optionOn: { backgroundColor: color.primarySoft, borderColor: color.primary },
  optionText: { fontSize: font.small, fontWeight: '600', color: color.text },
  optionTextOn: { color: color.primary },
  field: { gap: space.xs },
  fieldLabel: { fontSize: font.small, color: color.textMuted },
  input: {
    minHeight: touch,
    minWidth: 160,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: font.body,
    color: color.text,
    backgroundColor: color.surface,
  },
});
