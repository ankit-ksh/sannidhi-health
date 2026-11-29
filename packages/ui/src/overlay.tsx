import { type ComponentRef, type ReactNode, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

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

/**
 * Where a dropdown goes: under its button, right edges lined up, flipped above the button
 * when there is no room below. `open(height)` measures the button and places the list.
 */
function useAnchor(width: number) {
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const window = useWindowDimensions();
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const open = (height: number) =>
    ref.current?.measureInWindow((x, y, w, h) => {
      const left = Math.max(space.sm, Math.min(x + w - width, window.width - width - space.sm));
      const below = y + h + 4;
      const fits = below + height <= window.height;
      setAt({ left, top: fits ? below : Math.max(space.sm, y - height - 4) });
    });
  return { ref, at, open, close: () => setAt(null) };
}

/** The floating card a dropdown shows; a tap anywhere else closes it. */
function Popover({
  at,
  width,
  label,
  onClose,
  role,
  children,
}: {
  at: { top: number; left: number } | null;
  width: number;
  label: string;
  onClose: () => void;
  role?: 'menu';
  children: ReactNode;
}) {
  return (
    <Modal visible={!!at} transparent animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel={label} onPress={onClose} style={StyleSheet.absoluteFill} />
      {at ? (
        <View accessibilityRole={role} style={[styles.menu, { width }, at]}>
          {children}
        </View>
      ) : null}
    </Modal>
  );
}

/** A "⋯" button that opens a short list of actions, anchored under the button. */
export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  const { ref, at, open, close } = useAnchor(MENU_WIDTH);
  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: !!at }}
        onPress={() => open(items.length * touch + space.sm * 2)}
        hitSlop={6}
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.iconButton,
          (hovered || pressed || at) && { backgroundColor: color.bg },
        ]}>
        <Icon name="ellipsis-horizontal" size={22} color={color.textMuted} />
      </Pressable>
      <Popover at={at} width={MENU_WIDTH} label={label} onClose={close} role="menu">
        {items.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="menuitem"
            onPress={() => {
              close();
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
      </Popover>
    </>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  /** A second, quieter line ("Bluetooth headset"). */
  detail?: string;
  icon?: IconName;
}

const SELECT_WIDTH = 360;
const SELECT_ROW = 64;

/**
 * A dropdown that picks one option (e.g. the microphone): a button showing the choice,
 * opening a list with a heading, a second line per option, and the chosen one marked.
 */
export function SelectMenu({
  label,
  icon,
  value,
  options,
  onChange,
  disabled,
  trailing,
}: {
  /** Read out, and the list's heading ("Microphone"). */
  label: string;
  /** Shown when the chosen option has no icon of its own. */
  icon?: IconName;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Something live at the end of the button (e.g. a level meter). */
  trailing?: ReactNode;
}) {
  const { ref, at, open, close } = useAnchor(SELECT_WIDTH);
  const current = options.find((o) => o.value === value) ?? options[0];
  const shownIcon = current?.icon ?? icon;
  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current?.label ?? ''}`}
        accessibilityState={{ expanded: !!at, disabled }}
        disabled={disabled}
        onPress={() => open(options.length * SELECT_ROW + 40 + space.sm * 2)}
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.selectButton,
          (hovered || pressed || at) && { borderColor: color.textMuted },
          disabled && { opacity: 0.5 },
        ]}>
        {shownIcon ? <Icon name={shownIcon} size={20} color={color.primary} /> : null}
        <Text numberOfLines={1} style={styles.selectText}>
          {current?.label ?? label}
        </Text>
        {trailing}
        <Icon name="chevron-down" size={16} color={color.textMuted} />
      </Pressable>
      <Popover at={at} width={SELECT_WIDTH} label={label} onClose={close} role="menu">
        <Text style={styles.selectHeading}>{label}</Text>
        {options.map((o) => {
          const on = o.value === current?.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="menuitem"
              accessibilityLabel={o.detail ? `${o.label}, ${o.detail}` : o.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                close();
                if (!on) onChange(o.value);
              }}
              style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                styles.selectItem,
                on && { backgroundColor: color.primarySoft },
                (hovered || pressed) && !on && { backgroundColor: color.bg },
              ]}>
              {o.icon ? (
                <Icon name={o.icon} size={20} color={on ? color.primary : color.textMuted} />
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={[styles.menuText, on && styles.selectOn]}>
                  {o.label}
                </Text>
                {o.detail ? (
                  <Text numberOfLines={1} style={styles.selectDetail}>
                    {o.detail}
                  </Text>
                ) : null}
              </View>
              {on ? <Icon name="checkmark" size={20} color={color.primary} /> : null}
            </Pressable>
          );
        })}
      </Popover>
    </>
  );
}

export interface FilterOption {
  value: string;
  label: string;
}

/** One way to narrow a list, such as status. A null `value` means everything. */
export interface FilterGroup {
  id: string;
  label: string;
  options: FilterOption[];
  value: string | null;
  onChange: (value: string | null) => void;
}

const FILTER_WIDTH = 260;
const FILTER_ROW = 40;

/**
 * Every filter for a list behind one quiet "Filter" button at the right of the search
 * box. The button counts the filters in use; the dropdown lists each group with All
 * first and a tick on the current choice, and "Clear filters" when any are on.
 */
export function FilterMenu({ groups }: { groups: FilterGroup[] }) {
  const text = useUiText();
  const { ref, at, open, close } = useAnchor(FILTER_WIDTH);
  const active = groups.filter((g) => g.value != null).length;
  const rows = groups.reduce((n, g) => n + g.options.length + 2, 0) + (active ? 1 : 0);

  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={active ? text.filtersOn(active) : text.filter}
        accessibilityState={{ expanded: !!at }}
        onPress={() => open(rows * FILTER_ROW + space.sm * 2)}
        style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
          styles.filterButton,
          active > 0 && styles.filterButtonOn,
          (hovered || pressed || at) && !active && { backgroundColor: color.bg },
        ]}>
        <Icon name="options-outline" size={20} color={active ? color.primary : color.textMuted} />
        <Text style={[styles.filterButtonText, active > 0 && { color: color.primary }]}>
          {text.filter}
        </Text>
        {active ? (
          <View style={styles.filterCount}>
            <Text style={styles.filterCountText}>{active}</Text>
          </View>
        ) : null}
      </Pressable>
      <Popover at={at} width={FILTER_WIDTH} label={text.close} onClose={close}>
        {groups.map((g, i) => (
          <View
            key={g.id}
            accessibilityRole="radiogroup"
            accessibilityLabel={g.label}
            style={i > 0 ? styles.groupGap : undefined}>
            <Text style={styles.groupLabel}>{g.label}</Text>
            {[{ value: '', label: text.all }, ...g.options].map((o) => {
              const on = (g.value ?? '') === o.value;
              return (
                <Pressable
                  key={o.value || 'all'}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => g.onChange(o.value || null)}
                  style={({ hovered, pressed }: { hovered?: boolean; pressed: boolean }) => [
                    styles.option,
                    (hovered || pressed) && { backgroundColor: color.bg },
                  ]}>
                  <Text style={[styles.menuText, styles.optionText, on && styles.optionOn]}>
                    {o.label}
                  </Text>
                  {on ? <Icon name="checkmark" size={18} color={color.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        {active ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              groups.forEach((g) => g.value != null && g.onChange(null));
              close();
            }}
            style={({ hovered }: { hovered?: boolean }) => [
              styles.option,
              styles.clear,
              hovered && { backgroundColor: color.bg },
            ]}>
            <Text style={[styles.menuText, styles.clearText]}>{text.clearFilters}</Text>
          </Pressable>
        ) : null}
      </Popover>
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
  dialogTitle: {
    flex: 1,
    fontSize: font.large,
    fontWeight: '700',
    color: color.text,
  },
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
  selectButton: {
    minHeight: 48,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  selectText: { flexShrink: 1, fontSize: font.body, fontWeight: '600', color: color.text },
  selectHeading: {
    fontSize: font.small,
    fontWeight: '700',
    color: color.textMuted,
    paddingHorizontal: space.lg,
    paddingTop: space.xs,
    paddingBottom: space.sm,
  },
  selectItem: {
    minHeight: SELECT_ROW - 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginHorizontal: space.sm,
    borderRadius: radius.sm,
  },
  selectOn: { fontWeight: '700', color: color.primary },
  selectDetail: { fontSize: font.small, color: color.textMuted, marginTop: 2 },
  filterButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  filterButtonOn: {
    borderColor: color.primary,
    backgroundColor: color.primarySoft,
  },
  filterButtonText: {
    fontSize: font.small,
    fontWeight: '600',
    color: color.text,
  },
  filterCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primary,
  },
  filterCountText: { fontSize: 12, fontWeight: '700', color: color.surface },
  groupGap: {
    marginTop: space.xs,
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  groupLabel: {
    height: FILTER_ROW,
    lineHeight: FILTER_ROW,
    paddingHorizontal: space.lg,
    fontSize: font.small,
    fontWeight: '600',
    color: color.textMuted,
  },
  option: {
    minHeight: FILTER_ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  optionText: { flex: 1 },
  optionOn: { color: color.primary, fontWeight: '600' },
  clear: {
    marginTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  clearText: { color: color.primary, fontWeight: '600' },
});
