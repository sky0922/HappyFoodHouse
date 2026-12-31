// 兩種模式共用語言偏好，獨立於一般版與測試版的遊戲進度。
const FoodLanguage = (() => {
    const key = 'happy-food-house-language';
    const locales = {'zh-TW': FoodZH, en: FoodEN};
    let lang = 'zh-TW';
    try {
        if (localStorage.getItem(key) === 'en') lang = 'en';
    } catch {
        // 瀏覽器封鎖儲存時仍可在本次遊玩中切換。
    }

    // 讀取目前語言並依編號填入動態數值。
    function translate(id, ...args) {
        const template = locales[lang][id] ?? FoodZH[id];
        if (!args.length) return template;
        return template.replace(/\{(\d+)\}/g, (_, index) => args[index]);
    }

    // 套用固定文字、讀屏標籤與品項名稱，不更動物件代碼。
    function apply(testing) {
        FoodSettings.applyNames(locales[lang]);
        document.documentElement.lang = lang;
        document.title = translate('title') + (testing ? translate('testSuffix') : '');
        for (const el of document.querySelectorAll('[data-text]')) {
            el.textContent = translate(el.dataset.text);
        }
        for (const el of document.querySelectorAll('[data-label]')) {
            el.setAttribute('aria-label', translate(el.dataset.label));
        }
        const button = document.getElementById('language');
        button.textContent = lang === 'en' ? '繁中' : 'English';
        button.lang = lang === 'en' ? 'zh-TW' : 'en';
    }

    // 立即切換並回報是否成功記住玩家偏好。
    function toggle(testing) {
        lang = lang === 'en' ? 'zh-TW' : 'en';
        apply(testing);
        try {
            localStorage.setItem(key, lang);
            return true;
        } catch {
            return false;
        }
    }
    return {apply, toggle, translate};
})();
const tr = FoodLanguage.translate;
