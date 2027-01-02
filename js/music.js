// 使用獨立播放器，音效的重播與靜音都不會改變配樂位置。
(() => {
    const button = document.getElementById('music');
    const key = 'happy-food-house-music';
    const track = new Audio();
    track.loop = true;
    track.preload = 'none';
    track.src = FoodSettings.music.src;
    let enabled = FoodSettings.music.enabled;
    let started = false;
    let pending = false;
    try {
        const saved = localStorage.getItem(key);
        if (saved !== null) enabled = saved === 'on';
    } catch { /* 本次遊玩仍可切換。 */ }

    function refresh() {
        button.title = tr(enabled ? 'musicOff' : 'musicOn');
        button.setAttribute('aria-label', button.title);
        button.setAttribute('aria-pressed', String(enabled));
    }

    function resume() {
        if (!started || !enabled || document.hidden || pending || !track.paused) return;
        pending = true;
        track.play().catch(() => {
            // 瀏覽器要求手勢時，下一次操作再試。
        }).finally(() => { pending = false; });
    }

    function interact(event) {
        if (button.contains(event.target)) return;
        started = true;
        resume();
    }

    button.addEventListener('click', () => {
        started = true;
        enabled = !enabled;
        if (enabled) resume();
        else track.pause();
        refresh();
        try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    });
    refresh();
    document.getElementById('language').addEventListener('click', () => setTimeout(refresh, 0));
    for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) {
        document.addEventListener(type, interact, {capture: true, passive: true});
    }
    for (const type of ['blur', 'pagehide']) window.addEventListener(type, () => track.pause());
    for (const type of ['focus', 'pageshow']) window.addEventListener(type, resume);
    document.addEventListener('visibilitychange', () => document.hidden ? track.pause() : resume());
})();
