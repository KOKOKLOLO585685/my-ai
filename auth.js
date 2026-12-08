const SUPABASE_URL = 'https://mxlsjnkkucxosauxjzqs.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_whzGV49iRS7K2VaHeI8HOQ_3S8SlBw-';

const LOSS_LIMIT = 10;
const SESSION_KEY = 'supabasePlatform_activeUser_v1';
const FALLBACK_DB_KEY = 'supabasePlatform_offlineFallback_v1';

const AuthSystem = {
    currentAccount: null,

    getCurrentUser() {
        return localStorage.getItem(SESSION_KEY);
    },

    setCurrentUser(username) {
        if (username) {
            localStorage.setItem(SESSION_KEY, username);
        } else {
            localStorage.removeItem(SESSION_KEY);
            this.currentAccount = null;
        }
    },

    getFallbackDB() {
        try {
            return JSON.parse(localStorage.getItem(FALLBACK_DB_KEY)) || {};
        } catch (_) {
            return {};
        }
    },

    saveFallbackDB(db) {
        localStorage.setItem(FALLBACK_DB_KEY, JSON.stringify(db));
    },

    headers(preferReturn = false) {
        const cleanKey = (SUPABASE_ANON_KEY || '').trim();
        const h = {
            'apikey': cleanKey,
            'Authorization': `Bearer ${cleanKey}`,
            'Content-Type': 'application/json'
        };
        if (preferReturn) h['Prefer'] = 'return=representation';
        return h;
    },

    normalizeRow(row) {
        return {
            username: row.username,
            password: row.password || '',
            scores: row.scores || {},
            totalLosses: typeof row.total_losses === 'number' ? row.total_losses : 0
        };
    },

    async fetchRow(username) {
        const cleanUser = (username || '').trim();
        if (!cleanUser) return { row: null, error: null, networkError: false };

        const baseUrl = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
        const url = `${baseUrl}/rest/v1/players?username=eq.${encodeURIComponent(cleanUser)}&select=*`;

        try {
            const res = await fetch(url, { headers: this.headers() });
            if (!res.ok) {
                const errText = await res.text();
                return { row: null, error: `خطأ من Supabase (${res.status}): ${errText}`, networkError: false };
            }
            const rows = await res.json();
            return { row: rows.length ? rows[0] : null, error: null, networkError: false };
        } catch (err) {
            return { row: null, error: err.message, networkError: true };
        }
    },

    async register(username, password) {
        const cleanUser = username.trim();
        const cleanPass = password.trim();
        if (!cleanUser || !cleanPass) {
            return { ok: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور.' };
        }

        const { row: existing, error: checkErr, networkError } = await this.fetchRow(cleanUser);

        if (networkError) {
            const db = this.getFallbackDB();
            if (db[cleanUser]) {
                return { ok: false, message: 'هذا الاسم مستخدم مسبقاً!' };
            }
            const newAcc = {
                username: cleanUser,
                password: cleanPass,
                scores: {},
                totalLosses: 0
            };
            db[cleanUser] = newAcc;
            this.saveFallbackDB(db);
            this.setCurrentUser(cleanUser);
            this.currentAccount = newAcc;
            return { ok: true, user: cleanUser };
        }

        if (checkErr) return { ok: false, message: checkErr };
        if (existing) return { ok: false, message: 'هذا الاسم مستخدم مسبقاً!' };

        const baseUrl = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
        const payload = {
            username: cleanUser,
            password: cleanPass,
            scores: {},
            total_losses: 0
        };

        try {
            const res = await fetch(`${baseUrl}/rest/v1/players`, {
                method: 'POST',
                headers: this.headers(true),
                body: JSON.stringify(payload)
            });
            if (!res.ok) {
                const errText = await res.text();
                return { ok: false, message: `تعذر إنشاء الحساب (${res.status}): ${errText}` };
            }
            const inserted = await res.json();
            const acc = this.normalizeRow((inserted && inserted[0]) || payload);
            const db = this.getFallbackDB();
            db[cleanUser] = acc;
            this.saveFallbackDB(db);
            this.setCurrentUser(cleanUser);
            this.currentAccount = acc;
            return { ok: true, user: cleanUser };
        } catch (err) {
            return { ok: false, message: `مشكلة اتصال: ${err.message}` };
        }
    },

    async login(username, password) {
        const cleanUser = username.trim();
        const cleanPass = password.trim();
        const { row, error, networkError } = await this.fetchRow(cleanUser);

        if (networkError) {
            const db = this.getFallbackDB();
            const localAcc = db[cleanUser];
            if (!localAcc || localAcc.password !== cleanPass) {
                return { ok: false, message: 'اسم المستخدم أو كلمة المرور خاطئة!' };
            }
            this.setCurrentUser(cleanUser);
            this.currentAccount = localAcc;
            return { ok: true, user: cleanUser };
        }

        if (error) return { ok: false, message: error };
        if (!row || row.password !== cleanPass) {
            return { ok: false, message: 'اسم المستخدم أو كلمة المرور خاطئة!' };
        }

        const acc = this.normalizeRow(row);
        const db = this.getFallbackDB();
        db[cleanUser] = acc;
        this.saveFallbackDB(db);
        this.setCurrentUser(cleanUser);
        this.currentAccount = acc;
        return { ok: true, user: cleanUser };
    },

    logout() {
        this.setCurrentUser(null);
    },

    async fetchAccountData(username = this.getCurrentUser()) {
        if (!username) return null;
        if (this.currentAccount && this.currentAccount.username === username) {
            return this.currentAccount;
        }
        const { row, networkError } = await this.fetchRow(username);
        if (networkError || !row) {
            const db = this.getFallbackDB();
            if (db[username]) {
                this.currentAccount = db[username];
                return db[username];
            }
            return this.currentAccount || null;
        }
        const acc = this.normalizeRow(row);
        this.currentAccount = acc;
        return acc;
    },

    getAccountData() {
        return this.currentAccount;
    },

    getTotalScore() {
        if (!this.currentAccount || !this.currentAccount.scores) return 0;
        return Object.values(this.currentAccount.scores).reduce((sum, val) => sum + (Number(val) || 0), 0);
    },

    async updateGameScore(gameId, score) {
        const user = this.getCurrentUser();
        if (!user) return;
        const prevBest = (this.currentAccount && this.currentAccount.scores && this.currentAccount.scores[gameId]) || 0;
        if (score <= prevBest) return;

        const nextScores = { ...(this.currentAccount ? this.currentAccount.scores : {}), [gameId]: score };
        if (this.currentAccount) this.currentAccount.scores = nextScores;

        const db = this.getFallbackDB();
        if (db[user]) {
            db[user].scores = nextScores;
            this.saveFallbackDB(db);
        }

        const baseUrl = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
        try {
            await fetch(`${baseUrl}/rest/v1/players?username=eq.${encodeURIComponent(user)}`, {
                method: 'PATCH',
                headers: this.headers(),
                body: JSON.stringify({ scores: nextScores })
            });
        } catch (_) {}
    },

    async recordGameLoss() {
        const user = this.getCurrentUser();
        if (!user) return { totalLosses: 0 };

        const currentLosses = (this.currentAccount && typeof this.currentAccount.totalLosses === 'number')
            ? this.currentAccount.totalLosses
            : 0;
        const nextLosses = currentLosses + 1;

        this.currentAccount = {
            ...(this.currentAccount || { username: user, scores: {} }),
            totalLosses: nextLosses
        };

        const db = this.getFallbackDB();
        if (db[user]) {
            db[user].totalLosses = nextLosses;
            this.saveFallbackDB(db);
        }

        const baseUrl = (SUPABASE_URL || '').trim().replace(/\/+$/, '');
        try {
            await fetch(`${baseUrl}/rest/v1/players?username=eq.${encodeURIComponent(user)}`, {
                method: 'PATCH',
                headers: this.headers(),
                body: JSON.stringify({ total_losses: nextLosses })
            });
        } catch (_) {}

        return { totalLosses: nextLosses };
    }
};