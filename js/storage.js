/* Triple-layer safe storage: IndexedDB + localStorage mirror + optional Mac/Server JSON sync */
(function (global) {
  'use strict';

  const DB_NAME = 'spendlens_2027_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'state';
  const STATE_KEY = 'app_state_v1';
  const MIRROR_KEY = 'spendlens_2027_mirror_v1';

  const DEFAULT_SETTINGS = {
    currency: 'INR',
    monthlyBudget: 80000,
    theme: 'light',
    defaultYear: 2027,
    customCategories: [],
    lastExportedAt: null,
    changesSinceExport: 0,
    lastSavedAt: null,
    lastSyncedAt: null
  };

  function makeEmptyState() {
    return {
      version: 1,
      expenses: [],
      settings: Object.assign({}, DEFAULT_SETTINGS),
      updatedAt: new Date().toISOString()
    };
  }

  function openIDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        return reject(new Error('IndexedDB unavailable'));
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function idbGet() {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  async function idbSet(value) {
    const db = await openIDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, STATE_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  function mirrorGet() {
    try {
      const raw = localStorage.getItem(MIRROR_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function mirrorSet(value) {
    try {
      localStorage.setItem(MIRROR_KEY, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return makeEmptyState();
    const expenses = Array.isArray(raw.expenses)
      ? raw.expenses.filter(e => e && typeof e.date === 'string' && !Number.isNaN(Number(e.amount)))
          .map(e => ({
            id: String(e.id || ('exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7))),
            date: String(e.date).slice(0, 10),
            category: String(e.category || 'other'),
            description: String(e.description || '').trim(),
            amount: Math.round(Number(e.amount) * 100) / 100,
            isSample: Boolean(e.isSample),
            createdAt: e.createdAt || new Date().toISOString(),
            updatedAt: e.updatedAt || new Date().toISOString()
          }))
      : [];
    const settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings || {});
    if (!Array.isArray(settings.customCategories)) settings.customCategories = [];
    return {
      version: 1,
      expenses,
      settings,
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }

  class StorageEngine {
    constructor() {
      this.idbOk = false;
      this.mirrorOk = false;
      this.persisted = false;
      this.serverAvailable = false;
      this.serverBackupPath = null;
      this.lastServerSync = null;
      this.syncInFlight = false;
      this.syncPending = null;
      this.serverBackupCount = 0;
    }

    async requestPersistence() {
      try {
        if (navigator.storage && navigator.storage.persisted) {
          this.persisted = await navigator.storage.persisted();
          if (!this.persisted && navigator.storage.persist) {
            this.persisted = await navigator.storage.persist();
          }
        }
      } catch (_) {
        this.persisted = false;
      }
      return this.persisted;
    }

    async probeServer() {
      // Only probe HTTP/HTTPS origins (skip file://)
      if (!/^https?:/.test(location.protocol)) return false;
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1600);
        const res = await fetch('./api/health', { signal: ctrl.signal, cache: 'no-store' });
        clearTimeout(timer);
        if (!res.ok) return false;
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return false;
        const info = await res.json();
        if (info && info.ok && info.app === 'spendlens-2027') {
          this.serverAvailable = true;
          this.serverBackupPath = info.dataFile || 'data/expenses.json';
          this.serverBackupCount = info.backupCount || 0;
          return true;
        }
      } catch (_) {
        // Static hosting or offline — normal
      }
      this.serverAvailable = false;
      return false;
    }

    async load() {
      await this.requestPersistence();
      let localState = null;

      try {
        localState = await idbGet();
        this.idbOk = true;
      } catch (_) {
        this.idbOk = false;
      }

      const mirror = mirrorGet();
      if (!localState && mirror) {
        localState = mirror;
      } else if (localState && mirror) {
        // Pick whichever has newer updatedAt
        const lt = new Date(localState.updatedAt || 0).getTime();
        const mt = new Date(mirror.updatedAt || 0).getTime();
        if (mt > lt) localState = mirror;
      }

      localState = normalizeState(localState);

      // Check companion server backup
      const hasServer = await this.probeServer();
      if (hasServer) {
        try {
          const res = await fetch('./api/data', { cache: 'no-store' });
          if (res.ok) {
            const payload = await res.json();
            if (payload && payload.data && Array.isArray(payload.data.expenses)) {
              const serverState = normalizeState(payload.data);
              const localEmpty = localState.expenses.length === 0;
              const serverEmpty = serverState.expenses.length === 0;
              const st = new Date(serverState.updatedAt || 0).getTime();
              const lt = new Date(localState.updatedAt || 0).getTime();

              if ((!serverEmpty && localEmpty) || (st > lt && !serverEmpty)) {
                // Server has newer or existing safe copy — restore locally too
                localState = serverState;
                await this.saveLocalOnly(localState);
              } else if (!localEmpty && (serverEmpty || lt > st)) {
                // Push newer local data to server safe backup
                this.pushServer(localState);
              }
              this.lastServerSync = new Date().toISOString();
            }
          }
        } catch (_) {
          // ignore network hiccup
        }
      }

      return localState;
    }

    async saveLocalOnly(state) {
      try {
        await idbSet(state);
        this.idbOk = true;
      } catch (_) {
        this.idbOk = false;
      }
      this.mirrorOk = mirrorSet(state);
    }

    async save(state, options) {
      const opts = options || {};
      const now = new Date().toISOString();
      state.updatedAt = now;
      state.settings.lastSavedAt = now;
      if (opts.markChange !== false) {
        state.settings.changesSinceExport = (state.settings.changesSinceExport || 0) + 1;
      }

      await this.saveLocalOnly(state);

      if (this.serverAvailable) {
        this.pushServer(state);
      }
      return state;
    }

    pushServer(state) {
      if (!this.serverAvailable) return;
      const snapshot = JSON.parse(JSON.stringify(state));
      if (this.syncInFlight) {
        this.syncPending = snapshot;
        return;
      }
      this.syncInFlight = true;
      fetch('./api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snapshot)
      })
        .then(r => r.ok ? r.json() : null)
        .then(info => {
          if (info && info.ok) {
            this.lastServerSync = info.savedAt || new Date().toISOString();
            this.serverBackupCount = info.backupCount || this.serverBackupCount;
            if (typeof global.onServerSyncUpdate === 'function') {
              global.onServerSyncUpdate(this.getStatus());
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          this.syncInFlight = false;
          if (this.syncPending) {
            const next = this.syncPending;
            this.syncPending = null;
            this.pushServer(next);
          }
        });
    }

    async forceServerBackup() {
      if (!this.serverAvailable) return { ok: false, error: 'Server sync not active' };
      const res = await fetch('./api/backup', { method: 'POST' });
      const data = await res.json();
      if (data && data.ok) {
        this.serverBackupCount = data.backupCount || this.serverBackupCount;
      }
      return data;
    }

    async listServerBackups() {
      if (!this.serverAvailable) return [];
      const res = await fetch('./api/backups', { cache: 'no-store' });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.backups) ? data.backups : [];
    }

    async estimateUsage() {
      try {
        if (navigator.storage && navigator.storage.estimate) {
          return await navigator.storage.estimate();
        }
      } catch (_) {}
      return null;
    }

    getStatus() {
      return {
        idbOk: this.idbOk,
        mirrorOk: this.mirrorOk,
        persisted: this.persisted,
        serverAvailable: this.serverAvailable,
        serverBackupPath: this.serverBackupPath,
        serverBackupCount: this.serverBackupCount,
        lastServerSync: this.lastServerSync
      };
    }
  }

  global.StorageEngine = StorageEngine;
  global.SPEND_DEFAULTS = { DEFAULT_SETTINGS, makeEmptyState, normalizeState };
})(window);
