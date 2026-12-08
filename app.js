class CustomAIEngine {
    constructor(config = {}) {
        this.developerAccounts = config.developerAccounts || ['مطور الموقع'];
        this.sharedApiKey = config.sharedApiKey || '';
        this.storageKey = config.storageKey || 'custom_ai_engine_key';
        this.models = config.models || [
            'gemini-3.5-flash-lite',
            'gemini-2.5-flash-lite',
            'gemini-2.5-flash'
        ];
        this.history = [];
    }

    isDeveloper(username) {
        return this.developerAccounts.includes((username || '').trim());
    }

    getApiKey() {
        const custom = (localStorage.getItem(this.storageKey) || '').trim();
        return custom || (this.sharedApiKey || '').trim();
    }

    setApiKey(key) {
        localStorage.setItem(this.storageKey, (key || '').trim());
    }

    resetSession() {
        this.history = [];
    }

    sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    async callModel(modelName, contents, apiKey) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                systemInstruction: {
                    parts: [{
                        text: 'أنت نواة محرك ذكاء اصطناعي ذكي ومنظم تجيب بدقة ووضوح على جميع الأسئلة والطلبات بلغة المستخدم.'
                    }]
                },
                contents
            })
        });

        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            const err = new Error(errData?.error?.message || `HTTP ${res.status}`);
            err.status = res.status;
            throw err;
        }

        const data = await res.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const text = parts.map((p) => p.text || '').join('\n').trim();
        if (!text) throw new Error('لم يتم استلام رد نصي من المحرك.');
        return text;
    }

    async ask(promptText, onRetry) {
        const apiKey = this.getApiKey();
        if (!apiKey) {
            throw new Error('لم يتم ضبط مفتاح API بعد. أدخل مفتاحاً صالحاً من Google AI Studio.');
        }

        const nextHistory = [
            ...this.history,
            { role: 'user', parts: [{ text: promptText }] }
        ].slice(-12);

        let lastErr = null;
        for (const modelName of this.models) {
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    if (attempt > 1 && typeof onRetry === 'function') {
                        onRetry(modelName);
                    }
                    const reply = await this.callModel(modelName, nextHistory, apiKey);
                    this.history = [
                        ...nextHistory,
                        { role: 'model', parts: [{ text: reply }] }
                    ];
                    return reply;
                } catch (err) {
                    lastErr = err;
                    const retryable =
                        err.status === 429 ||
                        err.status === 503 ||
                        /high demand|overloaded|temporarily|quota|unavailable/i.test(err.message || '');
                    if (retryable && attempt < 2) {
                        await this.sleep(900);
                        continue;
                    }
                    break;
                }
            }
        }
        throw lastErr || new Error('تعذر تشغيل المحرك حالياً.');
    }

    renderArtwork(promptText, styleName) {
        const c = document.createElement('canvas');
        c.width = 960;
        c.height = 540;
        const ctx = c.getContext('2d');

        const isGaming = /فري فاير|free fire|بانر|banner|لعبة|game|قيمنق|gaming/i.test(promptText);

        let bgA = '#0f172a', bgB = '#1e1b4b', glowA = '#f97316', glowB = '#ef4444';
        if (styleName.includes('نيون')) {
            bgA = '#090d16'; bgB = '#16113a'; glowA = '#06b6d4'; glowB = '#ec4899';
        } else if (styleName.includes('أنمي')) {
            bgA = '#131c38'; bgB = '#2a1b4e'; glowA = '#38bdf8'; glowB = '#f59e0b';
        } else if (styleName.includes('فن رقمي')) {
            bgA = '#1c1917'; bgB = '#292524'; glowA = '#eab308'; glowB = '#10b981';
        } else if (isGaming) {
            bgA = '#180c09'; bgB = '#2d120a'; glowA = '#ff6a00'; glowB = '#ff004c';
        }

        const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
        grad.addColorStop(0, bgA);
        grad.addColorStop(0.55, bgB);
        grad.addColorStop(1, '#070b14');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, c.width, c.height);

        const radial = ctx.createRadialGradient(c.width * 0.5, c.height * 0.46, 20, c.width * 0.5, c.height * 0.46, 340);
        radial.addColorStop(0, `${glowA}55`);
        radial.addColorStop(0.5, `${glowB}22`);
        radial.addColorStop(1, 'transparent');
        ctx.fillStyle = radial;
        ctx.fillRect(0, 0, c.width, c.height);

        ctx.fillStyle = 'rgba(9, 13, 22, 0.72)';
        ctx.strokeStyle = glowA;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(90, c.height * 0.34, c.width - 180, 155, 22);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 34px Tahoma';
        const title = promptText.length > 36 ? promptText.slice(0, 36) + '...' : promptText;
        ctx.fillText(title, c.width / 2, c.height * 0.47);

        ctx.fillStyle = glowA;
        ctx.font = 'bold 18px Tahoma';
        ctx.fillText(`${isGaming ? 'GAMING ENGINE' : 'AI ENGINE'} • ${styleName}`, c.width / 2, c.height * 0.56);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 3;
        ctx.strokeRect(18, 18, c.width - 36, c.height - 36);
        ctx.textAlign = 'right';

        return c.toDataURL('image/png');
    }
}

const aiEngine = new CustomAIEngine({
    developerAccounts: ['مطور الموقع'],
    sharedApiKey: 'AQ.Ab8RN6KIZJLov5rUHjxCO3l8v_UEEm63eUuzA5JWa7yTQqdf5uA'
});

const authScreen = document.getElementById('auth-screen');
const studioScreen = document.getElementById('studio-screen');
const authForm = document.getElementById('auth-form');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const authBtnText = document.getElementById('auth-btn-text');
const switchLink = document.getElementById('switch-link');
const switchText = document.getElementById('switch-text');
const authMsg = document.getElementById('auth-msg');

const currentUserLabel = document.getElementById('current-user-label');
const chatFeed = document.getElementById('chat-feed');
const promptForm = document.getElementById('prompt-form');
const promptInput = document.getElementById('prompt-input');
const imageOptionsBar = document.getElementById('image-options-bar');
const imageModeTab = document.querySelector('.mode-tab[data-mode="image"]');
const chatModeTab = document.querySelector('.mode-tab[data-mode="chat"]');
const apiKeyInput = document.getElementById('api-key-input');
const saveKeyBtn = document.getElementById('save-key-btn');
const clearChatBtn = document.getElementById('clear-chat-btn');
const logoutBtn = document.getElementById('logout-btn');

let isLoginMode = true;
let activeMode = 'chat';
let selectedStyle = 'سينمائي واقعي';
let activeUsername = '';

function applyPermissions(username) {
    const isDev = aiEngine.isDeveloper(username);
    apiKeyInput.classList.toggle('hidden', !isDev);
    saveKeyBtn.classList.toggle('hidden', !isDev);
    imageModeTab.classList.toggle('hidden', !isDev);

    if (!isDev || activeMode === 'chat') {
        activeMode = 'chat';
        chatModeTab.classList.add('active');
        imageModeTab.classList.remove('active');
        imageOptionsBar.classList.add('hidden');
        promptInput.placeholder = 'أدخل أمرك أو سؤالك للمحرك...';
    }
}

function openEngine(username) {
    activeUsername = username;
    authScreen.classList.add('hidden');
    studioScreen.classList.remove('hidden');

    const tag = aiEngine.isDeveloper(username) ? ' (مطور الموقع)' : '';
    currentUserLabel.textContent = `${username}${tag}`;
    apiKeyInput.value = aiEngine.getApiKey();
    applyPermissions(username);

    if (chatFeed.children.length === 0) {
        appendAiMessage(
            aiEngine.isDeveloper(username)
                ? `تم تشغيل المحرك لحساب المطور (${username}) ⚡`
                : `مرحباً بك يا ${username} ⚡ محرك الدردشة الذكية جاهز.`
        );
    }
}

function showAuth() {
    studioScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
}

async function initSession() {
    if (typeof AuthSystem !== 'undefined') {
        const saved = AuthSystem.getCurrentUser();
        if (saved) {
            openEngine(saved);
            return;
        }
    }
    showAuth();
}

switchLink.addEventListener('click', (e) => {
    e.preventDefault();
    isLoginMode = !isLoginMode;
    authTitle.textContent = isLoginMode ? 'مرحباً بك مجدداً' : 'إنشاء حساب جديد ✨';
    authSubtitle.textContent = isLoginMode
        ? 'سجّل دخولك للوصول إلى محرك الذكاء الاصطناعي'
        : 'أنشئ حسابك لبدء استخدام المحرك';
    authBtnText.textContent = isLoginMode ? 'تشغيل المحرك' : 'إنشاء الحساب';
    switchText.textContent = isLoginMode ? 'ليس لديك حساب؟' : 'لديك حساب بالفعل؟';
    switchLink.textContent = isLoginMode ? 'إنشاء حساب جديد' : 'تسجيل الدخول';
    authMsg.textContent = '';
});

authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const user = document.getElementById('username').value.trim();
    const pass = document.getElementById('password').value.trim();
    if (!user || !pass) return;

    authMsg.textContent = 'جاري التحقق...';
    if (typeof AuthSystem !== 'undefined') {
        try {
            const res = isLoginMode
                ? await AuthSystem.login(user, pass)
                : await AuthSystem.register(user, pass);
            if (res && res.ok) {
                authMsg.textContent = '';
                openEngine(res.user || user);
                return;
            }
            authMsg.textContent = (res && res.message) || 'بيانات الدخول غير صحيحة.';
            return;
        } catch (err) {
            authMsg.textContent = 'تنبيه: ' + err.message;
        }
    }
    openEngine(user);
});

logoutBtn.addEventListener('click', () => {
    if (typeof AuthSystem !== 'undefined') AuthSystem.logout();
    activeUsername = '';
    aiEngine.resetSession();
    chatFeed.innerHTML = '';
    showAuth();
});

saveKeyBtn.addEventListener('click', () => {
    if (!aiEngine.isDeveloper(activeUsername)) return;
    aiEngine.setApiKey(apiKeyInput.value);
    appendAiMessage('تم تحديث مفتاح API داخل المحرك.');
});

clearChatBtn.addEventListener('click', () => {
    aiEngine.resetSession();
    chatFeed.innerHTML = '';
    appendAiMessage('تم بدء جلسة جديدة في المحرك.');
});

document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        const mode = tab.dataset.mode;
        if (mode === 'image' && !aiEngine.isDeveloper(activeUsername)) return;

        document.querySelectorAll('.mode-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        activeMode = mode;

        imageOptionsBar.classList.toggle('hidden', activeMode !== 'image');
        promptInput.placeholder = activeMode === 'image'
            ? 'صف الصورة أو البنر الذي يولده المحرك...'
            : 'أدخل أمرك أو سؤالك للمحرك...';
    });
});

document.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
        document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        selectedStyle = chip.dataset.style;
    });
});

function appendUserMessage(text) {
    const row = document.createElement('div');
    row.className = 'msg-row user';
    row.innerHTML = `<div class="msg-bubble"></div>`;
    row.querySelector('.msg-bubble').textContent = text;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

function appendAiMessage(text) {
    const row = document.createElement('div');
    row.className = 'msg-row ai';
    row.innerHTML = `<div class="msg-bubble"></div>`;
    row.querySelector('.msg-bubble').textContent = text;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
    return row.querySelector('.msg-bubble');
}

function appendGeneratedImage(promptText, styleName, imgSrc) {
    const row = document.createElement('div');
    row.className = 'msg-row ai';
    row.innerHTML = `
        <div class="msg-bubble">تم توليد التصميم بنمط (${styleName}):</div>
        <div class="generated-img-card">
            <img src="${imgSrc}" alt="${promptText}">
            <div class="img-meta">
                <span>${styleName}</span>
                <a class="img-download-link" href="${imgSrc}" download="engine-output.png">تحميل ⬇</a>
            </div>
        </div>
    `;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

promptForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = promptInput.value.trim();
    if (!text) return;

    appendUserMessage(text);
    promptInput.value = '';
    promptInput.style.height = 'auto';

    if (activeMode === 'image') {
        if (!aiEngine.isDeveloper(activeUsername)) {
            appendAiMessage('هذه الوحدة متاحة لحساب مطور الموقع فقط.');
            return;
        }
        const imgSrc = aiEngine.renderArtwork(text, selectedStyle);
        appendGeneratedImage(text, selectedStyle, imgSrc);
        return;
    }

    const bubble = appendAiMessage('جاري المعالجة في المحرك...');
    try {
        bubble.textContent = await aiEngine.ask(text, (modelName) => {
            bubble.textContent = `إعادة محاولة عبر النموذج ${modelName}...`;
        });
    } catch (err) {
        bubble.textContent = `تنبيه المحرك: ${err.message}`;
    }
    chatFeed.scrollTop = chatFeed.scrollHeight;
});

promptInput.addEventListener('input', () => {
    promptInput.style.height = 'auto';
    promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + 'px';
});

initSession();
