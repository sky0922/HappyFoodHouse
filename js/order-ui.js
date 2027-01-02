// 共用一般版與測試版的任務、商店、倉庫介面。
function createOrderUI({state, node, action, show, close, meta, art, setLabel, finish, toast, showEvolution, markNeeds}) {
    const E = FoodEngine, Q = FoodOrders, C = E.C, R = C.orders;
    const list = document.getElementById('orders');
    const storage = document.getElementById('storage');
    let batch, cards, lastStored, wasFull;

    // 觸控沿用瀏覽器原生滑動，滑鼠與手寫筆可沿列表方向拖動任務。
    let swipe = null;

    // 觸控滑動交給瀏覽器，滑鼠拖曳則由列表接手點擊。
    function startSwipe(event) {
        if (!event.isPrimary || event.button !== 0 || event.pointerType === 'touch') return;
        const vertical = getComputedStyle(list).flexDirection === 'column';
        const axis = vertical ? 'clientY' : 'clientX';
        const scroll = vertical ? 'scrollTop' : 'scrollLeft';
        swipe = {id: event.pointerId, axis, scroll, start: event[axis], offset: list[scroll], moved: false};
        // 由原點捕捉短按，保留按鈕點擊行為。
        event.target.setPointerCapture(event.pointerId);
    }

    // 跨過門檻才改由列表捕捉，讓拖曳結束的點擊不會落在交付按鈕上。
    function moveSwipe(event) {
        if (!swipe || swipe.id !== event.pointerId) return;
        const distance = event[swipe.axis] - swipe.start;
        if (!swipe.moved) {
            if (Math.abs(distance) <= C.dragThresholdPx) return;
            swipe.moved = true;
            list.setPointerCapture(event.pointerId);
            list.classList.add('swiping');
        }
        list[swipe.scroll] = swipe.offset - distance;
    }

    // 放手、取消或離開視窗時恢復卡片吸附。
    function endSwipe(event) {
        if (!swipe || (event.pointerId !== undefined && event.pointerId !== swipe.id)) return;
        list.classList.remove('swiping');
        swipe = null;
    }
    list.addEventListener('pointerdown', startSwipe);
    list.addEventListener('pointermove', moveSwipe);
    list.addEventListener('pointerup', endSwipe);
    list.addEventListener('pointercancel', endSwipe);
    window.addEventListener('blur', endSwipe);

    // 組合餐點圖示與文字，避免相同占位圖難以區別。
    function label(o) {
        const d = meta(o);
        return d.name + (o.kind === 'item' ? ' Lv.' + o.level : '');
    }

    // 一次性慶祝，保留實際發放數量與最後一筆交付獎勵。
    function celebrate(body, result, payment) {
        const panel = node('div', '', 'celebration');
        const star = node('div', '', 'prize-star');
        star.setAttribute('aria-hidden', 'true');
        const total = state().orders.length;
        panel.append(star, node('strong', tr('starReward')),
            node('p', tr('completed') + total + '/' + total + tr('starTotal') + state().stars + tr('starUnit')),
            node('div', tr('lastOrder') + payment),
            node('p', tr('bonusMeals') + result.bonus + '/' + R.gifts + tr('pieces')));
        if (result.bonus < R.gifts) {
            panel.append(node('p', tr('missed') + (R.gifts - result.bonus) + tr('missedEnd')));
        }
        if (result.fromStorage) {
            panel.append(node('p', tr('autoClaim', result.fromStorage)));
        }
        panel.append(action(tr('nextBatch'), close));
        body.append(panel);
    }

    const deliveries = new Map();
    const modal = document.getElementById('modal');
    let finalCard = null;

    // 每張已交付卡片保留原位，讓玩家看清實際入帳的獎勵。
    function sparkle(button, payment, complete) {
        button.inert = true;
        button.classList.remove('ready');
        button.classList.add('delivered');
        const receipt = node('div', '', 'delivery-receipt');
        receipt.append(node('strong', tr('delivered')), node('span', payment));
        for (const symbol of ['✦', '✧', '✦', '✧', '✦', '✧']) {
            const star = node('i', symbol);
            star.setAttribute('aria-hidden', 'true');
            receipt.append(star);
        }
        button.append(receipt);
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const frames = reduced ? [{opacity: 1}, {opacity: 1}] : [
            {transform: 'scale(1)', opacity: 1},
            {transform: 'scale(.96)', offset: .1},
            {transform: 'scale(1.035)', offset: .26},
            {transform: 'scale(1)', opacity: 1, offset: .76},
            {transform: 'translateY(-6px) scale(.86)', opacity: 0}
        ];
        const animation = button.animate(frames, {
            duration: reduced ? R.shortReceiptMs : R.receiptMs, easing: 'ease-out'
        });

        // 正常結束、取消或切到背景都只清理一次，不重算獎勵。
        function removeCard() {
            if (!deliveries.delete(button)) return;
            animation.cancel();
            button.remove();
            if (complete) complete();
        }
        deliveries.set(button, removeCard);
        animation.onfinish = animation.oncancel = removeCard;
    }

    // 分頁失焦時不保留等待中的特效。
    function clearDeliveries() {
        for (const remove of deliveries.values()) remove();
    }
    window.addEventListener('blur', clearDeliveries);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) clearDeliveries();
    });

    // 卡片保留任務物件，交付時再次驗證庫存。
    function card(order) {
        const prize = Q.reward(order);
        // 結算後立即更新棋盤、資源及可交付排序。
        function submit() {
            const result = Q.deliver(state(), order);
            if (!result) return;
            const payment = '🪙 +' + result.gold + '　🍬 +' + result.candy;
            const nextBatch = state().orders;
            const last = result.bonus !== undefined;
            if (last) finalCard = button;
            else FoodSound.play('deliver');

            // 最後一張收起後才顯示整批慶祝，避免蓋掉先開啟的視窗。
            function celebrateBatch() {
                finalCard = null;
                update();
                if (state().orders !== nextBatch) return;
                if (modal.open) {
                    modal.addEventListener('close', celebrateBatch, {once: true});
                    return;
                }
                FoodSound.play('batch');
                show(tr('batchDone'), body => celebrate(body, result, payment));
            }
            sparkle(button, payment, last ? celebrateBatch : null);
            finish();
        }
        const button = node('article', '', 'order');
        const status = action('', submit);
        status.className = 'submit-order';
        const title = node('span', R.labels[order.tier], 'order-title');
        title.append(status);
        button.append(title);
        const needs = [];
        for (const food of order.needs) {
            const need = action(label(food), () => showEvolution(food));
            need.className = 'order-need';
            need.setAttribute('aria-label', label(food));
            need.textContent = 'Lv.' + food.level;
            need.prepend(art(food));
            need.title = tr('inspect');
            needs.push(need);
            button.append(need);
        }
        button.append(node('span', '🪙 +' + prize.gold + (prize.candy ? '　🍬 +' + prize.candy : '')));
        return {button, order, status, needs};
    }

    // 同一批只調整狀態和順序，不反覆建立任務節點。
    function update() {
        const s = state();
        const fresh = batch !== s.orders;
        if (fresh && !finalCard) {
            batch = s.orders;
            cards = batch.map(card);
            list.replaceChildren(...cards.map(c => c.button));
        }
        const needed = new Set();
        let done = 0, ready = 0;
        for (const c of cards) {
            // 保留存檔中的完成紀錄，只從列表移除卡片。
            if (c.order.done) {
                done++;
                if (!deliveries.has(c.button) && c.button.isConnected) c.button.remove();
                continue;
            }
            // 只要未交付就標示所有需求，與整張卡片能否交付分開判斷。
            const slots = Q.matchSlots(s, c.order);
            for (let i = 0; i < slots.length; i++) {
                const food = c.order.needs[i], need = c.needs[i];
                needed.add(food.series + '-' + food.level);
                const present = slots[i] >= 0;
                if (need.classList.contains('present') === present) continue;
                need.classList.toggle('present', present);
                need.setAttribute('aria-label', label(food) + (present ? ' · ' + tr('onBoard') : ''));
            }
            const available = !slots.includes(-1);
            if (available) ready++;
            const rank = available ? 0 : 1;
            if (rank === c.rank) continue;
            c.rank = rank;
            c.button.style.order = rank;
            c.status.disabled = !available;
            c.button.classList.toggle('ready', available);
            c.status.textContent = available ? tr('deliver') : tr('preparing');
        }
        if (!deliveries.size && (fresh || ready > 0 && ready !== list.ready)) list.scrollTo(0, 0);
        markNeeds(needed);
        list.ready = ready;
        document.getElementById('batch').textContent = tr('orders') + done + '/' + batch.length;
        const stored = s.warehouse.length;
        const free = s.board.filter(o => !o).length;
        storage.textContent = tr('storage') + stored + '/' + C.warehouseCap;
        if (stored) storage.textContent += free ? tr('claimable') + Math.min(free, stored) : tr('boardFull');
        if (lastStored !== undefined && stored > lastStored) toast(tr('stored'));
        else if (wasFull && free && stored) toast(tr('room'));
        lastStored = stored;
        wasFull = !free;
    }

    // 逐件領取或按棋盤空位批次取出。
    function warehouse(body) {
        const s = state();
        const free = s.board.filter(o => !o).length;
        body.append(node('p', tr('pending') + s.warehouse.length + '/' + C.warehouseCap +
            tr('free') + free + tr('storageRule')));
        if (!free) body.append(node('b', tr('fullBoard')));
        if (!s.warehouse.length) return;
        // 領出後關閉視窗，避免點到已更動的倉庫索引。
        function take(index) {
            const n = Q.claim(s, index);
            close();
            finish(tr('claimed') + n + tr('itemUnit'));
        }
        const all = action(tr('claimAll'), () => take(null));
        all.disabled = !free;
        body.append(all);
        for (const [i, o] of s.warehouse.entries()) {
            const row = node('div', '', 'stock');
            const button = action(tr('claim'), () => take(i));
            button.disabled = !free;
            row.append(art(o), node('span', label(o)), button);
            body.append(row);
        }
    }

    // 購買前即時檢查數量、餘額與可用位置。
    function shop(body) {
        const s = state();
        const quantity = node('input', '');
        quantity.type = 'number';
        quantity.min = 1;
        const limit = Math.floor(s.gold / C.candyPrice);
        quantity.max = limit;
        const slider = node('input', '', 'shop-slider');
        slider.type = 'range';
        slider.min = limit ? 1 : 0;
        slider.max = limit;
        slider.step = 1;
        slider.disabled = limit < 2;
        slider.setAttribute('aria-label', tr('buyCount'));
        const controls = node('div', '', 'shop-amount');
        controls.append(slider, node('span', tr('buyLimit', limit)));
        quantity.value = 1;
        quantity.setAttribute('aria-label', tr('buyCount'));
        // 交易成功才關閉商店並更新存檔。
        function purchase() {
            if (!Q.buy(s, quantity.valueAsNumber)) return;
            close();
            finish(tr('bought') + quantity.value + tr('candyUnit'));
        }
        const buy = action(tr('buy'), purchase);
        // 輸入無效數量時停用交易。
        function price() {
            buy.disabled = !limit || !quantity.value || !quantity.validity.valid;
            slider.value = Math.min(limit, Math.max(1, Math.floor(quantity.valueAsNumber || 1)));
            setLabel(buy, buy.disabled ? tr('invalidPrice') : tr('buyPrice') + quantity.valueAsNumber * C.candyPrice);
        }
        // 手動輸入保留原值供修正，滑桿僅指向可購買範圍。
        quantity.oninput = price;
        slider.oninput = () => {
            quantity.value = slider.value;
            price();
        };
        price();
        const row = node('div', '', 'stock');
        row.append(quantity, buy);
        body.append(node('p', tr('wallet') + s.gold + '　🌟 ' + s.stars),
            node('strong', tr('candyPrice') + C.candyPrice + tr('coins')), controls, row,
            node('p', tr('bagPrice') + R.price + tr('bagTerms') + R.uses + tr('usesEnd')));
        // 星星只在成功放入棋盤時扣除。
        function redeem() {
            if (!Q.exchange(s)) return;
            close();
            finish(tr('bagPlaced'));
        }
        const reason = E.empty(s) < 0 ? tr('needSlot') : s.stars < R.price ? tr('needStars') : '';
        const bag = action(reason || tr('redeem'), redeem);
        bag.disabled = !!reason;
        body.append(bag);
    }

    document.getElementById('shop').onclick = () => show(tr('shop'), shop);
    storage.onclick = () => show(tr('warehouse'), warehouse);
    // 清除舊語言的卡片快取，不重抽本批任務。
    update.relabel = function relabel() {
        clearDeliveries();
        batch = null;
    };
    return update;
}
