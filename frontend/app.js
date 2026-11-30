'use strict';

const state = {
    lists: [],
    listWords: [], // every word in the selected list
    words: [], // listWords filtered by the selected chapter
    listId: localStorage.getItem('listId') || 'all',
    direction: localStorage.getItem('direction') || 'nl-en',
    order: ['seq', 'alpha', 'smart'].includes(localStorage.getItem('order')) ? localStorage.getItem('order') : 'seq',
    chapter: localStorage.getItem('chapter') || 'all',
};

/* ---------- Helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, val] of Object.entries(props)) {
        if (val == null || val === false) continue;
        if (key === 'class') node.className = val;
        else if (key === 'text') node.textContent = val;
        else if (key === 'value' || key === 'checked') node[key] = val;
        else if (key.startsWith('on')) node.addEventListener(key.slice(2), val);
        else node.setAttribute(key, val === true ? '' : val);
    }
    for (const child of children.flat()) {
        if (child == null || child === false) continue;
        node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
}

let toastTimer;
function toast(message) {
    const t = $('#toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2500);
}

function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// Words answered wrong more often come up more often.
const weight = (w) => Math.max(0.5, 1 + w.incorrect * 2 - w.correct * 0.5);

function pickWord(words, avoidId) {
    const pool = words.length > 1 ? words.filter((w) => w.id !== avoidId) : words;
    const total = pool.reduce((sum, w) => sum + weight(w), 0);
    let r = Math.random() * total;
    for (const w of pool) {
        r -= weight(w);
        if (r <= 0) return w;
    }
    return pool[pool.length - 1];
}

const promptOf = (w) => (state.direction === 'nl-en' ? w.dutch : i18n.meaning(w));
const answerOf = (w) => (state.direction === 'nl-en' ? i18n.meaning(w) : w.dutch);
const langLabel = (dutch) => (dutch ? 'Nederlands' : i18n.meaningLanguage());

/* ---------- Word order ---------- */

const collator = new Intl.Collator('nl', { numeric: true, sensitivity: 'base' });
const byChapter = (a, b) => (a.chapter == null) - (b.chapter == null)
    || collator.compare(a.chapter ?? '', b.chapter ?? '');
const alphaKey = (w) => stripArticle(normalize(promptOf(w)));

// 'seq' follows the chapters, then the original list order; 'alpha' sorts by the prompt word.
// Outside its own deck, 'smart' (spaced repetition) shuffles.
function orderWords(words, order = state.order) {
    if (order === 'smart') return shuffle(words);
    if (order === 'alpha') return [...words].sort((a, b) => collator.compare(alphaKey(a), alphaKey(b)) || a.id - b.id);
    return [...words].sort((a, b) => byChapter(a, b) || a.id - b.id);
}

// Sequential/A–Z remember the last answered word per mode and selection, to continue there.
const resumes = () => state.order === 'seq' || state.order === 'alpha';
const resumeKey = (mode) => [mode, state.listId, state.chapter, state.order, state.direction].join('|');

function resumeMap() {
    try {
        return JSON.parse(localStorage.getItem('resume')) || {};
    } catch {
        return {};
    }
}

function rememberPosition(mode, word) {
    if (!resumes()) return;
    const map = resumeMap();
    if (word) map[resumeKey(mode)] = word.id; else delete map[resumeKey(mode)];
    localStorage.setItem('resume', JSON.stringify(map));
}

// Ordered words, starting right after the word last answered in this mode.
function resumeOrder(words, mode) {
    const seq = orderWords(words);
    if (!resumes()) return seq;
    const i = seq.findIndex((w) => w.id === resumeMap()[resumeKey(mode)]);
    return i < 0 ? seq : [...seq.slice(i + 1), ...seq.slice(0, i + 1)];
}

/* ---------- Smart order (spaced repetition, see srs in store.js) ---------- */

const byDue = (a, b) => a.due.localeCompare(b.due) || a.box - b.box;

// Words due today (most overdue first), then new words up to today's limit (plus `extraNew`).
function smartDeck(words, extraNew = 0) {
    const day = srs.today();
    const due = shuffle(words.filter((w) => srs.isDue(w, day))).sort(byDue);
    const fresh = orderWords(words.filter(srs.isNew), 'seq').slice(0, store.newLeftToday() + extraNew);
    return [...due, ...fresh];
}

// "Next review tomorrow (12 words)" for the caught-up screens.
function nextReviewText(words) {
    const day = srs.today();
    const upcoming = words.filter((w) => w.box > 0 && w.due > day).map((w) => w.due).sort();
    if (!upcoming.length) return '';
    const first = upcoming[0];
    const n = upcoming.filter((d) => d === first).length;
    const days = srs.daysBetween(day, first);
    const when = days === 1 ? tr('tomorrow') : tr('in {n} days', { n: days });
    return tr(n === 1 ? 'Next review {when} ({n} word).' : 'Next review {when} ({n} words).', { when, n });
}

// Quiz in Smart order: due words first, then new ones; afterwards weak words at random.
// The last few words are held back so a missed word returns after a short gap.
function smartPicker(words) {
    const recent = [];
    const gap = Math.min(3, words.length - 1);
    return () => {
        const day = srs.today();
        const free = words.filter((w) => !recent.includes(w.id));
        let w = free.filter((x) => srs.isDue(x, day)).sort(byDue)[0];
        if (!w && store.newLeftToday() > 0) w = orderWords(free.filter(srs.isNew), 'seq')[0];
        if (!w) w = pickWord(free.length ? free : words);
        recent.push(w.id);
        while (recent.length > gap) recent.shift();
        return w;
    };
}

// Smart follows the review schedule; Sequential and A–Z step through the list and wrap around.
function wordPicker(words, mode) {
    if (state.order === 'smart') return smartPicker(words);
    const seq = resumeOrder(words, mode);
    let i = -1;
    return () => seq[(i = (i + 1) % seq.length)];
}

/* ---------- Pronunciation ---------- */
// Natural-voice clips from an imported voice pack when available; otherwise the device's own
// Dutch voice (Safari on iPhone only exposes the basic "compact" voices to web apps).

const canSynth = 'speechSynthesis' in window;
let dutchVoice = null;
let activeSpeakBtn = null;

const cleanSpeech = (text) => text.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();

// Prefer high-quality Dutch voices (iOS Enhanced/Premium/Siri, Edge "Natural", Google),
// unless a voice was chosen on the Settings screen.
const dutchVoices = () => (canSynth ? speechSynthesis.getVoices().filter((v) => /^nl/i.test(v.lang)) : []);
let onVoicesChanged = null;

function pickDutchVoice() {
    const score = (v) => (/^nl[-_]NL/i.test(v.lang) ? 2 : 1)
        + (/natural|neural|online|google|premium|enhanced|siri/i.test(v.name) ? 5 : 0);
    const dutch = dutchVoices();
    const chosen = localStorage.getItem('voice');
    dutchVoice = dutch.find((v) => v.voiceURI === chosen)
        || dutch.sort((a, b) => score(b) - score(a))[0] || null;
    onVoicesChanged?.();
}

if (canSynth) {
    pickDutchVoice();
    speechSynthesis.addEventListener('voiceschanged', pickDutchVoice);
}

function setSpeaking(on) {
    activeSpeakBtn?.classList.toggle('speaking', on);
    if (!on) activeSpeakBtn = null;
}

// Natural-voice clips imported from a voice pack are played with an <audio> element.
const SILENT_WAV = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
const audio = new Audio();
let audioUrl = null;
let speakToken = 0;
let voicePackSize = 0;
let onVoicePackChanged = null; // the voice card's status updates when a pack finishes installing
audio.addEventListener('ended', () => setSpeaking(false));

const refreshVoicePack = () => audioStore.count()
    .then((n) => { voicePackSize = n; })
    .catch(() => { voicePackSize = 0; })
    .finally(() => onVoicePackChanged?.());

function stopSpeaking() {
    speakToken++;
    audio.pause();
    if (canSynth) speechSynthesis.cancel();
    setSpeaking(false);
}

function synthSpeak(t) {
    if (!canSynth) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance(t);
    u.lang = 'nl-NL';
    if (dutchVoice) u.voice = dutchVoice;
    u.rate = 0.85;
    u.onend = u.onerror = () => { if (synthSpeak.current === u) setSpeaking(false); };
    synthSpeak.current = u; // keep a reference so the utterance isn't garbage-collected mid-speech
    speechSynthesis.speak(u);
}

async function speak(text, btn = null) {
    const t = cleanSpeech(text);
    if (!t) return;
    stopSpeaking();
    const token = speakToken;
    activeSpeakBtn = btn;
    setSpeaking(true);
    let clip = null;
    if (voicePackSize) {
        try { clip = await audioStore.get(t); } catch { /* fall back to the device voice */ }
    }
    if (token !== speakToken) return; // something else started speaking meanwhile
    if (!clip) return synthSpeak(t);
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(new Blob([clip], { type: 'audio/mpeg' }));
    audio.src = audioUrl;
    audio.play().catch((err) => {
        if (token === speakToken && err.name !== 'AbortError') synthSpeak(t);
    });
}

// iOS only allows audio and speech after a user gesture; unlock both on the first tap.
{
    const unlock = () => {
        if (!audio.src) {
            audio.src = SILENT_WAV;
            audio.play().catch(() => { });
        }
        if (canSynth) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
        document.removeEventListener('touchend', unlock, true);
        document.removeEventListener('click', unlock, true);
    };
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('click', unlock, true);
}

// iPhone keeps a web app's audio (and its timers) running in the background, so Auto play would go
// on after the app is swiped away. Stop everything when the app is hidden, and unload the clip so it
// disappears from the Dynamic Island / lock screen.
let stopAuto = null; // set by the Cards screen
function stopAllSound() {
    stopAuto?.();
    stopSpeaking();
    audio.removeAttribute('src');
    audio.load();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopAllSound(); });
window.addEventListener('pagehide', stopAllSound);
// The pause button on the lock screen / Dynamic Island stops Auto play too.
if ('mediaSession' in navigator) {
    for (const action of ['pause', 'stop']) {
        try { navigator.mediaSession.setActionHandler(action, stopAllSound); } catch { /* not supported */ }
    }
}

const SPEAKER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor"/><path class="wave1" d="M15.5 8.5a5 5 0 0 1 0 7"/><path class="wave2" d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>';

function speakButton(getText, extraClass = '') {
    const btn = el('button', {
        class: `speak-btn ${extraClass}`.trim(), type: 'button', 'aria-label': tr('Play pronunciation'),
        onclick: (e) => { e.stopPropagation(); speak(getText(), btn); },
    });
    btn.innerHTML = SPEAKER_SVG;
    return btn;
}

function recordResult(word, correct) {
    try {
        store.recordResult(word.id, correct);
    } catch (e) { toast(e.message); }
    Object.assign(word, store.word(word.id)); // counts and the new review schedule
}

// Looks up (and saves) a word's example sentence; the sentence is '' when none exists. In Chinese
// the example comes with a Chinese translation when Tatoeba has one, else with the English one.
const exampleRequests = new Map();
function lookupExample(word, lang) {
    const key = `${word.id}|${lang}`;
    if (!exampleRequests.has(key)) {
        exampleRequests.set(key, findExample(word.dutch, lang)
            .then((found) => {
                const [nl, translation] = found || ['', ''];
                if (lang === 'cmn') {
                    Object.assign(word, { zh_example_nl: nl, zh_example: translation });
                    store.setChineseExample(word.id, nl, translation);
                } else {
                    Object.assign(word, { example_nl: nl, example_en: translation });
                    store.setExample(word.id, nl, translation);
                }
            })
            .catch(() => { /* offline or service down: try again next time */ })
            .finally(() => exampleRequests.delete(key)));
    }
    return exampleRequests.get(key);
}

async function loadExample(word) {
    const zh = i18n.lang === 'zh';
    if (zh && word.zh_example == null) await lookupExample(word, 'cmn');
    if (word.example_nl == null && !(zh && word.zh_example)) await lookupExample(word, 'eng');
    if (zh && !word.zh_example && word.example_nl) await translateExample(word);
    return word;
}

// No Chinese translation on Tatoeba: translate the Dutch example sentence with Google Translate.
function translateExample(word) {
    const key = `${word.id}|mt`;
    if (!exampleRequests.has(key)) {
        exampleRequests.set(key, machineTranslate([word.example_nl], 'nl')
            .then(([zh]) => {
                if (!zh) return;
                Object.assign(word, { zh_example_nl: word.example_nl, zh_example: zh });
                store.setChineseExample(word.id, word.example_nl, zh);
            })
            .catch(() => { /* offline or service down: try again next time */ })
            .finally(() => exampleRequests.delete(key)));
    }
    return exampleRequests.get(key);
}

// [Dutch sentence, translation] to show on the card.
function exampleOf(word) {
    if (i18n.lang === 'zh' && word.zh_example) return [word.zh_example_nl, word.zh_example];
    return [word.example_nl || '', word.example_en || ''];
}

/* ---------- Answer checking ---------- */

function normalize(s) {
    return s.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const stripArticle = (s) => s.replace(/^(de|het|een|the|a|an|to) /, '');

/* ---------- Data ---------- */

async function loadLists() {
    state.lists = store.lists();
    if (state.listId !== 'all' && !state.lists.some((l) => String(l.id) === state.listId)) {
        setList('all');
    }
    renderListSelect();
}

async function loadWords() {
    state.listWords = store.words(state.listId === 'all' ? null : Number(state.listId));
    const chapters = [...new Set(state.listWords.map((w) => w.chapter).filter(Boolean))].sort(collator.compare);
    if (state.chapter !== 'all' && !chapters.includes(state.chapter)) setChapter('all');
    state.words = state.chapter === 'all'
        ? state.listWords
        : state.listWords.filter((w) => w.chapter === state.chapter);
    renderChapterSelect(chapters);
}

function setList(id) {
    if (String(id) !== state.listId) setChapter('all');
    state.listId = String(id);
    localStorage.setItem('listId', state.listId);
}

function setChapter(chapter) {
    state.chapter = String(chapter);
    localStorage.setItem('chapter', state.chapter);
}

function renderChapterSelect(chapters) {
    const select = $('#chapter-select');
    const counts = new Map();
    for (const w of state.listWords) counts.set(w.chapter, (counts.get(w.chapter) || 0) + 1);
    // Numbered chapters read "Ch. 3"; named ones (like the demo list's) are shown as they are.
    const label = i18n.chapterLabel;
    select.replaceChildren(
        el('option', { value: 'all', text: tr('All chapters') }),
        ...chapters.map((c) => el('option', { value: c, text: `${label(c)} (${counts.get(c)})` })));
    select.value = state.chapter;
    select.hidden = !chapters.length;
}

function renderListSelect() {
    const total = state.lists.reduce((s, l) => s + l.word_count, 0);
    const select = $('#list-select');
    select.replaceChildren(
        el('option', { value: 'all', text: tr('All lists ({n})', { n: total }) }),
        ...state.lists.map((l) => el('option', { value: String(l.id), text: `${l.name} (${l.word_count})` }))
    );
    select.value = state.listId;
}

function renderDirection() {
    $('#direction-btn').textContent = state.direction === 'nl-en' ? i18n.direction('NL', 'EN') : i18n.direction('EN', 'NL');
    $('#order-select').value = state.order;
}

function emptyState(message) {
    return el('div', { class: 'card empty' },
        el('div', { class: 'empty-icon', text: '📚' }),
        el('p', { text: message }),
        el('a', { class: 'btn primary', href: '#settings' }, tr('Add words')));
}

// A word counts as learned once it has been answered right clearly more often than wrong.
const isLearned = (w) => w.correct - w.incorrect >= 2;

const progressBar = (fraction, extraClass = '') => el('div', { class: `progress ${extraClass}`.trim() },
    el('span', { style: `width:${Math.round(Math.min(1, Math.max(0, fraction)) * 100)}%` }));

/* ---------- Views ---------- */

async function renderLists(view) {
    await loadLists();
    if (!state.lists.length) {
        view.append(...[emptyState(tr('No vocabulary yet. Add words or restore a backup in Settings, or try a ready-made list below.')), demoCard()].filter(Boolean));
        return;
    }
    const words = store.words();
    const day = srs.today();
    const stats = new Map();
    for (const w of words) {
        const s = stats.get(w.list_id) || { total: 0, learned: 0, due: 0 };
        s.total++;
        if (isLearned(w)) s.learned++;
        if (srs.isDue(w, day)) s.due++;
        stats.set(w.list_id, s);
    }
    const learned = words.filter(isLearned).length;
    const due = words.filter((w) => srs.isDue(w, day)).length;

    const study = (id) => { setList(id); location.hash = '#cards'; };
    const browse = (id) => { setList(id); location.hash = '#words'; };
    const stat = (value, label) => el('div', { class: 'stat-tile' },
        el('strong', { text: String(value) }), el('span', { text: label }));

    view.append(el('section', { class: 'hero' },
        el('div', { class: 'hero-stats' },
            stat(words.length, tr('words')), stat(learned, tr('learned')), stat(due, tr('due today')), stat(state.lists.length, state.lists.length === 1 ? tr('list') : tr('lists'))),
        progressBar(words.length ? learned / words.length : 0, 'light'),
        el('button', { class: 'btn hero-btn', type: 'button', onclick: () => study('all') }, tr('Study all words'))));

    view.append(el('h2', { class: 'section-title', text: tr('Your lists') }));

    for (const list of state.lists) {
        const s = stats.get(list.id) || { total: 0, learned: 0, due: 0 };
        view.append(el('div', { class: 'list-card' },
            el('div', { class: 'list-top' },
                el('div', { class: 'avatar', style: `--hue:${(list.id * 67) % 360}`, text: list.name.trim()[0]?.toUpperCase() || '?' }),
                el('div', { class: 'info' },
                    el('div', { class: 'name', text: list.name }),
                    el('div', { class: 'muted', text: `${tr('{learned} / {total} learned', { learned: s.learned, total: list.word_count })}${s.due ? ` · ${tr('{n} due', { n: s.due })}` : ''} · ${list.created_at.slice(0, 10)}` })),
                el('button', {
                    class: 'icon-btn', type: 'button', 'aria-label': tr('Delete {name}', { name: list.name }),
                    onclick: () => {
                        if (!confirm(tr('Delete "{name}" and all its words?', { name: list.name }))) return;
                        try {
                            store.deleteList(list.id);
                            toast(tr('List deleted'));
                            router();
                        } catch (e) { toast(e.message); }
                    },
                }, '×')),
            progressBar(s.total ? s.learned / s.total : 0),
            el('div', { class: 'row' },
                el('button', { class: 'btn small', type: 'button', onclick: () => browse(list.id) }, tr('Words')),
                el('button', { class: 'btn small primary', type: 'button', onclick: () => study(list.id) }, tr('Study')))));
    }
    view.append(...[demoCard()].filter(Boolean));
}

async function renderSettings(view) {
    view.append(languageCard(), studyGuideCard(), el('h2', { class: 'section-title', text: tr('Add words') }));
    await renderUpload(view);
    view.append(el('h2', { class: 'section-title', text: tr('Preferences & data') }), cardColorCard(), voiceCard(), backupCard());
}

/* ---------- Language ---------- */

function languageCard() {
    const option = (id, label) => el('button', {
        class: 'swatch', type: 'button', 'aria-pressed': String(i18n.lang === id),
        onclick: async () => {
            if (i18n.lang === id) return;
            i18n.setLang(id);
            applyLanguage();
            if (id === 'zh') await fillChinese();
            router();
        },
    }, label);

    // Chinese mode: words without a Chinese meaning can be translated in one go (Google Translate).
    const missing = i18n.lang === 'zh' ? store.glossesWithoutChinese().length : 0;
    const translateBtn = el('button', { class: 'btn small primary', type: 'button', hidden: !missing }, tr('Translate the words without a Chinese meaning ({n})', { n: missing }));
    translateBtn.addEventListener('click', async () => {
        translateBtn.disabled = true;
        try {
            const n = await translateMissingWords((done, total) => {
                translateBtn.textContent = tr('Translating… {done} / {total}', { done, total });
            });
            toast(tr('Translated {n} words', { n }));
            router();
        } catch {
            toast(tr('Translation service not available. Try again later.'));
            translateBtn.disabled = false;
            translateBtn.textContent = tr('Translate the words without a Chinese meaning ({n})', { n: store.glossesWithoutChinese().length });
        }
    });
    return el('section', { class: 'card backup-card' },
        el('h2', { text: 'Language · 语言' }),
        el('p', { class: 'muted small-print', text: tr('Show the app and the word meanings in this language. Words without a Chinese meaning keep the English one.') }),
        el('div', { class: 'swatches' }, option('en', 'English'), option('zh', '中文')),
        missing ? el('p', { class: 'muted small-print', style: 'margin-top:14px', text: tr('Missing meanings and example translations can come from Google Translate (the words are sent to Google). They are machine translations and can be wrong.') }) : null,
        el('div', { class: 'row' }, translateBtn));
}

// Translates the English glosses of words without a Chinese meaning, in batches, and saves each batch.
async function translateMissingWords(onProgress) {
    const glosses = store.glossesWithoutChinese();
    const BATCH = 40;
    let translated = 0;
    for (let i = 0; i < glosses.length; i += BATCH) {
        const chunk = glosses.slice(i, i + BATCH);
        const out = await machineTranslate(chunk, 'en');
        translated += store.setChineseByGloss(Object.fromEntries(chunk.map((g, k) => [g, out[k]])));
        onProgress?.(Math.min(i + BATCH, glosses.length), glosses.length);
    }
    return translated;
}

// Static texts in index.html carry a data-i18n key; everything else is rebuilt by the router.
function applyLanguage() {
    document.documentElement.lang = i18n.lang === 'zh' ? 'zh-Hans' : 'en';
    document.title = tr('Woordjes – Dutch Vocabulary');
    for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = tr(node.dataset.i18n);
    for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', tr(node.dataset.i18nLabel));
    renderDirection();
}

function studyGuideCard() {
    const item = (title, text) => el('li', {}, el('strong', { text: `${title}: ` }), text);
    return el('section', { class: 'card backup-card' },
        el('h2', { text: tr('How to study') }),
        el('ul', { class: 'muted small-print' },
            item(tr('Sequential'), tr('go through a list in order to learn new words. ✓ Know it hides a word; ✗ Still learn keeps it for the next round.')),
            item(tr('Smart review'), tr('daily revision. Words come back after 1, 3, 7, 16, 35 and 90 days; a ✗ brings the word back today.')),
            item(tr('Tip'), tr('learn with Sequential, then do Smart review every day.'))));
}

/* ---------- Card color ---------- */

// [front, back] colors only for the swatch previews; the real palettes live in styles.css.
const CARD_COLORS = [
    { id: '', name: 'Orange', preview: ['#ffffff', '#ff6b00'] },
    { id: 'green', name: 'Green', preview: ['#eef6ea', '#d3e8ca'] },
    { id: 'blue', name: 'Blue', preview: ['#ecf3f8', '#cfe2ef'] },
    { id: 'sand', name: 'Sand', preview: ['#faf5e9', '#eee2c6'] },
    { id: 'lavender', name: 'Lavender', preview: ['#f3f0f8', '#ddd5ec'] },
    { id: 'gray', name: 'Gray', preview: ['#f2f2f0', '#dededa'] },
];

function applyCardColor(id) {
    if (id) document.documentElement.dataset.cardColor = id;
    else delete document.documentElement.dataset.cardColor;
}
applyCardColor(localStorage.getItem('cardColor') || '');

function cardColorCard() {
    const current = () => localStorage.getItem('cardColor') || '';
    const buttons = CARD_COLORS.map((c) => el('button', {
        class: 'swatch', type: 'button', 'aria-pressed': String(c.id === current()),
        onclick: () => {
            if (c.id) localStorage.setItem('cardColor', c.id); else localStorage.removeItem('cardColor');
            applyCardColor(c.id);
            buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(CARD_COLORS[i].id === c.id)));
        },
    },
    el('span', { class: 'swatch-dot', style: `background:linear-gradient(135deg, ${c.preview[0]} 50%, ${c.preview[1]} 50%)` }),
    tr(c.name)));

    return el('section', { class: 'card backup-card' },
        el('h2', { text: tr('Card color') }),
        el('p', { class: 'muted small-print', text: tr('Color of the flashcards and quiz questions. Soft colors are easier on the eyes.') }),
        el('div', { class: 'swatches' }, buttons));
}

/* ---------- Voice ---------- */

function voiceCard() {
    const select = el('select', { 'aria-label': tr('Dutch voice') });
    const testBtn = el('button', { class: 'btn small', type: 'button', onclick: () => speak('Goedemorgen! Hoe gaat het met je?', testBtn) }, tr('Test'));
    const fill = () => {
        const chosen = localStorage.getItem('voice') || '';
        const voices = dutchVoices();
        select.replaceChildren(
            el('option', { value: '', text: tr('Automatic') }),
            ...voices.map((v) => el('option', { value: v.voiceURI, text: `${v.name} (${v.lang})` })));
        select.value = voices.some((v) => v.voiceURI === chosen) ? chosen : '';
    };
    select.addEventListener('change', () => {
        if (select.value) localStorage.setItem('voice', select.value); else localStorage.removeItem('voice');
        pickDutchVoice();
        speak('Goedemorgen! Hoe gaat het met je?', testBtn);
    });
    onVoicesChanged = fill; // voices load asynchronously on iPhone
    fill();

    const packStatus = el('p', { class: 'muted small-print' });
    const packInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    const importBtn = el('button', { class: 'btn small', type: 'button', onclick: () => packInput.click() });
    const removeBtn = el('button', {
        class: 'btn small', type: 'button',
        onclick: async () => {
            if (!confirm(tr('Remove the natural voice pack from this device?'))) return;
            await audioStore.clear();
            localStorage.removeItem('voicePack');
            await refreshVoicePack();
            syncPack();
        },
    }, tr('Remove'));
    const syncPack = () => {
        packStatus.textContent = voicePackSize
            ? tr('Natural voice installed for {n} words. Other words use the voice above.', { n: voicePackSize })
            : tr('For a natural voice, import a voice pack made on a computer with tools/make_audio_pack.py.');
        importBtn.textContent = voicePackSize ? tr('Update voice pack') : tr('Import voice pack');
        removeBtn.hidden = !voicePackSize;
    };
    packInput.addEventListener('change', async () => {
        const file = packInput.files[0];
        packInput.value = '';
        if (!file) return;
        importBtn.disabled = true;
        packStatus.textContent = tr('Reading voice pack…');
        try {
            let pack;
            try {
                pack = JSON.parse(await file.text());
            } catch {
                throw new Error(tr('This is not a Woordjes voice pack'));
            }
            const n = await audioStore.importPack(pack, (done, total) => {
                packStatus.textContent = tr('Installing… {done} / {total}', { done, total });
            });
            await refreshVoicePack();
            toast(tr('Installed natural voice for {n} words', { n }));
        } catch (e) {
            toast(e.name === 'QuotaExceededError' ? tr('Not enough storage space on this device') : e.message);
        } finally {
            importBtn.disabled = false;
            syncPack();
        }
    });
    syncPack();
    onVoicePackChanged = syncPack;

    return el('section', { class: 'card backup-card' },
        el('h2', { text: tr('Dutch voice') }),
        el('p', {
            class: 'muted small-print', text: canSynth
                ? tr('Choose the voice used for pronunciation. iPhone only lets web apps use its basic voices, so Enhanced voices from Settings don\'t appear here.')
                : tr('This browser has no speech support.')
        }),
        el('div', { class: 'study-row' }, select, testBtn),
        el('div', { style: 'margin-top:14px' }, packStatus),
        el('div', { class: 'row' }, importBtn, removeBtn),
        packInput);
}

/* ---------- Built-in demo lists ---------- */

// Raise `version` after changing a list, so devices with an older copy are offered the update.
const DEMOS = [
    {
        name: 'Basic 100', version: 5, words: 'demo/basic-100.json', voice: 'demo/basic-100-voice.json',
        about: '100 everyday words in 7 chapters: numbers, colors, shapes, playground, animals, household, food & drink.',
    },
    {
        name: 'Verb 100', version: 1, words: 'demo/verb-100.json', voice: 'demo/verb-100-voice.json',
        about: '100 common verbs in 9 chapters, from modal verbs and daily routine to feelings, plus greetings.',
    },
    {
        name: 'Noun 100', version: 1, words: 'demo/noun-100.json', voice: 'demo/noun-100-voice.json',
        about: '100 everyday nouns with pictures in 7 chapters: body, clothes, nature & weather, transport, people, school & toys, town.',
    },
];

function demoVersions() {
    try {
        return JSON.parse(localStorage.getItem('demoVersions')) || {};
    } catch {
        return {};
    }
}

async function fetchJson(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(tr('Download failed ({status})', { status: res.status }));
    return res.json();
}

// Built-in lists get their Chinese meanings from demo/zh.json (also for lists added before it existed).
async function fillChinese() {
    try {
        store.setChinese((await fetchJson('demo/zh.json')).words);
    } catch { /* offline: English is shown until the next attempt */ }
}

// Adds (or replaces) a demo list, then installs its natural-voice clips in the background.
async function addDemoList(demo) {
    let backup;
    try {
        backup = await fetchJson(demo.words);
    } catch {
        throw new Error(tr('Could not download "{name}". Are you online?', { name: demo.name }));
    }
    store.importData(backup);
    await fillChinese();
    localStorage.setItem('demoVersions', JSON.stringify({ ...demoVersions(), [demo.name]: demo.version }));
    localStorage.setItem('demoAdded', '1');
    fetchJson(demo.voice)
        .then((pack) => audioStore.importPack(pack))
        .then(refreshVoicePack)
        .catch(() => { /* the device voice is used instead */ });
}

// New users start with the demo lists. Only once per device, so deleting them is respected.
async function addDemoOnFirstRun() {
    if (localStorage.getItem('demoAdded')) return;
    if (store.lists().length) {
        localStorage.setItem('demoAdded', '1'); // existing users can add them from the Lists screen
        return;
    }
    for (const demo of [...DEMOS].reverse()) await addDemoList(demo); // newest is listed first
}

// Offers demo lists that aren't on this device, and updates for older copies.
function demoCard() {
    const names = new Set(store.lists().map((l) => l.name));
    const versions = demoVersions();
    const items = DEMOS.map((demo) => {
        const installed = names.has(demo.name);
        // Copies from before versioning count as version 1.
        if (installed && (versions[demo.name] || 1) >= demo.version) return null;
        const btn = el('button', {
            class: 'btn small primary', type: 'button',
            onclick: async () => {
                if (installed && !confirm(tr('Replace "{name}" with the new version? Your progress on this list will be reset.', { name: demo.name }))) return;
                btn.disabled = true;
                try {
                    await addDemoList(demo);
                    toast(installed ? tr('Updated "{name}"', { name: demo.name }) : tr('Added "{name}"', { name: demo.name }));
                    router();
                } catch (e) {
                    toast(e.message);
                    btn.disabled = false;
                }
            },
        }, installed ? tr('Update {name}', { name: demo.name }) : tr('Add {name}', { name: demo.name }));
        return el('div', { class: 'demo-item' },
            el('strong', { text: installed ? `${demo.name} (${tr('new version')})` : demo.name }),
            el('p', { class: 'muted small-print', text: tr(demo.about) }),
            el('div', { class: 'row' }, btn));
    }).filter(Boolean);
    if (!items.length) return null;
    return el('section', { class: 'card backup-card' },
        el('h2', { text: tr('Demo lists') }),
        el('p', { class: 'muted small-print', text: tr('Ready-made lists with a natural Dutch voice.') }),
        ...items);
}

/* ---------- Backup ---------- */

function backupCard() {
    const fileInput = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        fileInput.value = '';
        if (!file) return;
        try {
            const backup = JSON.parse(await file.text());
            const names = (backup?.lists || []).map((l) => l?.name).filter(Boolean);
            const existing = new Set(store.lists().map((l) => l.name));
            const replaced = names.filter((n) => existing.has(n));
            if (replaced.length && !confirm(tr('Replace {what} (including progress) with the version from the backup?', { what: replaced.length === 1 ? `"${replaced[0]}"` : tr('{n} lists', { n: replaced.length }) }))) return;
            const { lists, words } = store.importData(backup);
            await fillChinese();
            toast(tr('Restored {lists} ({words} words)', { lists: tr(lists === 1 ? '{n} list' : '{n} lists', { n: lists }), words }));
            setList('all');
            router();
        } catch (e) {
            toast(e instanceof SyntaxError ? tr('This is not a Woordjes backup file') : e.message);
        }
    });

    return el('section', { class: 'card backup-card' },
        el('h2', { text: tr('Backup & restore') }),
        el('p', { class: 'muted small-print', text: tr('Your words and progress are stored only on this device. Save a backup now and then (e.g. to iCloud Drive) so you never lose them, or to move them to another phone.') }),
        el('div', { class: 'row' },
            el('button', { class: 'btn small', type: 'button', onclick: exportBackup }, tr('Save backup')),
            el('button', { class: 'btn small', type: 'button', onclick: () => fileInput.click() }, tr('Restore backup'))),
        fileInput);
}

async function exportBackup() {
    const json = JSON.stringify(store.exportData(), null, 1);
    const name = `woordjes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([json], name, { type: 'application/json' });
    // iPhone: the share sheet offers "Save to Files", AirDrop, etc.
    if (navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file], title: 'Woordjes backup' });
            return;
        } catch (e) {
            if (e.name === 'AbortError') return;
        }
    }
    const a = el('a', { href: URL.createObjectURL(file), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function renderUpload(view) {
    await loadLists();

    // --- PDF upload ---
    const fileInput = el('input', { type: 'file', accept: 'application/pdf,.pdf' });
    const status = el('p', { class: 'muted center' });
    const preview = el('section', { class: 'card', hidden: true });

    fileInput.addEventListener('change', async () => {
        const file = fileInput.files[0];
        if (!file) return;
        status.textContent = tr('Reading {name}…', { name: file.name });
        preview.hidden = true;
        try {
            if (file.size > 10 * 1024 * 1024) throw new Error(tr('PDF is larger than 10 MB'));
            const data = new Uint8Array(await file.arrayBuffer());
            if (new TextDecoder().decode(data.slice(0, 4)) !== '%PDF') throw new Error(tr('File is not a valid PDF'));
            const { extractPairs } = await import('./parser.js');
            let pairs;
            try {
                pairs = await extractPairs(data);
            } catch {
                throw new Error(tr('Could not read this PDF'));
            }
            if (!pairs.length) {
                throw new Error(tr("No word pairs found. Use one pair per line, e.g. 'de hond - the dog' or a two-column table. Scanned (image-only) PDFs are not supported."));
            }
            const name = file.name.replace(/\.pdf$/i, '').trim().slice(0, 100) || tr('Vocabulary');
            status.textContent = tr('Found {n} word pairs. Review them below.', { n: pairs.length });
            showPreview({ suggested_name: name, pairs });
        } catch (e) {
            status.textContent = e.message;
        } finally {
            fileInput.value = '';
        }
    });

    function showPreview({ suggested_name: name, pairs }) {
        const nameInput = el('input', { type: 'text', value: name, maxlength: '100', 'aria-label': tr('List name') });
        const hasChapters = pairs.some((p) => p.chapter);
        const rowClass = `preview-row${hasChapters ? ' with-chapter' : ''}`;
        const rows = el('div');
        const makeRow = (p) => el('div', { class: rowClass },
            el('input', { type: 'checkbox', checked: true, 'aria-label': tr('Include') }),
            el('input', { type: 'text', value: p.dutch, maxlength: '200', 'aria-label': 'Dutch' }),
            el('input', { type: 'text', value: p.english, maxlength: '200', 'aria-label': 'English' }),
            hasChapters ? el('input', { type: 'text', value: p.chapter || '', maxlength: '20', 'aria-label': tr('Chapter') }) : null);
        rows.append(...pairs.map(makeRow));

        const swap = () => {
            for (const row of rows.children) {
                const [, a, b] = row.querySelectorAll('input');
                [a.value, b.value] = [b.value, a.value];
            }
        };
        const toggleAll = () => {
            const boxes = [...rows.querySelectorAll('input[type="checkbox"]')];
            const allOn = boxes.every((b) => b.checked);
            boxes.forEach((b) => { b.checked = !allOn; });
        };
        const save = async (e) => {
            const btn = e.currentTarget;
            const selected = [...rows.children]
                .map((row) => row.querySelectorAll('input'))
                .filter(([box, nl, en]) => box.checked && nl.value.trim() && en.value.trim())
                .map(([, nl, en, ch]) => ({ dutch: nl.value.trim(), english: en.value.trim(), chapter: ch?.value.trim() || null }));
            if (!nameInput.value.trim()) return toast(tr('Please enter a list name'));
            if (!selected.length) return toast(tr('No words selected'));
            btn.disabled = true;
            try {
                const list = store.createList(nameInput.value.trim(), selected);
                toast(tr('Saved {n} words', { n: list.word_count }));
                setList(list.id);
                location.hash = '#words';
            } catch (err) {
                toast(err.message);
                btn.disabled = false;
            }
        };

        preview.replaceChildren(
            el('h2', { text: tr('Review words') }),
            el('div', { class: 'stack' },
                nameInput,
                el('div', { class: 'row' },
                    el('button', { class: 'btn small', type: 'button', onclick: swap }, tr('Swap columns')),
                    el('button', { class: 'btn small', type: 'button', onclick: toggleAll }, tr('Toggle all')))),
            el('div', { class: rowClass + ' preview-head' }, el('span'), el('span', { text: 'Dutch' }), el('span', { text: 'English' }),
                hasChapters ? el('span', { text: tr('Ch.') }) : null),
            rows,
            el('div', { style: 'margin-top:16px' },
                el('button', { class: 'btn primary', type: 'button', onclick: save }, tr('Save list'))));
        preview.hidden = false;
    }

    view.append(
        el('section', { class: 'card' },
            el('h2', { text: tr('Upload a PDF word list') }),
            el('label', { class: 'file-drop' },
                el('strong', { text: tr('Choose PDF') }),
                tr('One pair per line, e.g. "de hond – the dog", or a two-column table.'),
                fileInput),
            status),
        preview,
        renderManualAdd());
}

function renderManualAdd() {
    const listSelect = el('select', { 'aria-label': tr('List') },
        ...state.lists.map((l) => el('option', { value: String(l.id), text: l.name })),
        el('option', { value: 'new', text: tr('+ New list…') }));
    if (state.lists.some((l) => String(l.id) === state.listId)) listSelect.value = state.listId;
    const newName = el('input', { type: 'text', placeholder: tr('New list name'), maxlength: '100' });
    const nl = el('input', { type: 'text', placeholder: tr('Dutch (e.g. de hond)'), maxlength: '200', autocapitalize: 'off' });
    const en = el('input', { type: 'text', placeholder: tr('English (e.g. the dog)'), maxlength: '200', autocapitalize: 'off' });
    const zh = el('input', { type: 'text', placeholder: tr('Chinese (optional, e.g. 狗)'), maxlength: '200', autocapitalize: 'off', hidden: i18n.lang !== 'zh' });
    const ch = el('input', { type: 'text', placeholder: tr('Chapter (optional)'), maxlength: '20', autocapitalize: 'off' });
    const syncNew = () => { newName.hidden = listSelect.value !== 'new'; };
    listSelect.addEventListener('change', syncNew);
    syncNew();

    const form = el('form', { class: 'stack' }, listSelect, newName, nl, en, zh, ch,
        el('button', { class: 'btn primary', type: 'submit' }, tr('Add word')));

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pair = { dutch: nl.value.trim(), english: en.value.trim(), chinese: zh.value.trim() || null, chapter: ch.value.trim() || null };
        if (!pair.dutch || !pair.english) return toast(tr('Enter both Dutch and English'));
        try {
            if (listSelect.value === 'new') {
                const name = newName.value.trim();
                if (!name) return toast(tr('Enter a list name'));
                const list = store.createList(name, [pair]);
                setList(list.id);
                await loadLists();
                listSelect.prepend(el('option', { value: String(list.id), text: list.name }));
                listSelect.value = String(list.id);
                newName.value = '';
                syncNew();
            } else {
                store.addWord(Number(listSelect.value), pair);
            }
            toast(tr('Added "{name}"', { name: pair.dutch }));
            nl.value = '';
            en.value = '';
            zh.value = '';
            nl.focus();
        } catch (err) { toast(err.message); }
    });

    return el('section', { class: 'card' }, el('h2', { text: tr('Add a word manually') }), form);
}

async function renderWords(view) {
    await loadLists();
    await loadWords();
    if (!state.words.length) {
        view.append(emptyState(tr('This list has no words yet.')));
        return;
    }
    const search = el('input', { type: 'search', placeholder: tr('Search…'), autocapitalize: 'off' });
    const container = el('div');
    const count = el('h2');
    // Shuffling a word list isn't useful to browse, so Smart shows it sequentially here.
    let words = orderWords(state.words, resumes() ? state.order : 'seq');

    const draw = () => {
        const q = normalize(search.value);
        const shown = q
            ? words.filter((w) => normalize(w.dutch).includes(q) || normalize(i18n.meaning(w)).includes(q) || normalize(w.english).includes(q))
            : words;
        count.textContent = tr('{n} words', { n: shown.length });
        container.replaceChildren(...shown.map((w) => el('div', { class: 'word-row' },
            speakButton(() => w.dutch, 'small'),
            el('div', { class: 'texts' },
                el('span', { class: 'nl', text: w.dutch }),
                el('span', { class: 'en', text: i18n.meaning(w) })),
            w.chapter ? el('span', { class: 'chapter-tag', title: tr('Chapter {name}', { name: w.chapter }), text: tr('Ch {name}', { name: w.chapter }) }) : null,
            el('span', { class: `dot ${isLearned(w) ? 'learned' : w.incorrect > w.correct ? 'weak' : ''}`, title: tr('{right} right · {wrong} wrong', { right: w.correct, wrong: w.incorrect }) }),
            el('button', {
                class: 'icon-btn', type: 'button', 'aria-label': tr('Delete {name}', { name: w.dutch }),
                onclick: () => {
                    try {
                        store.deleteWord(w.id);
                        words = words.filter((x) => x.id !== w.id);
                        draw();
                    } catch (e) { toast(e.message); }
                },
            }, '×'))));
    };
    search.addEventListener('input', draw);
    draw();
    view.append(el('section', { class: 'card' }, count, search, el('div', { style: 'margin-top:8px' }, container)));
}

const AUTO_PAUSE_MS = 3000;
const RELEARN_GAP = 4; // a missed card returns after this many other cards (Smart order)
let autoTimer = null;

async function renderCards(view) {
    await loadLists();
    await loadWords();
    if (!state.words.length) {
        view.append(emptyState(tr('No words to study yet.')));
        return;
    }

    // Known words are skipped; a "review" round shows them too. In Smart order the deck holds
    // the words due today plus new ones, and a missed word comes back a few cards later.
    let deck = [];
    let index = 0;
    let missed = [];
    let tracking = true; // remember the position (not in "practice missed" rounds)
    const smart = state.order === 'smart';

    const frontLabel = el('span', { class: 'face-label' });
    const backLabel = el('span', { class: 'face-label' });
    const frontWord = el('span', { class: 'face-word' });
    const backWord = el('span', { class: 'face-word' });
    const exampleNl = el('span', { class: 'example-nl', lang: 'nl' });
    const exampleEn = el('span', { class: 'example-en' });
    const backExample = el('div', { class: 'face-example', hidden: true }, exampleNl, exampleEn);
    const backPicture = el('div', { class: 'face-picture', hidden: true });
    const front = el('div', { class: 'face front' }, frontLabel, frontWord);
    const back = el('div', { class: 'face back' }, backLabel, backPicture, backWord, backExample);
    let backWordId = null;
    const renderExample = (w) => {
        if (w.id !== backWordId) return; // the card moved on meanwhile
        const [nl, translation] = exampleOf(w);
        exampleNl.textContent = nl;
        exampleEn.textContent = translation;
        backExample.hidden = !nl;
    };
    const isFlipped = () => card.classList.contains('flipped');
    // In EN → NL mode the speaker would give the answer away, so it appears after flipping.
    const syncSpeaker = () => { cardSpeaker.hidden = state.direction === 'en-nl' && !isFlipped(); };
    const flip = () => {
        card.classList.toggle('flipped');
        syncSpeaker();
        speak(deck[index].dutch, cardSpeaker);
    };
    const tapFlip = () => { flip(); if (autoOn) scheduleAuto(); };
    const card = el('div', {
        class: 'flashcard', role: 'button', tabindex: '0', 'aria-label': tr('Flip card'),
        onclick: tapFlip,
        onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tapFlip(); } },
    }, el('div', { class: 'flashcard-inner' }, front, back));

    // Auto play: flip the card (pronouncing it again), pause, then move on without marking the word.
    let autoOn = false;
    const autoBtn = el('button', { class: 'btn auto-btn', type: 'button', 'aria-pressed': 'false', onclick: () => setAuto(!autoOn) });
    const hint = el('p', { class: 'hint' });
    function setAuto(on) {
        autoOn = on;
        clearTimeout(autoTimer);
        autoBtn.textContent = on ? tr('⏸ Stop') : tr('▶ Auto');
        autoBtn.setAttribute('aria-pressed', String(on));
        autoBtn.classList.toggle('primary', on);
        hint.textContent = on ? tr('Auto play: cards advance by themselves') : tr('Tap to flip · swipe for next or previous');
        if (on) scheduleAuto();
    }
    stopAuto = () => setAuto(false);
    function scheduleAuto() {
        clearTimeout(autoTimer);
        autoTimer = setTimeout(autoStep, AUTO_PAUSE_MS);
    }
    function autoStep() {
        if (document.hidden) return setAuto(false); // never keep playing in the background
        if (!isFlipped()) {
            flip();
        } else {
            if (tracking) rememberPosition('cards', deck[index]);
            index = (index + 1) % deck.length; // loop through the deck until stopped
            show();
        }
        scheduleAuto();
    }
    const cardSpeaker = speakButton(() => deck[index].dutch, 'on-card');
    const wrap = el('div', { class: 'flashcard-wrap' }, card, cardSpeaker);

    // Swipe left for the next card, right for the previous one (without marking the word).
    const SWIPE_MIN = 50;
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let touch = null;
    let sliding = false;
    const setWrap = (transform, transition = 'none', opacity = '') => {
        Object.assign(wrap.style, { transform, transition, opacity });
    };
    const snapBack = () => setWrap('', 'transform .2s ease-out');
    function go(step) {
        if (sliding) return;
        if (index + step < 0) return snapBack(); // already at the first card
        if (step > 0 && tracking) rememberPosition('cards', deck[index]);
        index = (index + step) % deck.length; // past the last card, start again (as Auto does)
        if (autoOn) scheduleAuto();
        if (reduceMotion.matches) {
            setWrap('');
            return show();
        }
        sliding = true;
        setWrap(`translateX(${step > 0 ? -110 : 110}%)`, 'transform .16s ease-in, opacity .16s', '0');
        setTimeout(() => {
            card.classList.add('instant'); // skip the flip-back animation while off-screen
            show();
            setWrap(`translateX(${step > 0 ? 110 : -110}%)`, 'none', '0');
            void wrap.offsetWidth; // apply the start position before sliding in
            card.classList.remove('instant');
            setWrap('', 'transform .2s ease-out, opacity .2s');
            sliding = false;
        }, 160);
    }
    wrap.addEventListener('touchstart', (e) => {
        touch = e.touches.length === 1 && !sliding
            ? { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, horizontal: null }
            : null;
    }, { passive: true });
    wrap.addEventListener('touchmove', (e) => {
        if (!touch) return;
        if (e.touches.length !== 1) { touch = null; return snapBack(); }
        const dx = e.touches[0].clientX - touch.x;
        const dy = e.touches[0].clientY - touch.y;
        if (touch.horizontal === null && Math.hypot(dx, dy) > 10) touch.horizontal = Math.abs(dx) > Math.abs(dy);
        if (!touch.horizontal) return;
        touch.dx = dx;
        setWrap(`translateX(${dx}px) rotate(${dx / 40}deg)`);
    }, { passive: true });
    wrap.addEventListener('touchend', (e) => {
        if (!touch) return;
        const { dx, horizontal } = touch;
        touch = null;
        if (!horizontal) return; // a tap: let the click flip the card
        if (e.cancelable) e.preventDefault(); // a swipe shouldn't also flip the card or play the speaker
        if (dx <= -SWIPE_MIN) go(1);
        else if (dx >= SWIPE_MIN) go(-1);
        else snapBack();
    });
    wrap.addEventListener('touchcancel', () => { touch = null; snapBack(); });
    // Arrow keys do the same on a computer.
    const onKey = (e) => {
        if (!wrap.isConnected) return document.removeEventListener('keydown', onKey);
        if (study.hidden || e.target.closest('input, select, textarea')) return;
        if (e.key === 'ArrowRight') go(1);
        else if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);

    const progress = el('div', { class: 'progress' }, el('span'));
    const counter = el('span', { class: 'muted' });
    const study = el('div', { class: 'study-fill' },
        el('div', { class: 'progress-head' }, progress, counter),
        wrap,
        hint,
        el('div', { class: 'row card-actions' },
            el('button', { class: 'btn danger-soft', type: 'button', onclick: () => next(false) }, tr('✗  Still learn')),
            autoBtn,
            el('button', { class: 'btn success', type: 'button', onclick: () => next(true) }, tr('✓  Know it'))));
    const summary = el('div', { class: 'card center summary', hidden: true });

    function show() {
        const w = deck[index];
        const wasFlipped = isFlipped();
        const nlFirst = state.direction === 'nl-en';
        card.classList.remove('flipped');
        syncSpeaker();
        frontLabel.textContent = langLabel(nlFirst);
        frontWord.textContent = promptOf(w);
        // Delay the back so the next answer isn't visible while the card flips back.
        setTimeout(() => {
            backLabel.textContent = langLabel(!nlFirst);
            backWord.textContent = answerOf(w);
            backPicture.innerHTML = pictureFor(w.dutch); // pictures.js returns trusted, built-in markup
            backPicture.hidden = !backPicture.innerHTML;
            backWordId = w.id;
            renderExample(w);
        }, wasFlipped ? 250 : 0);
        loadExample(w).then(renderExample);
        if (smart) {
            const fresh = deck.slice(index).filter(srs.isNew).length;
            counter.textContent = `${index + 1} / ${deck.length}` + (fresh ? ` · ${tr('{n} new', { n: fresh })}` : '');
        } else {
            const hidden = state.words.filter((x) => x.known).length;
            counter.textContent = `${index + 1} / ${deck.length}` + (reviewing || !hidden ? '' : ` · ${tr('{n} known', { n: hidden })}`);
        }
        progress.firstChild.style.width = `${(index / deck.length) * 100}%`;
        if (nlFirst) speak(w.dutch, cardSpeaker);
        if (deck[index + 1]) loadExample(deck[index + 1]);
    }

    function next(known) {
        const w = deck[index];
        recordResult(w, known);
        if (tracking) rememberPosition('cards', w);
        if (!known && !missed.includes(w)) missed.push(w);
        if (!known && smart) deck.splice(Math.min(deck.length, index + 1 + RELEARN_GAP), 0, w);
        index++;
        if (index < deck.length) {
            show();
            if (autoOn) scheduleAuto();
            return;
        }
        finish();
    }

    function finish() {
        setAuto(false);
        stopSpeaking();
        study.hidden = true;
        if (tracking) rememberPosition('cards', null); // next round starts at the beginning
        const total = new Set(deck).size; // Smart decks repeat missed words
        const knew = total - missed.length;
        const pct = Math.round((knew / total) * 100);
        const left = state.words.filter((x) => !x.known).length;
        const freshLeft = state.words.filter(srs.isNew).length;
        const more = Math.min(srs.NEW_PER_DAY, freshLeft);
        summary.replaceChildren(
            el('div', { class: 'ring', style: `--p:${pct}` }, el('span', { text: `${pct}%` })),
            el('h2', { text: pct === 100 ? tr('Perfect! Goed gedaan!') : tr('Round complete!') }),
            el('p', { class: 'muted', text: tr(smart ? 'You knew {knew} of {total} words the first time.' : 'You knew {knew} of {total} words.', { knew, total }) }),
            smart ? el('p', { class: 'muted', text: nextReviewText(state.words) }) : null,
            el('div', { class: 'stack' },
                missed.length ? el('button', { class: 'btn primary', type: 'button', onclick: () => start(missed, { track: false }) }, tr('Practice {n} missed', { n: missed.length })) : null,
                smart && more ? el('button', { class: 'btn', type: 'button', onclick: () => start(null, { extraNew: more }) }, tr('Learn {n} more new words', { n: more })) : null,
                !smart && left ? el('button', { class: 'btn', type: 'button', onclick: () => start() }, tr('Continue with {n} words to learn', { n: left })) : null,
                el('button', { class: 'btn', type: 'button', onclick: () => start(state.words, { review: true }) }, tr('Review all {n} words', { n: state.words.length }))));
        summary.hidden = false;
    }

    // Smart order with nothing due and no new words left for today.
    function caughtUp() {
        setAuto(false);
        study.hidden = true;
        const freshLeft = state.words.filter(srs.isNew).length;
        const more = Math.min(srs.NEW_PER_DAY, freshLeft);
        summary.replaceChildren(
            el('div', { class: 'empty-icon', text: '🎉' }),
            el('h2', { text: tr('All caught up!') }),
            el('p', { class: 'muted', text: [
                freshLeft ? tr("No reviews due, and you've had today's {n} new words.", { n: srs.NEW_PER_DAY }) : tr('No reviews due.'),
                nextReviewText(state.words),
            ].filter(Boolean).join(' ') }),
            el('div', { class: 'stack' },
                more ? el('button', { class: 'btn primary', type: 'button', onclick: () => start(null, { extraNew: more }) }, tr('Learn {n} more new words', { n: more })) : null,
                el('button', { class: 'btn', type: 'button', onclick: () => start(state.words, { review: true }) }, tr('Review all {n} words', { n: state.words.length }))));
        summary.hidden = false;
    }

    function allKnown() {
        setAuto(false);
        study.hidden = true;
        summary.replaceChildren(
            el('div', { class: 'empty-icon', text: '🎉' }),
            el('h2', { text: tr('You know all these words!') }),
            el('p', { class: 'muted', text: tr('All {n} words here are marked "Know it". Review them, or pick another list or chapter.', { n: state.words.length }) }),
            el('button', { class: 'btn primary', type: 'button', onclick: () => start(state.words, { review: true }) }, tr('Review all {n} words', { n: state.words.length })));
        summary.hidden = false;
    }

    let reviewing = false;
    function start(words = null, { track = true, review = false, extraNew = 0 } = {}) {
        tracking = track && !review;
        reviewing = review;
        if (words) {
            deck = tracking ? resumeOrder(words, 'cards') : orderWords(words);
        } else if (smart) {
            deck = smartDeck(state.words, extraNew);
        } else {
            deck = resumeOrder(state.words, 'cards').filter((w) => !w.known);
        }
        index = 0;
        missed = [];
        setAuto(false);
        if (!deck.length) return smart ? caughtUp() : allKnown();
        summary.hidden = true;
        study.hidden = false;
        show();
    }

    view.append(study, summary);
    start();
}

function scoreline() {
    const scoreEl = el('span', { class: 'pill' });
    const streakEl = el('span', { class: 'pill streak' });
    const node = el('div', { class: 'scoreline' }, scoreEl, streakEl);
    let correct = 0;
    let total = 0;
    let streak = 0;
    const update = () => {
        scoreEl.textContent = `✓ ${correct} / ${total}`;
        streakEl.textContent = tr('🔥 {n} in a row', { n: streak });
        streakEl.hidden = streak < 2;
    };
    update();
    return {
        node,
        add(ok) { total++; if (ok) { correct++; streak++; } else streak = 0; update(); },
    };
}

// The question with its language label and a speaker for the Dutch word.
function promptBox() {
    let word = null;
    const label = el('span', { class: 'face-label' });
    const text = el('div', { class: 'prompt' });
    const speaker = speakButton(() => word.dutch, 'on-prompt');
    return {
        node: el('div', { class: 'prompt-box' }, label, text, speaker),
        speaker,
        set(w) {
            word = w;
            const nlFirst = state.direction === 'nl-en';
            label.textContent = langLabel(nlFirst);
            text.textContent = promptOf(w);
            speaker.hidden = !nlFirst; // hidden until answered in EN → NL mode
            if (nlFirst) speak(w.dutch, speaker);
        },
        answered() {
            speaker.hidden = false;
            if (state.direction === 'en-nl') speak(word.dutch, speaker);
        },
    };
}

async function renderMC(view) {
    await loadLists();
    await loadWords();
    if (!state.words.length || state.listWords.length < 2) {
        view.append(emptyState(tr('Multiple choice needs at least 2 words.')));
        return;
    }

    const score = scoreline();
    const prompt = promptBox();
    const options = el('div', { class: 'options' });
    const feedback = el('p', { class: 'feedback' });
    const nextBtn = el('button', { class: 'btn primary', type: 'button', hidden: true, onclick: ask }, tr('Next →'));
    const nextWord = wordPicker(state.words, 'mc');
    // Small chapters borrow wrong answers from the rest of the list.
    const distractorPool = state.words.length >= 4 ? state.words : state.listWords;

    function ask() {
        const word = nextWord();
        const answer = answerOf(word);
        const distractors = shuffle([...new Set(
            distractorPool.filter((w) => w.id !== word.id).map(answerOf)
        )].filter((a) => normalize(a) !== normalize(answer))).slice(0, 3);

        prompt.set(word);
        feedback.textContent = '';
        feedback.className = 'feedback';
        nextBtn.hidden = true;

        options.replaceChildren(...shuffle([answer, ...distractors]).map((choice, i) => el('button', {
            class: 'option', type: 'button', 'data-correct': choice === answer ? '1' : null,
            onclick: (e) => {
                const ok = choice === answer;
                for (const b of options.children) {
                    b.disabled = true;
                    if (b.dataset.correct) b.classList.add('correct');
                }
                if (!ok) e.currentTarget.classList.add('wrong');
                feedback.textContent = ok ? tr('Goed zo! Correct.') : tr('Correct answer: {answer}', { answer });
                feedback.className = `feedback ${ok ? 'ok' : 'bad'}`;
                score.add(ok);
                recordResult(word, ok);
                rememberPosition('mc', word);
                prompt.answered();
                nextBtn.hidden = false;
            },
        }, el('span', { class: 'letter', text: 'ABCD'[i] }), el('span', { text: choice }))));
    }

    view.append(el('section', { class: 'card quiz' }, score.node, prompt.node, options, feedback, nextBtn));
    ask();
}

/* ---------- Router ---------- */

const routes = {
    lists: { title: 'Woordjes', render: renderLists },
    settings: { title: 'Settings', render: renderSettings },
    words: { title: 'Words', render: renderWords, study: true },
    cards: { title: 'Flashcards', render: renderCards, study: true },
    mc: { title: 'Multiple choice', render: renderMC, study: true },
};

let renderToken = 0;

async function router() {
    const name = routes[location.hash.slice(1)] ? location.hash.slice(1) : 'lists';
    const route = routes[name];
    const token = ++renderToken;
    stopSpeaking();
    clearTimeout(autoTimer);
    stopAuto = null;

    document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === name));
    $('#title').textContent = tr(route.title);
    document.body.classList.toggle('fill-screen', name === 'cards');
    $('#study-bar').hidden = !route.study;
    renderDirection();

    const container = el('div');
    try {
        await route.render(container);
    } catch (e) {
        container.replaceChildren(el('div', { class: 'card error', text: e.message }));
    }
    if (token !== renderToken) return; // a newer navigation started meanwhile
    $('#view').replaceChildren(container);
    window.scrollTo(0, 0);
}

$('#list-select').addEventListener('change', (e) => {
    setList(e.target.value);
    router();
});

$('#direction-btn').addEventListener('click', () => {
    state.direction = state.direction === 'nl-en' ? 'en-nl' : 'nl-en';
    localStorage.setItem('direction', state.direction);
    router();
});

$('#order-select').addEventListener('change', (e) => {
    state.order = e.target.value;
    localStorage.setItem('order', state.order);
    router();
});

$('#chapter-select').addEventListener('change', (e) => {
    setChapter(e.target.value);
    router();
});

window.addEventListener('hashchange', router);
applyLanguage();
if (i18n.lang === 'zh') fillChinese();
addDemoOnFirstRun().catch(() => { }).then(refreshVoicePack).finally(router);

// Ask the browser not to clear this app's data when storage runs low.
navigator.storage?.persist?.().catch(() => { });

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { }));
}
