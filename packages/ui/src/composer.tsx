import { type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Icon, type IconName } from './icon';
import { Dots } from './loader';
import { color, font, radius, space, touch } from './tokens';

const LINE = 24;
const MAX_LINES = 6;

/**
 * A chat app's text bar: one rounded field that grows with what you type (up to a few
 * lines, then scrolls) and a round send button inside it. Enter sends on the web and
 * Shift+Enter starts a new line; on phones the keyboard's return adds a line and the button
 * sends. Used for messages, notes, typed answers and anything else typed in one go.
 */
export function Composer({
  value,
  onChangeText,
  onSend,
  placeholder,
  accessibilityLabel,
  sendLabel,
  sendIcon = 'arrow-up',
  busy,
  disabled,
  autoFocus,
  maxLength,
  singleLine,
  leading,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  placeholder?: string;
  accessibilityLabel: string;
  /** Read out for the button ("Send message", "Add note"). */
  sendLabel: string;
  sendIcon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  /** Short entries (a question, an answer): Enter always sends. */
  singleLine?: boolean;
  /** Something before the field, e.g. a microphone button. */
  leading?: ReactNode;
}) {
  const [height, setHeight] = useState(LINE);
  const [focused, setFocused] = useState(false);
  const ready = !!value.trim() && !busy && !disabled;
  const send = () => {
    if (ready) onSend();
  };
  // Empty again (sent): back to one line.
  const lines = value ? height : LINE;

  return (
    <View style={[styles.bar, focused && styles.barFocused, disabled && { opacity: 0.6 }]}>
      {leading}
      <TextInput
        accessibilityLabel={accessibilityLabel}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={color.textMuted}
        multiline={!singleLine}
        autoFocus={autoFocus}
        maxLength={maxLength}
        editable={!disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onContentSizeChange={(e) =>
          setHeight(Math.min(LINE * MAX_LINES, Math.max(LINE, e.nativeEvent.contentSize.height)))
        }
        onSubmitEditing={singleLine ? send : undefined}
        returnKeyType={singleLine ? 'send' : 'default'}
        onKeyPress={(e) => {
          if (Platform.OS !== 'web') return;
          const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
          if (ev.key === 'Enter' && !ev.shiftKey) {
            (e as unknown as { preventDefault?: () => void }).preventDefault?.();
            send();
          }
        }}
        style={[styles.input, { height: lines }, WEB_INPUT]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={sendLabel}
        accessibilityState={{ disabled: !ready, busy }}
        disabled={!ready}
        onPress={send}
        hitSlop={4}
        style={({ pressed }) => [
          styles.send,
          !ready && styles.sendIdle,
          pressed && ready && { opacity: 0.85 },
        ]}>
        {busy ? (
          <Dots size="sm" tint={color.primaryText} />
        ) : (
          <Icon name={sendIcon} size={20} color={ready ? color.primaryText : color.textMuted} />
        )}
      </Pressable>
    </View>
  );
}

// The bar shows focus itself; the browser's own outline would sit inside it.
const WEB_INPUT = (Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) as object;

const SEND = touch - 12;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    minHeight: touch,
    paddingLeft: space.lg,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  barFocused: { borderColor: color.primary },
  input: {
    flex: 1,
    minWidth: 0,
    marginVertical: (SEND - LINE) / 2,
    padding: 0,
    fontSize: font.body,
    lineHeight: LINE,
    color: color.text,
  },
  send: {
    width: SEND,
    height: SEND,
    borderRadius: SEND / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  sendIdle: { backgroundColor: color.bg },
});
