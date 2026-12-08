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

const DEVELOPER_ACCOUNTS = ['مطور الموقع'];

// المفتاح المدمج لجميع المستخدمين
const SHARED_API_KEY = 'AQ.Ab8RN6KIZJLov5rUHjxCO3l8v_UEEm63eUuzA5JWa7yTQqdf5uA';
const API_STORAGE_KEY = 'gemini_studio_custom_key';

const GEMINI_MODELS = [
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash-lite',
    'gemini-2.5-flash'
];

let isLoginMode = true;
let activeMode = 'chat';
let selectedStyle = 'سينمائي واقعي';
let activeUsername = '';
let conversationHistory = [];

function isDeveloperUser(username) {
    const clean = (username || '').trim();
    return DEVELOPER_ACCOUNTS.includes(clean);
}

function applyRolePermissions(username) {
    const isDev = isDeveloperUser(username);

    if (apiKeyInput) {
        apiKeyInput.classList.toggle('hidden', !isDev);
    }
    if (saveKeyBtn) {
        saveKeyBtn.classList.toggle('hidden', !isDev);
    }
    if (imageModeTab) {
        imageModeTab.classList.toggle('hidden', !isDev);
    }

    if (!isDev || activeMode === 'chat') {
        activeMode = 'chat';
        chatModeTab.classList.add('active');
        if (imageModeTab) imageModeTab.classList.remove('active');
        imageOptionsBar.classList.add('hidden');
        promptInput.placeholder = 'اكتب رسالتك للذكاء الاصطناعي...';
    }
}

function getActiveApiKey() {
    const customSaved = (localStorage.getItem(API_STORAGE_KEY) || '').trim();
    return customSaved || SHARED_API_KEY.trim();
}

function setSavedApiKey(val) {
    localStorage.setItem(API_STORAGE_KEY, (val || '').trim());
}

function openStudio(username) {
    activeUsername = username;
    authScreen.classList.add('hidden');
    studioScreen.classList.remove('hidden');

    const roleTag = isDeveloperUser(username) ? ' (مطور الموقع)' : '';
    currentUserLabel.textContent = `${username}${roleTag}`;
    apiKeyInput.value = getActiveApiKey();

    applyRolePermissions(username);

    if (chatFeed.children.length === 0) {
        const welcomeMsg = isDeveloperUser(username)
            ? `أهلاً بك يا ${username} ✨\nتم تفعيل وضع الدردشة الذكية وميزة صناعة الصور وإعدادات المفتاح الخاصة بك.`
            : `أهلاً بك يا ${username} ✨\nيمكنك الآن التحدث معي في وضع دردشة الذكاء الاصطناعي.`;
        appendAiMessage(welcomeMsg);
    }
}

function showAuth() {
    studioScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
}

async function initSession() {
    if (typeof AuthSystem !== 'undefined') {
        const savedUser = AuthSystem.getCurrentUser();
        if (savedUser) {
            openStudio(savedUser);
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
        ? 'سجّل دخولك للوصول إلى الدردشة الذكية'
        : 'أنشئ حسابك لبدء استخدام الذكاء الاصطناعي';
    authBtnText.textContent = isLoginMode ? 'دخول إلى الاستوديو' : 'إنشاء الحساب والبدء';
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
            const result = isLoginMode
                ? await AuthSystem.login(user, pass)
                : await AuthSystem.register(user, pass);

            if (result && result.ok) {
                authMsg.textContent = '';
                openStudio(result.user || user);
                return;
            }
            authMsg.textContent = (result && result.message) || 'بيانات الدخول غير صحيحة.';
            return;
        } catch (err) {
            authMsg.textContent = 'تنبيه: ' + err.message;
        }
    }

    localStorage.setItem('studio_fallback_user', user);
    openStudio(user);
});

logoutBtn.addEventListener('click', () => {
    if (typeof AuthSystem !== 'undefined') {
        AuthSystem.logout();
    }
    localStorage.removeItem('studio_fallback_user');
    activeUsername = '';
    conversationHistory = [];
    chatFeed.innerHTML = '';
    showAuth();
});

saveKeyBtn.addEventListener('click', () => {
    if (!isDeveloperUser(activeUsername)) return;
    setSavedApiKey(apiKeyInput.value);
    appendAiMessage('تم حفظ مفتاح API محلياً في متصفحك.');
});

clearChatBtn.addEventListener('click', () => {
    conversationHistory = [];
    chatFeed.innerHTML = '';
    appendAiMessage('تم بدء محادثة جديدة. كيف يمكنني مساعدتك اليوم؟');
});

document.querySelectorAll('.mode-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        const targetMode = tab.dataset.mode;
        if (targetMode === 'image' && !isDeveloperUser(activeUsername)) {
            return;
        }

        document.querySelectorAll('.mode-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        activeMode = targetMode;

        if (activeMode === 'image') {
            imageOptionsBar.classList.remove('hidden');
            promptInput.placeholder = 'صف الصورة أو البنر الذي تريد تصميمه بالتفصيل...';
        } else {
            imageOptionsBar.classList.add('hidden');
            promptInput.placeholder = 'اكتب رسالتك للذكاء الاصطناعي...';
        }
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

// محرك تصميم صور وبنرات احترافي متعدد الأنماط والثيمات
function generateArtworkDataUrl(promptText, styleName) {
    const c = document.createElement('canvas');
    c.width = 960;
    c.height = 540;
    const ctx = c.getContext('2d');

    const lower = promptText.toLowerCase();
    const isGamingBanner =
        /فري فاير|free fire|بانر|banner|قيمنق|gaming|لعبة|battle|royale|قتال|سلاح|نار/i.test(promptText) ||
        /free\s*fire|banner|game|esports/i.test(lower);

    // اختيار لوحة الألوان حسب النمط والموضوع
    let bgA = '#0f172a';
    let bgB = '#1e1b4b';
    let glowA = '#f97316';
    let glowB = '#ef4444';

    if (styleName.includes('نيون')) {
        bgA = '#090d16';
        bgB = '#16113a';
        glowA = '#06b6d4';
        glowB = '#ec4899';
    } else if (styleName.includes('أنمي')) {
        bgA = '#131c38';
        bgB = '#2a1b4e';
        glowA = '#38bdf8';
        glowB = '#f59e0b';
    } else if (styleName.includes('فن رقمي')) {
        bgA = '#1c1917';
        bgB = '#292524';
        glowA = '#eab308';
        glowB = '#10b981';
    } else if (isGamingBanner) {
        bgA = '#180c09';
        bgB = '#2d120a';
        glowA = '#ff6a00';
        glowB = '#ff004c';
    }

    // خلفية متدرجة قوية
    const bgGrad = ctx.createLinearGradient(0, 0, c.width, c.height);
    bgGrad.addColorStop(0, bgA);
    bgGrad.addColorStop(0.55, bgB);
    bgGrad.addColorStop(1, '#070b14');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, c.width, c.height);

    // أشعة إضاءة قطرية خلفية
    ctx.save();
    for (let i = 0; i < 9; i++) {
        const spread = (i - 4) * 0.14;
        const rayGrad = ctx.createLinearGradient(c.width * 0.5, c.height * 0.45, c.width * (0.5 + Math.sin(spread) * 1.2), 0);
        rayGrad.addColorStop(0, i % 2 === 0 ? `${glowA}44` : `${glowB}33`);
        rayGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(c.width * 0.5, c.height * 0.45);
        ctx.lineTo(c.width * 0.5 + Math.tan(spread - 0.05) * c.height, 0);
        ctx.lineTo(c.width * 0.5 + Math.tan(spread + 0.05) * c.height, 0);
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();

    // هالة ضوئية مركزية
    const radial = ctx.createRadialGradient(c.width * 0.5, c.height * 0.46, 20, c.width * 0.5, c.height * 0.46, 340);
    radial.addColorStop(0, `${glowA}55`);
    radial.addColorStop(0.5, `${glowB}22`);
    radial.addColorStop(1, 'transparent');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, c.width, c.height);

    // خطوط هندسية حادة للبنر
    ctx.strokeStyle = `${glowA}66`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(50, 70);
    ctx.lineTo(240, 70);
    ctx.lineTo(275, 105);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(c.width - 50, c.height - 70);
    ctx.lineTo(c.width - 240, c.height - 70);
    ctx.lineTo(c.width - 275, c.height - 105);
    ctx.stroke();

    // شرارات / جزيئات ضوئية حادة
    for (let i = 0; i < 42; i++) {
        const px = ((i * 97 + 130) % (c.width - 100)) + 50;
        const py = ((i * 61 + 80) % (c.height - 100)) + 50;
        const pr = (i % 4) + 1.5;
        ctx.fillStyle = i % 2 === 0 ? glowA : '#ffffff';
        ctx.globalAlpha = 0.25 + ((i % 5) * 0.14);
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.globalAlpha = 1;

    // شارة النمط العلوية
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = glowA;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(c.width / 2 - 150, 44, 300, 38, 19);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 16px Tahoma';
    ctx.textAlign = 'center';
    ctx.fillText(`${isGamingBanner ? '🎮 BATTLE BANNER' : '✦ AI STUDIO'} • ${styleName}`, c.width / 2, 69);

    // لوحة العنوان الرئيسية في منتصف البنر
    ctx.fillStyle = 'rgba(9, 13, 22, 0.68)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(90, c.height * 0.34, c.width - 180, 155, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Tahoma';
    const titleText = promptText.length > 36 ? promptText.slice(0, 36) + '...' : promptText;
    ctx.fillText(titleText, c.width / 2, c.height * 0.47);

    ctx.fillStyle = glowA;
    ctx.font = 'bold 18px Tahoma';
    ctx.fillText(isGamingBanner ? 'HIGH VOLTAGE • ARENA EDITION' : `STYLE: ${styleName.toUpperCase()}`, c.width / 2, c.height * 0.56);

    // إطار خارجي أنيق
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, c.width - 36, c.height - 36);

    ctx.textAlign = 'right';
    return c.toDataURL('image/png');
}

function appendGeneratedImage(promptText, styleName, imgSrc) {
    const row = document.createElement('div');
    row.className = 'msg-row ai';
    row.innerHTML = `
        <div class="msg-bubble">تم تصميم الصورة بنمط (${styleName}):</div>
        <div class="generated-img-card">
            <img src="${imgSrc}" alt="${promptText}">
            <div class="img-meta">
                <span>${styleName}</span>
                <a class="img-download-link" href="${imgSrc}" download="ai-banner.png">تحميل الصورة ⬇</a>
            </div>
        </div>
    `;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestSingleModel(modelName, contentsPayload, apiKey) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            systemInstruction: {
                parts: [{
                    text: 'أنت مساعد ذكي ودقيق ومتعاون تجيب بوضوح وفائدة على جميع الأسئلة والطلبات بلغة المستخدم وبأسلوب منظم ومباشر.'
                }]
            },
            contents: contentsPayload
        })
    });

    if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData?.error?.message || `HTTP ${res.status}`;
        const err = new Error(msg);
        err.status = res.status;
        throw err;
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const replyText = parts.map((p) => p.text || '').join('\n').trim();
    if (!replyText) {
        throw new Error('لم يتم استلام رد نصي.');
    }
    return replyText;
}

async function callGeminiText(promptText, apiKey, statusBubble) {
    const nextHistory = [
        ...conversationHistory,
        { role: 'user', parts: [{ text: promptText }] }
    ];
    const recentContents = nextHistory.slice(-12);

    let lastError = null;

    for (const modelName of GEMINI_MODELS) {
        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                if (statusBubble && attempt > 1) {
                    statusBubble.textContent = 'النموذج مضغوط حالياً، جاري إعادة المحاولة...';
                }
                const reply = await requestSingleModel(modelName, recentContents, apiKey);
                conversationHistory = [
                    ...recentContents,
                    { role: 'model', parts: [{ text: reply }] }
                ];
                return reply;
            } catch (err) {
                lastError = err;
                const retryable =
                    err.status === 429 ||
                    err.status === 503 ||
                    /high demand|overloaded|temporarily|quota|unavailable/i.test(err.message || '');
                if (retryable && attempt < 2) {
                    await sleep(900);
                    continue;
                }
                break;
            }
        }
    }

    throw lastError || new Error('تعذر الحصول على رد حالياً.');
}

async function handleChatPrompt(text) {
    const apiKey = getActiveApiKey();
    const bubble = appendAiMessage('جاري التفكير...');

    try {
        bubble.textContent = await callGeminiText(text, apiKey, bubble);
    } catch (err) {
        bubble.textContent = `حدث خطأ أثناء الاتصال: ${err.message}`;
    }
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

async function handleImagePrompt(text) {
    if (!isDeveloperUser(activeUsername)) {
        appendAiMessage('عذراً، ميزة صناعة الصور متاحة لمطور الموقع فقط.');
        return;
    }
    const bubble = appendAiMessage(`جاري تصميم الصورة بأسلوب "${selectedStyle}"...`);
    const dataUrl = generateArtworkDataUrl(text, selectedStyle);
    bubble.remove();
    appendGeneratedImage(text, selectedStyle, dataUrl);
}

promptForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = promptInput.value.trim();
    if (!text) return;

    appendUserMessage(text);
    promptInput.value = '';
    promptInput.style.height = 'auto';

    if (activeMode === 'image') {
        await handleImagePrompt(text);
    } else {
        await handleChatPrompt(text);
    }
});

promptInput.addEventListener('input', () => {
    promptInput.style.height = 'auto';
    promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + 'px';
});

initSession();