import type { Dict } from './en';

/** हिंदी, देवनागरी में। Never romanised Hindi; product names (Wispr Flow) stay as they are. */
export const hi: Dict = {
  appName: 'सन्निधि',
  tagline: 'AI आवाज़ से हालचाल, जो समय रहते पहचान ले कि किसी को सहारे की ज़रूरत है।',

  landing: {
    openApp: 'ऐप खोलें',
    continueApp: 'ऐप में आगे बढ़ें',
    login: 'लॉग इन',
    eyebrow: 'बुज़ुर्गों और मानसिक स्वास्थ्य के लिए आवाज़ से हालचाल',
    title: 'एक जानी-पहचानी आवाज़, जो हालचाल पूछे और बदलाव को समय रहते पहचाने।',
    lead: 'सन्निधि तय समय पर फ़ोन करती है, व्यक्ति की अपनी भाषा में बात करती है, और ज़रूरत पड़ने पर सही लोगों को बताती है।',
    howTitle: 'यह कैसे काम करता है',
    how: [
      { title: 'देखभाल प्रमुख योजना बनाते हैं', body: 'एक बार बोलकर योजना बताइए: कौन से दिन, क्या पूछना है, किसे बताना है।' },
      { title: 'सन्निधि फ़ोन करती है और सुनती है', body: 'नींद, दवाई और मन पर दो मिनट की बात। कोई भी फ़ोन, कोई ऐप ज़रूरी नहीं।' },
      { title: 'बदलाव सही लोगों तक पहुँचता है', body: 'डॉक्टर को पूरा ब्योरा, परिवार को एक सरल और नरम संदेश।' },
    ],
    rolesTitle: 'व्यक्ति के आसपास हर किसी के लिए',
    roles: {
      member: 'एक बड़ा बटन। बड़े अक्षर। कुछ पढ़ना या लिखना नहीं।',
      care_lead: 'आज किस पर ध्यान देना है, वजह और कॉल के इतिहास के साथ।',
      care_circle: 'आपके लोग कैसे हैं, और आप कैसे मदद कर सकते हैं।',
    },
    trustTitle: 'भरोसे के लायक',
    trust: [
      'कभी पैसे, OTP या बैंक की जानकारी नहीं माँगती।',
      'सिर्फ़ शब्दों से नहीं, आवाज़ से भी धीमापन पहचानती है।',
      'परिवार उतना ही देखता है जितना व्यक्ति ने बाँटने की अनुमति दी।',
    ],
    mockCaptionSannidhi: 'कल रात नींद कैसी आई?',
    mockCaptionMember: 'बस चार घंटे।',
    mockAlertMember: 'रवि',
    mockAlert: 'रवि के पिछले कुछ दिन मुश्किल रहे हैं। आपका एक फ़ोन मदद करेगा।',
    footer: 'सन्निधि, टीम ध्वनि की ओर से। डेमो: कोई असली डेटा नहीं।',
  },

  language: {
    chooseTitle: 'अपनी भाषा चुनें',
    menu: 'भाषा',
    chooseHint: 'आप इसे कभी भी सेटिंग में बदल सकते हैं।',
  },

  common: {
    loading: 'लोड हो रहा है…',
    error: 'कुछ गड़बड़ हो गई।',
    tryAgain: 'फिर से कोशिश करें',
    cancel: 'रद्द करें',
    home: 'होम',
    verified: 'सत्यापित',
    newCount: (label, n) => `${label}, ${n} नए`,
  },

  status: { green: 'ठीक हैं', amber: 'ध्यान दें', red: 'तुरंत' },
  statusA11y: (label) => `स्थिति: ${label}`,

  role: { care_lead: 'देखभाल प्रमुख', care_circle: 'देखभाल मंडली', member: 'सदस्य' },

  welcome: {
    demoTitle: 'डेमो साइन-इन',
    demoHint: 'किसी व्यक्ति को चुनें और सन्निधि को उनकी नज़र से देखें। असली लॉगिन बाद में आएगा।',
    loadingPeople: 'डेमो लोग लोड हो रहे हैं…',
    apiDown: 'सन्निधि सर्वर से जुड़ नहीं पाए। क्या API चल रहा है?',
    groups: {
      care_lead: { title: 'देखभाल प्रमुख', hint: 'डॉक्टर या काउंसलर, जो देखभाल योजना बनाते हैं' },
      care_circle: { title: 'देखभाल मंडली', hint: 'परिवार और दोस्त, जिन्हें अलर्ट मिलते हैं' },
      member: { title: 'सदस्य', hint: 'जिन्हें सन्निधि फ़ोन करती है' },
    },
    continueAs: (name, title) => `${name}, ${title} के रूप में आगे बढ़ें`,
    changeLanguage: 'भाषा',
  },

  nav: {
    members: 'सदस्य',
    alerts: 'अलर्ट',
    people: 'आपके लोग',
    home: 'होम',
    profile: 'प्रोफ़ाइल',
    settings: 'सेटिंग',
    expand: 'साइडबार खोलें',
    collapse: 'साइडबार छोटा करें',
  },

  account: { openProfile: (name) => `${name}। प्रोफ़ाइल खोलें` },

  profile: {
    title: 'प्रोफ़ाइल',
    subtitle: 'आप किस रूप में साइन इन हैं।',
    name: 'नाम',
    role: 'भूमिका',
    about: 'परिचय',
    switchPerson: 'व्यक्ति बदलें',
    switchHint: 'डेमो साइन-इन: वापस जाकर किसी और को चुनें।',
  },

  settings: {
    title: 'सेटिंग',
    subtitle: 'सन्निधि आपके लिए कैसी दिखे और सुनाई दे।',
    language: 'भाषा',
    languageHint: 'पूरा ऐप एक समय में एक ही भाषा में चलता है।',
  },

  lead: {
    title: 'सदस्य',
    someNeedAttention: (n, total) => `आज ${total} में से ${n} पर ध्यान देना है।`,
    allOkay: (total) => `सभी ${total} सदस्य ठीक हैं।`,
    needsAttention: 'ध्यान दें',
    everyoneElse: 'बाकी सब',
    everyone: 'सभी',
    noOthers: 'अभी कोई और सदस्य नहीं।',
  },

  circle: {
    greeting: (name) => `नमस्ते, ${name}`,
    subtitle: 'आपके लोग कैसे हैं।',
    people: 'आपके लोग',
    nobody: 'अभी किसी ने आपको अपनी देखभाल मंडली में नहीं जोड़ा है।',
    latestAlerts: 'ताज़ा अलर्ट',
    latestHint: 'कुछ भी बदले, तो सबसे पहले आपको यहाँ पता चलेगा।',
    nothing: 'अभी चिंता की कोई बात नहीं।',
  },

  alerts: {
    title: 'अलर्ट',
    subtitle: 'सन्निधि ने जो बदलाव देखे। किसी एक को खोलें, वह देखा हुआ मान लिया जाएगा।',
    none: 'अभी कोई अलर्ट नहीं।',
    noneForMember: 'इस सदस्य के लिए कोई अलर्ट नहीं।',
    loading: 'अलर्ट लोड हो रहे हैं…',
    seen: 'देखा गया',
    isNew: 'नया',
    openA11y: (name) => `${name} का अलर्ट। सदस्य को खोलें`,
  },

  member: {
    startCall: 'कॉल शुरू करें',
    startCallHint: 'डेमो के लिए अभी एक हालचाल कॉल चलाएँ',
    nextCall: (when) => `अगली कॉल: ${when}`,
    lastCall: (when) => `पिछली कॉल: ${when}`,
    openAlerts: (n) => `${n} खुले अलर्ट`,
    openDetails: (name, status) => `${name}${status ? `, ${status}` : ''}। विवरण खोलें`,
    last30: 'पिछले 30 दिन',
    recentCalls: 'हाल की कॉल',
    loadingCalls: 'कॉल लोड हो रही हैं…',
    carePlan: 'देखभाल योजना',
    alerts: 'अलर्ट',
    notes: 'नोट',
    careCircle: 'देखभाल मंडली',
    careLead: (name) => `देखभाल प्रमुख: ${name}`,
    level: { alerts: 'सिर्फ़ अलर्ट', updates: 'अपडेट', primary: 'मुख्य देखभालकर्ता' },
  },

  calls: {
    none: 'अभी कोई कॉल नहीं।',
    mood: (n) => `मन ${n}/10`,
    sleep: (h) => `नींद ${h} घंटे`,
    medsTaken: 'दवाई ली',
    medsMissed: 'दवाई छूटी',
    minutes: (n) => `${n} मिनट`,
    app: 'ऐप कॉल',
    phone: 'फ़ोन कॉल',
    showTranscript: 'बातचीत देखें',
    hideTranscript: 'बातचीत छिपाएँ',
    sannidhi: 'सन्निधि',
    memberSpeaker: 'सदस्य',
    showAll: (n) => `सभी ${n} कॉल देखें`,
    showFewer: 'कम कॉल देखें',
  },

  timeline: {
    noMood: 'अभी मन का कोई स्कोर नहीं।',
    a11y: (summary) => `पिछले 30 दिनों में मन। ${summary}`,
    point: (date, mood) => `${date}: मन ${mood}`,
    legend: 'हर कॉल के बाद मन (1–10)। चेतावनी का निशान उस कॉल पर है जिस पर ध्यान देना है।',
    pace: (slower) =>
      `पिछली 2 कॉल में बोलने की रफ़्तार, उनकी आम रफ़्तार के मुक़ाबले${slower ? ' (काफ़ी धीमी)' : ''}। यह आवाज़ से मापी जाती है, शब्दों से नहीं।`,
  },

  notes: {
    a11y: 'नोट जोड़ें',
    placeholder: 'आपने कुछ देखा? Wispr Flow से बोलें या लिखें।',
    add: 'नोट जोड़ें',
    empty: 'पहले नोट लिखें या बोलें।',
    none: 'अभी कोई नोट नहीं।',
  },

  plan: {
    none: 'अभी कोई देखभाल योजना नहीं।',
    change: 'योजना बदलें',
    create: 'योजना बनाएँ',
    when: (days, time, language) => `${days}, ${time} बजे, ${language} में`,
    asks: (topics) => `पूछती है: ${topics}`,
    rule: (rule) => `अलर्ट नियम: ${rule}`,
    dictate: 'योजना बोलें (Wispr Flow से)',
    dictateA11y: 'देखभाल योजना बोलकर लिखें',
    dictatePlaceholder:
      'जैसे: "सोमवार और गुरुवार रात 8 बजे हिंदी में कॉल करो, नींद, दवाई, मन पूछो; दो कॉल तक मन कम रहे तो माँ को अलर्ट करो।"',
    toSettings: 'सेटिंग में बदलें',
    days: 'दिन',
    time: 'समय (24 घंटे)',
    timeA11y: 'कॉल का समय, 24 घंटे',
    language: 'कॉल की भाषा',
    topics: 'क्या पूछें',
    alertRule: 'अलर्ट नियम',
    save: 'योजना सहेजें',
    needDay: 'कम से कम एक दिन चुनें।',
    badTime: 'समय 20:00 जैसा होना चाहिए।',
    needTopic: 'पूछने के लिए कम से कम एक बात चुनें।',
    listJoin: ', ',
  },

  day: { mon: 'सोम', tue: 'मंगल', wed: 'बुध', thu: 'गुरु', fri: 'शुक्र', sat: 'शनि', sun: 'रवि' },
  topic: {
    sleep: 'नींद',
    medicines: 'दवाई',
    mood: 'मन',
    anxiety: 'घबराहट',
    memory: 'याददाश्त',
    appetite: 'भूख',
    loneliness: 'अकेलापन',
  },
  callLanguage: {
    'hi-IN': 'हिंदी',
    'en-IN': 'अंग्रेज़ी',
    'mr-IN': 'मराठी',
    'ta-IN': 'तमिल',
    'bn-IN': 'बांग्ला',
  },

  time: {
    today: (t) => `आज, ${t}`,
    tomorrow: (t) => `कल, ${t}`,
    yesterday: (t) => `बीता कल, ${t}`,
    other: (day, t) => `${day}, ${t}`,
  },

  me: {
    greeting: (name) => `नमस्ते, ${name}`,
    talk: 'बात करें',
    talkA11y: 'अभी सन्निधि से बात करें',
    nextCall: (when) => `अगली कॉल: ${when}`,
    onBehalf: (name) => `सन्निधि ${name} की तरफ़ से कॉल करेगी।`,
    safety: 'सन्निधि कभी पैसे, OTP या बैंक की जानकारी नहीं माँगती।',
    stop: 'कॉल रोकनी हैं? किसी भी कॉल पर “बंद करो” कहिए।',
  },

  call: {
    title: 'हालचाल कॉल',
    phase: {
      idle: 'तैयार',
      connecting: 'जोड़ रहे हैं…',
      speaking: 'सन्निधि बोल रही है',
      listening: 'बोलिए, मैं सुन रही हूँ',
      thinking: 'एक पल…',
      finishing: 'कॉल सहेजी जा रही है…',
      ended: 'कॉल पूरी हुई',
      error: 'कुछ गड़बड़ हो गई',
    },
    intro: 'सन्निधि आपसे नींद, दवाई और मन के बारे में दो मिनट बात करेगी।',
    micHint: 'पूछे जाने पर माइक्रोफ़ोन की अनुमति दें।',
    typeHint: 'यह डिवाइस सुन नहीं सकता, इसलिए आप अपने जवाब लिख सकते हैं।',
    start: 'शुरू करें',
    end: 'कॉल खत्म करें',
    back: 'वापस जाएँ',
    thanks: 'धन्यवाद। आपके देखभाल प्रमुख को यह जानकारी मिल गई है।',
    answerPlaceholder: 'अपना जवाब लिखिए',
    answerA11y: 'आपका जवाब',
    send: 'भेजें',
    focus: 'पूरी स्क्रीन',
    exitFocus: 'पूरी स्क्रीन से बाहर',
  },
};
