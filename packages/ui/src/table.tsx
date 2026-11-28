import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Icon } from './icon';
import { useUiText } from './text';
import { color, font, radius, space, touch } from './tokens';

/**
 * Everything for lists that grow with the app: search, filters, sorting and pages.
 * The server does the work (search, filter, sort, page); these components only show
 * one page and say what to ask for next. TanStack Table keeps the table logic.
 */

// ---------- toolbar ----------

/** A search box with a clear button. Debounce the value before querying. */
export function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
}) {
  const text = useUiText();
  return (
    <View style={styles.search}>
      <Icon name="search" size={18} color={color.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? text.search}
        placeholderTextColor={color.textMuted}
        accessibilityLabel={placeholder ?? text.search}
        returnKeyType="search"
        autoCorrect={false}
        style={styles.searchInput}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.clearSearch}
          onPress={() => onChange('')}
          hitSlop={8}>
          <Icon name="close-circle" size={18} color={color.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * One filter: All, then each option, on one line (scrolls sideways when narrow).
 * `showLabel` prints the group's name first, for screens with more than one filter.
 */
export function FilterChips({
  label,
  options,
  value,
  onChange,
  showLabel,
}: {
  label: string;
  options: FilterOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  showLabel?: boolean;
}) {
  const text = useUiText();
  const all: FilterOption = { value: '', label: text.all };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      contentContainerStyle={styles.filters}>
      {showLabel ? <Text style={styles.filterLabel}>{label}</Text> : null}
      {[all, ...options].map((o) => {
        const selected = (value ?? '') === o.value;
        return (
          <Pressable
            key={o.value || 'all'}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value || null)}
            style={({ hovered }: { hovered?: boolean }) => [
              styles.filter,
              selected && styles.filterOn,
              hovered && !selected && { backgroundColor: color.bg },
            ]}>
            <Text style={[styles.filterText, selected && styles.filterTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Search and filters above a list. */
export function ListToolbar({ children }: { children: ReactNode }) {
  return <View style={styles.toolbar}>{children}</View>;
}

/** "11–20 of 34" with previous and next. Hidden when everything fits on one page. */
export function Pager({
  page,
  size,
  total,
  onPage,
  busy,
}: {
  page: number;
  size: number;
  total: number;
  onPage: (page: number) => void;
  busy?: boolean;
}) {
  const text = useUiText();
  const pages = Math.max(1, Math.ceil(total / size));
  if (total <= size && page === 1) return null;
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(page * size, total);
  return (
    <View style={styles.pager}>
      <Text style={styles.pagerText}>{text.range(from, to, total)}</Text>
      {busy ? <ActivityIndicator size="small" color={color.primary} /> : null}
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        <PageButton
          icon="chevron-back"
          label={text.previousPage}
          disabled={page <= 1}
          onPress={() => onPage(page - 1)}
        />
        <PageButton
          icon="chevron-forward"
          label={text.nextPage}
          disabled={page >= pages}
          onPress={() => onPage(page + 1)}
        />
      </View>
    </View>
  );
}

function PageButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        styles.pageButton,
        hovered && !disabled && { backgroundColor: color.bg },
        disabled && { opacity: 0.35 },
      ]}>
      <Icon name={icon} size={20} color={color.text} />
    </Pressable>
  );
}

// ---------- table ----------

export interface TableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** The server can sort by this column (its id is the sort key). */
  sortable?: boolean;
  /** Relative width (default 1). */
  flex?: number;
  align?: 'left' | 'right';
}

export interface TableSort {
  id: string;
  desc: boolean;
}

/**
 * One page of rows from the server. Wide: a real table with sortable headers.
 * Narrow (phones): the same rows as compact two-line items, same search and pages.
 */
export function DataTable<T>({
  rows,
  total,
  page,
  size,
  onPage,
  columns,
  rowId,
  onRowPress,
  sort,
  onSort,
  compact,
  busy,
  emptyText,
}: {
  rows: T[];
  total: number;
  page: number;
  size: number;
  onPage: (page: number) => void;
  columns: TableColumn<T>[];
  rowId: (row: T) => string;
  onRowPress?: (row: T) => void;
  sort?: TableSort | null;
  onSort?: (sort: TableSort | null) => void;
  /** How one row reads on a narrow screen. */
  compact: (row: T) => ReactNode;
  busy?: boolean;
  emptyText?: string;
}) {
  'use no memo'; // TanStack Table keeps its own state; opt out of the React Compiler here.
  const text = useUiText();
  const [width, setWidth] = useState(0);
  const narrow = width > 0 && width < 640;

  const defs: ColumnDef<T>[] = columns.map((c) => ({
    id: c.id,
    header: c.header,
    enableSorting: !!c.sortable,
    accessorFn: (row) => row,
    cell: (info) => c.cell(info.row.original),
  }));
  const sorting: SortingState = sort ? [sort] : [];
  const pagination: PaginationState = { pageIndex: page - 1, pageSize: size };
  // TanStack Table is not React Compiler safe; this component opts out ("use no memo").
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: rows,
    columns: defs,
    getRowId: (row) => rowId(row),
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount: Math.max(1, Math.ceil(total / size)),
    state: { sorting, pagination },
    onSortingChange: (u: Updater<SortingState>) => {
      const next = typeof u === 'function' ? u(sorting) : u;
      onSort?.(next[0] ?? null);
    },
    onPaginationChange: (u: Updater<PaginationState>) => {
      const next = typeof u === 'function' ? u(pagination) : u;
      onPage(next.pageIndex + 1);
    },
  });
  const byId = new Map(columns.map((c) => [c.id, c]));

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.table}>
      {!narrow
        ? table.getHeaderGroups().map((group) => (
            <View key={group.id} style={[styles.headRow, onRowPress && styles.headRowWithChevron]}>
              {group.headers.map((h) => {
                const col = byId.get(h.column.id)!;
                const dir = h.column.getIsSorted();
                const label = String(h.column.columnDef.header);
                const head = (
                  <View style={[styles.headCell, col.align === 'right' && styles.right]}>
                    <Text style={[styles.headText, dir && { color: color.text }]}>{label}</Text>
                    {dir ? (
                      <Icon
                        name={dir === 'desc' ? 'arrow-down' : 'arrow-up'}
                        size={14}
                        color={color.text}
                      />
                    ) : null}
                  </View>
                );
                return (
                  <View key={h.id} style={{ flex: col.flex ?? 1, minWidth: 0 }}>
                    {h.column.getCanSort() ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={text.sortBy(label)}
                        onPress={h.column.getToggleSortingHandler()}>
                        {head}
                      </Pressable>
                    ) : (
                      head
                    )}
                  </View>
                );
              })}
            </View>
          ))
        : null}

      {table.getRowModel().rows.map((r, i) => (
        <Pressable
          key={r.id}
          disabled={!onRowPress}
          accessibilityRole={onRowPress ? 'button' : undefined}
          onPress={() => onRowPress?.(r.original)}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
            narrow ? styles.compactRow : styles.row,
            i === 0 && narrow && { borderTopWidth: 0 },
            (pressed || hovered) && onRowPress ? { backgroundColor: color.bg } : null,
          ]}>
          {narrow ? (
            <View style={styles.compactInner}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>{compact(r.original)}</View>
              {onRowPress ? <Icon name="chevron-forward" size={18} color={color.textMuted} /> : null}
            </View>
          ) : (
            <>
              {r.getVisibleCells().map((cell) => {
                const col = byId.get(cell.column.id)!;
                return (
                  <View
                    key={cell.id}
                    style={[styles.cell, { flex: col.flex ?? 1 }, col.align === 'right' && styles.right]}>
                    {col.cell(r.original)}
                  </View>
                );
              })}
              {onRowPress ? (
                <View style={styles.chevronCell}>
                  <Icon name="chevron-forward" size={18} color={color.textMuted} />
                </View>
              ) : null}
            </>
          )}
        </Pressable>
      ))}

      {!rows.length ? (
        <View style={styles.empty}>
          {busy ? (
            <ActivityIndicator color={color.primary} />
          ) : (
            <Text style={styles.emptyText}>{emptyText ?? text.noResults}</Text>
          )}
        </View>
      ) : null}

      <View style={styles.tableFoot}>
        <Pager page={page} size={size} total={total} onPage={onPage} busy={busy && !!rows.length} />
      </View>
    </View>
  );
}

/** Text in a table cell: one line, cut with an ellipsis. */
export function CellText({ children, muted, strong }: { children: ReactNode; muted?: boolean; strong?: boolean }) {
  return (
    <Text
      numberOfLines={1}
      style={[styles.cellText, muted && { color: color.textMuted }, strong && { fontWeight: '700' }]}>
      {children}
    </Text>
  );
}

// ---------- list and detail ----------

/**
 * A list beside the open item, like a mail inbox: wide screens show both, side by side;
 * narrow screens show the list, or the open item on its own (pass `open`).
 */
export function SplitView({
  list,
  detail,
  open,
}: {
  list: ReactNode;
  detail: ReactNode;
  /** Something is open (narrow screens then show only the detail). */
  open: boolean;
}) {
  const [width, setWidth] = useState(0);
  const wide = width >= 820;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.split}>
      {width === 0 ? null : wide ? (
        <>
          <View style={styles.splitList}>{list}</View>
          <View style={styles.splitDetail}>{detail}</View>
        </>
      ) : open ? (
        <View style={{ flex: 1 }}>{detail}</View>
      ) : (
        <View style={{ flex: 1 }}>{list}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: { gap: space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.md,
    backgroundColor: color.surface,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: font.body,
    color: color.text,
    paddingVertical: space.sm,
    // @ts-expect-error web only: no browser focus ring inside our own border
    outlineStyle: 'none',
  },
  filters: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  filterLabel: { fontSize: font.small, color: color.textMuted, marginRight: space.xs },
  filter: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  filterOn: { backgroundColor: color.primarySoft, borderColor: color.primary },
  filterText: { fontSize: font.small, color: color.text, fontWeight: '600' },
  filterTextOn: { color: color.primary, fontWeight: '700' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.md },
  pagerText: { fontSize: font.small, color: color.textMuted },
  pageButton: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  table: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: color.border,
    overflow: 'hidden',
  },
  headRow: {
    flexDirection: 'row',
    paddingHorizontal: space.md,
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  headCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.sm,
    paddingVertical: space.md,
  },
  headText: { fontSize: font.small, color: color.textMuted, fontWeight: '700' },
  right: { justifyContent: 'flex-end', alignItems: 'flex-end' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: touch,
    paddingHorizontal: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
  compactRow: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border,
    gap: 2,
  },
  compactInner: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  chevronCell: { width: 26, alignItems: 'flex-end' },
  headRowWithChevron: { paddingRight: space.md + 26 },
  cell: { minWidth: 0, paddingHorizontal: space.sm, paddingVertical: space.sm, justifyContent: 'center' },
  cellText: { fontSize: font.small + 1, color: color.text },
  empty: { padding: space.xl, alignItems: 'center' },
  emptyText: { fontSize: font.body, color: color.textMuted },
  tableFoot: { paddingHorizontal: space.md, paddingVertical: space.xs },
  split: { flex: 1, flexDirection: 'row', gap: space.lg, minHeight: 0 },
  splitList: { width: 360, minHeight: 0 },
  splitDetail: { flex: 1, minWidth: 0, minHeight: 0 },
});
