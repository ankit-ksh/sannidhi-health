/**
 * Every word the app shows, in English. `hi.ts` has the same shape (TypeScript checks it),
 * so a screen can never mix languages or miss a translation.
 */
export const en = {
  appName: 'Sannidhi',
  tagline: 'AI voice check-ins that notice when someone is slipping, before it becomes a crisis.',

  landing: {
    openApp: 'Open app',
    continueApp: 'Continue to the app',
    login: 'Log in',
    eyebrow: 'Voice check-ins for elders and mental health',
    title: 'A familiar voice that checks in, and notices when something changes.',
    lead: 'Sannidhi calls on a schedule, speaks in the person’s own language, and tells the right people when they need support.',
    howTitle: 'How it works',
    how: [
      { title: 'The Care Lead sets a plan', body: 'Speak the plan once: which days, what to ask, who to alert.' },
      { title: 'Sannidhi calls and listens', body: 'A two-minute call about sleep, medicines and mood. Any phone, no app needed.' },
      { title: 'Changes reach the right people', body: 'Clinicians see the detail. Family gets a simple, kind message.' },
    ],
    rolesTitle: 'Made for everyone around the person',
    roles: {
      member: 'One big button. Large text. Nothing to read or type.',
      care_lead: 'Who needs attention today, with the reason and the call history.',
      care_circle: 'How your people are doing, and what you can do to help.',
    },
    trustTitle: 'Built to be trusted',
    trust: [
      'Never asks for money, OTPs or bank details.',
      'Notices slower speech from the voice itself, not just the words.',
      'Family sees only what the person agreed to share.',
    ],
    mockCaptionSannidhi: 'Last night, how did you sleep?',
    mockCaptionMember: 'Only about four hours.',
    mockAlertMember: 'Ravi',
    mockAlert: 'Ravi has had a harder few days. A call from you would help.',
    footer: 'Sannidhi by team Dhwani. Demo build: no real data.',
  },

  language: {
    chooseTitle: 'Choose your language',
    menu: 'Language',
    chooseHint: 'You can change it any time in Settings.',
  },

  common: {
    loading: 'Loading…',
    error: 'Something went wrong.',
    tryAgain: 'Try again',
    cancel: 'Cancel',
    home: 'Home',
    verified: 'Verified',
    newCount: (label: string, n: number) => `${label}, ${n} new`,
  },

  status: { green: 'Doing okay', amber: 'Needs attention', red: 'Urgent' },
  statusA11y: (label: string) => `Status: ${label}`,

  role: { care_lead: 'Care Lead', care_circle: 'Care Circle', member: 'Member' },

  welcome: {
    demoTitle: 'Demo sign-in',
    demoHint: 'Pick a person to see Sannidhi from their side. Real login comes later.',
    loadingPeople: 'Loading demo people…',
    apiDown: 'Could not reach the Sannidhi server. Is the API running?',
    groups: {
      care_lead: { title: 'Care Lead', hint: 'Doctor or counsellor who sets the care plan' },
      care_circle: { title: 'Care Circle', hint: 'Family and friends who get alerts' },
      member: { title: 'Member', hint: 'The person Sannidhi calls' },
    },
    continueAs: (name: string, title: string) => `Continue as ${name}, ${title}`,
    changeLanguage: 'Language',
  },

  nav: {
    members: 'Members',
    alerts: 'Alerts',
    people: 'Your people',
    home: 'Home',
    profile: 'Profile',
    settings: 'Settings',
    expand: 'Expand sidebar',
    collapse: 'Collapse sidebar',
  },

  account: { openProfile: (name: string) => `${name}. Open profile` },

  profile: {
    title: 'Profile',
    subtitle: 'Who you are signed in as.',
    name: 'Name',
    role: 'Role',
    about: 'About',
    switchPerson: 'Switch person',
    switchHint: 'Demo sign-in: go back and pick someone else.',
  },

  list: {
    search: 'Search',
    clearSearch: 'Clear search',
    all: 'All',
    range: (from: number, to: number, total: number) => `${from}–${to} of ${total}`,
    previousPage: 'Previous page',
    nextPage: 'Next page',
    noResults: 'Nothing matches.',
    sortBy: (column: string) => `Sort by ${column}`,
  },

  tables: {
    membersSubtitle: (n: number) => `${n} people in your care.`,
    searchMembers: 'Search by name, city or condition',
    searchAlerts: 'Search by member',
    searchCalls: 'Search what was said',
    searchNotes: 'Search notes',
    statusFilter: 'Status',
    stateFilter: 'Shown',
    channelFilter: 'Call type',
    name: 'Name',
    status: 'Status',
    lastCall: 'Last call',
    nextCall: 'Next call',
    openAlerts: 'Open alerts',
    member: 'Member',
    reason: 'What changed',
    when: 'When',
    seenOrNew: 'Seen',
    pickCall: 'Pick a call to see it here.',
    summary: 'Summary',
    heard: 'What we heard',
    transcript: 'Transcript',
    quote: 'In their words',
    speech: (pct: number) => `Speaking pace ${pct > 0 ? '+' : ''}${pct}% vs their usual`,
    backToCalls: 'Calls',
  },

  settings: {
    title: 'Settings',
    subtitle: 'How Sannidhi looks and sounds for you.',
    language: 'Language',
    languageHint: 'The whole app uses one language at a time.',
    account: 'Account',
    profileHint: 'Your name, role and switching person',
  },

  home: {
    greeting: (name: string) => `Hello, ${name}`,
    today: 'Here is how your members are doing today.',
    attention: 'Needs attention today',
    allGood: 'Everyone is doing okay today.',
    seeAllMembers: (n: number) => `See all (${n})`,
    latestAlerts: 'Latest alerts',
    seeAllAlerts: 'See all',
  },

  lead: {
    title: 'Members',
    someNeedAttention: (n: number, total: number) => `${n} of ${total} need attention today.`,
    allOkay: (total: number) => `All ${total} members are doing okay.`,
    needsAttention: 'Needs attention',
    everyoneElse: 'Everyone else',
    everyone: 'Everyone',
    noOthers: 'No other members yet.',
  },

  circle: {
    greeting: (name: string) => `Hi, ${name}`,
    subtitle: 'How your people are doing.',
    people: 'Your people',
    nobody: 'No one has added you to their Care Circle yet.',
    latestAlerts: 'Latest alerts',
    latestHint: 'When something changes, you’ll hear it here first.',
    nothing: 'Nothing to worry about right now.',
  },

  alerts: {
    title: 'Alerts',
    subtitle: 'Changes Sannidhi noticed. Open one to see the member; it is marked as seen.',
    none: 'No alerts right now.',
    noneForMember: 'No alerts for this member.',
    loading: 'Loading alerts…',
    seen: 'Seen',
    isNew: 'New',
    openA11y: (name: string) => `Alert for ${name}. Open member`,
  },

  member: {
    startCall: 'Start a call',
    startCallHint: 'Runs a check-in call now, for a demo',
    nextCall: (when: string) => `Next call: ${when}`,
    lastCall: (when: string) => `Last call: ${when}`,
    openAlerts: (n: number) => (n === 1 ? '1 open alert' : `${n} open alerts`),
    openDetails: (name: string, status: string) => `${name}${status ? `, ${status}` : ''}. Open details`,
    last30: 'Last 30 days',
    recentCalls: 'Recent calls',
    loadingCalls: 'Loading calls…',
    carePlan: 'Care plan',
    alerts: 'Alerts',
    notes: 'Notes',
    careCircle: 'Care Circle',
    careLead: (name: string) => `Care Lead: ${name}`,
    moreReasons: (n: number) => `+${n} more`,
    overview: 'Overview',
    sections: 'More about them',
    callsCount: (n: number) => (n === 1 ? '1 call' : `${n} calls`),
    alertsOpen: (n: number) => (n ? `${n} new` : 'None new'),
    planSummary: 'When Sannidhi calls and what it asks',
    notesHint: 'What family and the Care Lead noticed',
    circleHint: (n: number) => (n === 1 ? '1 person' : `${n} people`),
    level: { alerts: 'Alerts only', updates: 'Updates', primary: 'Primary caregiver' },
  },

  calls: {
    none: 'No calls yet.',
    mood: (n: number) => `Mood ${n}/10`,
    sleep: (h: number) => `Sleep ${h} h`,
    medsTaken: 'Medicines taken',
    medsMissed: 'Medicines missed',
    minutes: (n: number) => `${n} min`,
    app: 'App call',
    phone: 'Phone call',
    showTranscript: 'Show transcript',
    hideTranscript: 'Hide transcript',
    sannidhi: 'Sannidhi',
    memberSpeaker: 'Member',
    showAll: (n: number) => `Show all ${n} calls`,
    showFewer: 'Show fewer calls',
  },

  timeline: {
    noMood: 'No mood scores yet.',
    a11y: (summary: string) => `Mood over the last 30 days. ${summary}`,
    point: (date: string, mood: number) => `${date}: mood ${mood}`,
    legend: 'Mood (1–10) after each call. The alert icon marks a call that needs attention.',
    pace: (slower: boolean) =>
      `Speaking pace in the last 2 calls vs their usual${slower ? ' (noticeably slower)' : ''}. Measured from the voice, not the words.`,
  },

  notes: {
    a11y: 'Add a note',
    placeholder: 'Anything you noticed? Speak it with Wispr Flow or type it.',
    add: 'Add note',
    empty: 'Write or speak a note first.',
    none: 'No notes yet.',
  },

  plan: {
    none: 'No care plan yet.',
    change: 'Change care plan',
    create: 'Create care plan',
    when: (days: string, time: string, language: string) => `${days} at ${time} in ${language}`,
    asks: (topics: string) => `Asks about: ${topics}`,
    rule: (rule: string) => `Alert rule: ${rule}`,
    dictate: 'Say the plan (dictate with Wispr Flow)',
    dictateA11y: 'Care plan dictation',
    dictatePlaceholder:
      'e.g. "Call Monday and Thursday 8 pm in Hindi, ask sleep, medicines, mood; alert his mother if mood stays low across two calls."',
    toSettings: 'Turn into settings',
    days: 'Days',
    time: 'Time (24-hour)',
    timeA11y: 'Call time, 24-hour',
    language: 'Call language',
    topics: 'Ask about',
    alertRule: 'Alert rule',
    save: 'Save plan',
    needDay: 'Pick at least one day.',
    badTime: 'Time must look like 20:00.',
    needTopic: 'Pick at least one thing to ask about.',
    listJoin: ', ',
    dictateTitle: 'Or say the changes',
    dictateHint: 'Speak with Wispr Flow; Sannidhi fills in the fields for you to check.',
    reset: 'Undo changes',
    saved: 'Saved.',
    unsaved: 'Unsaved changes',
  },

  day: { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
  topic: {
    sleep: 'Sleep',
    medicines: 'Medicines',
    mood: 'Mood',
    anxiety: 'Anxiety',
    memory: 'Memory',
    appetite: 'Appetite',
    loneliness: 'Loneliness',
  },
  callLanguage: {
    'hi-IN': 'Hindi',
    'en-IN': 'English',
    'mr-IN': 'Marathi',
    'ta-IN': 'Tamil',
    'bn-IN': 'Bengali',
  } as Record<string, string>,

  time: {
    today: (t: string) => `Today, ${t}`,
    tomorrow: (t: string) => `Tomorrow, ${t}`,
    yesterday: (t: string) => `Yesterday, ${t}`,
    other: (day: string, t: string) => `${day}, ${t}`,
  },

  me: {
    greeting: (name: string) => `Namaste, ${name}`,
    talk: 'Talk to Sannidhi',
    talkA11y: 'Talk to Sannidhi now',
    nextCall: (when: string) => `Next call: ${when}`,
    onBehalf: (name: string) => `Sannidhi will call on behalf of ${name}.`,
    safety: 'Sannidhi never asks for money, OTPs or bank details.',
    stop: 'To stop calls, say “stop calling” on any call.',
  },

  call: {
    title: 'Check-in call',
    phase: {
      idle: 'Ready',
      connecting: 'Connecting…',
      speaking: 'Sannidhi is speaking',
      listening: 'Your turn, I am listening',
      thinking: 'One moment…',
      finishing: 'Saving the call…',
      ended: 'Call finished',
      error: 'Something went wrong',
    },
    intro: 'A two-minute check-in about sleep, medicines and mood. Sannidhi speaks in the care plan’s language.',
    micHint: 'Allow the microphone when asked.',
    typeHint: 'This device cannot listen, so you can type your answers.',
    start: 'Start',
    end: 'End call',
    back: 'Go back',
    thanks: 'Thank you. Your Care Lead has this update.',
    answerPlaceholder: 'Type your answer',
    answerA11y: 'Your answer',
    send: 'Send',
    focus: 'Full screen',
    exitFocus: 'Exit full screen',
  },
};

/** The shape every language must fill (functions keep their parameters). */
type Widen<T> = T extends (...args: infer A) => string
  ? (...args: A) => string
  : T extends string
    ? string
    : { [K in keyof T]: Widen<T[K]> };

export type Dict = Widen<typeof en>;
