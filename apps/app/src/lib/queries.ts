import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  api,
  type AlertItem,
  type CallItem,
  type MemberDetail,
  type MemberSummary,
  type Observation,
  type ParsedPlan,
  type Plan,
  type User,
} from './api';
import { useSession } from './session';

/**
 * Every server read and write the app makes, in one place: query keys, fetchers and what
 * to refresh after a change. Screens call these hooks and never build URLs or keys.
 */
export const keys = {
  demoUsers: ['demo-users'] as const,
  me: (id: string) => ['me', id] as const,
  members: ['members'] as const,
  member: (id: string) => ['member', id] as const,
  calls: (id: string) => ['member', id, 'calls'] as const,
  alerts: ['alerts'] as const,
  observations: (id: string) => ['observations', id] as const,
};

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

export function useMembers() {
  return useQuery({
    queryKey: keys.members,
    queryFn: () => api<MemberSummary[]>('/api/members'),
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
  const members = useMembers();
  const detail = useMember(members.data?.[0]?.id);
  return { members, detail };
}

export function useMemberCalls(id: string) {
  return useQuery({
    queryKey: keys.calls(id),
    queryFn: () => api<CallItem[]>(`/api/members/${id}/calls`),
    enabled: useSignedIn(),
  });
}

export function useAlerts() {
  return useQuery({
    queryKey: keys.alerts,
    queryFn: () => api<AlertItem[]>('/api/alerts'),
    enabled: useSignedIn(),
  });
}

export function useObservations(memberId: string) {
  return useQuery({
    queryKey: keys.observations(memberId),
    queryFn: () => api<Observation[]>(`/api/members/${memberId}/observations`),
    enabled: useSignedIn(),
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
