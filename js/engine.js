(function(root){'use strict';const C=root.FoodSettings||require('./settings.js');const count=C.cols*C.rows;const item=(series,level=1)=>({kind:'item',series,level});const box=id=>({kind:'box',id});const maxLevel=o=>o?.kind==='item'?C.series[o.series].names.length:0;const canMerge=(a,b)=>a?.kind==='item'&&b?.kind==='item'&&a.series===b.series&&a.level===b.level&&a.level<maxLevel(a);const empty=s=>s.board.indexOf(null);const candidates=s=>{const pairs=[];const seen=new Map();s.board.forEach((o,i)=>{if(o?.kind!=='item'||o.level>=maxLevel(o))return;const k=o.series+':'+o.level;const prev=seen.get(k)||[];for(const j of prev)pairs.push([j,i]);prev.push(i);seen.set(k,prev)});return pairs};
const album = root.FoodAlbum || require('./album.js');
// 新進度從當週空白圖鑑開始。
function newState(now=Date.now()){const s={version:C.version,album:album.blank(now),...C.initial,coinMisses:0,spent:0,recoverAt:null,board:Array(count).fill(null),warehouse:[],pending:[],unlocked:[]};unlock(s);return s}
function recover(s,now=Date.now()){if(s.energy>=C.energyCap){s.recoverAt=null;return}if(!Number.isFinite(s.recoverAt)){s.recoverAt=now+C.recoveryMs;return}if(now<s.recoverAt)return;const gain=Math.min(C.energyCap-s.energy,1+Math.floor((now-s.recoverAt)/C.recoveryMs));s.energy+=gain;s.recoverAt=s.energy>=C.energyCap?null:s.recoverAt+gain*C.recoveryMs}
function spend(s,n,now){const before=s.energy;s.energy-=n;if(before>=C.energyCap&&s.energy<C.energyCap)s.recoverAt=now+C.recoveryMs;else if(s.energy>=C.energyCap)s.recoverAt=null}
function addEnergy(s,n,now){recover(s,now);s.energy+=n;if(s.energy>=C.energyCap)s.recoverAt=null}
function unlock(s){for(const b of C.boxes)if(s.spent>=b.unlock&&!s.unlocked.includes(b.id)){s.unlocked.push(b.id);s.pending.push(b.id)}flushPending(s)}
// 系統發放可使用棋盤和暫存倉庫。
function hasSpace(s) {
    return empty(s) >= 0 || s.warehouse.length < C.warehouseCap;
}

// 棋盤優先，滿格時新箱排在倉庫前方。
function place(s, object) {
    const slot = empty(s);
    if (slot >= 0) s.board[slot] = object;
    else if (!hasSpace(s)) return false;
    else if (object.kind === 'box') s.warehouse.unshift(object);
    else s.warehouse.push(object);
    album.collect(s, object);
    return true;
}

// 雙滿時保留解鎖資格，空間釋出後再放入。
function flushPending(s) {
    while (s.pending.length && hasSpace(s)) place(s, box(s.pending.shift()));
}
// 成功開箱才抽兩次，先決定系列，再以單次抽取決定升級幅度。
function open(s, i, cost, rng = Math.random, now = Date.now()) {
    recover(s, now);
    const source = s.board[i];
    if (source?.kind !== 'box' || !C.costs.includes(cost)) return {ok:false, reason:'invalid'};
    const slot = empty(s);
    if (slot < 0) return {ok:false, reason:'full'};
    if (s.energy < cost) return {ok:false, reason:'energy'};
    const boxType = C.boxes.find(b => b.id === source.id);
    if (!boxType) return {ok:false, reason:'invalid'};

    const type = rng() < C.rareChance ? 'rare' : 'main';
    const rule = C.openUpgrade[type];
    const roll = rng();
    const increase = roll < rule.plusOne ? 1 : roll < rule.plusOne + rule.plusTwo ? 2 : 0;
    const series = boxType[type];
    const cap = Math.min(rule.cap ?? Infinity, C.series[series].names.length - 1);
    const food = item(series, Math.min(1 + Math.log2(cost) + increase, cap));

    spend(s, cost, now);
    s.spent += cost;
    s.board[slot] = food;
    album.collect(s, food, now);
    unlock(s);
    return {ok:true, at:slot, item:food};
}
function weighted(weights,rng){let x=rng()*weights.reduce((a,b)=>a+b,0);for(let i=0;i<weights.length;i++){x-=weights[i];if(x<0)return i+1}return weights.length}
// 每次成功合成只抽一份獎勵。舊存檔未記錄次數時從零開始。
function mergeBonus(s, merged, rng) {
    const misses = s.coinMisses ?? 0;
    const guaranteed = misses >= C.coinMissLimit;
    const series = C.series[merged.series];
    const rareBonus = series.rare && merged.level >= C.rareMerge.minLevel;
    if (!guaranteed && !rareBonus && rng() >= C.rewardChance) {
        s.coinMisses = misses + 1;
        return null;
    }
    const type = guaranteed ? 'coin' : C.rewardTypes[rng() < 0.5 ? 0 : 1];
    const tier = Math.min(C.rewardWeights.length - 1, Math.floor((merged.level - 2) / 2));
    const weights = rareBonus ? C.rareMerge.weights : C.rewardWeights[tier];
    const level = series.reward ? 1 : weighted(weights, rng);
    const bonus = item(type, level);
    // 呼叫前已騰出來源格，滿盤合成也一定能放入。
    s.board[empty(s)] = bonus;
    s.coinMisses = type === 'coin' ? 0 : misses + 1;
    album.collect(s, bonus);
    return bonus;
}

// 移動及交換不影響保底。合成後先發獎，再放入待發箱子。
function move(s, from, to, rng = Math.random) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 ||
        from >= count || to >= count || from === to || !s.board[from]) return {ok:false};
    const a = s.board[from], b = s.board[to];
    if (!canMerge(a, b)) {
        s.board[from] = b;
        s.board[to] = a;
        return {ok:true, at:to};
    }
    const merged = item(a.series, a.level + 1);
    s.board[from] = null;
    s.board[to] = merged;
    album.collect(s, merged);
    const bonus = mergeBonus(s, merged, rng);
    flushPending(s);
    return {ok:true, merged:true, bonus, at:to};
}
function use(s,i,now=Date.now()){const a=s.board[i];const d=a?.kind==='item'?C.series[a.series]:null;if(!d?.reward)return {ok:false};const n=d.values[a.level-1];if(d.reward==='energy')addEnergy(s,n,now);else s.gold+=n;s.board[i]=null;flushPending(s);return {ok:true,n,type:d.reward}}
function sellValue(o){if(o?.kind!=='item'||C.series[o.series].reward)return 0;return C.sell[o.level-1]*(C.series[o.series].rare?C.rareSellMultiplier:1)}
function sell(s,i){const n=sellValue(s.board[i]);if(!n)return {ok:false};s.gold+=n;s.board[i]=null;flushPending(s);return {ok:true,n}}
function candy(s,n,now=Date.now()){if(!Number.isInteger(n)||n<1||n>s.candy)return false;s.candy-=n;addEnergy(s,n*C.candyEnergy,now);return true}
// 檢查棋盤、倉庫和任務中餐點的種類及等級。
function validItem(o) {
    return o?.kind === 'item' && Object.hasOwn(C.series, o.series) &&
        Number.isInteger(o.level) && o.level >= 1 && o.level <= maxLevel(o);
}

// 接受第一階段尚未產生任務的存檔。
function valid(s) {
    if (s?.coinMisses !== undefined &&
        (!Number.isSafeInteger(s.coinMisses) || s.coinMisses < 0)) return false;
    if (!album.valid(s?.album)) return false;
    if (s?.version !== C.version || !['energy','candy','gold','stars','spent'].every(
        k => Number.isSafeInteger(s[k]) && s[k] >= 0)) return false;
    // 只允許已設定的箱子識別碼。
    const known = id => C.boxes.some(b => b.id === id);
    // 倉庫不允許空物品和百寶袋。
    const stored = o => validItem(o) || (o?.kind === 'box' && known(o.id));
    if (!Array.isArray(s.board) || s.board.length !== count ||
        !s.board.some(o => o?.kind === 'box' && o.id === C.boxes[0].id) ||
        !s.board.every(o => o === null || stored(o) || (o?.kind === 'bag' &&
            Number.isInteger(o.left) && o.left > 0 && o.left <= C.orders.uses))) return false;
    if (!Array.isArray(s.warehouse) || s.warehouse.length > C.warehouseCap ||
        !s.warehouse.every(stored) || !Array.isArray(s.pending) || !s.pending.every(known) ||
        !Array.isArray(s.unlocked) || !s.unlocked.includes(C.boxes[0].id) || !s.unlocked.every(known)) return false;
    if (s.orders === undefined) return true;
    return Array.isArray(s.orders) && s.orders.length === C.orders.counts.reduce((a,b) => a+b,0) &&
        s.orders.every(q => Number.isInteger(q?.tier) && C.orders.labels[q.tier] &&
            typeof q.done === 'boolean' && Array.isArray(q.needs) && q.needs.length > 0 &&
            q.needs.length <= 2 && q.needs.every(o => validItem(o) && C.series[o.series].box));
}
const api={C,hasSpace,place,item,box,newState,recover,open,move,use,sell,sellValue,candy,maxLevel,canMerge,candidates,valid,unlock,empty};root.FoodEngine=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
