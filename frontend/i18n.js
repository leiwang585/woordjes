'use strict';

/* App language: English (the source strings below are the keys) or Simplified Chinese. */

const i18n = (() => {
    const ZH = {
        // Navigation and titles
        'Woordjes – Dutch Vocabulary': 'Woordjes – 荷兰语词汇',
        'Lists': '列表',
        'Cards': '卡片',
        'Quiz': '测验',
        'Settings': '设置',
        'Words': '单词',
        'Flashcards': '单词卡片',
        'Multiple choice': '选择题',
        'Word list': '单词列表',
        'Word order': '学习顺序',
        'Chapter': '章节',
        'Toggle quiz direction': '切换测验方向',
        'Sequential': '按顺序',
        'Smart review': '智能复习',
        'A–Z': 'A–Z 排序',

        // Lists screen
        'No vocabulary yet. Add words or restore a backup in Settings, or try a ready-made list below.': '还没有单词。请在“设置”中添加单词或恢复备份，也可以试试下面现成的列表。',
        'words': '单词',
        'learned': '已掌握',
        'due today': '今日待复习',
        'list': '列表',
        'lists': '列表',
        'Study all words': '学习全部单词',
        'Your lists': '我的列表',
        '{learned} / {total} learned': '已掌握 {learned} / {total}',
        '{n} due': '{n} 个待复习',
        'Delete {name}': '删除 {name}',
        'Delete "{name}" and all its words?': '删除“{name}”及其全部单词？',
        'List deleted': '列表已删除',
        'Study': '学习',
        'All lists ({n})': '全部列表（{n}）',
        'All chapters': '全部章节',
        'Add words': '添加单词',
        'Ch.': '章',

        // Settings
        'Translate the words without a Chinese meaning ({n})': '翻译没有中文释义的单词（{n}）',
        'Translating… {done} / {total}': '正在翻译… {done} / {total}',
        'Translated {n} words': '已翻译 {n} 个单词',
        'Translation service not available. Try again later.': '翻译服务暂时不可用，请稍后再试。',
        'Missing meanings and example translations can come from Google Translate (the words are sent to Google). They are machine translations and can be wrong.': '缺少的释义和例句翻译可能来自谷歌翻译（单词会发送给谷歌）。这是机器翻译，可能有误。',
        'Show the app and the word meanings in this language. Words without a Chinese meaning keep the English one.': '用此语言显示界面和单词释义。没有中文释义的单词仍显示英文。',
        'How to study': '学习方法',
        'Tip': '提示',
        'go through a list in order to learn new words. ✓ Know it hides a word; ✗ Still learn keeps it for the next round.': '按顺序学习新单词。✓ 记住了 会隐藏该单词；✗ 还要学 会让它留到下一轮。',
        'daily revision. Words come back after 1, 3, 7, 16, 35 and 90 days; a ✗ brings the word back today.': '每天复习。单词会在 1、3、7、16、35、90 天后再次出现；点 ✗ 会让单词今天再出现。',
        'learn with Sequential, then do Smart review every day.': '先用“按顺序”学习，再每天做“智能复习”。',
        'Preferences & data': '偏好设置与数据',
        'Card color': '卡片颜色',
        'Color of the flashcards and quiz questions. Soft colors are easier on the eyes.': '单词卡片和测验题的颜色。柔和的颜色更护眼。',
        'Orange': '橙色',
        'Green': '绿色',
        'Blue': '蓝色',
        'Sand': '沙色',
        'Lavender': '薰衣草色',
        'Gray': '灰色',
        'Dutch voice': '荷兰语发音',
        'Automatic': '自动',
        'Test': '试听',
        'Remove': '移除',
        'Update voice pack': '更新语音包',
        'Import voice pack': '导入语音包',
        'Remove the natural voice pack from this device?': '从此设备移除自然语音包？',
        'Natural voice installed for {n} words. Other words use the voice above.': '已为 {n} 个单词安装自然语音。其他单词使用上面选择的发音。',
        'For a natural voice, import a voice pack made on a computer with tools/make_audio_pack.py.': '如需自然语音，请导入在电脑上用 tools/make_audio_pack.py 制作的语音包。',
        'Reading voice pack…': '正在读取语音包…',
        'Installing… {done} / {total}': '正在安装… {done} / {total}',
        'Installed natural voice for {n} words': '已为 {n} 个单词安装自然语音',
        'Not enough storage space on this device': '此设备存储空间不足',
        'This is not a Woordjes voice pack': '这不是 Woordjes 语音包',
        "Choose the voice used for pronunciation. iPhone only lets web apps use its basic voices, so Enhanced voices from Settings don't appear here.": '选择用于发音的声音。iPhone 只允许网页应用使用基础声音，所以“设置”里的增强声音不会出现在这里。',
        'This browser has no speech support.': '此浏览器不支持语音。',

        // Demo lists
        'Download failed ({status})': '下载失败（{status}）',
        'Could not download "{name}". Are you online?': '无法下载“{name}”。请检查网络连接。',
        'Replace "{name}" with the new version? Your progress on this list will be reset.': '用新版本替换“{name}”？此列表的学习进度将被重置。',
        'Updated "{name}"': '已更新“{name}”',
        'Added "{name}"': '已添加“{name}”',
        'Update {name}': '更新 {name}',
        'Add {name}': '添加 {name}',
        'new version': '新版本',
        'Demo lists': '示例列表',
        'Ready-made lists with a natural Dutch voice.': '带自然荷兰语发音的现成列表。',
        '100 everyday words in 7 chapters: numbers, colors, shapes, playground, animals, household, food & drink.': '7 个章节共 100 个日常单词：数字、颜色、形状、游乐场、动物、家居、饮食。',
        '100 common verbs in 9 chapters, from modal verbs and daily routine to feelings, plus greetings.': '9 个章节共 100 个常用动词，从情态动词、日常生活到情感，另有问候语。',
        '100 everyday nouns with pictures in 7 chapters: body, clothes, nature & weather, transport, people, school & toys, town.': '7 个章节共 100 个带图片的日常名词：身体、衣物、自然与天气、交通、人物、学校与玩具、城镇。',

        // Backup
        'Backup & restore': '备份与恢复',
        'Your words and progress are stored only on this device. Save a backup now and then (e.g. to iCloud Drive) so you never lose them, or to move them to another phone.': '你的单词和学习进度只保存在此设备上。请不时保存备份（例如保存到 iCloud 云盘），以免丢失，也可用来转移到另一部手机。',
        'Save backup': '保存备份',
        'Restore backup': '恢复备份',
        'Replace {what} (including progress) with the version from the backup?': '用备份中的版本替换{what}（包括学习进度）？',
        '{n} list': '{n} 个列表',
        '{n} lists': '{n} 个列表',
        'Restored {lists} ({words} words)': '已恢复 {lists}（{words} 个单词）',
        'This is not a Woordjes backup file': '这不是 Woordjes 备份文件',

        // Adding words
        'Reading {name}…': '正在读取 {name}…',
        'PDF is larger than 10 MB': 'PDF 超过 10 MB',
        'File is not a valid PDF': '文件不是有效的 PDF',
        'Could not read this PDF': '无法读取此 PDF',
        "No word pairs found. Use one pair per line, e.g. 'de hond - the dog' or a two-column table. Scanned (image-only) PDFs are not supported.": "没有找到单词对。请每行写一对，例如“de hond - the dog”，或使用两列表格。不支持扫描版（纯图片）PDF。",
        'Vocabulary': '词汇',
        'Found {n} word pairs. Review them below.': '找到 {n} 个单词对，请在下面检查。',
        'List name': '列表名称',
        'Include': '包含',
        'Please enter a list name': '请输入列表名称',
        'No words selected': '没有选择单词',
        'Saved {n} words': '已保存 {n} 个单词',
        'Review words': '检查单词',
        'Swap columns': '交换两列',
        'Toggle all': '全选/全不选',
        'Save list': '保存列表',
        'Upload a PDF word list': '上传 PDF 单词表',
        'Choose PDF': '选择 PDF',
        'One pair per line, e.g. "de hond – the dog", or a two-column table.': '每行一对，例如“de hond – the dog”，或使用两列表格。',
        'List': '列表',
        '+ New list…': '+ 新建列表…',
        'New list name': '新列表名称',
        'Dutch (e.g. de hond)': '荷兰语（例如 de hond）',
        'English (e.g. the dog)': '英语（例如 the dog）',
        'Chinese (optional, e.g. 狗)': '中文（可选，例如 狗）',
        'Chapter (optional)': '章节（可选）',
        'Add word': '添加单词',
        'Enter both Dutch and English': '请同时填写荷兰语和英语',
        'Enter a list name': '请输入列表名称',
        'Add a word manually': '手动添加单词',
        'List not found': '找不到该列表',
        'Could not save: the storage on this device is full.': '无法保存：此设备存储空间已满。',

        // Words screen
        'This list has no words yet.': '此列表还没有单词。',
        'Search…': '搜索…',
        '{n} words': '{n} 个单词',
        'Chapter {name}': '第 {name} 章',
        'Ch {name}': '第{name}章',
        '{right} right · {wrong} wrong': '答对 {right} 次 · 答错 {wrong} 次',

        // Cards
        'No words to study yet.': '还没有可学习的单词。',
        'Flip card': '翻转卡片',
        'Play pronunciation': '播放发音',
        '⏸ Stop': '⏸ 停止',
        '▶ Auto': '▶ 自动播放',
        'Auto play: cards advance by themselves': '自动播放：卡片会自动前进',
        'Tap to flip · swipe for next or previous': '点按翻转 · 滑动切换上一张/下一张',
        '✗  Still learn': '✗  还要学',
        '✓  Know it': '✓  记住了',
        '{n} new': '{n} 个新词',
        '{n} known': '{n} 个已记住',
        'Perfect! Goed gedaan!': '太棒了！Goed gedaan!',
        'Round complete!': '本轮完成！',
        'You knew {knew} of {total} words the first time.': '{total} 个单词中，你第一次就记住了 {knew} 个。',
        'You knew {knew} of {total} words.': '你记住了 {total} 个单词中的 {knew} 个。',
        'Practice {n} missed': '练习 {n} 个答错的',
        'Learn {n} more new words': '再学 {n} 个新单词',
        'Continue with {n} words to learn': '继续学习剩下的 {n} 个单词',
        'Review all {n} words': '复习全部 {n} 个单词',
        'All caught up!': '都复习完了！',
        "No reviews due, and you've had today's {n} new words.": '没有待复习的单词，今天的 {n} 个新单词也学完了。',
        'No reviews due.': '没有待复习的单词。',
        'You know all these words!': '这些单词你都记住了！',
        'All {n} words here are marked "Know it". Review them, or pick another list or chapter.': '这里的 {n} 个单词都已标为“记住了”。可以复习它们，或选择其他列表或章节。',
        'tomorrow': '明天',
        'in {n} days': '{n} 天后',
        'Next review {when} ({n} word).': '下次复习：{when}（{n} 个单词）。',
        'Next review {when} ({n} words).': '下次复习：{when}（{n} 个单词）。',

        // Quiz
        '🔥 {n} in a row': '🔥 连对 {n} 题',
        'Multiple choice needs at least 2 words.': '选择题至少需要 2 个单词。',
        'Next →': '下一题 →',
        'Goed zo! Correct.': 'Goed zo! 答对了！',
        'Correct answer: {answer}': '正确答案：{answer}',
    };

    // Demo chapter titles; other chapter names are shown as they are.
    const CHAPTERS_ZH = {
        '1. Numbers': '1. 数字', '2. Colors': '2. 颜色', '3. Shapes': '3. 形状', '4. Playground': '4. 游乐场',
        '5. Animals': '5. 动物', '6. Household': '6. 家居', '7. Food & drink': '7. 饮食',
        '1. Basic verbs': '1. 基础动词', '2. Modal verbs': '2. 情态动词', '3. Daily routine': '3. 日常生活',
        '4. Movement': '4. 运动与动作', '5. Talking': '5. 交谈', '6. Senses & thinking': '6. 感官与思考',
        '7. Home & play': '7. 家务与游戏', '8. Feelings': '8. 情感', '9. Greetings': '9. 问候语',
        '1. Body': '1. 身体', '2. Clothes': '2. 衣物', '3. Nature & weather': '3. 自然与天气',
        '4. Transport': '4. 交通', '5. People': '5. 人物', '6. School & toys': '6. 学校与玩具', '7. Town': '7. 城镇',
    };

    let lang = localStorage.getItem('language') === 'zh' ? 'zh' : 'en';
    let t2s = null;
    const show = (code) => (lang === 'zh' && code === 'EN' ? '中' : code);

    function t(key, vars) {
        let s = lang === 'zh' ? (ZH[key] ?? key) : key;
        if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
        return s;
    }

    return {
        ZH,
        get lang() { return lang; },
        setLang(next) {
            lang = next === 'zh' ? 'zh' : 'en';
            localStorage.setItem('language', lang);
        },
        t,
        // The word's meaning in the chosen language; words without a Chinese meaning show English.
        meaning: (w) => (lang === 'zh' && w.chinese ? w.chinese : w.english),
        meaningLanguage: () => (lang === 'zh' ? '中文' : 'English'),
        // Traditional -> Simplified characters (see t2s.js).
        simplify(text) {
            if (!t2s) {
                const simp = [...T2S.simp]; // some characters are outside the BMP, so index by code point
                t2s = new Map([...T2S.trad].map((c, i) => [c, simp[i]]));
            }
            return [...text].map((c) => t2s.get(c) ?? c).join('');
        },
        direction: (a, b) => `${show(a)} → ${show(b)}`,
        chapterLabel(c) {
            if (lang === 'zh' && CHAPTERS_ZH[c]) return CHAPTERS_ZH[c];
            return /^\d+$/.test(c) ? (lang === 'zh' ? `第${c}章` : `Ch. ${c}`) : c;
        },
    };
})();

const tr = i18n.t;
