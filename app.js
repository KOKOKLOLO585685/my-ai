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

    loadHistoryFromMessages(messages) {
        this.history = (messages || [])
            .filter((m) => (m.role === 'user' || m.role === 'ai') && !m.generatedImg)
            .slice(-12)
            .map((m) => ({
                role: m.role === 'ai' ? 'model' : 'user',
                parts: [{ text: m.text || 'صورة مرفقة' }]
            }));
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
                        text: 'أنت نواة محرك ذكاء اصطناعي ذكي ومنظم تجيب بدقة ووضوح على جميع الأسئلة والصور والطلبات بلغة المستخدم.'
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

    async ask(promptText, imageAttachment, onRetry) {
        const apiKey = this.getApiKey();
        if (!apiKey) {
            throw new Error('لم يتم ضبط مفتاح API بعد. أدخل مفتاحاً صالحاً من Google AI Studio.');
        }

        const userParts = [];
        if (promptText) {
            userParts.push({ text: promptText });
        } else if (imageAttachment) {
            userParts.push({ text: 'صف هذه الصورة وحلل محتواها بالتفصيل.' });
        }

        if (imageAttachment && imageAttachment.base64) {
            userParts.push({
                inlineData: {
                    mimeType: imageAttachment.mimeType || 'image/jpeg',
                    data: imageAttachment.base64
                }
            });
        }

        const nextHistory = [
            ...this.history,
            { role: 'user', parts: userParts }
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
                        ...nextHistory.slice(0, -1),
                        { role: 'user', parts: [{ text: promptText || 'صورة مرفقة' }] },
                        { role: 'model', parts: [{ text: reply }] }
                    ].slice(-12);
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

const DATABASE_URL = 'https://my-ai-9b328-default-rtdb.firebaseio.com';
const CHATS_PREFIX = 'ai_engine_chats_';
const BANNED_STORAGE_KEY = 'ai_engine_banned_users';

const aiEngine = new CustomAIEngine({
    developerAccounts: ['مطور الموقع'],
    sharedApiKey: 'AQ.Ab8RN6J1oumtt9e0swWUH69Mv9OA8JZ088doMa3CGcqcil5NwA'
});

function safeUserKey(username) {
    return encodeURIComponent((username || 'guest').trim()).replace(/\./g, '%2E');
}

function getDbRoot() {
    return (DATABASE_URL || '').trim().replace(/\/+$/, '');
}

function readLocalBannedSet() {
    try {
        const raw = localStorage.getItem(BANNED_STORAGE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.map((x) => String(x).trim()) : []);
    } catch (e) {
        return new Set();
    }
}

function writeLocalBannedSet(setObj) {
    try {
        localStorage.setItem(BANNED_STORAGE_KEY, JSON.stringify(Array.from(setObj)));
    } catch (e) {}
}

async function cloudFetchBannedUsers() {
    const bannedSet = readLocalBannedSet();
    const root = getDbRoot();
    if (root) {
        try {
            const res = await fetch(`${root}/bannedUsers.json`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    const cloudSet = new Set(data.filter(Boolean).map((x) => String(x).trim()));
                    writeLocalBannedSet(cloudSet);
                    return cloudSet;
                }
                if (data && typeof data === 'object') {
                    const cloudSet = new Set();
                    Object.entries(data).forEach(([k, v]) => {
                        if (v) cloudSet.add(decodeURIComponent(String(k).replace(/%2E/g, '.')).trim());
                    });
                    writeLocalBannedSet(cloudSet);
                    return cloudSet;
                }
            }
        } catch (e) {}
    }
    return bannedSet;
}

async function cloudSetUserBanned(username, shouldBan) {
    const clean = (username || '').trim();
    if (!clean || aiEngine.isDeveloper(clean)) return;

    const currentSet = await cloudFetchBannedUsers();
    if (shouldBan) {
        currentSet.add(clean);
    } else {
        currentSet.delete(clean);
    }
    writeLocalBannedSet(currentSet);

    const root = getDbRoot();
    if (root) {
        try {
            const payload = {};
            currentSet.forEach((u) => {
                payload[safeUserKey(u)] = true;
            });
            await fetch(`${root}/bannedUsers.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        } catch (e) {}
    }
}

async function isUserBanned(username) {
    const clean = (username || '').trim();
    if (!clean || aiEngine.isDeveloper(clean)) return false;
    const setObj = await cloudFetchBannedUsers();
    return setObj.has(clean);
}

async function cloudRegisterUser(username) {
    const clean = (username || '').trim();
    if (!clean) return;
    localStorage.setItem(`ai_engine_seen_user_${clean}`, '1');

    const root = getDbRoot();
    if (!root) return;
    try {
        await fetch(`${root}/users/${safeUserKey(clean)}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: clean,
                lastSeen: Date.now()
            })
        });
    } catch (e) {}
}

async function cloudSaveUserChats(username, chatsArray) {
    const clean = (username || '').trim();
    if (!clean) return;

    try {
        localStorage.setItem(`${CHATS_PREFIX}${clean}`, JSON.stringify(chatsArray));
    } catch (e) {}

    const root = getDbRoot();
    if (!root) return;
    try {
        await fetch(`${root}/users/${safeUserKey(clean)}.json`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                username: clean,
                lastSeen: Date.now()
            })
        });
        await fetch(`${root}/chats/${safeUserKey(clean)}.json`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(chatsArray)
        });
    } catch (e) {}
}

async function cloudLoadUserChats(username) {
    const clean = (username || '').trim();
    const root = getDbRoot();

    if (root) {
        try {
            const res = await fetch(`${root}/chats/${safeUserKey(clean)}.json`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    try {
                        localStorage.setItem(`${CHATS_PREFIX}${clean}`, JSON.stringify(data));
                    } catch (e) {}
                    return data;
                }
            }
        } catch (e) {}
    }

    try {
        const raw = localStorage.getItem(`${CHATS_PREFIX}${clean}`);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

async function cloudFetchAllUsers() {
    const usersMap = new Map();
    const bannedSet = await cloudFetchBannedUsers();

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith(CHATS_PREFIX)) {
            const uname = key.slice(CHATS_PREFIX.length);
            if (uname) {
                const localChats = await cloudLoadUserChats(uname);
                usersMap.set(uname, {
                    username: uname,
                    chatsCount: localChats.length,
                    banned: bannedSet.has(uname)
                });
            }
        } else if (key && key.startsWith('ai_engine_seen_user_')) {
            const uname = key.slice('ai_engine_seen_user_'.length);
            if (uname && !usersMap.has(uname)) {
                usersMap.set(uname, {
                    username: uname,
                    chatsCount: 0,
                    banned: bannedSet.has(uname)
                });
            }
        }
    }

    bannedSet.forEach((uname) => {
        if (uname && !usersMap.has(uname)) {
            usersMap.set(uname, { username: uname, chatsCount: 0, banned: true });
        }
    });

    const root = getDbRoot();
    if (root) {
        try {
            const [usersRes, chatsRes] = await Promise.all([
                fetch(`${root}/users.json`),
                fetch(`${root}/chats.json`)
            ]);
            const usersData = usersRes.ok ? await usersRes.json() : null;
            const chatsData = chatsRes.ok ? await chatsRes.json() : null;

            if (usersData && typeof usersData === 'object') {
                Object.values(usersData).forEach((u) => {
                    const uname = u && u.username ? String(u.username) : '';
                    if (uname) {
                        const userChatsObj = chatsData && chatsData[safeUserKey(uname)];
                        const count = Array.isArray(userChatsObj)
                            ? userChatsObj.length
                            : (userChatsObj && typeof userChatsObj === 'object' ? Object.keys(userChatsObj).length : 0);
                        usersMap.set(uname, {
                            username: uname,
                            chatsCount: count,
                            banned: bannedSet.has(uname)
                        });
                    }
                });
            }

            if (chatsData && typeof chatsData === 'object') {
                Object.keys(chatsData).forEach((encodedName) => {
                    const uname = decodeURIComponent(encodedName.replace(/%2E/g, '.'));
                    const val = chatsData[encodedName];
                    const count = Array.isArray(val)
                        ? val.length
                        : (val && typeof val === 'object' ? Object.keys(val).length : 0);
                    const prev = usersMap.get(uname);
                    usersMap.set(uname, {
                        username: uname,
                        chatsCount: Math.max(prev ? prev.chatsCount : 0, count),
                        banned: bannedSet.has(uname)
                    });
                });
            }
        } catch (e) {}
    }

    return Array.from(usersMap.values())
        .filter((u) => u.username !== activeUsername && !aiEngine.isDeveloper(u.username))
        .sort((a, b) => a.username.localeCompare(b.username, 'ar'));
}

const authScreen = document.getElementById('auth-screen');
const studioScreen = document.getElementById('studio-screen');
const authForm = document.getElementById('auth-form');
const authTitle = document.getElementById('auth-title');
const authSubtitle = document.getElementById('auth-subtitle');
const authBtnText = document.getElementById('auth-btn-text');
const switchLink = document.getElementById('switch-link');
const switchText = document.getElementById('switch-text');
const authMsg = document.getElementById('auth-msg');

const chatsSidebar = document.getElementById('chats-sidebar');
const chatsList = document.getElementById('chats-list');
const newChatSidebarBtn = document.getElementById('new-chat-sidebar-btn');
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
const closeSidebarBtn = document.getElementById('close-sidebar-btn');

const devInspectorPanel = document.getElementById('dev-inspector-panel');
const devUserSearch = document.getElementById('dev-user-search');
const devUsersList = document.getElementById('dev-users-list');
const backToMyChatsBtn = document.getElementById('back-to-my-chats-btn');
const devToggleBanBtn = document.getElementById('dev-toggle-ban-btn');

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

const attachImageBtn = document.getElementById('attach-image-btn');
const imageFileInput = document.getElementById('image-file-input');
const imagePreviewBar = document.getElementById('image-preview-bar');
const imagePreviewThumb = document.getElementById('image-preview-thumb');
const imagePreviewName = document.getElementById('image-preview-name');
const removeImageBtn = document.getElementById('remove-image-btn');

let isLoginMode = true;
let activeMode = 'chat';
let selectedStyle = 'سينمائي واقعي';
let activeUsername = '';
let conversations = [];
let activeChatId = null;
let pendingImage = null;
let inspectingUsername = null;
let allUsersCache = [];

function normalizeChatsArray(rawData) {
    if (Array.isArray(rawData)) return rawData;
    if (rawData && typeof rawData === 'object') return Object.values(rawData);
    return [];
}

function updateTopBanButtonState() {
    if (!aiEngine.isDeveloper(activeUsername) || !inspectingUsername) {
        devToggleBanBtn.classList.add('hidden');
        return;
    }
    const target = allUsersCache.find((u) => u.username === inspectingUsername);
    const isBanned = Boolean(target && target.banned);
    devToggleBanBtn.classList.remove('hidden');
    if (isBanned) {
        devToggleBanBtn.textContent = '✅ إلغاء حظر المستخدم';
        devToggleBanBtn.classList.remove('danger-btn');
        devToggleBanBtn.classList.add('success-btn');
    } else {
        devToggleBanBtn.textContent = '🚫 حظر المستخدم';
        devToggleBanBtn.classList.remove('success-btn');
        devToggleBanBtn.classList.add('danger-btn');
    }
}

async function toggleBanForUser(targetUsername) {
    if (!aiEngine.isDeveloper(activeUsername) || !targetUsername) return;
    const found = allUsersCache.find((u) => u.username === targetUsername);
    const nextBannedState = !(found && found.banned);
    await cloudSetUserBanned(targetUsername, nextBannedState);
    await refreshDevUsersList();
    updateTopBanButtonState();
}

async function saveConversations() {
    if (inspectingUsername) return;
    await cloudSaveUserChats(activeUsername, conversations);
}

function getActiveConversation() {
    return conversations.find((c) => c.id === activeChatId) || null;
}

async function createNewConversation(renderNow = true) {
    if (inspectingUsername) {
        await exitUserInspection();
    }

    const welcomeText = aiEngine.isDeveloper(activeUsername)
        ? `تم تشغيل المحرك لحساب المطور (${activeUsername}) ⚡`
        : `مرحباً بك يا ${activeUsername} ⚡ محرك الدردشة الذكية جاهز.`;

    const newChat = {
        id: 'chat_' + Date.now(),
        title: 'محادثة جديدة',
        messages: [{ role: 'ai', text: welcomeText }]
    };

    conversations.unshift(newChat);
    activeChatId = newChat.id;
    aiEngine.resetSession();
    await saveConversations();

    if (renderNow) {
        renderChatsList();
        renderActiveConversation();
        await refreshDevUsersList();
    }
}

async function deleteConversation(chatId) {
    conversations = conversations.filter((c) => c.id !== chatId);
    if (conversations.length === 0) {
        await createNewConversation(true);
        return;
    }
    if (activeChatId === chatId) {
        activeChatId = conversations[0].id;
    }
    await saveConversations();
    renderChatsList();
    renderActiveConversation();
    await refreshDevUsersList();
}

function renderChatsList() {
    chatsList.innerHTML = '';
    conversations.forEach((chat) => {
        const item = document.createElement('div');
        item.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');

        const titleSpan = document.createElement('span');
        titleSpan.className = 'chat-item-title';
        titleSpan.textContent = chat.title || 'محادثة جديدة';

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'chat-item-del';
        delBtn.title = 'حذف المحادثة';
        delBtn.textContent = '🗑';
        delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteConversation(chat.id);
        });

        item.addEventListener('click', () => {
            activeChatId = chat.id;
            renderChatsList();
            renderActiveConversation();
            if (window.innerWidth <= 820) {
                chatsSidebar.classList.add('collapsed');
            }
        });

        item.appendChild(titleSpan);
        item.appendChild(delBtn);
        chatsList.appendChild(item);
    });
}

function renderActiveConversation() {
    chatFeed.innerHTML = '';
    const chat = getActiveConversation();
    if (!chat) return;

    aiEngine.loadHistoryFromMessages(chat.messages);

    (chat.messages || []).forEach((msg) => {
        if (msg.role === 'user') {
            appendUserMessageToDom(msg.text, msg.attachedImgUrl);
        } else if (msg.generatedImg) {
            appendGeneratedImageToDom(msg.text, msg.styleName, msg.generatedImg);
        } else {
            appendAiMessageToDom(msg.text);
        }
    });
}

function drawDevUsersFromCache() {
    const query = (devUserSearch.value || '').trim().toLowerCase();
    const filtered = allUsersCache.filter((u) =>
        u.username.toLowerCase().includes(query)
    );

    devUsersList.innerHTML = '';

    if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'dev-user-badge';
        empty.textContent = 'لا يوجد مستخدمون مطابقون حالياً.';
        devUsersList.appendChild(empty);
        return;
    }

    filtered.forEach((u) => {
        const row = document.createElement('div');
        row.className = 'dev-user-row'
            + (inspectingUsername === u.username ? ' active' : '')
            + (u.banned ? ' banned' : '');

        const infoDiv = document.createElement('div');
        infoDiv.className = 'dev-user-info';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'dev-user-name';
        nameSpan.textContent = u.username;

        infoDiv.appendChild(nameSpan);

        if (u.banned) {
            const banTag = document.createElement('span');
            banTag.className = 'dev-ban-tag';
            banTag.textContent = 'محظور';
            infoDiv.appendChild(banTag);
        }

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'dev-user-actions';

        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'dev-user-badge';
        badgeSpan.textContent = `${u.chatsCount} محادثة`;

        const banBtn = document.createElement('button');
        banBtn.type = 'button';
        banBtn.className = 'mini-ban-btn' + (u.banned ? ' unban' : '');
        banBtn.textContent = u.banned ? 'فك الحظر' : 'حظر';
        banBtn.title = u.banned ? 'إلغاء حظر المستخدم' : 'حظر المستخدم';
        banBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await toggleBanForUser(u.username);
        });

        actionsDiv.appendChild(badgeSpan);
        actionsDiv.appendChild(banBtn);

        row.appendChild(infoDiv);
        row.appendChild(actionsDiv);

        row.addEventListener('click', () => {
            openUserInspection(u.username);
        });

        devUsersList.appendChild(row);
    });
}

async function refreshDevUsersList() {
    if (!aiEngine.isDeveloper(activeUsername)) return;
    allUsersCache = await cloudFetchAllUsers();
    drawDevUsersFromCache();
    updateTopBanButtonState();
}

async function openUserInspection(targetUsername) {
    if (!aiEngine.isDeveloper(activeUsername)) return;
    inspectingUsername = targetUsername;
    drawDevUsersFromCache();
    updateTopBanButtonState();

    currentUserLabel.textContent = `فحص محادثات: ${targetUsername}`;
    backToMyChatsBtn.classList.remove('hidden');
    promptForm.classList.add('hidden');
    clearChatBtn.classList.add('hidden');
    chatsList.innerHTML = '';
    chatFeed.innerHTML = '';
    appendAiMessageToDom(`جاري تحميل محادثات المستخدم (${targetUsername})...`);

    const rawChats = await cloudLoadUserChats(targetUsername);
    const targetChats = normalizeChatsArray(rawChats);

    if (targetChats.length === 0) {
        chatFeed.innerHTML = '';
        appendAiMessageToDom(`المستخدم (${targetUsername}) ليس لديه محادثات محفوظة حتى الآن.`);
        return;
    }

    let selectedInspectedId = targetChats[0].id;

    const drawInspectedList = () => {
        chatsList.innerHTML = '';
        targetChats.forEach((c, idx) => {
            const cId = c.id || `inspected_${idx}`;
            if (!c.id) c.id = cId;
            const item = document.createElement('div');
            item.className = 'chat-item' + (cId === selectedInspectedId ? ' active' : '');
            const span = document.createElement('span');
            span.className = 'chat-item-title';
            span.textContent = c.title || `محادثة ${idx + 1}`;
            item.appendChild(span);
            item.addEventListener('click', () => {
                selectedInspectedId = cId;
                drawInspectedList();
                renderReadOnlyMessages(c.messages || []);
            });
            chatsList.appendChild(item);
        });
    };

    const renderReadOnlyMessages = (msgs) => {
        chatFeed.innerHTML = '';
        appendAiMessageToDom(`👁️ وضع فحص محادثات المستخدم (${targetUsername}) — قراءة فقط`);
        normalizeChatsArray(msgs).forEach((msg) => {
            if (msg.role === 'user') {
                appendUserMessageToDom(msg.text, msg.attachedImgUrl);
            } else if (msg.generatedImg) {
                appendGeneratedImageToDom(msg.text, msg.styleName, msg.generatedImg);
            } else {
                appendAiMessageToDom(msg.text);
            }
        });
    };

    drawInspectedList();
    renderReadOnlyMessages(targetChats[0].messages || []);
}

async function exitUserInspection() {
    inspectingUsername = null;
    backToMyChatsBtn.classList.add('hidden');
    devToggleBanBtn.classList.add('hidden');
    promptForm.classList.remove('hidden');
    clearChatBtn.classList.remove('hidden');

    const tag = aiEngine.isDeveloper(activeUsername) ? ' (مطور الموقع)' : '';
    currentUserLabel.textContent = `${activeUsername}${tag}`;

    await refreshDevUsersList();
    renderChatsList();
    renderActiveConversation();
}

function clearPendingImage() {
    pendingImage = null;
    imageFileInput.value = '';
    imagePreviewBar.classList.add('hidden');
    imagePreviewThumb.src = '';
}

function applyPermissions(username) {
    const isDev = aiEngine.isDeveloper(username);
    apiKeyInput.classList.toggle('hidden', !isDev);
    saveKeyBtn.classList.toggle('hidden', !isDev);
    imageModeTab.classList.toggle('hidden', !isDev);
    devInspectorPanel.classList.toggle('hidden', !isDev);
    updateTopBanButtonState();

    if (!isDev || activeMode === 'chat') {
        activeMode = 'chat';
        chatModeTab.classList.add('active');
        imageModeTab.classList.remove('active');
        imageOptionsBar.classList.add('hidden');
        promptInput.placeholder = 'أدخل أمرك أو سؤالك للمحرك...';
    }
}

async function openEngine(username) {
    if (await isUserBanned(username)) {
        if (typeof AuthSystem !== 'undefined') AuthSystem.logout();
        showAuth();
        authMsg.textContent = '🚫 تم حظر هذا الحساب من استخدام المحرك بواسطة مطور الموقع.';
        return;
    }

    activeUsername = username;
    inspectingUsername = null;
    backToMyChatsBtn.classList.add('hidden');
    devToggleBanBtn.classList.add('hidden');
    promptForm.classList.remove('hidden');
    clearChatBtn.classList.remove('hidden');

    authScreen.classList.add('hidden');
    studioScreen.classList.remove('hidden');

    const tag = aiEngine.isDeveloper(username) ? ' (مطور الموقع)' : '';
    currentUserLabel.textContent = `${username}${tag}`;
    apiKeyInput.value = aiEngine.getApiKey();
    applyPermissions(username);

    await cloudRegisterUser(username);

    const loaded = normalizeChatsArray(await cloudLoadUserChats(username));
    if (loaded.length === 0) {
        conversations = [];
        await createNewConversation(false);
    } else {
        conversations = loaded;
        activeChatId = conversations[0].id;
        await saveConversations();
    }

    renderChatsList();
    renderActiveConversation();
    await refreshDevUsersList();
}

function showAuth() {
    studioScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
}

async function initSession() {
    if (typeof AuthSystem !== 'undefined') {
        const saved = AuthSystem.getCurrentUser();
        if (saved) {
            await openEngine(saved);
            return;
        }
    }
    showAuth();
}

devToggleBanBtn.addEventListener('click', async () => {
    if (!inspectingUsername) return;
    await toggleBanForUser(inspectingUsername);
});

devUserSearch.addEventListener('input', () => {
    drawDevUsersFromCache();
});

backToMyChatsBtn.addEventListener('click', async () => {
    await exitUserInspection();
});

toggleSidebarBtn.addEventListener('click', () => {
    chatsSidebar.classList.toggle('collapsed');
});

closeSidebarBtn.addEventListener('click', () => {
    chatsSidebar.classList.add('collapsed');
});

newChatSidebarBtn.addEventListener('click', async () => {
    await createNewConversation(true);
    if (window.innerWidth <= 820) {
        chatsSidebar.classList.add('collapsed');
    }
});

clearChatBtn.addEventListener('click', async () => {
    await createNewConversation(true);
});

attachImageBtn.addEventListener('click', () => {
    imageFileInput.click();
});

imageFileInput.addEventListener('change', () => {
    const file = imageFileInput.files && imageFileInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
        const dataUrl = reader.result;
        const base64 = String(dataUrl).split(',')[1] || '';
        pendingImage = {
            name: file.name,
            mimeType: file.type || 'image/jpeg',
            dataUrl,
            base64
        };
        imagePreviewThumb.src = dataUrl;
        imagePreviewName.textContent = file.name;
        imagePreviewBar.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
});

removeImageBtn.addEventListener('click', () => {
    clearPendingImage();
});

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
    if (await isUserBanned(user)) {
        authMsg.textContent = '🚫 هذا الحساب محظور من استخدام المحرك.';
        return;
    }

    if (typeof AuthSystem !== 'undefined') {
        try {
            const res = isLoginMode
                ? await AuthSystem.login(user, pass)
                : await AuthSystem.register(user, pass);
            if (res && res.ok) {
                authMsg.textContent = '';
                await openEngine(res.user || user);
                return;
            }
            authMsg.textContent = (res && res.message) || 'بيانات الدخول غير صحيحة.';
            return;
        } catch (err) {
            authMsg.textContent = 'تنبيه: ' + err.message;
        }
    }
    await openEngine(user);
});

logoutBtn.addEventListener('click', () => {
    if (typeof AuthSystem !== 'undefined') AuthSystem.logout();
    activeUsername = '';
    inspectingUsername = null;
    conversations = [];
    activeChatId = null;
    allUsersCache = [];
    clearPendingImage();
    aiEngine.resetSession();
    chatFeed.innerHTML = '';
    showAuth();
});

saveKeyBtn.addEventListener('click', async () => {
    if (!aiEngine.isDeveloper(activeUsername) || inspectingUsername) return;
    aiEngine.setApiKey(apiKeyInput.value);
    const chat = getActiveConversation();
    if (chat) {
        chat.messages.push({ role: 'ai', text: 'تم تحديث مفتاح API داخل المحرك.' });
        await saveConversations();
    }
    appendAiMessageToDom('تم تحديث مفتاح API داخل المحرك.');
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

function appendUserMessageToDom(text, attachedImgUrl) {
    const row = document.createElement('div');
    row.className = 'msg-row user';
    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    if (text) {
        const p = document.createElement('div');
        p.textContent = text;
        bubble.appendChild(p);
    }
    if (attachedImgUrl) {
        const img = document.createElement('img');
        img.className = 'user-attached-img';
        img.src = attachedImgUrl;
        img.alt = 'صورة مرسلة';
        bubble.appendChild(img);
    }
    row.appendChild(bubble);
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
}

function appendAiMessageToDom(text) {
    const row = document.createElement('div');
    row.className = 'msg-row ai';
    row.innerHTML = `<div class="msg-bubble"></div>`;
    const bubble = row.querySelector('.msg-bubble');
    bubble.textContent = text;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
    return bubble;
}

function appendGeneratedImageToDom(promptText, styleName, imgSrc) {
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
    if (inspectingUsername) return;

    if (await isUserBanned(activeUsername)) {
        if (typeof AuthSystem !== 'undefined') AuthSystem.logout();
        showAuth();
        authMsg.textContent = '🚫 تم حظر حسابك من استخدام المحرك.';
        return;
    }

    const text = promptInput.value.trim();
    const imageToSend = pendingImage;

    if (!text && !imageToSend) return;

    const chat = getActiveConversation();
    if (!chat) return;

    if (chat.title === 'محادثة جديدة') {
        chat.title = (text || imageToSend.name || 'صورة مرسلة').slice(0, 28);
        renderChatsList();
    }

    appendUserMessageToDom(text, imageToSend ? imageToSend.dataUrl : null);
    chat.messages.push({
        role: 'user',
        text,
        attachedImgUrl: imageToSend ? imageToSend.dataUrl : null
    });
    await saveConversations();
    await refreshDevUsersList();

    promptInput.value = '';
    promptInput.style.height = 'auto';
    clearPendingImage();

    if (activeMode === 'image') {
        if (!aiEngine.isDeveloper(activeUsername)) {
            const denyMsg = 'هذه الوحدة متاحة لحساب مطور الموقع فقط.';
            chat.messages.push({ role: 'ai', text: denyMsg });
            await saveConversations();
            appendAiMessageToDom(denyMsg);
            return;
        }
        const imgSrc = aiEngine.renderArtwork(text || 'تصميم فني', selectedStyle);
        chat.messages.push({
            role: 'ai',
            text: text || 'تصميم فني',
            styleName: selectedStyle,
            generatedImg: imgSrc
        });
        await saveConversations();
        appendGeneratedImageToDom(text || 'تصميم فني', selectedStyle, imgSrc);
        return;
    }

    const bubble = appendAiMessageToDom('جاري المعالجة في المحرك...');
    try {
        const reply = await aiEngine.ask(text, imageToSend, (modelName) => {
            bubble.textContent = `إعادة محاولة عبر النموذج ${modelName}...`;
        });
        bubble.textContent = reply;
        chat.messages.push({ role: 'ai', text: reply });
        await saveConversations();
        await refreshDevUsersList();
    } catch (err) {
        const errText = `تنبيه المحرك: ${err.message}`;
        bubble.textContent = errText;
        chat.messages.push({ role: 'ai', text: errText });
        await saveConversations();
    }
    chatFeed.scrollTop = chatFeed.scrollHeight;
});

promptInput.addEventListener('input', () => {
    promptInput.style.height = 'auto';
    promptInput.style.height = Math.min(promptInput.scrollHeight, 130) + 'px';
});

initSession();
