function setupGifts({show, node, fmt, modal, state, commit}) {
    const button = document.getElementById('gifts');
    const icons = {chest:'items/album-closed', coin:'ui/coin', candy:'ui/candy-cane', energy:'ui/energy'};
    const labels = {gold:'goldLabel', candy:'canes', energy:'energy'};
    const lang = () => document.documentElement.lang === 'en' ? 1 : 0;
    const active = r => (r.start == null || Date.now() >= r.start) && (r.end == null || Date.now() < r.end);
    // 首週活動已用舊編號上線，兩個版本共用同一筆領取資格。
    const firstWeek = ['WeekGift001', 'WeekGift'];
    const claimIds = r => firstWeek.includes(r.id) ? firstWeek : [r.id];
    const used = r => claimIds(r).some(id => (state().giftIds || []).includes(id));
    const available = () => FoodRewards.filter(r => !r.token && active(r) && !used(r));

    function update() {
        const dot = available().some(r => r.dot);
        button.classList.toggle('unread', dot);
        button.title = tr('gifts') + (dot ? ' · ' + tr('giftNew') : '');
        button.setAttribute('aria-label', button.title);
    }
    function amounts(values) {
        return Object.keys(labels).filter(k=>values[k]).map(k=>tr(labels[k])+' +'+fmt(values[k])).join('  ·  ');
    }
    function image(path) {
        const img = new Image();
        img.alt = '';
        img.src = 'assets/'+path+'.webp';
        return img;
    }
    function open(body) {
        const tabs = node('div','','gift-tabs');
        const content = node('div','','gift-content');
        const message = node('div','','gift-message');
        message.setAttribute('role','status');
        body.append(tabs,content,message);
        function grant(list) {
            if (!list.length || list.some(r => !active(r))) return message.textContent=tr('giftInvalid');
            if (list.some(used)) return message.textContent=tr('giftUsed');
            const s = state();
            const next = {...s, giftIds:[...(s.giftIds||[]), ...list.flatMap(claimIds)]};
            const total = {};
            FoodEngine.recover(next, Date.now());
            for (const k of Object.keys(labels)) {
                total[k] = list.reduce((sum,r)=>sum+r.values[k],0);
                next[k] += total[k];
                if (!Number.isSafeInteger(next[k])) return message.textContent=tr('giftError');
            }
            if (next.energy >= FoodSettings.energyCap) next.recoverAt=null;
            // 同一筆寫入包含資源與領取紀錄，成功後才替換遊戲狀態。
            if (!commit(next)) return message.textContent=tr('giftError');
            update();
            FoodSound.play('coin');
            content.replaceChildren(image('items/album-open'),node('h3',tr('giftDone')),node('strong',amounts(total)));
            content.className='gift-content gift-success';
            message.textContent=list.length===1 ? list[0].title[lang()] : '';
        }
        function action(label,fn) {
            const b=node('button',tr(label),'primary');
            b.type='button';
            b.onclick=fn;
            return b;
        }
        function display(code) {
            update();
            tabs.children[0].setAttribute('aria-pressed',String(!code));
            tabs.children[1].setAttribute('aria-pressed',String(code));
            content.className='gift-content';
            content.replaceChildren();
            message.textContent='';
            if (code) {
                const form=node('form','','gift-form');
                const input=document.createElement('input');
                input.placeholder=tr('giftCode');
                input.setAttribute('aria-label',input.placeholder);
                input.maxLength=64;
                input.autocomplete='off';
                input.spellcheck=false;
                const send=node('button',tr('giftSubmit'),'primary');
                send.type='submit';
                form.append(input,send);
                content.append(image(icons.chest),form,node('small',tr('giftOnce')));
                form.onsubmit=async event=>{
                    event.preventDefault();
                    if (send.disabled) return;
                    send.disabled=true;
                    try {
                        const bytes=new TextEncoder().encode(input.value.trim().toUpperCase());
                        const hash=await crypto.subtle.digest('SHA-256',bytes);
                        if (!form.isConnected || !modal.open) return;
                        const hex=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
                        const r=FoodRewards.find(item=>item.token===hex);
                        grant(r?[r]:[]);
                    } catch {
                        message.textContent=tr('giftBrowser');
                    } finally { send.disabled=false; }
                };
                return;
            }
            const list=available();
            if (!list.length) content.append(image(icons.chest),node('h3',tr('giftEmpty')),node('p',tr('giftHelp')));
            for (const r of list) {
                const card=node('section','','gift-card');
                card.append(image(icons[r.icon]),node('h3',r.title[lang()]),node('p',r.desc[lang()]),
                    node('strong',amounts(r.values)),action('claim',()=>grant([r])));
                content.append(card);
            }
            if (list.length>1) content.append(action('claimAll',()=>grant(list)));
        }
        tabs.append(action('inbox',()=>display(false)),action('giftTab',()=>display(true)));
        display(!available().length && FoodRewards.some(r=>r.token && active(r)));
    }
    button.onclick=()=>show(tr('gifts'),open);
    window.addEventListener('focus',update);
    return {update};
}
