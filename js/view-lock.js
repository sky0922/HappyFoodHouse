// 鎖定是裝置偏好，與玩家進度和測試模式無關。
function setupViewLock(toast) {
    const key = 'happy-food-house-view-lock';
    const button = document.getElementById('viewLock');
    const root = document.documentElement;

    // 只阻擋縮放手勢，單指拖曳仍交由遊戲與原生控制項處理。
    function preventZoom(event) {
        if (event.type === 'touchmove' && event.touches.length < 2) return;
        if (event.type === 'wheel' && !event.ctrlKey) return;
        if (event.cancelable) event.preventDefault();
    }

    // 解鎖時移除事件，恢復瀏覽器原本的操作方式。
    function apply(locked) {
        root.classList.toggle('view-locked', locked);
        button.setAttribute('aria-pressed', String(locked));
        button.textContent = locked ? '🔒' : '🔓';
        for (const type of ['gesturestart', 'gesturechange', 'touchmove', 'wheel']) {
            if (locked) document.addEventListener(type, preventZoom, { passive: false });
            else document.removeEventListener(type, preventZoom);
        }
        if (locked) window.scrollTo(0, 0);
    }

    let initial = false;
    try {
        initial = localStorage.getItem(key) === 'on';
    } catch {
        // 停用儲存時預設解鎖。
    }
    apply(initial);
    button.addEventListener('click', () => {
        const locked = !root.classList.contains('view-locked');
        apply(locked);
        try {
            localStorage.setItem(key, locked ? 'on' : 'off');
        } catch {
            toast(tr('lockError'));
        }
    });
}
