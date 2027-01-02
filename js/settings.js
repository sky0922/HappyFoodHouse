/* 唯一遊戲數值設定入口。素材 ID 與等級分離，使用 assets/items/<id>-<level>.webp。 */
(function(root){'use strict';
const series={
 twSweet:{box:'tw',rare:false,icons:['🍡','🧁','🥮','🟠','🍍','🍠','🥣','🍲','🍧','🥭','🍱']},
 twDrink:{box:'tw',rare:true,icons:['🧋','🍵','🥛','🧋','🥤','🧃']},
 jpSweet:{box:'jp',rare:false,icons:['🍡','🥞','🐟','🍓','🟫','🍮','🥣','🍨','🍧','🎁','🍱']},
 jpSushi:{box:'jp',rare:true,icons:['🥒','🍳','🍣','🍣','🍱','🍱']},
 frSweet:{box:'fr',rare:false,icons:['🥐','🍞','🧁','🍫','🍪','🍋','🥧','🥯','🧁','🍰','🎂']},
 frMeal:{box:'fr',rare:true,icons:['🥖','🧅','🥧','🍗','🥘','🍽️']},
 energy:{reward:'energy',icons:['⚡','⚡','⚡','⚡'],values:[5,15,40,100]},
 coin:{reward:'gold',icons:['🪙','🪙','💰','💰'],values:[100,300,700,1600]}
};
const config={version:1,cols:7,rows:9,initial:{energy:100,candy:20,gold:0,stars:0},energyCap:100,recoveryMs:300000,candyEnergy:5,candyPrice:100,costs:[1,2,4,8],rareChance:.1,rewardChance:.1,rewardTypes:['energy','coin'],rewardWeights:[[100,0,0],[85,15,0],[70,25,5],[55,35,10],[40,40,20]],sell:[1,2,3,5,8,12,18,25,35,50,70],rareSellMultiplier:2,sellConfirmLevel:5,noticeMs:3200,hintMs:15000,hintDuration:1000,dragThresholdPx:5,doubleTapMs:350,warehouseCap:50,boxes:[{id:'tw',icon:'🧺',unlock:0,main:'twSweet',rare:'twDrink'},{id:'jp',icon:'🍱',unlock:30,main:'jpSweet',rare:'jpSushi'},{id:'fr',icon:'🥐',unlock:500,main:'frSweet',rare:'frMeal'}],series,assets:{enabled:true,base:'assets/items/',crown:'assets/items/crown.webp'}};
// 開箱第二次抽取的互斥升級機率，剩餘機率維持基礎等級。
config.openUpgrade = {
    main: {plusOne: 0.05, plusTwo: 0.05},
    rare: {plusOne: 0.05, plusTwo: 0, cap: 5}
};
// 連續未掉落金幣的成功合成次數上限，下一次保證掉落。
config.coinMissLimit = 30;
// 特殊餐點依合成後等級判斷，獎勵等級從 1 起算。
config.rareMerge = {minLevel: 3, weights: [60, 30, 10]};
// 短音效相對音量，頻繁出現的生成聲較輕。
config.music = {src: 'assets/audio/bakery.mp3', enabled: true};
config.soundVolume = {spawn: 0.55, merge: 0.68, deliver: 0.78, batch: 0.8, coin: 0.7, energy: 0.62};
config.pickup = {durationMs: 750, limit: 5};
config.album = {gold: 100, offsetHours: 8};

config.orders = {
    receiptMs: 860, shortReceiptMs: 500,
    steps: [
        [0,2,0], [40,3,0], [100,4,2], [200,5,3], [400,6,4],
        [800,7,5], [1600,8,6], [3200,9,6], [6400,10,6], [12800,11,6]
    ],
    counts: [10,4,1],
    priorityRare: {
        doubleAt: 13, // 高階稀有餐點達此件數時，每張清盤任務最多收兩件。
        levels: [6, 5], // 按優先順序逐級抽取
        // [棋盤件數下限, 最少張數, 最多張數]，不超過現有件數。
        steps: [[1,2,2], [3,2,3], [6,3,5], [9,5,7], [13,7,10]]
    },
    mix: [[100,0,0], [50,35,15], [50,25,25]],
    lead: [60,40],
    levels: [
        [[3,[30,25,20,15,10]], null],
        [[8,[70,30]], [1,[40,30,20,10]]],
        [[10,[75,25]], [5,[70,30]]]
    ],
    rate: 0.3, gifts: 5, bonus: [3,[35,25,16,12,8,4]],
    price: 10, uses: 10, bias: 0.5, bagLevels: 6
};
// 初始顯示名稱與測試環境使用繁中資料，物品代碼和數值不隨語言切換。
function applyNames(data) {
    for (const [id, group] of Object.entries(series)) {
        const [title, ...names] = data.items[id];
        group.name = title;
        group.names = names;
    }
    for (const box of config.boxes) box.name = data.boxes[box.id];
    config.orders.labels = data.tiers;
}
config.applyNames = applyNames;
applyNames(root.FoodZH || require('./i18n/zh-TW.js'));
root.FoodSettings=config;if(typeof module!=='undefined')module.exports=config;
})(globalThis);
