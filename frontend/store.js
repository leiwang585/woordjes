'use strict';

/* ---------- Spaced repetition (Leitner boxes) ---------- */
// box 0 = new, 1 = learning (again later today), 2–7 = reviewed after INTERVALS[box] days.
// `due` is a local date 'YYYY-MM-DD'; `first_seen` is the day a word was first answered.

const srs = (() => {
    const INTERVALS = [0, 0, 1, 3, 7, 16, 35, 90];
    const MAX_BOX = INTERVALS.length - 1;
    const NEW_PER_DAY = 20;
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = () => fmt(new Date());
    const addDays = (day, n) => {
        const [y, m, d] = day.split('-').map(Number);
        return fmt(new Date(y, m - 1, d + n));
    };
    const daysBetween = (from, to) => {
        const t = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
        return Math.round((t(to) - t(from)) / 86400000);
    };
    const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
    // ±10% spread so words learned together don't all come back on the same day.
    const jitter = (days) => (days < 3 ? days : Math.round(days * (0.9 + Math.random() * 0.2)));

    return {
        MAX_BOX, NEW_PER_DAY, today, addDays, daysBetween, isDay,
        isNew: (w) => !w.box,
        isDue: (w, day = today()) => w.box > 0 && w.due <= day,

        // Right: one box up (new words go straight to box 2). Wrong: back to box 1, due today.
        // Answering a word early (before it's due) right keeps its schedule, so cramming can't
        // push a word up several boxes in one day.
        next(w, correct, day = today()) {
            const box = w.box || 0;
            if (!correct) return { box: 1, due: day };
            if (box >= 2 && w.due > day) return { box, due: w.due };
            const nextBox = Math.min(MAX_BOX, Math.max(2, box + 1));
            return { box: nextBox, due: addDays(day, jitter(INTERVALS[nextBox])) };
        },

        // Schedule for words saved before spaced repetition existed.
        initial(w, day = today()) {
            if (Number.isInteger(w.box) && w.box >= 0 && w.box <= MAX_BOX && (w.box === 0 || isDay(w.due))) {
                return { box: w.box, due: w.box ? w.due : null, first_seen: isDay(w.first_seen) ? w.first_seen : null };
            }
            if (w.known) return { box: 2, due: addDays(day, Math.floor(Math.random() * 4)), first_seen: null };
            if (w.correct || w.incorrect) return { box: 1, due: day, first_seen: null };
            return { box: 0, due: null, first_seen: null };
        },
    };
})();

/* All data lives on this device, in localStorage. No server is involved. */

// The English gloss to translate. A trailing article moves to the front ("soap, the" -> "the soap"),
// which tells the translator it is a noun.
const glossOf = (english) => english.trim().replace(/^(.+?),\s*(the|a|an)$/i, '$2 $1');

const store = (() => {
    const KEY = 'woordjes-data';
    const MAX_TEXT = 200;
    let data = load();

    function load() {
        try {
            const d = JSON.parse(localStorage.getItem(KEY));
            if (d && Array.isArray(d.lists) && Array.isArray(d.words)) {
                // Older data had no "known" flag: count words answered right more often than wrong.
                for (const w of d.words) if (typeof w.known !== 'boolean') w.known = w.correct > w.incorrect;
                const missing = d.words.filter((w) => w.box === undefined);
                for (const w of d.words) Object.assign(w, srs.initial(w));
                if (missing.length) {
                    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* saved with the next change */ }
                }
                return d;
            }
        } catch { /* corrupt or missing: start empty */ }
        return { version: 1, nextId: 1, lists: [], words: [] };
    }

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(data));
        } catch {
            throw new Error(tr('Could not save: the storage on this device is full.'));
        }
    }

    const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
    const newId = () => data.nextId++;
    const text = (s) => String(s ?? '').trim().slice(0, MAX_TEXT);
    const chapterOf = (c) => String(c ?? '').trim().slice(0, 20) || null;
    const count = (n) => Math.max(0, Math.floor(Number(n) || 0));
    const optional = (s) => (s == null ? null : String(s));
    const findWord = (id) => data.words.find((w) => w.id === id);

    function insertWords(listId, pairs) {
        let added = 0;
        for (const p of pairs) {
            const dutch = text(p.dutch);
            const english = text(p.english);
            if (!dutch || !english) continue;
            const correct = count(p.correct);
            const incorrect = count(p.incorrect);
            const known = typeof p.known === 'boolean' ? p.known : correct > incorrect;
            data.words.push({
                id: newId(), list_id: listId, dutch, english, chapter: chapterOf(p.chapter),
                example_nl: optional(p.example_nl), example_en: optional(p.example_en),
                chinese: text(p.chinese) || null,
                zh_example_nl: optional(p.zh_example_nl), zh_example: optional(p.zh_example),
                correct, incorrect, known,
                ...srs.initial({ box: p.box, due: p.due, first_seen: p.first_seen, known, correct, incorrect }),
            });
            added++;
        }
        return added;
    }

    return {
        lists() {
            const counts = new Map();
            for (const w of data.words) counts.set(w.list_id, (counts.get(w.list_id) || 0) + 1);
            return data.lists
                .map((l) => ({ ...l, word_count: counts.get(l.id) || 0 }))
                .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
        },

        // Copies, so callers can't accidentally change stored data.
        words(listId = null) {
            return data.words
                .filter((w) => listId == null || w.list_id === listId)
                .map((w) => ({ ...w }));
        },

        word(id) {
            const w = findWord(id);
            return w ? { ...w } : null;
        },

        // New words still allowed today (across all lists).
        newLeftToday() {
            const day = srs.today();
            return Math.max(0, srs.NEW_PER_DAY - data.words.filter((w) => w.first_seen === day).length);
        },

        createList(name, pairs = []) {
            name = String(name ?? '').trim().slice(0, 100);
            if (!name) throw new Error(tr('Please enter a list name'));
            const list = { id: newId(), name, created_at: now() };
            data.lists.push(list);
            const added = insertWords(list.id, pairs);
            save();
            return { ...list, word_count: added };
        },

        deleteList(id) {
            data.lists = data.lists.filter((l) => l.id !== id);
            data.words = data.words.filter((w) => w.list_id !== id);
            save();
        },

        addWord(listId, pair) {
            if (!data.lists.some((l) => l.id === listId)) throw new Error(tr('List not found'));
            if (!insertWords(listId, [pair])) throw new Error(tr('Enter both Dutch and English'));
            save();
            return { ...data.words[data.words.length - 1] };
        },

        deleteWord(id) {
            data.words = data.words.filter((w) => w.id !== id);
            save();
        },

        // Moves the word between Leitner boxes; "known" (skipped by flashcards in the
        // non-Smart orders) means it's past the learning stage.
        recordResult(id, correct) {
            const w = findWord(id);
            if (!w) return;
            if (correct) w.correct++; else w.incorrect++;
            const day = srs.today();
            if (!w.box) w.first_seen = day;
            Object.assign(w, srs.next(w, correct, day));
            w.known = w.box >= 2;
            save();
        },

        // Fills in the Chinese meaning of words that have none; `map` is { 'dutch|english': 'chinese' }.
        // A word whose English differs from the built-in list (an older copy) is matched by its
        // Dutch text when that is unambiguous.
        setChinese(map) {
            const byDutch = new Map();
            for (const [key, zh] of Object.entries(map)) {
                const dutch = key.split('|')[0];
                byDutch.set(dutch, byDutch.has(dutch) ? null : zh);
            }
            let changed = false;
            for (const w of data.words) {
                const zh = !w.chinese && (map[`${w.dutch}|${w.english}`] || byDutch.get(w.dutch));
                if (zh) { w.chinese = zh; changed = true; }
            }
            if (changed) save();
        },

        // Words without a Chinese meaning, as English glosses to translate ("the dog" -> "dog").
        glossesWithoutChinese() {
            return [...new Set(data.words.filter((w) => !w.chinese).map((w) => glossOf(w.english)))];
        },

        // `map` is { gloss: chinese } as returned by machineTranslate; returns how many words got a meaning.
        setChineseByGloss(map) {
            let n = 0;
            for (const w of data.words) {
                const zh = !w.chinese && (map[glossOf(w.english)] || '').replace(/^[\s/，、,;；]+|[\s，、,;；]+$/g, '');
                if (zh) { w.chinese = zh; n++; }
            }
            if (n) save();
            return n;
        },

        // example_nl: null = not looked up yet, '' = no example found.
        setExample(id, exampleNl, exampleEn) {
            const w = findWord(id);
            if (!w) return;
            w.example_nl = exampleNl;
            w.example_en = exampleEn;
            save();
        },

        // Same for the example with a Chinese translation (zh_example).
        setChineseExample(id, exampleNl, exampleZh) {
            const w = findWord(id);
            if (!w) return;
            w.zh_example_nl = exampleNl;
            w.zh_example = exampleZh;
            save();
        },

        exportData() {
            return {
                app: 'woordjes',
                version: 1,
                exported_at: new Date().toISOString(),
                lists: data.lists.map((l) => ({
                    name: l.name,
                    created_at: l.created_at,
                    words: data.words.filter((w) => w.list_id === l.id).map((w) => ({
                        dutch: w.dutch, english: w.english, chinese: w.chinese ?? null, chapter: w.chapter,
                        example_nl: w.example_nl, example_en: w.example_en,
                        zh_example_nl: w.zh_example_nl ?? null, zh_example: w.zh_example ?? null, incorrect: w.incorrect, known: w.known,
                        box: w.box, due: w.due, first_seen: w.first_seen,
                    })),
                })),
            };
        },

        // Lists in the backup replace lists with the same name; other lists are kept.
        importData(backup) {
            if (!backup || backup.app !== 'woordjes' || !Array.isArray(backup.lists)) {
                throw new Error(tr('This is not a Woordjes backup file'));
            }
            let lists = 0;
            let words = 0;
            for (const l of backup.lists) {
                const name = String(l?.name ?? '').trim().slice(0, 100);
                if (!name || !Array.isArray(l.words)) continue;
                const old = data.lists.find((x) => x.name === name);
                if (old) {
                    data.lists = data.lists.filter((x) => x !== old);
                    data.words = data.words.filter((w) => w.list_id !== old.id);
                }
                const created = typeof l.created_at === 'string' && l.created_at ? l.created_at : now();
                const list = { id: newId(), name, created_at: created };
                data.lists.push(list);
                words += insertWords(list.id, l.words);
                lists++;
            }
            save();
            return { lists, words };
        },
    };
})();

/* ---------- Natural-voice audio pack (IndexedDB: too large for localStorage) ---------- */

const audioStore = (() => {
    let dbPromise = null;
    const open = () => {
        dbPromise = dbPromise || new Promise((resolve, reject) => {
            const req = indexedDB.open('woordjes-audio', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('clips');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
        return dbPromise;
    };
    // Runs fn(store) in one transaction; resolves with the request's result once committed.
    const run = async (mode, fn) => {
        const db = await open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('clips', mode);
            const req = fn(tx.objectStore('clips'));
            tx.oncomplete = () => resolve(req ? req.result : undefined);
            tx.onerror = tx.onabort = () => reject(tx.error || new Error('Storage error'));
        });
    };

    function decode(b64) {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
    }

    return {
        count: () => run('readonly', (s) => s.count()),
        get: (text) => run('readonly', (s) => s.get(text)),
        clear: () => run('readwrite', (s) => s.clear()),

        // Stores clips as raw bytes (more reliable than Blobs in older iOS IndexedDB).
        async importPack(pack, onProgress) {
            if (!pack || pack.app !== 'woordjes-audio' || typeof pack.clips !== 'object') {
                throw new Error(tr('This is not a Woordjes voice pack'));
            }
            const entries = Object.entries(pack.clips);
            const CHUNK = 100;
            for (let i = 0; i < entries.length; i += CHUNK) {
                const chunk = entries.slice(i, i + CHUNK).map(([text, b64]) => [text, decode(b64)]);
                await run('readwrite', (s) => { for (const [text, bytes] of chunk) s.put(bytes, text); });
                onProgress?.(Math.min(i + CHUNK, entries.length), entries.length);
            }
            localStorage.setItem('voicePack', pack.voice || 'natural voice');
            return entries.length;
        },
    };
})();

/* ---------- Example sentences (Tatoeba.org, CC BY 2.0 FR) ---------- */

const TATOEBA_URL = 'https://api.tatoeba.org/unstable/sentences';

// 'aanbieding, de' -> 'aanbieding'; 'aankleden (zich -)' -> 'aankleden'.
function exampleSearchTerm(dutch) {
    let t = dutch.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
    t = t.split(/[,/;]/)[0].trim().replace(/^(?:de|het|een)\s+/i, '');
    return t.replace(/"/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[\s-]+|[\s-]+$/g, '');
}

async function tatoebaQuery(q, lang) {
    const params = new URLSearchParams({
        lang: 'nld', q, 'trans:lang': lang, is_unapproved: 'no', sort: 'relevance', limit: '40',
    });
    const res = await fetch(`${TATOEBA_URL}?${params}`);
    if (!res.ok) throw new Error(`Tatoeba error ${res.status}`);
    return (await res.json()).data || [];
}

function pickExample(sentences, lang) {
    let best = null;
    for (const s of sentences) {
        const translations = (s.translations || [])
            .filter((t) => t.lang === lang && !t.is_unapproved)
            .sort((a, b) => Number(Boolean(b.is_direct)) - Number(Boolean(a.is_direct)));
        const words = s.text.split(/\s+/).filter(Boolean).length;
        if (!translations.length || words > 14) continue;
        // Prefer moderate length: long enough to show usage, short enough to read.
        const score = Math.abs(words - 7) + (words < 4 ? 2 : 0);
        if (!best || score < best.score || (score === best.score && s.text < best.dutch)) {
            best = { score, dutch: s.text, english: translations[0].text };
        }
    }
    return best && [best.dutch, best.english];
}

// Resolves to [dutch, translation] or null if none exists; rejects on network errors.
// lang is the Tatoeba code of the translation: 'eng' or 'cmn' (Chinese, converted to Simplified).
async function findExample(dutch, lang = 'eng') {
    const term = exampleSearchTerm(dutch);
    if (!term) return null;
    const exact = term.includes(' ') ? `"${term}"` : `=${term}`;
    for (const q of new Set([exact, `"${term}"`])) {
        const found = pickExample(await tatoebaQuery(q, lang), lang);
        if (found) return lang === 'cmn' ? [found[0], i18n.simplify(found[1])] : found;
    }
    return null;
}

/* ---------- Machine translation (Google Translate's web endpoint, no key needed) ---------- */

const TRANSLATE_URL = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';

// Translates the texts (one request, one line each) and returns the translations in the same order.
async function machineTranslate(texts, from, to = 'zh-CN') {
    const res = await fetch(`${TRANSLATE_URL}&sl=${from}&tl=${to}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ q: texts.join('\n') }),
    });
    if (!res.ok) throw new Error(`Translation error ${res.status}`);
    const lines = (await res.json())[0].map((s) => s[0]).join('').split('\n');
    if (lines.length === texts.length) return lines.map((s) => s.trim());
    if (texts.length === 1) return [lines.join(' ').trim()];
    const out = []; // the lines got merged or split: translate one by one
    for (const text of texts) out.push((await machineTranslate([text], from, to))[0]);
    return out;
}
