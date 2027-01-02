// 圖鑑視窗只在開啟期間建立格子與可見性觀察器。
function createAlbumUI({state, modal, show, node, art, save, fmt, setLabel}) {
    const A = FoodAlbum, C = FoodSettings;
    const trigger = document.getElementById('album');
    const body = document.getElementById('modalBody');
    const total = A.groups.reduce((n, id) => n + C.series[id].names.length, 0);
    let timer, observer, summary, balance, current;
    let paused = false;

    // 更新入口與視窗數字，不重建其他系列。
    function refresh() {
        const s = state();
        const entries = Object.values(s.album.entries);
        const pending = entries.includes(1) || A.groups.some(id => A.progress(s.album, id).ready);
        trigger.classList.toggle('has-prize', pending);
        trigger.setAttribute('aria-label', pending ? tr('albumReady') : tr('album'));
        if (current) {
            summary.textContent = tr('week') + entries.length + ' / ' + total;
            setLabel(balance, '🪙 ' + fmt(s.gold));
        }
    }

    // 單件只提示一次，寶箱離開可視區即停，回來再提示。
    function reveal(entries) {
        for (const entry of entries) {
            const button = entry.target;
            if (!current || button.disabled) continue;
            const chest = button.classList.contains('album-chest');
            const visible = entry.isIntersecting && entry.intersectionRatio >= .35;
            if (chest) button.classList.toggle('shake', visible);
            else if (visible) {
                button.classList.add('shake');
                observer.unobserve(button);
            }
        }
    }

    // 正式素材可替換金幣與兩種寶箱，占位圖不需要外部資源。
    function icon(name, fallback) {
        const span = node('span', fallback, 'art');
        if (name !== 'coin') {
            span.classList.add('chest-placeholder', name);
            span.textContent = '';
        }
        if (C.assets.enabled) {
            const image = new Image();
            image.alt = '';
            image.src = C.assets.base + 'album-' + name + '.webp';
            // 圖片未備妥時保留金幣或寶箱占位造型。
            image.onerror = () => { image.remove(); };
            image.onload = () => { span.classList.remove('chest-placeholder'); };
            if (name === 'coin') image.onerror = () => { span.textContent = fallback; };
            span.replaceChildren(image);
        }
        return span;
    }

    // 單次更新單件或箱子，領過的物品直接共用棋盤靜態圖。
    function paint(button, id, lv) {
        const a = state().album;
        const info = A.progress(a, id);
        const status = lv ? a.entries[id + '-' + lv] : a.chests[id] ? 2 : info.ready ? 1 : 0;
        const amount = C.album.gold * (lv || info.total);
        const label = lv ? C.series[id].names[lv - 1] : C.series[id].name + tr('chest');
        const done = status === 2;
        button.disabled = status !== 1;
        button.classList.toggle('available', !button.disabled);
        button.classList.remove('shake');
        button.setAttribute('aria-label', label + (done ? tr('already') :
            status ? tr('collect') + amount + tr('coins') : tr('incomplete')));
        const picture = lv ? (done ? art(FoodEngine.item(id, lv)) : icon('coin', '🪙')) :
            (done ? icon('open') : icon('closed'));
        button.replaceChildren(picture, node('span', done ? (lv ? label : tr('chestClaimed')) : fmt(amount)));
        if (!button.disabled) observer.observe(button);
    }

    // 兌領前再核對週次，拒絕午夜前仍在畫面上的過期獎勵。
    function redeem(button, id, lv) {
        const s = state();
        const now = Date.now();
        if (A.sync(s, now) || current !== s.album) {
            save();
            build();
            return;
        }
        const amount = A.claim(s, id, lv, now);
        if (!amount) return;
        FoodSound.play('coin');
        save();
        document.getElementById('gold').textContent = fmt(s.gold);
        observer.unobserve(button);
        paint(button, id, lv);
        refresh();
        const burst = node('span', '✦ +' + fmt(amount), 'album-burst');
        button.append(burst);
        burst.addEventListener('animationend', () => burst.remove(), {once:true});
    }

    // 共用單件與寶箱按鈕，避免停用時淡化圖示。
    function slot(id, lv) {
        const button = node('button', '', lv ? 'album-slot' : 'album-chest');
        button.type = 'button';
        button.onclick = () => redeem(button, id, lv);
        paint(button, id, lv);
        return button;
    }

    // 每系列按等級排列，右上角放置該系列專屬寶箱。
    function build() {
        observer?.disconnect();
        current = state().album;
        modal.classList.add('album-open');
        observer = new IntersectionObserver(reveal, {root: modal, threshold: .35});
        const bar = node('div', '', 'album-bar');
        summary = node('strong', '');
        balance = node('strong', '');
        balance.setAttribute('aria-live', 'polite');
        bar.append(summary, balance);
        body.replaceChildren(bar, node('p', tr('albumNote'), 'album-note'));
        for (const id of A.groups) {
            const info = A.progress(current, id);
            const section = node('section', '', 'album-series');
            const heading = node('div', '', 'album-heading');
            heading.append(node('h3', C.series[id].name), node('span', info.found + ' / ' + info.total), slot(id, 0));
            const grid = node('div', '', 'album-grid');
            for (let lv = 1; lv <= info.total; lv++) grid.append(slot(id, lv));
            section.append(heading, grid);
            body.append(section);
        }
        modal.scrollTop = 0;
        refresh();
    }

    // 每週只排一個重置計時器，不輪詢。
    function schedule() {
        clearTimeout(timer);
        if (paused) return;
        const delay = state().album.start + A.week - Date.now();
        timer = setTimeout(resume, Math.min(A.week, Math.max(1, delay)));
    }

    // 一般操作更新入口，跨週時同步重建開啟中的視窗。
    function update() {
        const s = state();
        A.sync(s);
        if (current && current !== s.album) build();
        refresh();
        schedule();
    }

    // 背景停止計時和動畫。
    function pause() {
        paused = true;
        clearTimeout(timer);
        modal.classList.add('album-paused');
    }

    // 重新聚焦或時間到時補做一次週期檢查。
    function resume() {
        paused = false;
        modal.classList.remove('album-paused');
        if (A.sync(state())) save();
        update();
    }

    // 關閉時釋放圖鑑節點與動畫。
    function dispose() {
        if (!current) return;
        observer.disconnect();
        current = null;
        modal.classList.remove('album-open');
        body.replaceChildren();
    }

    // 進入前先確認當週資格。
    function openAlbum() {
        if (A.sync(state())) save();
        show(tr('weekly'), build);
        schedule();
    }

    trigger.onclick = openAlbum;
    modal.addEventListener('close', dispose);
    return {update, pause, resume};
}
