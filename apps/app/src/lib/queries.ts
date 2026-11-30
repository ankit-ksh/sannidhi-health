import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  api,
  API_URL,
  type AiKeyName,
  type AiSetup,
  type AiSetupIn,
  type AiTest,
  type AlertItem,
  type CallItem,
  type CallLogItem,
  type ChatItem,
  type ChatMessage,
  type ChatPerson,
  type ChatThread,
  type Contact,
  type DueRing,
  type AccessLevel,
  type CirclePerson,
  type MemberDetail,
  type MemberSummary,
  type Observation,
  type Page,
  type ParsedPlan,
  type Plan,
  type RangeSummary,
  type Reach,
  type TalkCall,
  type User,
  type VoicePreviewIn,
} from './api';
import { useSession } from './session';
import { playAudio } from './voice/speech';

/**
 * Every server read and write the app makes, in one place: query keys, fetchers and what
 * to refresh after a change. Screens call these hooks and never build URLs or keys.
 */
export const keys = {
  adminAi: ['admin-ai'] as const,
  demoUsers: ['demo-users'] as const,
  me: (id: string) => ['me', id] as const,
  members: ['members'] as const,
  memberPage: (p: ListParams) => ['members', 'page', p] as const,
  overview: ['members', 'overview'] as const,
  member: (id: string) => ['member', id] as const,
  calls: (id: string, p: ListParams) => ['member', id, 'calls', p] as const,
  callLog: (p: ListParams) => ['call-log', p] as const,
  contacts: ['contacts'] as const,
  reach: ['reach'] as const,
  rangeSummary: (id: string, range: object) => ['member', id, 'summary', range] as const,
  alerts: ['alerts'] as const,
  alertPage: (p: ListParams) => ['alerts', 'page', p] as const,
  alertCount: ['alerts', 'count'] as const,
  observations: (id: string) => ['observations', id] as const,
  observationPage: (id: string, p: ListParams) => ['observations', id, p] as const,
};

/** Search, filters, sort and page for a list. Empty values are left out of the URL. */
export type ListParams = Record<string, string | number | boolean | null | undefined>;

function query(params: ListParams): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

/** Reads only run once someone is signed in (the API needs the demo user header). */
function useSignedIn() {
  return !!useSession().user;
}

/**
 * The signed-in person as the server sees them now, so their name follows the chosen
 * language. Takes the id because SessionProvider (which calls it) sits above useSession.
 */
export function useMe(id: string | undefined) {
  return useQuery({
    queryKey: keys.me(id ?? ''),
    queryFn: () => api<User>('/api/me'),
    enabled: !!id,
  });
}

export function useDemoUsers() {
  return useQuery({ queryKey: keys.demoUsers, queryFn: () => api<User[]>('/api/demo/users') });
}

/** One page of the people this person can see. Keeps the last page while the next loads. */
export function useMembers(params: ListParams = {}) {
  return useQuery({
    queryKey: keys.memberPage(params),
    queryFn: () => api<Page<MemberSummary>>(`/api/members${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

/** How many are urgent, need attention, are okay. */
export function useOverview() {
  return useQuery({
    queryKey: keys.overview,
    queryFn: () =>
      api<{ total: number; red: number; amber: number; green: number }>('/api/members/overview'),
    enabled: useSignedIn(),
  });
}

export function useMember(id: string | undefined) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: keys.member(id ?? ''),
    queryFn: () => api<MemberDetail>(`/api/members/${id}`),
    enabled: signedIn && !!id,
  });
}

/** A member's own record (the Member role sees exactly one). */
export function useMyRecord() {
  const members = useMembers({ size: 1 });
  const detail = useMember(members.data?.items[0]?.id);
  return { members, detail };
}

// ---------- calls between people ----------

/** The Calls tab: only the calls you were on, newest first. */
export function useCallLog(params: ListParams = {}) {
  return useQuery({
    queryKey: keys.callLog(params),
    queryFn: () => api<Page<CallLogItem>>(`/api/talk/log${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
}

/** People you can call: those around the same member. */
export function useContacts() {
  return useQuery({
    queryKey: keys.contacts,
    queryFn: () => api<Contact[]>('/api/talk/contacts'),
    enabled: useSignedIn(),
  });
}

/**
 * Anyone ringing you right now. Checked every few seconds while `on`, also while the app
 * is in a background tab: a call must reach you wherever you are in the browser.
 */
export function useIncomingCalls(on: boolean) {
  return useQuery({
    queryKey: ['incoming-calls'],
    queryFn: () => api<TalkCall[]>('/api/talk/incoming'),
    enabled: useSignedIn() && on,
    refetchInterval: 2500,
    refetchIntervalInBackground: true,
  });
}

/**
 * For a member: the scheduled check-in ringing now (null most of the time). Checked every
 * few seconds, in background tabs too, so it rings wherever they are in the app.
 */
export function useDueRing(on: boolean) {
  return useQuery({
    queryKey: ['due-ring'],
    queryFn: () => api<DueRing | null>('/api/schedule/due'),
    enabled: useSignedIn() && on,
    refetchInterval: 5000,
    refetchIntervalInBackground: true,
  });
}

/** Answer or decline the scheduled check-in that is ringing. */
export function useRingReply() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reply }: { id: number; reply: 'answer' | 'decline' }) =>
      api<void>(`/api/schedule/${id}/${reply}`, { method: 'POST' }),
    onSuccess: () => {
      qc.setQueryData(['due-ring'], null);
      void qc.invalidateQueries({ queryKey: ['call-log'] });
    },
  });
}

export function useDeclineCall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<TalkCall>(`/api/talk/calls/${id}/decline`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['incoming-calls'] }),
  });
}

/** Call someone on their phone: logs it, then the app opens the dialer with `tel`. */
export function usePhoneCall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (to: string) =>
      api<TalkCall>('/api/talk/calls', { method: 'POST', body: JSON.stringify({ to }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['call-log'] }),
  });
}

/** How you are reached: in the app, or on your phone. */
export function useReach() {
  const qc = useQueryClient();
  const reach = useQuery({
    queryKey: keys.reach,
    queryFn: () => api<Reach>('/api/talk/me'),
    enabled: useSignedIn(),
  });
  const save = useMutation({
    mutationFn: (body: Reach) =>
      api<Reach>('/api/talk/me', { method: 'PUT', body: JSON.stringify(body) }),
    onSuccess: (data) => {
      qc.setQueryData(keys.reach, data);
      void qc.invalidateQueries({ queryKey: keys.contacts });
    },
  });
  return { reach, save };
}

/** A member's calls with Sannidhi, newest first: search, filter and page. */
export function useMemberCalls(memberId: string, params: ListParams = {}) {
  return useQuery({
    queryKey: keys.calls(memberId, params),
    queryFn: () => api<Page<CallItem>>(`/api/members/${memberId}/calls${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

// ---------- chat ----------
// No live connection: open chats refresh every few seconds, the list and badge a bit slower.

export function useChats(params: ListParams = {}) {
  return useQuery({
    queryKey: ['chats', params] as const,
    queryFn: () => api<Page<ChatItem>>(`/api/chats${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
    refetchInterval: 10_000,
  });
}

export function useChatUnread() {
  return useQuery({
    queryKey: ['chats', 'unread'] as const,
    queryFn: () => api<{ total: number }>('/api/chats/unread'),
    enabled: useSignedIn(),
    refetchInterval: 15_000,
  });
}

/** One chat's newest `size` messages (grow `size` to load earlier ones). */
export function useChatThread(id: number | null, size = 30) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['chat', id, size] as const,
    queryFn: async () => {
      const thread = await api<ChatThread>(`/api/chats/${id}?size=${size}`);
      void qc.invalidateQueries({ queryKey: ['chats'] }); // opening marks it read
      return thread;
    },
    enabled: useSignedIn() && id != null,
    placeholderData: keepPreviousData,
    refetchInterval: 5_000,
  });
}

export function useSendMessage(chatId: number | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { text?: string; call_id?: number }) =>
      api<ChatMessage[]>(`/api/chats/${chatId}/messages`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ['chat', chatId] }),
        qc.invalidateQueries({ queryKey: ['chats'] }),
        qc.invalidateQueries({ queryKey: keys.alerts }),
      ]),
  });
}

export function useChatPeople(memberId: string | null) {
  return useQuery({
    queryKey: ['chats', 'people', memberId] as const,
    queryFn: () => api<ChatPerson[]>(`/api/chats/people?member_id=${memberId}`),
    enabled: useSignedIn() && !!memberId,
  });
}

export function useOpenDirect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { member_id: string; user_id: string }) =>
      api<ChatItem>('/api/chats/direct', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chats'] }),
  });
}

/** Who is in a member's Care Circle: lead caretakers first, searchable, paged. */
export function useCirclePeople(id: string, params: ListParams = {}) {
  return useQuery({
    queryKey: [...keys.member(id), 'circle', params] as const,
    queryFn: () => api<Page<CirclePerson>>(`/api/members/${id}/circle${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

/** A member's calls between two days (no start = since the first call), summarised. */
export function useRangeSummary(id: string, range: { start?: string; end?: string }) {
  return useQuery({
    queryKey: keys.rangeSummary(id, range),
    queryFn: () => api<RangeSummary>(`/api/members/${id}/summary${query(range)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

/** Write a period's summary again (replacing the saved one) and show the new one. */
export function useRedoSummary(id: string, range: { start?: string; end?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<RangeSummary>(`/api/members/${id}/summary/redo${query(range)}`, { method: 'POST' }),
    onSuccess: (data) => qc.setQueryData(keys.rangeSummary(id, range), data),
  });
}

export function useAlerts(params: ListParams = {}) {
  return useQuery({
    queryKey: keys.alertPage(params),
    queryFn: () => api<Page<AlertItem>>(`/api/alerts${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

/** Unseen alerts, for the navigation badge. */
export function useAlertCount() {
  return useQuery({
    queryKey: keys.alertCount,
    queryFn: () => api<{ new: number }>('/api/alerts/count'),
    enabled: useSignedIn(),
    refetchInterval: 30_000, // keeps the badge (and the alert sound) current
  });
}

export function useObservations(memberId: string, params: ListParams = {}) {
  return useQuery({
    queryKey: keys.observationPage(memberId, params),
    queryFn: () => api<Page<Observation>>(`/api/members/${memberId}/observations${query(params)}`),
    enabled: useSignedIn(),
    placeholderData: keepPreviousData,
  });
}

// ---------- writes ----------

export function useAcknowledgeAlert() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api(`/api/alerts/${id}/ack`, { method: 'POST' }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.alerts }),
        qc.invalidateQueries({ queryKey: keys.members }),
        qc.invalidateQueries({ queryKey: ['member'] }),
      ]),
  });
}

export function useAddObservation(memberId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) =>
      api<Observation>(`/api/members/${memberId}/observations`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.observations(memberId) }),
  });
}

/** The Care Circle: add, change (incl. making someone lead caretaker) and remove people. */
export function useCircle(memberId: string) {
  const qc = useQueryClient();
  const base = `/api/members/${memberId}/circle`;
  const done = () => qc.invalidateQueries({ queryKey: keys.member(memberId) });
  return {
    add: useMutation({
      mutationFn: (p: { name: string; relation: string; access_level: AccessLevel }) =>
        api<CirclePerson[]>(base, { method: 'POST', body: JSON.stringify(p) }),
      onSuccess: done,
    }),
    change: useMutation({
      mutationFn: ({
        userId,
        ...p
      }: {
        userId: string;
        access_level?: AccessLevel;
        relation?: string;
      }) => api<CirclePerson[]>(`${base}/${userId}`, { method: 'PATCH', body: JSON.stringify(p) }),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (userId: string) =>
        api<CirclePerson[]>(`${base}/${userId}`, { method: 'DELETE' }),
      onSuccess: done,
    }),
  };
}

export function useParsePlan() {
  return useMutation({
    mutationFn: (dictation: string) =>
      api<ParsedPlan>('/api/plan/parse', { method: 'POST', body: JSON.stringify({ dictation }) }),
  });
}

export function useSavePlan(memberId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (plan: Plan) =>
      api<Plan>(`/api/members/${memberId}/plan`, { method: 'PUT', body: JSON.stringify(plan) }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: keys.member(memberId) }),
        qc.invalidateQueries({ queryKey: keys.members }),
      ]),
  });
}

// ---------- admin: the AI setup ----------
// Open for now (no admin token); a token check comes back in a later version.

export function useAdminAi() {
  return useQuery({
    queryKey: keys.adminAi,
    queryFn: () => api<AiSetup>('/api/admin/ai'),
    retry: false,
    staleTime: 0,
  });
}

export function useSaveAdminAi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AiSetupIn) =>
      api<AiSetup>('/api/admin/ai', {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    onSuccess: (data) => {
      qc.setQueryData(keys.adminAi, data);
    },
  });
}

/** Test one API key: the one typed (`value`, not saved) or else the one in use. */
export function useTestAdminAi() {
  return useMutation({
    mutationFn: (body: { key: AiKeyName; value: string }) =>
      api<AiTest>('/api/admin/ai/test', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  });
}

/** Hear a voice character say a sample line, before saving the choice. */
export function useVoicePreview() {
  return useMutation({
    mutationFn: (body: VoicePreviewIn) =>
      playAudio({
        url: `${API_URL}/api/admin/ai/voice/preview`,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
  });
}
