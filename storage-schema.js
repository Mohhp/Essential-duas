// Validation and migration of data saved in localStorage.
//
// Runs before app.js. Every structured key has a rule describing the shape the
// app expects. An entry that is damaged, or that has a shape an older or newer
// version wrote, is removed so the app falls back to its default instead of
// failing. The rules are plain functions with no page access, so they can be
// unit-tested on their own.
(function (root) {
    'use strict';

    const SCHEMA_KEY = 'crown_schema_version';
    const SCHEMA_VERSION = 1;

    const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    const isList = Array.isArray;
    const inRange = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;

    const RULES = {
        crown_location: (v) => isObject(v) && inRange(v.lat, -90, 90) && inRange(v.lng, -180, 180),
        crown_prayer_reminders: isObject,
        crown_sr: (v) => isObject(v) && Object.values(v).every((e) =>
            isObject(e) && Number.isFinite(e.interval) && Number.isFinite(e.easeFactor) && Number.isFinite(e.nextReview)),
        crown_bookmarks: isList,
        crown_read: isList,
        crown_activity: isList,
        crown_collapsed_sections: isList,
        crown_custom_dhikr: isList,
        crown_dhikr_totals: isObject,
        crown_tasbeeh_daily_counts: isObject,
        crown_quran_bookmarks: isList,
        crown_quran_recent: isList,
        crown_quran_offline_surahs: isList,
        crown_quran_last_read: isObject,
        crown_quran_settings: isObject,
        crown_quran_meta: isObject
    };

    // Each step upgrades data written by the previous schema version.
    // Version 1 is the first recorded version, so there is nothing to migrate yet.
    const MIGRATIONS = {};

    function isValidEntry(key, raw) {
        const rule = RULES[key];
        if (!rule) return true;
        try {
            return rule(JSON.parse(raw));
        } catch (_) {
            return false;
        }
    }

    function validateStoredData(storage) {
        const removed = [];
        try {
            let version = parseInt(storage.getItem(SCHEMA_KEY), 10) || 0;
            while (version < SCHEMA_VERSION) {
                version += 1;
                if (MIGRATIONS[version]) MIGRATIONS[version](storage);
            }
            for (const key of Object.keys(RULES)) {
                const raw = storage.getItem(key);
                if (raw !== null && !isValidEntry(key, raw)) {
                    storage.removeItem(key);
                    removed.push(key);
                }
            }
            storage.setItem(SCHEMA_KEY, String(SCHEMA_VERSION));
        } catch (_) {
            // Storage blocked or full: the app still starts with its defaults.
        }
        return removed;
    }

    const api = { RULES, SCHEMA_KEY, SCHEMA_VERSION, isValidEntry, validateStoredData };
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.StorageSchema = api;
        try {
            const removed = validateStoredData(root.localStorage);
            if (removed.length) console.warn('[Storage] Reset damaged entries:', removed.join(', '));
        } catch (_) { /* localStorage unavailable */ }
    }
})(typeof window !== 'undefined' ? window : globalThis);
