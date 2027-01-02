// 依累計消耗產生整批任務，交易只修改傳入的存檔。
(function (root) {
    'use strict';
    const E = root.FoodEngine || require('./engine.js');
    const C = E.C;
    const R = C.orders;

    // 取得當前主要及特殊餐點上限。
    function caps(s) {
        return R.steps.findLast(row => s.spent >= row[0]).slice(1);
    }

    // 只在有資格的候選項間重新分配權重。
    function draw(weights, rng) {
        let roll = rng() * weights.reduce((sum, n) => sum + n, 0);
        return weights.findIndex(n => (roll -= n) < 0);
    }

    // 從非空清單等機率選取一項。
    function pick(list, rng) {
        return list[Math.floor(rng() * list.length)];
    }

    // 先限制可選等級，再按企劃權重抽取。
    function level([start, weights], cap, rng) {
        return start + draw(weights.slice(0, cap - start + 1), rng);
    }

    // 混合困難任務只有主項取困難等級，另一項使用中等範圍。
    function createNeeds(tier, limits, boxes, rng) {
        const [main, rare] = R.levels[tier];
        const [m, r] = limits;
        const canMain = m >= main[0];
        const canRare = rare && r >= rare[0];
        const medium = R.levels[1];
        const lead = [
            canMain && r >= medium[1][0] ? R.lead[0] : 0,
            canRare && m >= medium[0][0] ? R.lead[1] : 0
        ];
        const [single, mix, special] = R.mix[tier];
        // 需求的系列獨立選取，允許同箱與跨箱組合。
        function meal(type, range) {
            const box = pick(boxes, rng);
            return E.item(type ? box.rare : box.main, level(range, limits[type], rng));
        }
        if (!canMain && !canRare) {
            // 入門簡單取低階，中等取上限，困難優先採可用的特殊餐點。
            if (tier === 2 && r) return [E.item(pick(boxes, rng).rare, r)];
            return [E.item(pick(boxes, rng).main, tier ? m : 1)];
        }
        const mode = draw([canMain ? single : 0, lead.some(Boolean) ? mix : 0, canRare ? special : 0], rng);
        if (mode === 0) return [meal(0, main)];
        if (mode === 2) return [meal(1, rare)];
        const primary = tier === 2 ? draw(lead, rng) : 0;
        return [meal(0, primary ? medium[0] : main), meal(1, primary ? rare : medium[1])];
    }

    // 只從交付後仍留在棋盤的高階特殊餐點抽樣，每個格子至多對應一張任務。
    function priorityOrders(s, rng) {
        const rule = R.priorityRare;
        const pools = rule.levels.map(() => []);
        let held = 0;
        for (const food of s.board) {
            if (food?.kind !== 'item' || !C.series[food.series].rare) continue;
            const index = rule.levels.indexOf(food.level);
            if (index < 0) continue;
            pools[index].push(food);
            held++;
        }
        if (!held) return [];
        const [, min, max] = rule.steps.findLast(([start]) => held >= start);
        const target = min + Math.floor(rng() * (max - min + 1));
        const count = Math.min(held, target, R.counts[0] + R.counts[2]);
        const orders = Array.from({length: count}, () => ({tier: 2, needs: [], done: false}));
        // 第一輪每張分到一件，第二輪只分剩餘的實物，兩輪共用同一批候選格。
        const limit = held >= rule.doubleAt ? count * 2 : count;
        let assigned = 0;
        for (const pool of pools) {
            while (pool.length && assigned < limit) {
                const [food] = pool.splice(Math.floor(rng() * pool.length), 1);
                orders[assigned % count].needs.push(E.item(food.series, food.level));
                assigned++;
            }
        }
        return orders;
    }

    // 只有整批完成才優先清盤，普通抽選仍依實際上盤的餐點箱和進度。
    function generate(s, rng = Math.random, afterBatch = false) {
        const boxes = C.boxes.filter(b => s.board.some(o => o?.kind === 'box' && o.id === b.id));
        const limits = caps(s);
        s.orders = afterBatch ? priorityOrders(s, rng) : [];
        const counts = [...R.counts];
        // 先用原有困難名額，再以簡單任務補差額，保留中等任務。
        counts[0] -= Math.max(0, s.orders.length - counts[2]);
        counts[2] = Math.max(0, counts[2] - s.orders.length);
        for (const [tier, count] of counts.entries()) {
            for (let i = 0; i < count; i++) {
                s.orders.push({tier, needs: createNeeds(tier, limits, boxes, rng), done: false});
            }
        }
    }

    // 加總獨立期望，糖與剩餘金幣分別向下取整。
    function reward(order) {
        let expected = 0;
        for (const o of order.needs) {
            const chance = C.series[o.series].rare ? C.rareChance : 1 - C.rareChance;
            expected += 2 ** (o.level - 1) / chance;
        }
        const target = expected * R.rate;
        const candy = Math.floor(target / 2 / C.candyEnergy);
        const gold = Math.floor((target - candy * C.candyEnergy) * C.candyPrice / C.candyEnergy);
        return {candy, gold};
    }

    // 按需求順序配對，每格只用一次。缺件保留 -1，讓後面的需求仍能顯示勾號。
    function matchSlots(s, order) {
        const slots = [];
        for (const need of order.needs) {
            const i = s.board.findIndex((o, j) => o?.series === need.series &&
                o.level === need.level && !slots.includes(j));
            slots.push(i);
        }
        return slots;
    }

    function match(s, order) {
        const slots = matchSlots(s, order);
        return slots.includes(-1) ? null : slots;
    }

    // 物品與獎勵一次結算，拒絕已完成或上一批的任務。
    function deliver(s, order, rng = Math.random) {
        if (!s.orders.includes(order) || order.done) return null;
        const slots = match(s, order);
        if (!slots) return null;
        const result = reward(order);
        for (const i of slots) s.board[i] = null;
        order.done = true;
        s.candy += result.candy;
        s.gold += result.gold;
        E.unlock(s);
        if (s.orders.every(q => q.done)) {
            s.stars++;
            result.bonus = 0;
            const boxes = C.boxes.filter(b => s.unlocked.includes(b.id));
            const cap = Math.max(R.bonus[0], caps(s)[0]);
            while (result.bonus < R.gifts && E.hasSpace(s)) {
                E.place(s, E.item(pick(boxes, rng).main, level(R.bonus, cap, rng)));
                result.bonus++;
            }
            // 額外餐點優先占格，領出庫存後再依最終盤面抽取清盤任務。
            result.fromStorage = claim(s);
            generate(s, rng, true);
        }
        return result;
    }

    // 金幣購買拐杖糖，拒絕小數和超額購買。
    function buy(s, count) {
        if (!Number.isSafeInteger(count) || count < 1 || count * C.candyPrice > s.gold) return false;
        s.gold -= count * C.candyPrice;
        s.candy += count;
        return true;
    }

    // 袋子本體只能直接放入棋盤。
    function exchange(s) {
        const i = E.empty(s);
        if (i < 0 || s.stars < R.price) return false;
        s.stars -= R.price;
        s.board[i] = {kind: 'bag', left: R.uses};
        return true;
    }

    // 先抽等級，再依未交付需求與現有棋盤數量選取特殊系列。
    function unpack(s, i, rng = Math.random) {
        const bag = s.board[i];
        if (bag?.kind !== 'bag' || (bag.left > 1 && !E.hasSpace(s))) return null;
        const lv = 1 + Math.floor(rng() * R.bagLevels);
        const pool = C.boxes.filter(b => s.unlocked.includes(b.id)).map(b => b.rare);
        const needs = s.orders.filter(q => !q.done).flatMap(q => q.needs);
        // 計算此系列指定等級的總件數。
        function count(items, id) {
            return items.filter(o => o?.series === id && o.level === lv).length;
        }
        const missing = pool.filter(id => count(needs, id) > count(s.board, id));
        const options = missing.length && rng() < R.bias ? missing : pool;
        const food = E.item(pick(options, rng), lv);
        if (--bag.left === 0) s.board[i] = null;
        E.place(s, food);
        E.unlock(s);
        return food;
    }

    // 逐件或一鍵領出，不覆蓋已有棋盤物品。
    function claim(s, index = null) {
        let taken = 0;
        while (s.warehouse.length && E.empty(s) >= 0) {
            const at = index ?? 0;
            if (!s.warehouse[at]) break;
            s.board[E.empty(s)] = s.warehouse.splice(at, 1)[0];
            taken++;
            if (index !== null) break;
        }
        E.unlock(s);
        return taken;
    }

    const api = {generate, reward, matchSlots, match, deliver, buy, exchange, unpack, claim, caps};
    root.FoodOrders = api;
    if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
