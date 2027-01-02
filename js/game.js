// 公開網站固定使用一般版。本機測試入口才載入未發布的資源設定。
function bootFoodHouse() {
    const localTest = location.protocol === 'file:' &&
        new URLSearchParams(location.search).get('mode') === 'test';
    if (!localTest) return startFoodHouse(false);
    const script = document.createElement('script');
    script.src = 'tests/local-resources.js';
    script.onload = () => startFoodHouse(true);
    document.head.append(script);
}

// 依啟動模式選擇獨立存檔，保留既有的遊戲狀態。
function startFoodHouse(testing) {
'use strict';
const E=FoodEngine,C=E.C,$=id=>document.getElementById(id),board=$('board'),modal=$('modal'),Q=FoodOrders;

const KEY = testing ? 'happy-food-house-test-v1' : 'happy-food-house-v1';
$('mode').hidden = !testing;
FoodLanguage.apply(testing);
let storageOK = true;
let protectedSave = false;

// 測試資源只在首次建立或明確重設時提供。
function initialState() {
    const data = E.newState();
    if (testing) Object.assign(data, C.testResources);
    Q.generate(data);
    return data;
}

// 沿用原有進度，舊存檔補入任務及待發箱子。
function loadState() {
    try {
        const raw = localStorage.getItem(KEY);
        if (raw === null) return initialState();
        const data = JSON.parse(raw);
        if (!E.valid(data)) throw new Error(tr('invalidSave'));
        E.unlock(data);
        if (!data.orders) Q.generate(data);
        return data;
    } catch {
        protectedSave = true;
        storageOK = false;
        return initialState();
    }
}

let s = loadState();
FoodAlbum.sync(s);
let selected=-1,cost=C.costs.includes(s.cost)?s.cost:C.costs[0],lastTap=null,drag=null,hintTimer=null,energyTimer=null,toastTimer=null,active=!document.hidden&&document.hasFocus(),hinted=[];const cells=[],signatures=[];const fmt=n=>n.toLocaleString(document.documentElement.lang);
// 每次完整寫入同一筆進度，避免覆蓋無法辨識的舊檔。
function save(){if(protectedSave)return;try{localStorage.setItem(KEY,JSON.stringify(s));storageOK=true}catch{storageOK=false;toast(tr('saveError'))}}
function meta(o){if(o.kind==='bag')return {name:tr('bag'),icon:'🎒',asset:'bag'};if(o.kind==='box'){const b=C.boxes.find(x=>x.id===o.id);return {name:b.name,icon:b.icon,max:0,asset:'box-'+b.id}}const d=C.series[o.series];return {name:d.names[o.level-1],icon:d.icons[o.level-1],max:d.names.length,asset:o.series+'-'+o.level,series:d}}
function art(o){const d=meta(o),wrap=document.createElement('span');wrap.className='art';if(C.assets.enabled){const img=document.createElement('img');img.src=C.assets.base+d.asset+'.webp';img.alt='';img.draggable=false;img.onerror=()=>{img.remove();wrap.textContent=d.icon};wrap.append(img)}else wrap.textContent=d.icon;return wrap}
function crown(){const n=document.createElement('span');n.className='crown';n.title=tr('max');if(C.assets.enabled){const img=document.createElement('img');img.src=C.assets.crown;img.alt=tr('max');img.onerror=()=>{img.remove();n.textContent='👑'};n.append(img)}else n.textContent='👑';return n}
for(let i=0;i<s.board.length;i++){const b=document.createElement('button');b.className='cell';b.type='button';b.dataset.index=i;b.setAttribute('role','gridcell');b.setAttribute('aria-label',tr('empty'));board.append(b);cells.push(b)}
// 棋盤僅繪製圖像與滿級皇冠，讀屏仍提供等級。
function drawCell(i){const o=s.board[i],sig=JSON.stringify(o);if(signatures[i]!==sig){const cell=cells[i];cell.replaceChildren();cell.className='cell';if(o){const d=meta(o);cell.classList.add(o.kind==='box'?'box':o.kind==='bag'?'bag':d.series.reward?'reward':d.series.rare?'rare':'food');cell.append(art(o));if(o.kind==='item'&&o.level===d.max)cell.append(crown());cell.setAttribute('aria-label',d.name+(o.kind==='item'?tr('level', o.level):''));}else cell.setAttribute('aria-label',tr('empty'));signatures[i]=sig}cells[i].classList.toggle('selected',selected===i);cells[i].setAttribute('aria-selected',String(selected===i))}
function resources(){E.recover(s);$('energy').textContent=`${fmt(s.energy)}/${C.energyCap}`;if(s.energy>=C.energyCap)$('recovery').textContent=tr('fullEnergy');else $('recovery').textContent=tr('recover', Math.max(1,Math.ceil((s.recoverAt-Date.now())/60000)));$('gold').textContent=fmt(s.gold);$('stars').textContent=fmt(s.stars);$('candy').textContent=fmt(s.candy);const next=C.boxes.find(b=>!s.unlocked.includes(b.id));$('unlockText').textContent=s.pending.length?tr('waitingBox'):next?tr('lockedBox', next.name):tr('allBoxes');$('spentText').textContent=tr('spent', fmt(s.spent)) + `${next?` / ${next.unlock}`:''}`;$('progressBar').style.width=(next?Math.min(100,s.spent/next.unlock*100):100)+'%';scheduleEnergy()}
// 只為有明確餐點箱來源的餐點與箱子標示國旗。
function details(){
    const o=s.board[selected];
    const origin = o?.kind === 'box' ? o.id : C.series[o?.series]?.box;
    $('detailTitle').dataset.origin = origin || '';
    $('detailArt').replaceChildren();$('info').hidden=true;$('sell').hidden=true;if(!o){$('detailArt').classList.add('empty-plate');$('detailTitle').textContent=tr('select');$('detailText').textContent=tr('intro');return}const d=meta(o);$('detailArt').classList.remove('empty-plate');$('detailArt').append(art(o));$('detailTitle').textContent=d.name+(o.kind==='item'?` · Lv.${o.level}`:'');if(o.kind==='bag'){
    $('detailText').textContent = tr('left') + o.left + tr('useDivider') +
        (o.left > 1 && !E.hasSpace(s) ? tr('bothFull') : tr('bagHint'));
    return;
}
if(o.kind==='box'){$('detailText').textContent=tr('boxHint', cost, 1+Math.log2(cost));return}$('info').hidden=false;if(d.series.reward){$('detailText').textContent=tr('useHint', d.series.values[o.level-1], tr(d.series.reward), o.level===d.max ? tr('maxSuffix') : '');return}$('detailText').textContent=o.level===d.max?tr('maxHint'):tr('mergeHint');$('sell').hidden=false;$('sellValue').textContent='+'+E.sellValue(o)}
// 所有交易共用同一存檔與畫面更新流程。
function finish(message) {
    selected = -1;
    lastTap = null;
    changed();
    if (message) toast(message);
}
const albumUI = createAlbumUI({state: () => s, modal, show, node, art, save, fmt, setLabel});
if (!active) albumUI.pause();
// 同系列同等級全部打勾，不限制件數，也不改變物品操作或存檔。
function markNeeds(needed) {
    const description = tr('neededForOrder');
    for (const [i, cell] of cells.entries()) {
        const food = s.board[i];
        const wanted = food?.kind === 'item' && needed.has(food.series + '-' + food.level);
        cell.classList.toggle('order-needed', wanted);
        if (wanted) {
            if (cell.getAttribute('aria-description') !== description) {
                cell.setAttribute('aria-description', description);
            }
        } else if (cell.hasAttribute('aria-description')) {
            cell.removeAttribute('aria-description');
        }
    }
}

const updateOrders = createOrderUI({
    markNeeds,
    state: () => s, node, action, show, close: () => modal.close(), meta, art, setLabel, finish, toast, showEvolution
});

// 更新棋盤與相依的任務可交付狀態。
const gifts = setupGifts({show, node, fmt, modal, state: () => s, commit(next) {
    if (protectedSave) return false;
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch { return false; }
    s = next;
    storageOK = true;
    resources();
    return true;
}});
function render(){gifts.update();if(selected>=0&&!s.board[selected])selected=-1;for(let i=0;i<cells.length;i++)drawCell(i);$('capacity').textContent=tr('capacity', s.board.filter(Boolean).length, cells.length);resources();details();updateOrders();albumUI.update();save()}
// 同一次操作的收件提示與交易結果合併顯示。
let notice = '';
function toast(message) {
    clearTimeout(toastTimer);
    const text = notice ? notice + ' · ' + message : message;
    $('toast').textContent = text;
    $('toast').classList.add('visible');
    notice = text;
    queueMicrotask(() => { notice = ''; });
    toastTimer = setTimeout(() => $('toast').classList.remove('visible'), C.noticeMs);
}
function stopHint(){clearTimeout(hintTimer);hintTimer=null;for(const i of hinted)cells[i].classList.remove('hint');hinted=[]}
function scheduleHint(){stopHint();if(!active||modal.open)return;hintTimer=setTimeout(()=>{hintTimer=null;const pairs=E.candidates(s);if(!pairs.length)return;hinted=pairs[Math.floor(Math.random()*pairs.length)];for(const i of hinted)cells[i].classList.add('hint');hintTimer=setTimeout(stopHint,C.hintDuration)},C.hintMs)}
function activity(){if(!document.hidden)active=true;scheduleHint()}
function scheduleEnergy(){clearTimeout(energyTimer);energyTimer=null;if(!active||modal.open||s.energy>=C.energyCap||!s.recoverAt)return;const delay=Math.max(10,Math.min(60000,s.recoverAt-Date.now()+5));energyTimer=setTimeout(()=>{energyTimer=null;resources();save()},delay)}
// 只在新箱狀態改變時提示，避免反覆通知。
let previousBoxes = s.board.filter(o => o?.kind === 'box').length;
function changed() {
    render();
    activity();
    const boxes = s.board.filter(o => o?.kind === 'box');
    if (boxes.length > previousBoxes) {
        toast(tr('newBox'));
    }
    previousBoxes = boxes.length;
}
// 只有合成成功時播放音效，移動、交換和額外掉落不重複發聲。
function move(from, to) {
    const result = E.move(s, from, to);
    if (!result.ok) return;
    selected = result.at;
    lastTap = null;
    if (result.merged) FoodSound.play('merge');
    changed();
    if (result.merged && result.bonus) toast(tr('bonus') + meta(result.bonus).name);
}
// 僅更新新舊選取格，單純選取不觸發開箱或寫入存檔。
function selectCell(i) {
    const previous = selected;
    selected = i;
    if (previous >= 0 && previous !== i) drawCell(previous);
    drawCell(i);
    details();
}

// 已選取的餐點箱可不限間隔重複開箱，其他道具仍沿用雙擊規則。
function tap(i) {
    activity();
    const o = s.board[i];
    if (!o) {
        if (selected !== -1 && s.board[selected]) move(selected, i);
        return;
    }
    if (o.kind === 'box') {
        lastTap = null;
        if (selected !== i) {
            selectCell(i);
            return;
        }
        const result = E.open(s, i, cost);
        if (result.ok) FoodSound.play('spawn');
        changed();
        if (result.reason === 'full') toast(tr('fullBoard'));
        if (result.reason === 'energy') {
            if (s.candy > 0) candyDialog();
            else toast(tr('noEnergy'));
        }
        return;
    }
    const d=meta(o);const now=performance.now();if((o.kind==='bag'||d.series.reward)&&lastTap?.i===i&&now-lastTap.time<=C.doubleTapMs){lastTap=null;
if(o.kind==='bag'){
    const food = Q.unpack(s,i);
    if (!food) toast(tr('noSpace'));
    else {
        FoodSound.play('spawn');
        selected = o.left ? i : -1;
        changed();
        toast(tr('got') + meta(food).name + tr('remaining') + o.left + tr('times'));
    }
    return;
}
        useReward(i);
        return;
    }
    lastTap = {i, time: now};
    selectCell(i);
}

// 使用成功才把原圖移到獨立特效層，棋盤和存檔不等待動畫。
function useReward(i) {
    const result = E.use(s, i);
    if (!result.ok) return;
    const cell = cells[i];
    const picture = cell.querySelector('.art');
    selected = -1;
    changed();
    const amount = fmt(result.n);
    FoodSound.play(result.type === 'gold' ? 'coin' : 'energy');
    showPickup(cell, picture, result.type, amount);
    toast(tr('received', amount, tr(result.type)));
}

const pickups = new Set();

// 在原格疊上短暫的光圈、星芒與實際入帳數量，連續使用時限制節點數。
function showPickup(cell, picture, type, amount) {
    if (!active || document.hidden || !picture) return;
    if (pickups.size >= C.pickup.limit) removePickup(pickups.values().next().value);
    const effect = node('div', '', 'pickup pickup-' + type);
    effect.setAttribute('aria-hidden', 'true');
    effect.style.left = cell.offsetLeft + 'px';
    effect.style.top = cell.offsetTop + 'px';
    effect.style.width = cell.offsetWidth + 'px';
    effect.style.height = cell.offsetHeight + 'px';
    effect.style.setProperty('--duration', C.pickup.durationMs + 'ms');
    effect.append(picture);
    for (let n = 0; n < 6; n++) {
        const spark = node('i', '');
        spark.style.setProperty('--angle', (n * 60 + 15) + 'deg');
        effect.append(spark);
    }
    effect.append(node('b', '+' + amount));
    pickups.add(effect);
    board.append(effect);
    // 子元素的動畫會先結束，只在最外層結束時清除。
    function ended(event) {
        if (event.target === effect) removePickup(effect);
    }
    effect.addEventListener('animationend', ended);
    effect.addEventListener('animationcancel', ended);
}

// 只移除視覺節點，不碰已更新的棋盤內容。
function removePickup(effect) {
    pickups.delete(effect);
    effect.remove();
}

// 切到背景時立即回收所有特效。
function clearPickups() {
    for (const effect of pickups) removePickup(effect);
}

// 按下時記住原始位置，區分短按與拖曳。
function startDrag(e) {
    if (!e.isPrimary || e.button !== 0 || drag) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    stopHint();
    drag = {
        from: +cell.dataset.index, x: e.clientX, y: e.clientY,
        p: e.pointerId, moved: false, target: null, frame: 0
    };
    board.setPointerCapture(e.pointerId);
}

// 每幀最多移動一次原圖，僅變更進出格的外框。
function paintDrag() {
    const d = drag;
    d.frame = 0;
    const hit = document.elementFromPoint(d.left, d.top)?.closest('.cell');
    const target = hit === cells[d.from] ? null : hit;
    if (target !== d.target) {
        d.target?.classList.remove('drop-target');
        target?.classList.add('drop-target');
        d.target = target;
    }
    d.art.style.transform = 'translate3d(' + (d.left - d.x) + 'px,' + (d.top - d.y) + 'px,0)';
}

// 超過手指微動範圍才浮起圖像，合併同一幀內的移動事件。
function trackDrag(e) {
    if (!drag || drag.p !== e.pointerId) return;
    if (!drag.moved) {
        if (!s.board[drag.from] || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= C.dragThresholdPx) return;
        const source = cells[drag.from];
        drag.art = source.querySelector('.art');
        const rect = drag.art.getBoundingClientRect();
        Object.assign(drag.art.style, {
            width: rect.width + 'px', height: rect.height + 'px',
            left: rect.left + 'px', top: rect.top + 'px'
        });
        source.classList.add('dragging');
        drag.moved = true;
        lastTap = null;
    }
    drag.left = e.clientX;
    drag.top = e.clientY;
    if (!drag.frame) drag.frame = requestAnimationFrame(paintDrag);
}

// 放手、取消或切到背景時，清除浮動樣式及待執行的繪製。
function clearDrag(e) {
    if (!drag || (e && e.pointerId !== drag.p)) return;
    cancelAnimationFrame(drag.frame);
    drag.art?.removeAttribute('style');
    cells[drag.from].classList.remove('dragging');
    drag.target?.classList.remove('drop-target');
    drag = null;
    scheduleHint();
}

board.addEventListener('pointerdown', startDrag);
board.addEventListener('pointermove', trackDrag);
board.addEventListener('pointerup',e=>{if(!drag||drag.p!==e.pointerId)return;const d=drag,target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.cell');clearDrag();if(d.moved){if(target)move(d.from,+target.dataset.index);else activity()}else if(target&&+target.dataset.index===d.from)tap(d.from)});board.addEventListener('pointercancel',clearDrag);board.addEventListener('lostpointercapture',clearDrag);board.addEventListener('click',e=>{if(e.detail===0&&!drag){const c=e.target.closest('.cell');if(c)tap(+c.dataset.index)}});
// 背景遮罩的事件也以 dialog 為目標，需排除視窗內側留白。
function onBackdrop(event) {
    if (event.target !== modal) return false;
    const rect = modal.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX >= rect.right ||
        event.clientY < rect.top || event.clientY >= rect.bottom;
}

let backdropPress = false;
// 記錄按下位置，避免從視窗內拖曳到外面時誤關閉。
modal.addEventListener('pointerdown', event => {
    backdropPress = event.isPrimary && event.button === 0 && onBackdrop(event);
});

// 僅在遮罩上完成點擊才關閉，沿用既有關閉後的更新流程。
modal.addEventListener('click', event => {
    if (backdropPress && onBackdrop(event)) modal.close();
    backdropPress = false;
});

// 開啟共用視窗並暫停棋盤提示。
function show(title,body){backdropPress=false;stopHint();clearTimeout(energyTimer);energyTimer=null;$('modalTitle').textContent=title;$('modalBody').replaceChildren();body($('modalBody'));modal.showModal()}
// 動態文案中的資源符號沿用雙語模板，顯示時換成共用圖片。
const inlineIcons = {
    '🪙': 'ui/coin', '🍬': 'ui/candy-cane',
    '🌟': 'ui/rainbow-star', '🎒': 'items/bag'
};

// 只處理有資源標記的文字，缺圖時保留原始符號。
function setLabel(el, text) {
    if (!C.assets.enabled || !/[🪙🍬🌟🎒]/u.test(text)) {
        el.textContent = text;
        return;
    }
    el.replaceChildren();
    for (const token of text.split(/([🪙🍬🌟🎒])/u)) {
        if (!Object.hasOwn(inlineIcons, token)) {
            el.append(token);
            continue;
        }
        const image = new Image();
        image.className = 'inline-icon';
        image.alt = token;
        image.src = 'assets/' + inlineIcons[token] + '.webp';
        el.append(image);
    }
}

// 建立文字節點與指定樣式。
function node(tag, txt, cls) {
    const el = document.createElement(tag);
    setLabel(el, txt);
    if (cls) el.className = cls;
    return el;
}
function action(txt,fn){const b=node('button',txt,'primary');b.onclick=fn;return b}
// 保留滑桿與單顆增減，大量持有時可直接輸入精確數量。
function candyDialog() {
    if (!s.candy) return toast($('recovery').textContent + ' · ' + tr('noCandy'));
    show(tr('useCandy'), buildCandy);
}

// 數字與滑桿同步，只有有效整數可以送出。
function buildCandy(body) {
    body.append(node('p', $('recovery').textContent));
    body.append(node('p', tr('stock') + fmt(s.candy) + tr('eachCandy') + C.candyEnergy + tr('energyEnd')));
    const slider = node('input', '');
    const number = node('input', '', 'candy-count');
    slider.type = 'range';
    number.type = 'number';
    for (const input of [slider, number]) {
        input.min = 0;
        input.max = s.candy;
        input.value = 0;
        input.setAttribute('aria-label', tr('useCount'));
    }
    const display = node('strong', '');
    const go = action(tr('use'), consume);
    // 扣除指定數量，不代替玩家開箱。
    function consume() {
        if (!E.candy(s, number.valueAsNumber)) return;
        modal.close();
        changed();
        toast(tr('restored'));
    }
    // 顯示實際可增加的能量。
    function sync() {
        go.disabled = !number.validity.valid || !(number.valueAsNumber > 0);
        slider.value = number.value || 0;
        display.textContent = go.disabled ? tr('validCount') : '+' + fmt(number.valueAsNumber * C.candyEnergy) + tr('plusEnergy');
    }
    // 將按鈕與滑桿的調整限制在庫存內。
    function setAmount(n) {
        number.value = Math.min(s.candy, Math.max(0,n));
        sync();
    }
    number.oninput = sync;
    slider.oninput = () => setAmount(+slider.value);
    const controls = node('div','','quantity');
    controls.append(action('−', () => setAmount(+number.value-1)), slider,
        action('+', () => setAmount(+number.value+1)));
    body.append(number, display, controls, go);
    sync();
}

$('candyButton').onclick=candyDialog;$('energyButton').onclick=candyDialog;$('close').onclick=()=>modal.close();modal.addEventListener('close',()=>{render();activity()});$('help').onclick=()=>show(tr('help'),b=>{b.append(node('p',tr('howBox', C.openUpgrade.main.plusOne*100, C.openUpgrade.main.plusTwo*100, C.openUpgrade.rare.plusOne*100, C.openUpgrade.rare.cap)),node('p',tr('howMerge')),node('p',tr('howOrders')))});
// 棋盤與任務共用進化圖，查看需求不會更動棋盤選取狀態。
function showEvolution(o) {
    if (o?.kind !== 'item') return;
    const d = meta(o);
    const box = C.boxes.find(x => x.id === d.series.box);
    // 來源放在頂部，手機不必先捲過整個進化圖。
    function buildEvolution(body) {
        if (box) {
            const source = node('p', tr('source'), 'source-box');
            source.append(art(E.box(box.id)), box.name);
            body.append(source);
        }
        const grid = node('div', '', 'evolution');
        for (let level = 1; level <= d.max; level++) {
            const item = E.item(o.series, level);
            const cell = node('div', '', 'evo');
            if (level === o.level) cell.classList.add('current');
            cell.append(art(item), node('b', 'Lv.' + level), node('small', meta(item).name));
            if (level === d.max) cell.append(crown());
            const count = s.board.filter(x => x?.series === o.series && x.level === level).length;
            cell.append(node('span', tr('onBoard') + count + tr('pieces'), 'count'));
            grid.append(cell);
        }
        body.append(grid);
    }
    show(d.series.name + tr('evolution'), buildEvolution);
    modal.scrollTop = 0;
}

$('info').onclick = () => showEvolution(s.board[selected]);
$('sell').onclick=()=>{const i=selected,o=s.board[i],n=E.sellValue(o);if(!n)return;const run=()=>{if(s.board[i]!==o)return;E.sell(s,i);selected=-1;changed();toast(tr('sold', n))};if(o.level>=C.sellConfirmLevel)show(tr('confirmSell'),b=>{b.append(node('p',tr('sellPrompt', meta(o).name, o.level, n)),action(tr('confirmSell'),()=>{modal.close();run()}))});else run()};
$('reset').onclick=()=>show(tr('resetTitle'),b=>{b.append(node('p',tr('resetPrompt')),action(tr('confirmReset'),()=>{modal.close();protectedSave=false;s=initialState();setCost(C.costs[0]);selected=-1;lastTap=null;changed();toast(tr('resetDone')) }))});
// 初次遊玩及舊存檔使用預設倍率，之後沿用玩家的選擇。
const costButtons = document.querySelectorAll('[data-cost]');
function setCost(value) {
    cost = value;
    s.cost = value;
    for (const button of costButtons) {
        const current = +button.dataset.cost === value;
        button.classList.toggle('active', current);
        button.setAttribute('aria-pressed', String(current));
    }
}

// 選擇後立即存檔，直接關閉分頁也能保留倍率。
function chooseCost(event) {
    setCost(+event.currentTarget.dataset.cost);
    save();
    details();
    activity();
}

// 切換時保留棋盤、選取位置、倍率和所有進度。
function changeLanguage() {
    clearDrag();
    lastTap = null;
    clearTimeout(toastTimer);
    $('toast').classList.remove('visible');
    const remembered = FoodLanguage.toggle(testing);
    FoodSound.refresh();
    updateOrders.relabel();
    signatures.length = 0;
    render();
    activity();
    if (!remembered) toast(tr('languageError'));
}

// 以原始格號推算順時針轉向的位置，不改寫存檔。
cells.forEach((cell, index) => {
    const position = (index % C.cols) * C.rows + C.rows - 1 - Math.floor(index / C.cols);
    cell.style.setProperty('--rotated', position);
});
matchMedia('(orientation: landscape)').addEventListener('change', () => clearDrag());

// 複製當下的進度，避免共用視窗關閉後遺失原節點。
$('batch').onclick = () => show($('batch').textContent, body => {
    const progress = document.querySelector('.quest-preview').cloneNode(true);
    for (const field of progress.querySelectorAll('[id]')) field.removeAttribute('id');
    body.append(progress);
});

// 重新要求同源程式與樣式，保留本機測試模式及玩家進度。
async function refreshGame() {
    save();
    if (!storageOK) return toast(tr('saveError'));
    if (location.protocol === 'file:') return location.reload();
    $('refresh').disabled = true;
    try {
        const files = document.querySelectorAll('script[src], link[rel="stylesheet"]');
        const urls = [location.href, ...Array.from(files, file => file.src || file.href)];
        await Promise.all(urls.map(async url => {
            const response = await fetch(url, {cache: 'reload', mode: 'same-origin'});
            if (!response.ok) throw new Error(String(response.status));
            await response.arrayBuffer();
        }));
        save();
        if (storageOK) location.reload();
    } catch {
        toast(tr('refreshFailed'));
    } finally {
        $('refresh').disabled = false;
    }
}
$('refresh').onclick = refreshGame;
setupViewLock(toast);
$('language').onclick = changeLanguage;
setCost(cost);
for (const button of costButtons) button.onclick = chooseCost;

function suspend(){clearPickups();FoodSound.pause();albumUI.pause();active=false;stopHint();clearDrag();clearTimeout(energyTimer);energyTimer=null;clearTimeout(toastTimer);$('toast').classList.remove('visible');save()}
function resume(){if(document.hidden)return;FoodSound.resume();albumUI.resume();active=true;render();scheduleHint()}
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume());window.addEventListener('blur',suspend);window.addEventListener('focus',resume);window.addEventListener('pagehide',suspend);window.addEventListener('pageshow',resume);render();scheduleHint();if(s.pending.length)toast(tr('pendingBox'));if(!storageOK)toast(tr('loadError'));
}
bootFoodHouse();
