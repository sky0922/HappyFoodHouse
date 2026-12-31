// 共用固定數量的播放器，直接開啟 index.html 也能使用本機音檔。
const FoodSound = (() => {
    const key = 'happy-food-house-sound';
    const button = document.getElementById('sound');
    const players = new Map();
    let enabled = true;
    let suspended = document.hidden;
    try {
        enabled = localStorage.getItem(key) !== 'off';
    } catch {
        // 無法儲存時仍可切換本次遊戲的音效。
    }

    // 每個音效只建立一次，連點同一種類時從頭播放。
    function prepare() {
        if (players.size || !enabled) return;
        for (const [name, volume] of Object.entries(FoodSettings.soundVolume)) {
            const clip = new Audio();
            clip.preload = 'auto';
            clip.volume = volume;
            clip.src = 'assets/audio/' + name + '.wav';
            players.set(name, clip);
        }
    }

    // 停止上一段尾音，避免整批慶祝與一般交付疊音。
    function stop(name) {
        const clip = players.get(name);
        if (clip && !clip.paused) clip.pause();
    }

    // 只回應當下的成功操作，播放受限時不排隊補播。
    function play(name) {
        if (!enabled || suspended || document.hidden) return;
        const clip = players.get(name);
        if (!clip) return;
        if (name === 'batch') stop('deliver');
        if (name === 'deliver') stop('batch');
        if (clip.currentTime) clip.currentTime = 0;
        clip.play().catch(() => {
            // 分頁切換、靜音或瀏覽器拒絕播放都不影響遊戲結算。
        });
    }

    // 離開遊戲時立即停止，回來後不續播過期提示。
    function pause() {
        suspended = true;
        for (const name of players.keys()) stop(name);
    }

    // 恢復接受新的播放事件。
    function resume() {
        suspended = false;
    }

    // 同步中英文讀屏標籤及圖示。
    function refresh() {
        button.textContent = enabled ? '🔊' : '🔇';
        button.title = tr(enabled ? 'mute' : 'unmute');
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(enabled));
    }

    // 一般版與測試版使用相同的音效偏好。
    function toggle() {
        enabled = !enabled;
        if (enabled) {
            prepare();
            resume();
            play('spawn');
        } else {
            pause();
        }
        refresh();
        try {
            localStorage.setItem(key, enabled ? 'on' : 'off');
        } catch {
            // 此時偏好僅在目前分頁有效。
        }
    }

    prepare();
    refresh();
    button.addEventListener('click', toggle);
    return {play, pause, resume, refresh};
})();
