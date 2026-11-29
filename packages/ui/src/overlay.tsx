import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Button, FormActions } from './components';
import { Icon, type IconName } from './icon';
import { useUiText } from './text';
import { color, font, radius, space, touch } from './tokens';

const SHADOW = {
  shadowColor: '#1F1D1A',
  shadowOpacity: 0.16,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 10 },
  elevation: 8,
};

/**
 * The one modal in the app: a calm card over a dimmed page. A title, the content, and
 * buttons at the bottom right (full width on phones). Escape, the back button or a tap on
 * the dimmed page closes it.
 */
export function Dialog({
  visible,
  title,
  onClose,
  children,
  actions,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  /** Buttons, main action last. */
  actions?: ReactNode;
}) {
  const text = useUiText();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.close}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View accessibilityViewIsModal style={styles.dialog}>
          <View style={styles.dialogHead}>
            <Text accessibilityRole="header" style={styles.dialogTitle}>
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={text.close}
              onPress={onClose}
              hitSlop={8}
              style={({ hovered }: { hovered?: boolean }) => [
                styles.iconButton,
                hovered && { backgroundColor: color.bg },
              ]}>
              <Icon name="close" size={22} color={color.textMuted} />
            </Pressable>
          </View>
          {children}
          {actions ? <FormActions>{actions}</FormActions> : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Ask before something hard to undo, in the same Dialog as everything else. Render
 * `dialog` once; call `confirm(...)` from any handler.
 */
export function useConfirm() {
  const text = useUiText();
  const [ask, setAsk] = useState<{
    title: string;
    message?: string;
    yes: string;
    danger?: boolean;
    onYes: () => void;
  } | null>(null);
  const close = () => setAsk(null);
  const dialog = (
    <Dialog
      visible={!!ask}
      title={ask?.title ?? ''}
      onClose={close}
      actions={
        <>
          <Button label={text.cancel} variant="ghost" onPress={close} />
          <Button
            label={ask?.yes ?? ''}
            variant={ask?.danger ? 'danger' : 'primary'}
            onPress={() => {
              ask?.onYes();
              close();
            }}
          />
        </>
      }>
      {ask?.message ? <Text style={styles.message}>{ask.message}</Text> : null}
    </Dialog>
  );
  return {
    dialog,
    confirm: (
      title: string,
      yes: string,
      onYes: () => void,
      opts?: { message?: string; danger?: boolean },
    ) => setAsk({ title, yes, onYes, ...opts }),
  };
}

export interface MenuItem {
  label: string;
  icon?: IconName;
  onPress: () => void;
  /** Removes or ends something: shown in the danger colour. */
  danger?: boolean;
}

const MENU_WIDTH = 240;

/** A "⋯" button that opens a short list of actions, anchored under the button. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const anchor = useRef<ComponentRef<typeof Pressable>>(null);
  const window = useWindowDimensions();
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);

  const open = () =>
    anchor.current?.measureInWindow((x, y, w, h) => {
      const left = Math.max(space.sm, Math.min(x + w - MENU_WIDTH, window.width - MENU_WIDTH - space.sm));
      const below = y + h + 4;
      const height = items.length * touch + space.sm * 2;
      setAt({ left, top: below + height > window.height ? Math.max(space.sm, y - height - 4) : below });
    });

  return (
    <>
      <Pressable
        ref={anchor}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: !!at }}
        onPress={open}
        hitSlop={6}
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.iconButton,
          (hovered || pressed || at) && { backgroundColor: color.bg },
        ]}>
        <Icon name="ellipsis-horizontal" size={22} color={color.textMuted} />
      </Pressable>
      <Modal visible={!!at} transparent animationType="none" onRequestClose={() => setAt(null)}>
        <Pressable
          accessibilityLabel={label}
          onPress={() => setAt(null)}
          style={StyleSheet.absoluteFill}
        />
        {at ? (
          <View accessibilityRole="menu" style={[styles.menu, at]}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="menuitem"
                onPress={() => {
                  setAt(null);
                  item.onPress();
                }}
                style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                  styles.menuItem,
                  (hovered || pressed) && { backgroundColor: color.bg },
                ]}>
                {item.icon ? (
                  <Icon
                    name={item.icon}
                    size={18}
                    color={item.danger ? color.danger : color.textMuted}
                  />
                ) : null}
                <Text style={[styles.menuText, item.danger && { color: color.danger }]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
    backgroundColor: 'rgba(31, 29, 26, 0.32)',
  },
  dialog: {
    width: '100%',
    maxWidth: 480,
    gap: space.lg,
    padding: space.xl,
    borderRadius: radius.lg,
    backgroundColor: color.surface,
    ...SHADOW,
  },
  dialogHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dialogTitle: { flex: 1, fontSize: font.large, fontWeight: '700', color: color.text },
  message: { fontSize: font.body, lineHeight: 26, color: color.text },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
    ...SHADOW,
  },
  menuItem: {
    minHeight: touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  menuText: { fontSize: font.body, color: color.text },
});
