/*
 * 뮤직뱅크 — Gemini 기반 AI 작사가 (브라우저 전용)
 * - API 키: 로컬스토리지 저장/복원
 * - 모델: gemini-2.5-flash-preview-05-20
 * - 출력: SUNO용 Style Prompt + Lyrics 텍스트 블록
 */

(function () {
    'use strict';

    const MODEL_NAME = 'gemini-2.5-flash-preview-05-20';
    const API_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL_NAME}:generateContent`;
    const LS_KEY = 'musicbank_gemini_api_key';

    // Elements
    const apiKeyInput = document.getElementById('apiKey');
    const saveKeyBtn = document.getElementById('saveKeyBtn');
    const toggleKeyBtn = document.getElementById('toggleKeyBtn');
    const clearKeyBtn = document.getElementById('clearKeyBtn');
    const keyStatus = document.getElementById('keyStatus');

    const topicInput = document.getElementById('topic');
    const lengthSelect = document.getElementById('length');
    const languageSelect = document.getElementById('language');
    const generateBtn = document.getElementById('generateBtn');

    const styleOutput = document.getElementById('styleOutput');
    const lyricsOutput = document.getElementById('lyricsOutput');
    const errorText = document.getElementById('errorText');

    const copyStyleBtn = document.getElementById('copyStyleBtn');
    const copyLyricsBtn = document.getElementById('copyLyricsBtn');

    /* Utils */
    function setError(message) {
        errorText.textContent = message || '';
    }

    function btnLoading(btn, isLoading) {
        if (!btn) return;
        if (isLoading) {
            btn.classList.add('loading');
            btn.disabled = true;
        } else {
            btn.classList.remove('loading');
            btn.disabled = false;
        }
    }

    function saveApiKey(key) {
        try {
            if (key) {
                localStorage.setItem(LS_KEY, key);
                keyStatus.textContent = '저장됨';
            }
        } catch (_) {
            keyStatus.textContent = '저장 실패(스토리지 권한)';
        }
    }

    function loadApiKey() {
        try {
            const key = localStorage.getItem(LS_KEY) || '';
            apiKeyInput.value = key;
            keyStatus.textContent = key ? '저장됨' : '미저장';
        } catch (_) {
            keyStatus.textContent = '스토리지 불가';
        }
    }

    function clearApiKey() {
        try {
            localStorage.removeItem(LS_KEY);
        } catch (_) {}
        apiKeyInput.value = '';
        keyStatus.textContent = '삭제됨';
    }

    function toggleApiKeyVisibility() {
        if (apiKeyInput.type === 'password') {
            apiKeyInput.type = 'text';
            toggleKeyBtn.textContent = '숨기기';
        } else {
            apiKeyInput.type = 'password';
            toggleKeyBtn.textContent = '표시';
        }
    }

    function copyToClipboard(text, button) {
        if (!text) return;
        const original = button ? button.textContent : '';
        const write = async () => {
            try {
                await navigator.clipboard.writeText(text);
                if (button) {
                    button.textContent = '복사됨';
                    setTimeout(() => (button.textContent = original), 1200);
                }
            } catch (err) {
                // Fallback
                const ta = document.createElement('textarea');
                ta.value = text;
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
                if (button) {
                    button.textContent = '복사됨';
                    setTimeout(() => (button.textContent = original), 1200);
                }
            }
        };
        write();
    }

    /* Prompt builder */
    function buildPrompt(topic, lengthKey, lang) {
        const isKorean = lang === 'ko';

        const lengthSpec = {
            short: { perSection: 3, totalMaxLines: 24, overallMaxChars: 900 },
            medium: { perSection: 4, totalMaxLines: 36, overallMaxChars: 1400 },
            long: { perSection: 6, totalMaxLines: 60, overallMaxChars: 1900 }
        }[lengthKey] || { perSection: 4, totalMaxLines: 36, overallMaxChars: 1400 };

        const systemGuideKo = [
            '당신은 일류 작사가이자 음악 디렉터입니다.',
            '사용자 입력 주제를 바탕으로 Suno AI에 바로 붙여넣을 수 있는 결과를 만듭니다.',
            '출력은 반드시 두 개의 섹션으로 구성하세요: SUNO_STYLE_PROMPT, SUNO_LYRICS.',
            'SUNO_STYLE_PROMPT에는 장르(예: 시티팝/발라드/EDM 등), 키워드, 무드, 추천 악기, BPM 범위, 조(key), 레퍼런스 아티스트(선택), 보컬 톤을 포함하세요.',
            'SUNO_LYRICS는 [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Chorus] 구조를 권장합니다.',
            `각 섹션은 ${lengthSpec.perSection}줄 내외, 전체 ${lengthSpec.totalMaxLines}줄, ${lengthSpec.overallMaxChars}자(공백 포함) 이내로 유지하세요.`,
            '가사는 간결하고 명확하게, 직접 인용부호나 해시태그, 이모지는 사용하지 마세요.',
            '문법과 운율을 자연스럽게 유지하고, 중복 표현은 피하세요.',
            '답변에는 설명이나 주석을 넣지 말고, 아래 형식을 그대로 따르세요.',
            '형식:',
            'SUNO_STYLE_PROMPT:\n```text\n(여기에 Suno 스타일 프롬프트)\n```',
            'SUNO_LYRICS:\n```text\n[Verse 1]\n...\n```'
        ].join('\n');

        const systemGuideEn = [
            'You are a top-tier lyricist and music director.',
            'Use the user topic to create results directly pasteable into Suno AI.',
            'The output MUST have two sections: SUNO_STYLE_PROMPT and SUNO_LYRICS.',
            'In SUNO_STYLE_PROMPT include: genre, keywords, mood, instruments, BPM range, musical key, optional reference artists, vocal tone.',
            'SUNO_LYRICS should preferably follow [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Chorus].',
            `Keep ~${lengthSpec.perSection} lines per section, total <= ${lengthSpec.totalMaxLines} lines, <= ${lengthSpec.overallMaxChars} characters.`,
            'Avoid quotes, hashtags, emojis; keep concise and clear. No commentary.',
            'Format exactly as below without extra text:',
            'SUNO_STYLE_PROMPT:\n```text\n(Style prompt for Suno)\n```',
            'SUNO_LYRICS:\n```text\n[Verse 1]\n...\n```'
        ].join('\n');

        const userAsk = isKorean ? `주제: ${topic}\n언어: 한국어 가사` : `Topic: ${topic}\nLanguage: English lyrics`;

        return `${isKorean ? systemGuideKo : systemGuideEn}\n\n${userAsk}`;
    }

    /* Call Gemini */
    async function callGemini(apiKey, prompt) {
        const url = `${API_ENDPOINT}?key=${encodeURIComponent(apiKey)}`;
        const body = {
            contents: [
                {
                    role: 'user',
                    parts: [{ text: prompt }]
                }
            ],
            generationConfig: {
                temperature: 0.95,
                topK: 40,
                topP: 0.95,
                maxOutputTokens: 1536
            }
        };

        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!res.ok) {
            const err = await res.text().catch(() => '');
            throw new Error(`API 오류(${res.status}): ${err || res.statusText}`);
        }
        const data = await res.json();
        const text = (data.candidates?.[0]?.content?.parts || [])
            .map(p => p.text || '')
            .join('\n')
            .trim();
        if (!text) throw new Error('응답이 비어 있습니다.');
        return text;
    }

    /* Parse helpers */
    function stripCodeFences(block) {
        if (!block) return '';
        return block
            .replace(/^```[a-zA-Z]*\n?/g, '')
            .replace(/\n?```$/g, '')
            .trim();
    }

    function extractLabeledBlock(label, text) {
        // Matches: LABEL: \n```...``` or LABEL: <lines until double newline or next label>
        const re = new RegExp(
            `${label}\s*:\\s*(?:\\n+)?(?:```[\\s\\S]*?```|[\\s\\S]*?(?=\\n{2,}|SUNO_|$))`,
            'i'
        );
        const m = text.match(re);
        if (!m) return '';
        const raw = m[0].split(/:\s*/i).slice(1).join(':').trim();
        return stripCodeFences(raw);
    }

    function parseSunoResponse(text) {
        let style = extractLabeledBlock('SUNO_STYLE_PROMPT', text);
        let lyrics = extractLabeledBlock('SUNO_LYRICS', text);

        if (!style || !lyrics) {
            // Fallback heuristics
            const parts = text.split(/\n\s*[-=]{3,,}\n/i);
            if (!style) {
                const altStyle = text.match(/style[^\n]*:\s*([\s\S]*?)(\n{2,}|^lyrics)/i);
                if (altStyle) style = altStyle[1].trim();
            }
            if (!lyrics) {
                const idx = text.toLowerCase().indexOf('lyrics');
                if (idx >= 0) lyrics = text.slice(idx).replace(/^[^\n]*\n/, '').trim();
            }
        }

        // Last fallback: try to split by first code fence
        if ((!style || !lyrics) && /```/.test(text)) {
            const blocks = text.split(/```/).map(s => s.trim());
            if (blocks.length >= 3) {
                if (!style) style = blocks[1];
                if (!lyrics && blocks.length >= 5) lyrics = blocks[3];
            }
        }

        return { style: style || '', lyrics: lyrics || text };
    }

    /* Events */
    saveKeyBtn?.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (!key) {
            setError('API 키를 입력하세요.');
            return;
        }
        saveApiKey(key);
        setError('');
    });

    toggleKeyBtn?.addEventListener('click', () => {
        toggleApiKeyVisibility();
    });

    clearKeyBtn?.addEventListener('click', () => {
        clearApiKey();
    });

    copyStyleBtn?.addEventListener('click', () => {
        copyToClipboard(styleOutput.value, copyStyleBtn);
    });
    copyLyricsBtn?.addEventListener('click', () => {
        copyToClipboard(lyricsOutput.value, copyLyricsBtn);
    });

    generateBtn?.addEventListener('click', async () => {
        setError('');
        const key = apiKeyInput.value.trim();
        const topic = topicInput.value.trim();
        const lengthKey = lengthSelect.value;
        const lang = languageSelect.value;

        if (!key) { setError('API 키가 필요합니다. 먼저 저장하세요.'); return; }
        if (!topic) { setError('주제/내용을 입력하세요.'); return; }

        btnLoading(generateBtn, true);
        try {
            const prompt = buildPrompt(topic, lengthKey, lang);
            const text = await callGemini(key, prompt);
            const { style, lyrics } = parseSunoResponse(text);

            styleOutput.value = style || '';
            lyricsOutput.value = lyrics || '';

            if (!style && !lyrics) {
                setError('응답 형식을 해석할 수 없습니다. 입력을 바꿔 다시 시도해 보세요.');
            }
        } catch (err) {
            console.error(err);
            setError(err?.message || '생성 중 오류가 발생했습니다.');
        } finally {
            btnLoading(generateBtn, false);
        }
    });

    // Init
    loadApiKey();
})();


