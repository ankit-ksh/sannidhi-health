import Constants from "expo-constants";
import { Platform } from "react-native";

/**
 * Where the API lives, with zero configuration:
 * - EXPO_PUBLIC_API_URL wins if set.
 * - Web served by Docker (Caddy/nginx): same origin, /api is proxied.
 * - Web dev server (port 8081): same host, port 8000. Works over Tailscale too.
 * - Native (Expo Go): the dev machine's host from Metro, port 8000.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    return port === "8081" ? `${protocol}//${hostname}:8000` : "";
  }
  const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
  return `http://${host}:8000`;
}

export const API_URL = resolveBaseUrl();

let demoUser: string | null = null;
export function setDemoUser(id: string | null) {
  demoUser = id;
}

/** The viewer's language; the API answers reasons, alerts and summaries in it. */
let language = "en";
export function setApiLanguage(lang: string) {
  language = lang;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Who is asking and in which language: sent with every request. */
export function authHeaders(): Record<string, string> {
  return {
    "Accept-Language": language,
    ...(demoUser ? { "X-Demo-User": demoUser } : {}),
  };
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      // FormData sets its own multipart boundary.
      ...(init.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...authHeaders(),
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) throw await apiError(res);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** The API's own message ("detail") for a failed response. */
export async function apiError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  try {
    const body = await res.json();
    if (typeof body?.detail === "string") message = body.detail;
  } catch {
    /* keep default message */
  }
  return new ApiError(res.status, message);
}

// ---------- types (mirror services/api/app/schemas.py) ----------

export type Role = "care_lead" | "care_circle" | "member";
export type StatusValue = "green" | "amber" | "red";

export interface User {
  id: string;
  name: string;
  role: Role;
  title: string;
  verified: boolean;
}

export interface MemberSummary {
  id: string;
  name: string;
  preferred_name: string;
  age: number;
  city: string;
  condition: string | null;
  access_level: string;
  status: StatusValue | null;
  status_reasons: string[];
  last_call_at: string | null;
  next_call: string | null;
  open_alerts: number;
}

export interface Plan {
  dictation: string;
  days: string[];
  time: string;
  /** A code ("hi-IN", "gu-IN", ...) or any other language by name ("Bhojpuri"). */
  language: string;
  /** How Sannidhi should speak with them: dialect, words they use. */
  language_notes?: string;
  topics: string[];
  alert_rule: string;
  /** People the Care Lead does not take calls from (user ids). */
  no_calls_to_lead?: string[];
  updated_at?: string;
}

export interface MemberDetail extends MemberSummary {
  language: string;
  needs: string[];
  care_lead: User;
  circle: CirclePerson[];
  plan: Plan | null;
  permissions: Record<string, boolean>;
  /** Their own app account, so you can call them in the app. */
  user_id: string | null;
  /** Their phone (the Care Lead sees it), for members without the app. */
  phone: string | null;
}

/** One bar of the summary charts: a day, week or month. */
export interface SummaryPoint {
  start: string; // YYYY-MM-DD, first day of the bucket
  calls: number;
  mood: number | null;
  status: StatusValue | null;
  meds_missed: number;
  meds_known: number;
  sleep: number | null; // hours
  speech_rate: number | null; // syllables a second, from the voice
  pause_ratio: number | null; // 0..1
}

export interface RangeSummary {
  start: string | null;
  end: string;
  bucket: "day" | "week" | "month";
  points: SummaryPoint[];
  stats: {
    calls: number;
    mood: number | null;
    mood_change: number | null;
    sleep: number | null;
    sleep_change: number | null;
    meds_taken: number;
    meds_known: number;
    attention: number;
    watch: number;
  };
  text: string | null;
  source: "ai" | "template" | null;
  /** When the model wrote it; it is saved, so opening the period again reuses it. */
  made_at: string | null;
  /** A model is set up, so the summary can be written again. */
  can_redo: boolean;
  quotes: { day: string; text: string }[];
}

export interface ChatItem {
  id: number;
  member_id: string;
  member_name: string;
  kind: "group" | "direct";
  other_id: string | null;
  other_name: string | null;
  last: { text: string; author: string; at: string } | null;
  unread: number;
}

export interface ChatMessage {
  id: number;
  author_id: string | null; // null: Sannidhi
  author: string;
  mine: boolean;
  text: string;
  call: {
    id: number;
    at: string;
    status: StatusValue | null;
    summary: string | null;
  } | null;
  at: string;
}

export interface ChatThread {
  chat: ChatItem;
  people: string[];
  items: ChatMessage[];
  has_more: boolean;
}

export interface ChatPerson {
  id: string;
  name: string;
  role: Role;
}

export type AccessLevel = "alerts" | "updates" | "primary";

export interface CirclePerson {
  user_id: string;
  name: string;
  relation: string;
  access_level: AccessLevel;
}

export interface CallItem {
  id: number;
  member_id: string;
  member_name: string;
  started_at: string;
  duration_s: number;
  channel: string;
  /** outgoing: Sannidhi called the member · incoming: the member rang Sannidhi */
  direction: "outgoing" | "incoming";
  status: StatusValue | null;
  summary: string | null;
  key_quote: string | null;
  mood: number | null;
  sleep_hours: number | null;
  meds_taken: boolean | null;
  speech_rate: number | null;
  pause_ratio: number | null;
  transcript: { who: string; text: string }[] | null;
}

export interface AlertItem {
  id: number;
  member_id: string;
  member_name: string;
  level: StatusValue;
  message: string;
  created_at: string;
  acknowledged: boolean;
}

export interface Observation {
  id: number;
  author_name: string;
  text: string;
  created_at: string;
}

export interface ParsedPlan {
  days: string[];
  time: string | null;
  language: string | null;
  topics: string[];
  alert_rule: string;
}

export interface SpokenLine {
  text: string; // what Sannidhi says and shows (Devanagari)
  /** This line as audio at /api/calls/{call_id}/voice/{voice}; null = the device's voice. */
  voice?: number | null;
}

export interface CallTurn {
  reply: SpokenLine;
  done: boolean;
  step: string;
}

export interface CallStart extends CallTurn {
  call_id: string;
  member_name: string;
  slow_voice: boolean;
  /** The care plan's call language ("hi-IN", "en-IN", ...): the device's voice and ears. */
  language?: string;
  /** The server turns recorded answers into text (POST /api/calls/{id}/hear). */
  hears?: boolean;
}

/** One page of a list that can grow (members, alerts, calls, notes). */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
}

export interface CallResult {
  /** null when nothing was saved: the member never answered. */
  call_id: number | null;
  status: StatusValue | null;
  summary: string;
  reasons: string[];
}

// ---------- scheduled check-ins ----------

/** Sannidhi ringing the member at the care plan's time. */
export interface DueRing {
  id: number;
  member_id: string;
  slot: string;
}

// ---------- calls between people ----------

export interface TalkCall {
  id: number;
  channel: "app" | "phone";
  status: "ringing" | "accepted" | "declined" | "missed" | "ended" | "dialed";
  caller_id: string;
  caller_name: string;
  callee_id: string;
  callee_name: string;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  offer: string | null;
  answer: string | null;
  tel: string | null;
}

export interface Contact {
  user_id: string;
  name: string;
  role: Role;
  about: string;
  relation: string;
  reach_by: "app" | "phone";
  phone: string | null;
}

export interface CallLogItem {
  kind: "person" | "sannidhi";
  id: number;
  at: string;
  direction: "outgoing" | "incoming";
  other_id: string | null;
  other_name: string;
  other_relation: string;
  channel: "app" | "phone";
  outcome: "answered" | "missed" | "declined" | "dialed" | "ringing";
  duration_s: number | null;
  check_in_status: StatusValue | null;
  summary: string | null;
}

export interface Reach {
  reach_by: "app" | "phone";
  phone: string;
}

// ---------- admin: the AI setup (services/api/app/ai_setup.py) ----------

export type AiProvider = "anthropic" | "openai" | "gemini" | "openrouter";
/** Sannidhi's voice in calls (services/api/app/tts.py). */
export type VoiceProvider = "openai" | "gemini" | "sarvam";
export type AiKeyName = AiProvider | "sarvam" | "wispr";

export interface VoiceProviderInfo {
  name: VoiceProvider;
  key: AiKeyName;
  model: string;
  default_voice: string;
  voices: { id: string; label: string }[];
}

export interface AiKeyState {
  set: boolean;
  hint: string | null;
  source: "admin" | "env" | null;
}

export interface AiSetup {
  provider: AiProvider | "";
  model: string;
  summary_model: string;
  voice_provider: VoiceProvider | "";
  voice: string;
  voice_model: string;
  keys: Record<AiKeyName, AiKeyState>;
  live: boolean;
  active_provider: AiProvider | null;
  active_model: string | null;
  active_summary_model: string | null;
  /** null = the device's own voice */
  active_voice_provider: VoiceProvider | null;
  active_voice: string | null;
  /** Who writes call transcripts; null = the device's own recogniser. */
  active_hearing: AiKeyName | null;
  providers: { name: AiProvider; fast: string; smart: string }[];
  voice_providers: VoiceProviderInfo[];
  saved_at: string | null;
}

export interface AiSetupIn {
  provider?: AiProvider | "";
  model?: string;
  summary_model?: string;
  voice_provider?: VoiceProvider | "";
  voice?: string;
  voice_model?: string;
  /** A new key replaces the saved one; '' removes it; left out keeps it. */
  keys?: Partial<Record<AiKeyName, string>>;
}

export interface VoicePreviewIn {
  provider: VoiceProvider;
  voice: string;
  model: string;
  /** Keys typed but not saved yet. */
  keys: Partial<Record<AiKeyName, string>>;
}

export interface AiTest {
  ok: boolean;
  provider: AiKeyName | null;
  model: string | null;
  ms: number | null;
  error: string | null;
}
