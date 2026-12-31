// 每週圖鑑的時間、收集及領獎規則，瀏覽器和測試共用。
(function initAlbum(root) {
    'use strict';
    const C = root.FoodSettings || require('./settings.js');
    const rules = C.album;
    const day = 86400000;
    const week = 7 * day;
    // Unix 紀元後第一個台灣週日零時。
    const anchor = 3 * day - rules.offsetHours * 3600000;
    const groups = Object.keys(C.series);

    // 以週日起始時間為週識別碼，跨年仍連續。
    function weekStart(now) {
        return anchor + Math.floor((now - anchor) / week) * week;
    }

    // 建立本週空白紀錄，單件狀態為未收集、可領、已領。
    function blank(now) {
        return {start: weekStart(now), entries: {}, chests: {}};
    }

    // 舊檔只在首次升級補登庫存，跨週不可重新掃描舊物。
    function sync(s, now = Date.now()) {
        if (!s.album) {
            s.album = blank(now);
            for (const o of [...s.board, ...s.warehouse]) mark(s.album, o);
            return true;
        }
        if (s.album.start >= weekStart(now)) return false;
        s.album = blank(now);
        return true;
    }

    // 只登記實際取得的等級，重複取得不改變領取紀錄。
    function mark(album, o) {
        if (o?.kind !== 'item' || !groups.includes(o.series) ||
            !Number.isInteger(o.level) || !C.series[o.series].names[o.level - 1]) return;
        const key = o.series + '-' + o.level;
        album.entries[key] ??= 1;
    }

    // 開箱、合成及系統獎勵共用取得入口。
    function collect(s, o, now = Date.now()) {
        if (o?.kind !== 'item') return;
        sync(s, now);
        mark(s.album, o);
    }

    // 系列集滿即可領寶箱，不要求先領完單件。
    function progress(album, id) {
        const total = C.series[id].names.length;
        let found = 0;
        for (let lv = 1; lv <= total; lv++) {
            if (album.entries[id + '-' + lv]) found++;
        }
        return {found, total, ready: found === total && !album.chests[id]};
    }

    // 驗證目前週期及領取資格後才加金幣，零級代表系列寶箱。
    function claim(s, id, lv, now = Date.now()) {
        sync(s, now);
        if (!groups.includes(id) || !Number.isInteger(lv)) return 0;
        const key = id + '-' + lv;
        const info = progress(s.album, id);
        if (lv === 0) {
            if (!info.ready) return 0;
            s.album.chests[id] = true;
        } else {
            if (lv < 1 || lv > info.total || s.album.entries[key] !== 1) return 0;
            s.album.entries[key] = 2;
        }
        const amount = rules.gold * (lv ? 1 : info.total);
        s.gold += amount;
        return amount;
    }

    // 允許沒有圖鑑欄位的舊檔，檢查新檔的紀錄形狀。
    function valid(a) {
        return a === undefined || (Number.isSafeInteger(a?.start) && weekStart(a.start) === a.start &&
            !!a.entries && typeof a.entries === 'object' && !Array.isArray(a.entries) &&
            !!a.chests && typeof a.chests === 'object' && !Array.isArray(a.chests));
    }

    const api = {groups, week, blank, sync, collect, progress, claim, valid};
    root.FoodAlbum = api;
    if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
