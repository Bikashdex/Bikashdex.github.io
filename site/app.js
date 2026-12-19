(() => {
  'use strict';

  const DAY = 86400000;
  const SAVED_KEY = 'roleradar:saved:v1';
  const IST = 'Asia/Kolkata';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

  const safeUrl = (value) => {
    try {
      const url = new URL(String(value || ''));
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  };

  const FORMAT_LABEL = { serial: 'Serial', ott: 'OTT', vertical: 'Vertical', movie: 'Movie' };
  const FORMAT_LONG = { serial: 'TV serial', ott: 'OTT / web series', vertical: 'Vertical series', movie: 'Film' };
  const GENDER_LONG = { male: 'Male', female: 'Female', any: 'Male & female' };
  const LANGUAGE_LABEL = { hindi: 'Hindi', telugu: 'Telugu', other: 'Other' };
  const ICON = {
    bookmark: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    external: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4 10 14"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
    spark: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9l-5.6 1.9L12 16.5l-1.9-5.6L4.5 9l5.6-1.4z"/><path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    pin: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  };

  const FILTER_CONFIG = {
    city: [
      { value: 'all', label: 'All' },
      { value: 'mumbai', label: 'Mumbai' },
      { value: 'hyderabad', label: 'Hyderabad' },
    ],
    lang: [
      { value: 'all', label: 'All' },
      { value: 'hindi', label: 'Hindi' },
      { value: 'telugu', label: 'Telugu' },
      { value: 'other', label: 'Other' },
    ],
    gender: [
      { value: 'all', label: 'All' },
      { value: 'male', label: 'Male' },
      { value: 'female', label: 'Female' },
    ],
    format: [
      { value: 'all', label: 'All' },
      { value: 'serial', label: 'Serial' },
      { value: 'ott', label: 'OTT' },
      { value: 'vertical', label: 'Vertical' },
      { value: 'movie', label: 'Movie' },
    ],
  };

  const state = {
    listings: [],
    meta: { generatedAt: null, totalActive: 0, windowDays: 30, sources: [], refreshing: false },
    mode: 'loading',
    source: null,
    city: 'all',
    lang: 'all',
    gender: 'all',
    format: 'all',
    q: '',
    terms: [],
    ageMin: null,
    ageMax: null,
    understood: [],
    sort: 'newest',
    savedOnly: false,
    saved: new Set(),
    currentRoleId: null,
    pollTimer: null,
    pollCount: 0,
    lastFetchAt: 0,
    deferredPrompt: null,
  };

  const els = {};

  /* ---------- Small helpers ---------- */
  const intlCache = new Map();
  function dateFormatter(options) {
    const key = JSON.stringify(options);
    if (!intlCache.has(key)) intlCache.set(key, new Intl.DateTimeFormat('en-IN', { timeZone: IST, ...options }));
    return intlCache.get(key);
  }

  function formatDate(iso, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return dateFormatter(options).format(date);
  }

  function formatDateTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return `${dateFormatter({ day: 'numeric', month: 'short', year: 'numeric' }).format(date)}, ${dateFormatter({ hour: 'numeric', minute: '2-digit', hour12: true }).format(date)} IST`;
  }

  function istDayKey(date) {
    const parts = dateFormatter({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type)?.value || '0';
    return Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')));
  }

  function daysFromTodayIst(iso) {
    const target = new Date(iso);
    if (Number.isNaN(target.getTime())) return null;
    return Math.round((istDayKey(target) - istDayKey(new Date())) / DAY);
  }

  function postedAge(iso) {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time)) return '';
    const hours = Math.max(0, (Date.now() - time) / 3600000);
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${Math.floor(hours)}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 14) return `${days}d ago`;
    return `${Math.floor(days / 7)}w ago`;
  }

  function isNewListing(iso) {
    const time = new Date(iso).getTime();
    return Number.isFinite(time) && Date.now() - time <= 2 * DAY;
  }

  function relativeShort(iso) {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time)) return '—';
    const diff = Math.max(0, Date.now() - time);
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < DAY) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / DAY)}d ago`;
  }

  function closingInfo(listing) {
    if (!listing.deadline) return null;
    const days = daysFromTodayIst(listing.deadline);
    if (days === null) return null;
    if (days < 0) return { label: 'Closed', soon: true };
    if (days === 0) return { label: 'Closes today', soon: true };
    if (days === 1) return { label: 'Closes tomorrow', soon: true };
    if (days <= 4) return { label: `Closes in ${days} days`, soon: true };
    return { label: `Closes ${formatDate(listing.deadline, { day: 'numeric', month: 'short' })}`, soon: false };
  }

  function ageDisplay(listing) {
    const text = String(listing.ageText || '').trim();
    if (!text || /^not mentioned$/i.test(text) || /^not specified$/i.test(text)) return '';
    return text;
  }

  function cardBriefFor(listing) {
    const summary = String(listing.summary || '').trim();
    const body = summary.replace(/^Fresh [^.]+\.\s*(?:They are looking for:\s*|The post says:\s*)?/i, '');
    const text = (body.length >= 24 ? body : summary).replace(/\s+/g, ' ').trim();
    if (text.length <= 190) return text;
    const cut = text.slice(0, 190);
    const lastSpace = cut.lastIndexOf(' ');
    return `${cut.slice(0, lastSpace > 120 ? lastSpace : 190).replace(/[\s,;:\-]+$/, '')}…`;
  }

  function explainText(listing) {
    const sourceName = listing.source?.name || 'the source';
    const raw = listing.summarySource === 'llm'
      ? `Written by AI from the official ${sourceName} post. Every fact below comes from that listing.`
      : 'Written by simple rules straight from the official post — no guesswork.';
    return raw;
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2400);
  }

  /* ---------- Saved roles ---------- */
  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      if (Array.isArray(raw)) state.saved = new Set(raw.filter((item) => typeof item === 'string'));
    } catch {
      state.saved = new Set();
    }
  }

  function persistSaved() {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(state.saved)));
    } catch {
      // Private mode or full storage: saving still works for this session.
    }
  }

  function toggleSave(id) {
    if (!id) return false;
    const listing = state.listings.find((item) => item.id === id);
    const nowSaved = !state.saved.has(id);
    if (nowSaved) state.saved.add(id);
    else state.saved.delete(id);
    persistSaved();
    showToast(nowSaved ? 'Saved for later' : 'Removed from saved');
    renderAll();
    syncModalSaveButton(id);
    return nowSaved;
  }

  function syncModalSaveButton(id) {
    if (!els.sheetFoot || state.currentRoleId !== id) return;
    const button = $('[data-save-modal]', els.sheetFoot);
    if (!button) return;
    const saved = state.saved.has(id);
    button.setAttribute('aria-pressed', String(saved));
    button.setAttribute('aria-label', saved ? 'Remove from saved' : 'Save role');
    button.title = saved ? 'Remove from saved' : 'Save role';
  }

  /* ---------- Smart search parser ---------- */
  const KNOWN_WORDS = new Set([
    // cities
    'mumbai', 'bombay', 'andheri', 'bandra', 'jogeshwari', 'filmcity', 'filmistan', 'mehboob', 'goregaon', 'malad', 'versova',
    'kandivali', 'borivali', 'chembur', 'powai', 'thane', 'navi', 'hyderabad', 'secunderabad', 'gachibowli', 'jubilee', 'banjara',
    'madhapur', 'kukatpally', 'ramoji', 'kokapet', 'hitech', 'hitec', 'hyd',
    // languages
    'hindi', 'bollywood', 'hindustani', 'telugu', 'tollywood', 'tamil', 'kannada', 'malayalam', 'marathi', 'bengali', 'bangla',
    'punjabi', 'english', 'gujarati', 'odia', 'bhojpuri', 'urdu', 'assamese', 'kashmiri', 'konkani', 'sanskrit', 'language', 'languages',
    // gender
    'female', 'females', 'woman', 'women', 'actress', 'actresses', 'heroine', 'heroines', 'lady', 'ladies', 'girl', 'girls',
    'mother', 'wife', 'sister', 'daughter', 'bride', 'aunty', 'aunt', 'male', 'males', 'man', 'men', 'hero', 'heroes', 'boy',
    'boys', 'gentleman', 'gentlemen', 'father', 'husband', 'son', 'brother', 'groom', 'uncle',
    // formats
    'serial', 'serials', 'tv', 'television', 'daily', 'soap', 'show', 'shows', 'ott', 'web', 'series', 'webseries', 'mini', 'mini series',
    'streaming', 'vertical', 'verticals', 'micro', 'drama', 'story', 'kuku', 'movie', 'movies', 'film', 'films', 'feature', 'cinema',
    'screen', 'big', 'short',
    // generic
    'role', 'roles', 'actor', 'actors', 'artist', 'artists', 'acting', 'audition', 'auditions', 'casting', 'call', 'calls', 'job',
    'jobs', 'opening', 'openings', 'vacancy', 'vacancies', 'fresh', 'new', 'latest', 'active', 'available', 'for', 'in', 'at', 'on',
    'of', 'the', 'a', 'an', 'and', 'or', 'with', 'to', 'near', 'around', 'me', 'my', 'i', 'show', 'find', 'list', 'all', 'any',
    'some', 'please', 'want', 'need', 'looking', 'from', 'by', 'as', 'is', 'are', 'be', 'who', 'what', 'where', 'under', 'below',
    'above', 'over', 'plus', 'max', 'min', 'least', 'upto', 'age', 'aged', 'years', 'year', 'yrs', 'yr', 'old', 'seeking', 'required',
  ]);

  function parseAgeQuery(working) {
    let text = working;
    let ageMin = null;
    let ageMax = null;
    const range = text.match(/\b(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\b/);
    if (range) {
      const low = Number(range[1]);
      const high = Number(range[2]);
      if (low >= 3 && high <= 90 && low <= high) {
        ageMin = low;
        ageMax = high;
        text = text.replace(range[0], ' ');
      }
    }
    if (ageMin === null) {
      const decade = text.match(/\b(?:in\s+(?:her\s+|his\s+|their\s+)?)?((?:1\d|2\d|3\d|4\d|5\d|6\d)0)s\b/);
      if (decade) {
        const base = Number(decade[1]);
        ageMin = base;
        ageMax = base + 9;
        text = text.replace(decade[0], ' ');
      }
    }
    if (ageMin === null) {
      const under = text.match(/\b(?:under|below|younger\s+than|max(?:imum)?|up\s?to|upto|less\s+than)\s+(\d{1,2})\b/);
      if (under && Number(under[1]) >= 3 && Number(under[1]) <= 90) {
        ageMax = Number(under[1]);
        text = text.replace(under[0], ' ');
      }
    }
    if (ageMin === null) {
      const over = text.match(/\b(?:above|over|older\s+than|at\s+least|min(?:imum)?|plus)\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:\+|plus)(?![\w+])/);
      if (over) {
        const value = Number(over[1] || over[2]);
        if (value >= 3 && value <= 90) {
          ageMin = value;
          text = text.replace(over[0], ' ');
        }
      }
    }
    if (ageMin === null) {
      const exact = text.match(/\b(?:age|aged)\s+(\d{1,2})\b/);
      if (exact && Number(exact[1]) >= 3 && Number(exact[1]) <= 90) {
        ageMin = Number(exact[1]);
        ageMax = Number(exact[1]);
        text = text.replace(exact[0], ' ');
      }
    }
    text = text.replace(/\b(?:years?|yrs?|old|age|aged|under|below|above|over|plus|max|min|least|upto|younger|older|than|at|up|to)\b/g, ' ');
    return { ageMin, ageMax, text };
  }

  function parseQuery(rawQuery) {
    const raw = String(rawQuery || '').trim();
    if (!raw) return null;
    let working = raw.toLowerCase().replace(/film\s+city/g, 'filmcity').replace(/[^\p{L}\p{N}+ -]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const found = { city: null, lang: null, gender: null, format: null, ageMin: null, ageMax: null };
    const understood = [];

    if (/\b(?:mumbai|bombay|andheri|bandra|jogeshwari|filmcity|filmistan|mehboob|goregaon|malad|versova|kandivali|borivali|chembur|powai|thane|navi mumbai)\b/.test(working)) {
      found.city = 'mumbai';
    } else if (/\b(?:hyderabad|secunderabad|gachibowli|jubilee|banjara|madhapur|kukatpally|ramoji|kokapet|hitech|hitec|hyd)\b/.test(working)) {
      found.city = 'hyderabad';
    }

    const isHindi = /\b(?:hindi|bollywood|hindustani)\b/.test(working);
    const isTelugu = /\b(?:telugu|tollywood)\b/.test(working);
    const isOther = /\b(?:tamil|kannada|malayalam|marathi|bengali|bangla|punjabi|english|gujarati|odia|bhojpuri|urdu|assamese|kashmiri|konkani|sanskrit|other language|other-language|any language)\b/.test(working);
    const langHits = [isHindi && 'hindi', isTelugu && 'telugu', isOther && 'other'].filter(Boolean);
    if (langHits.length === 1) found.lang = langHits[0];

    const femaleHit = /\b(?:female|females|woman|women|actress|actresses|heroine|heroines|lady|ladies|girl|girls|mother|wife|sister|daughter|bride|aunty|aunt)\b/.test(working);
    const maleHit = /\b(?:male|males|man|men|hero|heroes|boy|boys|gentleman|gentlemen|father|husband|son|brother|groom|uncle)\b/.test(working);
    if (femaleHit && !maleHit) found.gender = 'female';
    else if (maleHit && !femaleHit) found.gender = 'male';

    const formatHits = [];
    const fmtSerial = working.match(/\b(?:serial|serials|tv|television|daily soap|soap|tv show|television show|television serial|tv serial)\b/);
    const fmtOtt = working.match(/\b(?:ott|web series|web show|web-series|mini series|miniseries|webseries|streaming)\b/);
    const fmtVertical = working.match(/\b(?:vertical|verticals|mini vertical|micro drama|micro-drama|story tv|kuku tv|kukutv)\b/);
    const fmtMovie = working.match(/\b(?:movie|movies|film|films|feature film|feature|cinema|short film|big screen)\b/);
    if (fmtSerial) formatHits.push({ format: 'serial', index: fmtSerial.index, text: fmtSerial[0] });
    if (fmtOtt) formatHits.push({ format: 'ott', index: fmtOtt.index, text: fmtOtt[0] });
    if (fmtVertical) formatHits.push({ format: 'vertical', index: fmtVertical.index, text: fmtVertical[0] });
    if (fmtMovie) formatHits.push({ format: 'movie', index: fmtMovie.index, text: fmtMovie[0] });
    formatHits.sort((a, b) => a.index - b.index);
    if (formatHits.length) found.format = formatHits[0].format;

    const age = parseAgeQuery(working);
    found.ageMin = age.ageMin;
    found.ageMax = age.ageMax;
    working = age.text;

    const tokens = working.replace(/[^\p{L}\p{N}+]+/gu, ' ').split(/\s+/).map((token) => token.replace(/^[-+]+|[-+]+$/g, '')).filter(Boolean);
    const seen = new Set();
    const terms = [];
    for (const token of tokens) {
      if (token.length < 2 || /^\d+$/.test(token) || KNOWN_WORDS.has(token) || seen.has(token)) continue;
      seen.add(token);
      terms.push(token);
      if (terms.length >= 6) break;
    }

    if (found.city) understood.push(`City: ${found.city === 'mumbai' ? 'Mumbai' : 'Hyderabad'}`);
    if (found.lang) understood.push(`Language: ${LANGUAGE_LABEL[found.lang]}`);
    if (found.gender) understood.push(`Gender: ${found.gender === 'female' ? 'Female' : 'Male'}`);
    if (found.format) understood.push(`Format: ${FORMAT_LONG[found.format]}`);
    if (found.ageMin !== null || found.ageMax !== null) {
      if (found.ageMin !== null && found.ageMax !== null && found.ageMin === found.ageMax) understood.push(`Age: ${found.ageMin}`);
      else if (found.ageMin !== null && found.ageMax !== null) understood.push(`Age: ${found.ageMin}-${found.ageMax}`);
      else if (found.ageMin !== null) understood.push(`Age: ${found.ageMin}+`);
      else understood.push(`Age: up to ${found.ageMax}`);
    }
    if (terms.length) understood.push(`Keywords: ${terms.join(', ')}`);

    return { ...found, terms, understood };
  }

  function matchesQuery(listing, termList) {
    if (!termList || !termList.length) return true;
    const hay = [
      listing.title, listing.summary, listing.description, listing.organizer, listing.formatLabel, listing.languageLabel,
      listing.displayCity, listing.genderLabel, listing.ageText, listing.payText, listing.shootText, listing.source?.name,
    ].join(' ').toLowerCase();
    return termList.every((term) => hay.includes(term));
  }

  function queryScore(listing, termList) {
    if (!termList || !termList.length) return 0;
    const title = String(listing.title || '').toLowerCase();
    const summary = String(listing.summary || '').toLowerCase();
    const desc = String(listing.description || '').toLowerCase();
    const organizer = String(listing.organizer || '').toLowerCase();
    let score = 0;
    for (const term of termList) {
      const count = (text) => (text ? text.split(term).length - 1 : 0);
      score += count(title) * 6 + count(summary) * 3 + Math.min(count(desc), 4) * 2 + count(organizer) * 2 + 1;
    }
    return score;
  }

  /* ---------- Filtering ---------- */
  function listingGroups(listing) {
    return Array.isArray(listing.langGroups) ? listing.langGroups : [];
  }

  function matchesDimension(listing, dimension) {
    if (dimension === 'city') {
      if (state.city === 'all') return true;
      const wanted = state.city === 'mumbai' ? 'Mumbai' : 'Hyderabad';
      if (Array.isArray(listing.cities) && listing.cities.includes(wanted)) return true;
      return String(listing.city || listing.displayCity || '').toLowerCase().includes(state.city);
    }
    if (dimension === 'lang') {
      if (state.lang === 'all') return true;
      return listingGroups(listing).includes(state.lang);
    }
    if (dimension === 'gender') {
      if (state.gender === 'all') return true;
      return listing.gender === state.gender || listing.gender === 'any';
    }
    if (dimension === 'format') {
      if (state.format === 'all') return true;
      return listing.format === state.format;
    }
    return true;
  }

  function matchesAge(listing) {
    if (state.ageMin === null && state.ageMax === null) return true;
    const low = Number.isFinite(Number(listing.ageMin)) && listing.ageMin !== null && listing.ageMin !== undefined ? Number(listing.ageMin) : null;
    const high = Number.isFinite(Number(listing.ageMax)) && listing.ageMax !== null && listing.ageMax !== undefined ? Number(listing.ageMax) : null;
    if (low === null && high === null) return false;
    const wantLow = state.ageMin ?? 0;
    const wantHigh = state.ageMax ?? 120;
    return (high ?? 120) >= wantLow && (low ?? 0) <= wantHigh;
  }

  function isActiveNow(listing) {
    if (listing.activity && listing.activity.active === false) return false;
    if (listing.deadline) {
      const time = new Date(listing.deadline).getTime();
      if (Number.isFinite(time) && time < Date.now()) return false;
    }
    return true;
  }

  function applyFilters(listings, { skip = null } = {}) {
    return listings.filter((listing) => {
      if (!listing || !listing.id) return false;
      if (state.savedOnly && !state.saved.has(listing.id)) return false;
      if (!isActiveNow(listing)) return false;
      if (!matchesAge(listing)) return false;
      if (!matchesQuery(listing, state.terms)) return false;
      for (const dimension of ['city', 'lang', 'gender', 'format']) {
        if (dimension !== skip && !matchesDimension(listing, dimension)) return false;
      }
      return true;
    });
  }

  function sortListings(listings) {
    const copy = listings.slice();
    if (state.sort === 'closing') {
      copy.sort((a, b) => {
        const da = a.deadline ? new Date(a.deadline).getTime() : Infinity;
        const db = b.deadline ? new Date(b.deadline).getTime() : Infinity;
        if (da !== db) return da - db;
        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });
      return copy;
    }
    if (state.sort === 'match' && state.terms.length) {
      copy.sort((a, b) => {
        const diff = queryScore(b, state.terms) - queryScore(a, state.terms);
        if (diff) return diff;
        return new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime();
      });
      return copy;
    }
    copy.sort((a, b) => new Date(b.postedAt).getTime() - new Date(a.postedAt).getTime());
    return copy;
  }

  /* ---------- Filter UI ---------- */
  function buildFilters() {
    for (const [dimension, options] of Object.entries(FILTER_CONFIG)) {
      const container = els[`${dimension}Filter`];
      if (!container) continue;
      container.innerHTML = options
        .map((option) => `<button type="button" data-value="${esc(option.value)}" aria-pressed="false">${esc(option.label)} <span class="count" data-count></span></button>`)
        .join('');
      container.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-value]');
        if (!button) return;
        state[dimension] = button.dataset.value;
        renderAll();
        writeUrl();
      });
    }
  }

  function updateFilters() {
    for (const [dimension, options] of Object.entries(FILTER_CONFIG)) {
      const container = els[`${dimension}Filter`];
      if (!container) continue;
      const current = state[dimension];
      for (const option of options) {
        const button = $(`button[data-value="${option.value}"]`, container);
        if (!button) continue;
        button.setAttribute('aria-pressed', String(current === option.value));
        // Counts respect every other active filter (query, age, saved-only, other groups),
        // so a group's options show how many roles each choice would reveal.
        state[dimension] = option.value;
        const count = applyFilters(state.listings).length;
        const countEl = $('[data-count]', button);
        if (countEl) countEl.textContent = String(count);
      }
      state[dimension] = current;
    }

    const activeFilterCount =
      (state.city !== 'all' ? 1 : 0) + (state.lang !== 'all' ? 1 : 0) + (state.gender !== 'all' ? 1 : 0) +
      (state.format !== 'all' ? 1 : 0) + (state.terms.length ? 1 : 0) + (state.ageMin !== null || state.ageMax !== null ? 1 : 0) +
      (state.savedOnly ? 1 : 0) + (state.q ? 1 : 0);
    els.clearBtn.hidden = activeFilterCount === 0;
    els.savedToggle.setAttribute('aria-pressed', String(state.savedOnly));
    els.savedCount.textContent = String(state.saved.size);
    els.sortSelect.value = state.sort;

    if (state.understood && state.understood.length) {
      els.understood.hidden = false;
      els.understood.innerHTML = `<span class="understood-label">Understood</span>${state.understood.map((item) => `<span class="understood-chip">${esc(item)}</span>`).join('')}`;
    } else {
      els.understood.hidden = true;
      els.understood.innerHTML = '';
    }
  }

  /* ---------- Status / stats ---------- */
  function updateStatus() {
    const meta = state.meta || {};
    const online = navigator.onLine;
    const isRefreshing = Boolean(meta.refreshing);
    let pillState = 'live';
    let pillText = 'Live';
    if (!online) {
      pillState = 'offline';
      pillText = 'Offline';
    } else if (isRefreshing) {
      pillState = 'refreshing';
      pillText = 'Refreshing roles…';
    } else if (state.mode === 'live') {
      pillState = 'live';
      pillText = state.source === 'snapshot' ? `Updated ${relativeShort(meta.generatedAt)}` : `Live · ${relativeShort(meta.generatedAt)}`;
    } else if (state.mode === 'sample') {
      pillState = 'sample';
      pillText = 'Sample roles';
    } else if (state.mode === 'loading') {
      pillState = 'loading';
      pillText = 'Syncing…';
    }
    els.syncPill.dataset.state = pillState;
    els.syncText.textContent = pillText;
    els.syncPill.title = meta.generatedAt
      ? `Snapshot generated ${formatDateTime(meta.generatedAt)}${meta.summaryEngine ? ` · Briefs: ${meta.summaryEngine}` : ''}`
      : 'Live roles are loading';

    els.offlineBanner.hidden = online;
    els.refreshingNote.hidden = !(online && isRefreshing && state.mode === 'live');

    const listings = state.listings || [];
    els.statActive.textContent = meta.totalActive != null && state.mode === 'live' ? String(meta.totalActive) : String(listings.length);
    const weekAgo = Date.now() - 7 * DAY;
    els.statFresh.textContent = String(listings.filter((listing) => new Date(listing.postedAt).getTime() >= weekAgo).length);
    const sources = Array.isArray(meta.sources) ? meta.sources : [];
    els.statSources.textContent = String(sources.filter((source) => source.ok !== false && (source.count || 0) > 0).length || sources.length);
    els.statSynced.textContent = meta.generatedAt ? relativeShort(meta.generatedAt) : '—';
    els.statSynced.title = meta.generatedAt ? formatDateTime(meta.generatedAt) : '';
    if (els.footerEngine) {
      const engine = meta.summaryEngine || 'Built-in smart briefs';
      const counts = meta.llmCount ? ` · ${meta.llmCount} AI, ${meta.smartCount} smart` : '';
      els.footerEngine.textContent = `Briefs: ${engine}${counts}`;
    }
  }

  /* ---------- Cards ---------- */
  function cardHtml(listing) {
    const closing = closingInfo(listing);
    const formatLabel = listing.formatLabel || FORMAT_LABEL[listing.format] || 'Role';
    const sourceName = listing.source?.name || 'official listing';
    const age = ageDisplay(listing);
    const pay = listing.payText && !/^not mentioned$/i.test(listing.payText) ? listing.payText : '';
    const saved = state.saved.has(listing.id);
    const badges = [
      `<span class="badge badge-format fmt-${esc(listing.format || 'movie')}">${esc(formatLabel)}</span>`,
      isNewListing(listing.postedAt) ? '<span class="badge badge-new">New</span>' : '',
      closing ? `<span class="badge badge-closing${closing.soon ? ' is-soon' : ''}">${esc(closing.label)}</span>` : '',
    ].join('');
    const pills = [
      `<span class="pill pill-city">${ICON.pin}<span>${esc(listing.displayCity || listing.city || 'India')}</span></span>`,
      `<span class="pill">${esc(listing.languageLabel || 'Language not stated')}</span>`,
      `<span class="pill">${esc(listing.genderLabel || GENDER_LONG[listing.gender] || 'Any')}</span>`,
      age ? `<span class="pill">Age ${esc(age)}</span>` : '',
      pay ? `<span class="pill pill-pay">Pay: ${esc(pay)}</span>` : '',
    ].join('');
    return `
      <article class="card" data-card-id="${esc(listing.id)}">
        <button class="card-main" type="button" data-id="${esc(listing.id)}" aria-haspopup="dialog" aria-label="Open brief for ${esc(listing.title)}">
          <span class="card-top">${badges}</span>
          <h3 class="card-title">${esc(listing.title)}</h3>
          <p class="card-brief">${esc(cardBriefFor(listing))}</p>
          <span class="card-meta">${pills}</span>
        </button>
        <div class="card-foot">
          <span class="source-tag">${ICON.shield}<span>Listed on ${esc(sourceName)} · ${esc(postedAge(listing.postedAt))}</span></span>
          <span class="open-hint" aria-hidden="true">Brief →</span>
          <button class="save-btn" type="button" data-save-id="${esc(listing.id)}" aria-pressed="${saved}" aria-label="${saved ? 'Remove from saved' : 'Save role'}: ${esc(listing.title)}" title="${saved ? 'Remove from saved' : 'Save role'}">${ICON.bookmark}</button>
        </div>
      </article>`;
  }

  function renderSkeleton() {
    els.cards.innerHTML = Array.from({ length: 6 }, () => '<div class="skeleton" aria-hidden="true"></div>').join('');
    els.empty.hidden = true;
    els.resultsTitle.textContent = 'Loading roles…';
  }

  function render() {
    updateFilters();
    updateStatus();
    if (state.mode === 'loading') {
      renderSkeleton();
      return;
    }

    const filtered = sortListings(applyFilters(state.listings, { skip: null }));
    const total = state.listings.length;
    const activeCount = state.listings.filter(isActiveNow).length;
    const hasFilters = state.city !== 'all' || state.lang !== 'all' || state.gender !== 'all' || state.format !== 'all' || state.terms.length > 0 || state.ageMin !== null || state.ageMax !== null || state.q || state.savedOnly;

    els.results.setAttribute('aria-busy', 'false');

    if (state.savedOnly) {
      els.resultsTitle.textContent = `Saved roles (${filtered.length})`;
    } else if (filtered.length === total) {
      els.resultsTitle.textContent = `${total} active ${total === 1 ? 'role' : 'roles'}`;
    } else {
      els.resultsTitle.textContent = `${filtered.length} ${filtered.length === 1 ? 'role' : 'roles'} ${hasFilters ? 'match' : 'available'}`;
    }

    const notes = [];
    if (state.mode === 'sample') {
      notes.push('Bundled sample roles — start the local server or run the ingest script to load the full live list.');
    } else if (state.mode === 'live') {
      notes.push('Only active calls: posted within 30 days or closing in the future. Always confirm details on the official listing.');
    } else {
      notes.push('Only active calls, newest first.');
    }
    if (hasFilters && filtered.length !== total && state.mode === 'live') notes.push(`Showing ${filtered.length} of ${activeCount} active roles.`);
    els.resultsNote.textContent = notes.join(' ');

    if (!filtered.length) {
      els.cards.innerHTML = '';
      els.empty.hidden = false;
      if (state.savedOnly && state.saved.size === 0) {
        els.emptyTitle.textContent = 'No saved roles yet';
        els.emptyText.textContent = 'Tap the bookmark on any role to keep it here. Saved roles stay on this device.';
        els.emptyClear.textContent = 'Browse all roles';
      } else if (state.savedOnly) {
        els.emptyTitle.textContent = 'Nothing saved matches these filters';
        els.emptyText.textContent = 'Your saved roles do not fit the current city, language or keyword. Clear filters to see them again.';
        els.emptyClear.textContent = 'Clear filters';
      } else if (!navigator.onLine && state.mode !== 'live') {
        els.emptyTitle.textContent = 'No roles available offline yet';
        els.emptyText.textContent = 'Connect to the internet once so RoleRadar can load and save fresh casting calls on this device.';
        els.emptyClear.textContent = 'Clear filters';
      } else {
        els.emptyTitle.textContent = 'No roles match these filters';
        els.emptyText.textContent = 'Try a different city or language, or clear the filters to see every active call.';
        els.emptyClear.textContent = 'Clear filters';
      }
      return;
    }

    els.empty.hidden = true;
    els.cards.innerHTML = filtered.map((listing) => cardHtml(listing)).join('');
  }

  function renderAll() {
    render();
  }

  /* ---------- Modal ---------- */
  function factHtml(label, value, className = '') {
    if (!value) return '';
    return `<div class="fact"><dt>${esc(label)}</dt><dd${className ? ` class="${esc(className)}"` : ''}>${esc(value)}</dd></div>`;
  }

  function openRole(id, { pushUrl = true } = {}) {
    const listing = state.listings.find((item) => item.id === id);
    if (!listing) return;
    state.currentRoleId = id;
    const url = safeUrl(listing.url);
    const closing = closingInfo(listing);
    const isLlm = listing.summarySource === 'llm';
    const sourceName = listing.source?.name || 'official source';
    const age = ageDisplay(listing);
    const pay = listing.payText && !/^not mentioned$/i.test(listing.payText) ? listing.payText : '';
    const highlights = Array.isArray(listing.highlights) ? listing.highlights.filter(Boolean) : [];
    const steps = Array.isArray(listing.applySteps) ? listing.applySteps.filter(Boolean) : [];
    const savedNow = state.saved.has(id);

    els.sheetBadges.innerHTML = [
      `<span class="badge badge-format fmt-${esc(listing.format || 'movie')}">${esc(listing.formatLabel || FORMAT_LABEL[listing.format] || 'Role')}</span>`,
      isNewListing(listing.postedAt) ? '<span class="badge badge-new">Posted recently</span>' : `<span class="badge badge-soft">Posted ${esc(postedAge(listing.postedAt))}</span>`,
      closing ? `<span class="badge badge-closing${closing.soon ? ' is-soon' : ''}">${esc(closing.label)}</span>` : '<span class="badge badge-soft">Open call</span>',
    ].join('');

    const facts = [
      factHtml('City', listing.displayCity || listing.city),
      factHtml('Language', listing.languageLabel || (listing.languages || []).join(' / ')),
      factHtml('Gender', listing.genderLabel || GENDER_LONG[listing.gender]),
      factHtml('Format', FORMAT_LONG[listing.format] || listing.formatLabel),
      age ? factHtml('Age', age) : '',
      pay ? factHtml('Pay', pay, 'is-pay') : '',
      listing.shootText ? factHtml('Shoot dates', listing.shootText) : '',
      factHtml('Apply by', closing && listing.deadline ? `${formatDate(listing.deadline)}${closing.soon ? ` · ${closing.label}` : ''}` : 'No closing date listed', closing && closing.soon ? 'is-closing' : ''),
      factHtml('Posted', `${formatDate(listing.postedAt)} · ${postedAge(listing.postedAt)}`),
      factHtml('Listed on', sourceName),
    ].join('');

    els.sheetBody.innerHTML = `
      <h2 id="sheet-title">${esc(listing.title)}</h2>
      ${listing.organizer ? `<p class="sheet-organizer">Casting by ${esc(listing.organizer)}</p>` : ''}
      <div class="brief-box">
        <div class="brief-top">
          <span class="brief-tag ${isLlm ? 'is-ai' : 'is-smart'}">${isLlm ? ICON.spark : ''}${isLlm ? 'AI brief' : 'Smart brief'}</span>
          <span class="brief-note">${esc(explainText(listing))}</span>
        </div>
        <p class="brief-summary">${esc(listing.summary || 'No summary available. Open the official listing for details.')}</p>
      </div>
      <dl class="facts">${facts}</dl>
      ${highlights.length ? `<h3 class="sheet-section-title">What they are looking for</h3><ul class="highlights">${highlights.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}
      ${steps.length ? `<h3 class="sheet-section-title">How to apply</h3><ol class="steps">${steps.map((item) => `<li>${esc(item)}</li>`).join('')}</ol>` : ''}
      <details class="source-details">
        <summary><span>From the official listing${listing.descriptionIsExcerpt ? ' (excerpt)' : ''}</span></summary>
        <p class="desc-text">${esc(listing.description || 'Description not available here. Open the official listing to read it.')}</p>
        ${listing.descriptionIsExcerpt ? '<p class="excerpt-note">This is a short excerpt from the official post. Open the official listing for the complete description and contact details.</p>' : ''}
      </details>
      ${listing.gateNote ? `<div class="callout callout-gate"><span>${esc(listing.gateNote)}</span></div>` : ''}
      <div class="callout callout-safety">${ICON.shield}<span><strong>Never pay a fee.</strong> Genuine casting teams do not ask actors for registration, audition, security or “guaranteed role” money. Share only what the official listing asks for.</span></div>
    `;

    els.sheetFoot.innerHTML = `
      <div class="foot-row">
        ${url
          ? `<a class="btn btn-primary btn-lg apply-cta" href="${esc(url)}" target="_blank" rel="noopener noreferrer external" data-apply-link>Open official listing &amp; apply ${ICON.external}</a>`
          : '<span class="btn btn-outline btn-lg apply-cta">Official link unavailable</span>'}
        <div class="foot-tools">
          <button class="icon-btn" type="button" data-copy-link aria-label="Copy listing link" title="Copy listing link">${ICON.copy}</button>
          <button class="icon-btn" type="button" data-save-modal aria-pressed="${savedNow}" aria-label="${savedNow ? 'Remove from saved' : 'Save role'}" title="${savedNow ? 'Remove from saved' : 'Save role'}">${ICON.bookmark}</button>
        </div>
      </div>
      <p class="foot-note">${ICON.lock}<span>Leaves RoleRadar — opens ${esc(sourceName)} in a new window. RoleRadar never takes a cut or a fee.</span></p>
    `;

    const copyButton = $('[data-copy-link]', els.sheetFoot);
    if (copyButton) copyButton.addEventListener('click', () => copyListingLink(listing.url));
    const saveButton = $('[data-save-modal]', els.sheetFoot);
    if (saveButton) saveButton.addEventListener('click', () => toggleSave(id));
    const applyLink = $('[data-apply-link]', els.sheetFoot);
    if (applyLink) applyLink.addEventListener('click', () => showToast(`Opening ${sourceName} in a new window…`));

    if (!els.roleDialog.open) els.roleDialog.showModal();
    document.documentElement.classList.add('modal-open');
    const scroller = $('.sheet-scroll', els.roleDialog);
    if (scroller) scroller.scrollTop = 0;
    const closeButton = $('.sheet-close', els.roleDialog);
    if (closeButton) closeButton.focus({ preventScroll: true });
    if (pushUrl) writeUrl();
  }

  function copyListingLink(url) {
    const target = safeUrl(url);
    if (!target) {
      showToast('No link available to copy');
      return;
    }
    const done = () => showToast('Listing link copied');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(target).then(done).catch(() => legacyCopy(target));
    } else {
      legacyCopy(target);
    }
  }

  function legacyCopy(text) {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.className = 'sr-only';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? 'Listing link copied' : 'Could not copy — open the official listing instead');
    } catch {
      showToast('Could not copy — open the official listing instead');
    }
  }

  function cleanupDialogs() {
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('modal-open');
    if (els.roleDialog && !els.roleDialog.open && state.currentRoleId) {
      state.currentRoleId = null;
      writeUrl();
    }
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    try {
      if (dialog.open) dialog.close();
    } catch {
      // Ignore close errors; cleanup below still runs.
    }
    cleanupDialogs();
  }

  function wireDialogs() {
    for (const dialog of [els.roleDialog, els.howDialog]) {
      if (!dialog) continue;
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) closeDialog(dialog);
      });
      dialog.addEventListener('close', cleanupDialogs);
      dialog.addEventListener('cancel', () => setTimeout(cleanupDialogs, 0));
    }
    document.addEventListener('click', (event) => {
      const closer = event.target.closest('[data-close-dialog]');
      if (!closer) return;
      closeDialog(closer.closest('dialog'));
    });
  }

  /* ---------- URL state ---------- */
  function readUrl() {
    const params = new URLSearchParams(location.search);
    const pick = (key, allowed) => {
      const value = params.get(key);
      return allowed.includes(value) ? value : 'all';
    };
    state.city = pick('city', ['mumbai', 'hyderabad']);
    state.lang = pick('lang', ['hindi', 'telugu', 'other']);
    state.gender = pick('gender', ['male', 'female']);
    state.format = pick('format', ['serial', 'ott', 'vertical', 'movie']);
    state.sort = ['newest', 'closing', 'match'].includes(params.get('sort')) ? params.get('sort') : 'newest';
    state.savedOnly = params.get('saved') === '1';
    state.q = (params.get('q') || '').trim();
    state.terms = [];
    state.ageMin = null;
    state.ageMax = null;
    state.understood = [];
    if (state.q) {
      const parsed = parseQuery(state.q);
      if (parsed) {
        state.terms = parsed.terms;
        state.ageMin = parsed.ageMin;
        state.ageMax = parsed.ageMax;
        state.understood = parsed.understood;
      }
    }
    els.searchInput.value = state.q;
    return params.get('role');
  }

  function writeUrl() {
    const params = new URLSearchParams();
    if (state.city !== 'all') params.set('city', state.city);
    if (state.lang !== 'all') params.set('lang', state.lang);
    if (state.gender !== 'all') params.set('gender', state.gender);
    if (state.format !== 'all') params.set('format', state.format);
    if (state.sort !== 'newest') params.set('sort', state.sort);
    if (state.savedOnly) params.set('saved', '1');
    if (state.q) params.set('q', state.q);
    if (state.currentRoleId) params.set('role', state.currentRoleId);
    const query = params.toString();
    const next = `${location.pathname}${query ? `?${query}` : ''}`;
    if (next !== `${location.pathname}${location.search}`) {
      try {
        history.replaceState(null, '', next);
      } catch {
        // Ignore history errors on unusual embeds.
      }
    }
  }

  function applyParsedQuery(raw) {
    const parsed = parseQuery(raw);
    if (!parsed) {
      state.terms = [];
      state.ageMin = null;
      state.ageMax = null;
      state.understood = [];
      return;
    }
    if (parsed.city) state.city = parsed.city;
    if (parsed.lang) state.lang = parsed.lang;
    if (parsed.gender) state.gender = parsed.gender;
    if (parsed.format) state.format = parsed.format;
    state.terms = parsed.terms;
    state.ageMin = parsed.ageMin;
    state.ageMax = parsed.ageMax;
    state.understood = parsed.understood;
  }

  function clearAll() {
    state.city = 'all';
    state.lang = 'all';
    state.gender = 'all';
    state.format = 'all';
    state.q = '';
    state.terms = [];
    state.ageMin = null;
    state.ageMax = null;
    state.understood = [];
    state.savedOnly = false;
    state.sort = 'newest';
    els.searchInput.value = '';
    renderAll();
    writeUrl();
  }

  /* ---------- Data loading ---------- */
  const API_URL =
    typeof window !== 'undefined' && window.ROLERADAR_CONFIG && typeof window.ROLERADAR_CONFIG.apiUrl === 'string'
      ? window.ROLERADAR_CONFIG.apiUrl
      : '';
  const SNAPSHOT_BASE =
    typeof window !== 'undefined' && window.ROLERADAR_CONFIG && typeof window.ROLERADAR_CONFIG.snapshotBase === 'string'
      ? window.ROLERADAR_CONFIG.snapshotBase.replace(/\/+$/, '')
      : '';
  const SNAPSHOT_CACHE_KEY = 'roleradar:fallback:v1';

  function readCachedSnapshot() {
    try {
      const cached = JSON.parse(localStorage.getItem(SNAPSHOT_CACHE_KEY) || 'null');
      if (!cached || !Array.isArray(cached.parts) || cached.parts.length !== 2) return null;
      if (cached.parts.some((part) => typeof part !== 'string' || !part)) return null;
      return cached;
    } catch {
      return null;
    }
  }

  function writeCachedSnapshot(parts, generatedAt) {
    try {
      localStorage.setItem(
        SNAPSHOT_CACHE_KEY,
        JSON.stringify({ parts, generatedAt: generatedAt || null, savedAt: new Date().toISOString() })
      );
    } catch {
      // Storage can be full or disabled; the bundled snapshot remains available.
    }
  }

  function isValidSnapshot(data) {
    return Boolean(data && typeof data === 'object' && Array.isArray(data.listings) && data.meta && typeof data.meta === 'object');
  }

  async function fetchJson(url, options = {}, timeoutMs = 9000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { cache: 'no-store', ...options, signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchText(url, timeoutMs = 9000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } finally {
      clearTimeout(timer);
    }
  }

  async function decodeSnapshotText(parts) {
    const binary = atob(parts.join('').replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    if (typeof DecompressionStream !== 'function') throw new Error('Snapshot compression is not supported in this browser');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return JSON.parse(await new Response(stream).text());
  }

  async function fetchSnapshot() {
    const external = Boolean(SNAPSHOT_BASE && SNAPSHOT_BASE !== location.origin);
    const sources = external ? [{ base: SNAPSHOT_BASE, save: true }] : [{ base: '', save: true }];
    const cached = readCachedSnapshot();
    if (cached) sources.push({ cached });
    if (external) sources.push({ base: '', save: false });

    for (const source of sources) {
      try {
        const parts = source.cached
          ? source.cached.parts
          : await Promise.all([fetchText(`${source.base}/data/live-1.b64`), fetchText(`${source.base}/data/live-2.b64`)]);
        const snapshot = await decodeSnapshotText(parts);
        if (!isValidSnapshot(snapshot) || !snapshot.listings.length) throw new Error('Snapshot is empty');
        if (source.save) writeCachedSnapshot(parts, snapshot.meta.generatedAt);
        applySnapshot(snapshot, 'live', 'snapshot');
        return true;
      } catch {
        // Try the next source: last-known-good device cache, then the bundled copy.
      }
    }
    return false;
  }

  function applySnapshot(data, mode, source = mode === 'live' ? 'api' : null) {
    state.meta = { ...data.meta, refreshing: Boolean(data.meta.refreshing) };
    state.listings = data.listings.filter((listing) => listing && listing.id);
    state.mode = mode;
    state.source = source;
    state.lastFetchAt = Date.now();
    if (state.currentRoleId && !els.roleDialog.open) state.currentRoleId = null;
    if (state.currentRoleId && !state.listings.some((listing) => listing.id === state.currentRoleId)) {
      if (els.roleDialog.open) closeDialog(els.roleDialog);
      else {
        state.currentRoleId = null;
        writeUrl();
      }
    }
    render();
  }

  function schedulePoll() {
    clearTimeout(state.pollTimer);
    if (!navigator.onLine || !API_URL) return;
    if (state.pollCount >= 10) return;
    state.pollCount += 1;
    state.pollTimer = setTimeout(async () => {
      try {
        const live = await fetchJson(API_URL, {}, 9000);
        if (isValidSnapshot(live) && live.listings.length) {
          applySnapshot(live, 'live');
          if (live.meta.refreshing) schedulePoll();
          else state.pollCount = 0;
        }
      } catch {
        render();
      }
    }, 4000);
  }

  async function fetchLive({ silent = false } = {}) {
    if (!/^https?:$/.test(location.protocol)) return;
    if (API_URL) {
      try {
        const live = await fetchJson(API_URL, {}, 9000);
        if (!isValidSnapshot(live) || !live.listings.length) {
          if (!silent && state.mode === 'loading') {
            state.mode = 'offline';
            render();
          }
          return;
        }
        applySnapshot(live, 'live');
        clearTimeout(state.pollTimer);
        if (live.meta.refreshing) {
          state.pollCount = 0;
          schedulePoll();
        } else {
          state.pollCount = 0;
          const generated = Date.parse(live.meta.generatedAt || '');
          const refreshMs = Math.max(5, Number(live.meta.refreshIntervalMinutes) || 720) * 60000;
          if (Number.isFinite(generated) && Date.now() - generated > refreshMs) {
            fetch('/api/refresh', { method: 'POST' }).then((response) => {
              if (response.ok) {
                state.pollCount = 0;
                fetchLive({ silent: true });
              }
            }).catch(() => undefined);
          }
        }
        return;
      } catch {
        if (state.mode === 'live' && state.listings.length) return;
      }
    }
    if (await fetchSnapshot()) return;
    if (!silent && state.mode === 'loading') {
      state.mode = 'offline';
      render();
    }
  }

  async function loadData() {
    if (/^https?:$/.test(location.protocol)) {
      if (API_URL) {
        try {
          const seed = await fetchJson('/data/seed.json', {}, 6000);
          if (isValidSnapshot(seed) && seed.listings.length && !state.listings.length) {
            applySnapshot(seed, 'sample');
          }
        } catch {
          // Seed is optional; the live API is next.
        }
      }
      await fetchLive();
      if (state.mode !== 'loading') return;
    }
    // Static hosted build: no API configured, so the bundled live snapshot was the primary source.
    try {
      const seed = await fetchJson('/data/seed.json', {}, 6000);
      if (isValidSnapshot(seed)) {
        applySnapshot(seed, 'sample');
        return;
      }
    } catch {
      // Fall through.
    }
    state.mode = 'offline';
    render();
  }

  /* ---------- PWA ---------- */
  function registerPwa() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredPrompt = event;
      els.installBtn.hidden = false;
    });
    els.installBtn.addEventListener('click', async () => {
      if (!state.deferredPrompt) return;
      state.deferredPrompt.prompt();
      try {
        await state.deferredPrompt.userChoice;
      } catch {
        // Dismissed.
      }
      state.deferredPrompt = null;
      els.installBtn.hidden = true;
    });
    window.addEventListener('appinstalled', () => {
      els.installBtn.hidden = true;
      state.deferredPrompt = null;
      showToast('RoleRadar installed');
    });
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').then((registration) => {
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                showToast('RoleRadar updated — reopen to refresh');
              }
            });
          });
        }).catch((error) => console.warn('Service worker registration failed:', error));
      });
    }
  }

  /* ---------- Events ---------- */
  function bindEvents() {
    els.searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      state.q = els.searchInput.value.trim();
      if (state.q) {
        applyParsedQuery(state.q);
      } else {
        state.terms = [];
        state.ageMin = null;
        state.ageMax = null;
        state.understood = [];
      }
      state.savedOnly = false;
      renderAll();
      writeUrl();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      els.results.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    });

    let searchTimer = null;
    els.searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const value = els.searchInput.value.trim();
        if (value === '' && state.q !== '') {
          state.q = '';
          state.terms = [];
          state.ageMin = null;
          state.ageMax = null;
          state.understood = [];
          renderAll();
          writeUrl();
        } else if (value === '' && !state.q) {
          renderAll();
        }
      }, 180);
    });

    for (const chip of $$('.search-chips .chip')) {
      chip.addEventListener('click', () => {
        els.searchInput.value = chip.dataset.q || '';
        els.searchForm.requestSubmit();
      });
    }

    els.cards.addEventListener('click', (event) => {
      const saveButton = event.target.closest('[data-save-id]');
      if (saveButton) {
        event.preventDefault();
        event.stopPropagation();
        toggleSave(saveButton.dataset.saveId);
        return;
      }
      const main = event.target.closest('.card-main');
      if (main) openRole(main.dataset.id);
    });

    els.sortSelect.addEventListener('change', () => {
      state.sort = els.sortSelect.value;
      renderAll();
      writeUrl();
    });

    els.savedToggle.addEventListener('click', () => {
      state.savedOnly = !state.savedOnly;
      renderAll();
      writeUrl();
    });

    els.clearBtn.addEventListener('click', clearAll);
    els.emptyClear.addEventListener('click', () => {
      if (state.savedOnly && state.saved.size === 0) {
        state.savedOnly = false;
        state.city = 'all';
        state.lang = 'all';
        state.gender = 'all';
        state.format = 'all';
        state.terms = [];
        state.ageMin = null;
        state.ageMax = null;
        state.q = '';
        state.understood = [];
        els.searchInput.value = '';
        renderAll();
        writeUrl();
      } else {
        clearAll();
      }
    });

    els.howBtn.addEventListener('click', () => {
      if (!els.howDialog.open) els.howDialog.showModal();
      document.documentElement.classList.add('modal-open');
      const closer = $('.sheet-close', els.howDialog);
      if (closer) closer.focus({ preventScroll: true });
    });

    window.addEventListener('online', () => {
      render();
      fetchLive({ silent: false });
    });
    window.addEventListener('offline', () => {
      render();
    });
    window.addEventListener('popstate', () => {
      const roleId = readUrl();
      renderAll();
      if (roleId && state.listings.some((listing) => listing.id === roleId)) openRole(roleId, { pushUrl: false });
      else if (els.roleDialog.open) closeDialog(els.roleDialog);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.mode === 'live' && Date.now() - state.lastFetchAt > 5 * 60000) {
        fetchLive({ silent: true });
      }
    });
    setInterval(() => {
      if (state.mode === 'loading') return;
      updateStatus();
    }, 60000);
  }

  function cacheElements() {
    Object.assign(els, {
      offlineBanner: $('#offline-banner'),
      syncPill: $('#sync-pill'),
      syncText: $('#sync-text'),
      howBtn: $('#how-btn'),
      installBtn: $('#install-btn'),
      statActive: $('#stat-active'),
      statFresh: $('#stat-fresh'),
      statSources: $('#stat-sources'),
      statSynced: $('#stat-synced'),
      searchForm: $('#search-form'),
      searchInput: $('#search-input'),
      cityFilter: $('#city-filter'),
      langFilter: $('#lang-filter'),
      genderFilter: $('#gender-filter'),
      formatFilter: $('#format-filter'),
      sortSelect: $('#sort-select'),
      savedToggle: $('#saved-toggle'),
      savedCount: $('#saved-count'),
      clearBtn: $('#clear-btn'),
      understood: $('#understood'),
      results: $('#results'),
      resultsTitle: $('#results-title'),
      resultsNote: $('#results-note'),
      refreshingNote: $('#refreshing-note'),
      cards: $('#cards'),
      empty: $('#empty'),
      emptyTitle: $('#empty-title'),
      emptyText: $('#empty-text'),
      emptyClear: $('#empty-clear'),
      roleDialog: $('#role-dialog'),
      sheetBadges: $('#sheet-badges'),
      sheetBody: $('#sheet-body'),
      sheetFoot: $('#sheet-foot'),
      howDialog: $('#how-dialog'),
      toast: $('#toast'),
      footerEngine: $('#footer-engine'),
    });
  }

  function removeHostBadge() {
    document.querySelectorAll('qoder-sites-badge, #qoder-sites-watermark').forEach((node) => node.remove());
  }

  function suppressHostBadge() {
    removeHostBadge();
    document.addEventListener('DOMContentLoaded', removeHostBadge, { once: true });
    window.addEventListener('load', removeHostBadge, { once: true });
    if (typeof MutationObserver === 'function' && document.documentElement) {
      new MutationObserver(removeHostBadge).observe(document.documentElement, { childList: true });
    }
  }

  function init() {
    suppressHostBadge();
    cacheElements();
    loadSaved();
    buildFilters();
    wireDialogs();
    bindEvents();
    registerPwa();
    renderSkeleton();
    const initialRole = readUrl();
    render();
    updateStatus();
    loadData().then(() => {
      if (initialRole && state.listings.some((listing) => listing.id === initialRole)) {
        openRole(initialRole, { pushUrl: false });
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
