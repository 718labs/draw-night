'use strict';
const GAMES = {
  powerball: { name:'Powerball', main:69, bonus:26, bonusName:'Powerball', days:[1,3,6], time:'10:59 PM ET',
    odds:'Jackpot odds 1 in 292.2 million · any prize 1 in 24.9 · $2 a play',
    prizes:{'5+1':'JACKPOT','5+0':'$1,000,000','4+1':'$50,000','4+0':'$100','3+1':'$100','3+0':'$7','2+1':'$7','1+1':'$4','0+1':'$4'},
    socrata:'d6yy-54nr' },
  megamillions: { name:'Mega Millions', main:70, bonus:25, bonusName:'Mega Ball', days:[2,5], time:'11:00 PM ET',
    odds:'Jackpot odds 1 in 290.5 million · any prize 1 in 23 · $5 a play, multiplier built in',
    prizes:{'5+1':'JACKPOT','5+0':'$1,000,000','4+1':'$10,000','4+0':'$500','3+1':'$200','3+0':'$10','2+1':'$10','1+1':'$7','0+1':'$5'},
    socrata:'5xaw-6ayf' },
};
const $ = (s) => document.querySelector(s);
const store = {
  get picks(){ try { return JSON.parse(localStorage.getItem('drawnight.picks')||'[]'); } catch { return []; } },
  set picks(v){ localStorage.setItem('drawnight.picks', JSON.stringify(v)); },
};
let feed = null;
let game = 'powerball', filter = 'all', editingId = null;
let sel = { main:new Set(), bonus:null };
let histGame = 'powerball', histDays = 90;

function toast(msg){ const t=$('#toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2600); }
function money(n){ if(!n) return '—'; if(n>=1e9) return '$'+(n/1e9).toFixed(2).replace(/\.?0+$/,'')+' Billion'; return '$'+Math.round(n/1e6)+' Million'; }
function fmtDate(iso){ return new Date(iso+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}); }
function ball(n, cls='', hit=false){ return `<span class="ball ${cls} ${hit?'hit':''}">${n ?? '·'}</span>`; }
function ballsHtml(numbers, bonus, g, small=false, hits=null){
  const s = small?'small':'';
  return `<div class="balls">${numbers.map(n=>ball(n,s,!!hits?.main.has(n))).join('')}${ball(bonus, s+' bonus-'+(g==='powerball'?'pb':'mm'), !!hits?.bonus)}</div>`;
}
// Next draw instant in ET: draw days at 22:59 / 23:00 America/New_York.
function nextDraw(g, from=new Date()){
  const cfg=GAMES[g]; const [hh,mm]=g==='powerball'?[22,59]:[23,0];
  for(let add=0; add<8; add++){
    const d=new Date(from.getTime()+add*864e5);
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
    const get=t=>parts.find(p=>p.type===t).value;
    const dow=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(get('weekday'));
    if(!cfg.days.includes(dow)) continue;
    // Build the ET wall-clock instant via offset iteration.
    let guess=Date.UTC(+get('year'),+get('month')-1,+get('day'),hh+5,mm);
    for(let i=0;i<2;i++){
      const et=new Date(new Date(guess).toLocaleString('en-US',{timeZone:'America/New_York'}));
      const diff=Date.UTC(+get('year'),+get('month')-1,+get('day'),hh,mm)-Date.UTC(et.getFullYear(),et.getMonth(),et.getDate(),et.getHours(),et.getMinutes());
      guess+=diff;
    }
    if(guess>from.getTime()) return new Date(guess);
  }
}
function countdownText(target){
  let s=Math.max(0,Math.floor((target-Date.now())/1000));
  const d=Math.floor(s/86400); s%=86400; const h=Math.floor(s/3600), m=Math.floor(s%3600/60), sec=s%60;
  return (d?d+'d ':'')+`${h}h ${String(m).padStart(2,'0')}m ${String(sec).padStart(2,'0')}s`;
}
function renderGameCards(){
  $('#gameCards').innerHTML = Object.keys(GAMES).map(g=>{
    const cfg=GAMES[g], f=feed?.games?.[g], nd=nextDraw(g);
    const ndIso=nd.toLocaleDateString('en-CA',{timeZone:'America/New_York'});
    const jackpot = f && f.nextDrawDate===ndIso ? f.jackpot : null;
    const cash = f && f.nextDrawDate===ndIso ? f.cashValue : null;
    const last=f?.lastDraw;
    let pending=f?.pendingDraw;
    if(!pending && last){
      const prevDraw=nextDraw(g,new Date(Date.now()-7*864e5));
      let cursor=prevDraw, expected=null;
      while(cursor.getTime()<=Date.now()){ expected=cursor; cursor=nextDraw(g,new Date(cursor.getTime()+36e5)); }
      const expectedIso=expected?.toLocaleDateString('en-CA',{timeZone:'America/New_York'});
      if(expectedIso && last.date<expectedIso) pending={date:expectedIso,jackpot:null};
    }
    if(pending){
      return `<article class="game-card ${g==='powerball'?'pb':'mm'}">
      <h2>${cfg.name}</h2>
      <div class="jackpot">${pending.jackpot?money(pending.jackpot):'Results pending…'}</div>
      <div class="cash">Drawn ${fmtDate(pending.date)} · ${cfg.time} — winning numbers not posted yet</div>
      <div class="next">Checking every few minutes. Next draw after this: <b>${fmtDate(ndIso)}</b> · ${cfg.time}</div>
      ${last?`<div class="last"><div class="lbl">Previous draw · ${fmtDate(last.date)}${last.multiplier?' · '+last.multiplier+'×':''}</div>${ballsHtml(last.numbers,last.bonus,g,true)}</div>`:''}
    </article>`;
    }
    return `<article class="game-card ${g==='powerball'?'pb':'mm'}">
      <h2>${cfg.name}</h2>
      <div class="jackpot">${jackpot?money(jackpot):'Jackpot updating…'}</div>
      <div class="cash">${cash?'Cash option '+money(cash):''}</div>
      <div class="next">Next draw <b>${fmtDate(ndIso)}</b> · ${cfg.time}<br><span class="countdown" data-countdown="${g}">${countdownText(nd)}</span></div>
      ${last?`<div class="last"><div class="lbl">Last draw · ${fmtDate(last.date)}${last.multiplier?' · '+last.multiplier+'×':''}</div>${ballsHtml(last.numbers,last.bonus,g,true)}</div>`:''}
    </article>`;
  }).join('');
}
setInterval(()=>{ document.querySelectorAll('[data-countdown]').forEach(el=>{ el.textContent=countdownText(nextDraw(el.dataset.countdown)); }); },1000);

// ---------- Picker ----------
function renderPicker(){
  const cfg=GAMES[game];
  $('#mainLabel').textContent=`Pick 5 numbers · 1–${cfg.main}`;
  $('#bonusLabel').textContent=`Pick the ${cfg.bonusName} · 1–${cfg.bonus}`;
  $('#oddsLine').textContent=cfg.odds;
  const chosen=[...sel.main].sort((a,b)=>a-b);
  $('#currentPick').innerHTML =
    Array.from({length:5},(_,i)=>ball(chosen[i], chosen[i]?'':'empty')).join('') +
    ball(sel.bonus, sel.bonus?('bonus-'+(game==='powerball'?'pb':'mm')):'empty');
  $('#pickerHint').textContent = editingId ? 'Editing your saved pick — save to replace it.'
    : chosen.length<5 ? `Choose ${5-chosen.length} more number${5-chosen.length>1?'s':''}` : !sel.bonus ? `Now choose the ${cfg.bonusName}` : 'Ready to save.';
  $('#mainGrid').innerHTML=Array.from({length:cfg.main},(_,i)=>i+1)
    .map(n=>`<button type="button" data-main="${n}" class="${sel.main.has(n)?'sel':''}" aria-pressed="${sel.main.has(n)}">${n}</button>`).join('');
  $('#bonusGrid').innerHTML=Array.from({length:cfg.bonus},(_,i)=>i+1)
    .map(n=>`<button type="button" data-bonus="${n}" class="${sel.bonus===n?'sel-'+(game==='powerball'?'pb':'mm'):''}" aria-pressed="${sel.bonus===n}">${n}</button>`).join('');
  $('#savePick').disabled = !(sel.main.size===5 && sel.bonus);
  $('#savePick').textContent = editingId ? 'Save changes' : 'Save pick';
}
function quickPick(){
  const cfg=GAMES[game], pool=Array.from({length:cfg.main},(_,i)=>i+1), out=[];
  const rnd=new Uint32Array(64); crypto.getRandomValues(rnd); let ri=0;
  const rand=(max)=>{ if(ri>=rnd.length){crypto.getRandomValues(rnd);ri=0;} return rnd[ri++]%max; };
  while(out.length<5) out.push(pool.splice(rand(pool.length),1)[0]);
  return { numbers:out.sort((a,b)=>a-b), bonus:1+rand(cfg.bonus) };
}
function pickKey(g,numbers,bonus){ return g+':'+[...numbers].sort((a,b)=>a-b).join('-')+'+'+bonus; }
function addPick(g,numbers,bonus){
  const picks=store.picks;
  if(picks.some(p=>pickKey(p.game,p.numbers,p.bonus)===pickKey(g,numbers,bonus) && p.id!==editingId)){
    toast('You already have that exact combo saved.'); return false;
  }
  if(editingId){
    const p=picks.find(p=>p.id===editingId); Object.assign(p,{game:g,numbers:[...numbers].sort((a,b)=>a-b),bonus});
    editingId=null; toast('Pick updated.');
  } else {
    picks.unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),game:g,numbers:[...numbers].sort((a,b)=>a-b),bonus,createdAt:new Date().toISOString()});
    toast('Pick saved. Good luck 🍀');
  }
  store.picks=picks; renderPicks(); return true;
}
function checkPick(p){
  const last=feed?.games?.[p.game]?.lastDraw; if(!last) return null;
  const mainHits=new Set(p.numbers.filter(n=>last.numbers.includes(n)));
  const bonusHit=p.bonus===last.bonus;
  const prize=GAMES[p.game].prizes[mainHits.size+'+'+(bonusHit?1:0)]||null;
  return { main:mainHits, bonus:bonusHit, prize, date:last.date };
}
function renderPicks(){
  const picks=store.picks.filter(p=>filter==='all'||p.game===filter);
  $('#pickCount').textContent = store.picks.length?`(${store.picks.length})`:'';
  $('#picksEmpty').style.display = picks.length?'none':'block';
  $('#pickList').innerHTML=picks.map(p=>{
    const c=checkPick(p);
    const meta=c?`vs ${fmtDate(c.date)}: ${c.main.size} match${c.main.size===1?'':'es'}${c.bonus?' + '+GAMES[p.game].bonusName:''}`:'';
    return `<div class="pick-row">
      <span class="game-tag ${p.game==='powerball'?'tag-pb':'tag-mm'}">${p.game==='powerball'?'Powerball':'Mega'}</span>
      ${ballsHtml(p.numbers,p.bonus,p.game,true,c)}
      <span class="meta">${meta}${c?.prize?` · <span class="prize">${c.prize==='JACKPOT'?'🎉 JACKPOT!':'Won '+c.prize}</span>`:''}</span>
      <button type="button" class="icon-btn" data-edit="${p.id}" aria-label="Edit pick">✏️</button>
      <button type="button" class="icon-btn" data-del="${p.id}" aria-label="Delete pick">🗑</button>
    </div>`;
  }).join('');
}

// ---------- Results & upcoming ----------
function renderResults(){
  $('#latestResults').innerHTML=Object.keys(GAMES).map(g=>{
    const last=feed?.games?.[g]?.lastDraw; if(!last) return '';
    return `<div class="card result-card"><h3>${GAMES[g].name} — ${fmtDate(last.date)}${last.multiplier?` <span class="mult">${last.multiplier}× multiplier</span>`:''}</h3>${ballsHtml(last.numbers,last.bonus,g)}</div>`;
  }).join('');
  const rows=[];
  for(const g of Object.keys(GAMES)){
    let from=new Date();
    for(let i=0;i<4;i++){ const nd=nextDraw(g,from); rows.push({g,nd}); from=new Date(nd.getTime()+36e5); }
  }
  rows.sort((a,b)=>a.nd-b.nd);
  $('#upcoming').innerHTML=rows.map(({g,nd})=>{
    const iso=nd.toLocaleDateString('en-CA',{timeZone:'America/New_York'});
    const f=feed?.games?.[g]; const jp=f&&f.nextDrawDate===iso&&f.jackpot?' · '+money(f.jackpot):'';
    return `<div class="up-row"><b>${GAMES[g].name}${jp}</b><span class="when">${fmtDate(iso)} · ${GAMES[g].time}</span></div>`;
  }).join('');
}

// ---------- History (NY open data, direct from browser) ----------
async function loadHistory(){
  const cfg=GAMES[histGame];
  $('#histStatus').textContent='Loading…';
  let where='';
  if(histDays>0){ const since=new Date(Date.now()-histDays*864e5).toISOString().slice(0,10); where=`&$where=draw_date>='${since}T00:00:00'`; }
  const url=`https://data.ny.gov/resource/${cfg.socrata}.json?$limit=5000&$order=draw_date DESC${where}`;
  try{
    const rows=await (await fetch(url)).json();
    const q=parseInt($('#histSearch').value,10);
    const parsed=rows.map(r=>{
      const nums=r.winning_numbers.trim().split(/\s+/).map(Number);
      return histGame==='powerball'
        ? {date:r.draw_date.slice(0,10),numbers:nums.slice(0,5),bonus:nums[5],mult:r.multiplier}
        : {date:r.draw_date.slice(0,10),numbers:nums,bonus:Number(r.mega_ball),mult:r.multiplier};
    }).filter(d=>!q||d.numbers.includes(q)||d.bonus===q);
    $('#histStatus').textContent=`${parsed.length} ${cfg.name} draws${q?' containing '+q:''} · official NY State open data`;
    $('#histList').innerHTML=parsed.slice(0,400).map(d=>
      `<div class="hist-row"><span class="date">${fmtDate(d.date)}</span>${ballsHtml(d.numbers,d.bonus,histGame,true)}${d.mult?`<span class="mult">${d.mult}×</span>`:''}</div>`).join('')
      + (parsed.length>400?`<p class="hint">Showing newest 400 of ${parsed.length} — narrow the range or search a number.</p>`:'');
  }catch(e){ $('#histStatus').textContent='Could not load history right now — check your connection and try again.'; }
}

// ---------- Notifications (in-app / installed PWA) ----------
async function checkNewDraws(notify){
  if(!feed) return;
  const seen=JSON.parse(localStorage.getItem('drawnight.seen')||'{}');
  for(const g of Object.keys(GAMES)){
    const last=feed.games[g]?.lastDraw; if(!last) continue;
    if(seen[g] && seen[g]<last.date && notify && Notification.permission==='granted'){
      const wins=store.picks.filter(p=>p.game===g).map(checkPick).filter(c=>c?.prize);
      new Notification(`${GAMES[g].name} results are in`,{
        body:`${last.numbers.join(' ')} + ${last.bonus}`+(wins.length?` — 🎉 one of your picks won ${wins[0].prize}!`:''),
        icon:'icon.svg' });
    }
    seen[g]=last.date;
  }
  localStorage.setItem('drawnight.seen',JSON.stringify(seen));
}
$('#notifyBtn').addEventListener('click',async()=>{
  if(!('Notification' in window)){ toast('This browser does not support notifications.'); return; }
  const perm=await Notification.requestPermission();
  $('#notifyBtn').classList.toggle('on',perm==='granted');
  toast(perm==='granted'?'Alerts on — you will hear about new results when the app checks in.':'Alerts not enabled.');
});

// ---------- Wiring ----------
document.querySelectorAll('.tab').forEach(t=>t.addEventListener('click',()=>{
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===t));
  ['picks','results','history'].forEach(name=>$('#tab-'+name).hidden=name!==t.dataset.tab);
  if(t.dataset.tab==='history') loadHistory();
  if(t.dataset.tab==='results') renderResults();
}));
$('#gameSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-game]'); if(!b)return;
  game=b.dataset.game; editingId=null; sel={main:new Set(),bonus:null};
  document.querySelectorAll('#gameSeg button').forEach(x=>x.classList.toggle('active',x===b)); renderPicker(); });
$('#filterSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-filter]'); if(!b)return;
  filter=b.dataset.filter; document.querySelectorAll('#filterSeg button').forEach(x=>x.classList.toggle('active',x===b)); renderPicks(); });
$('#mainGrid').addEventListener('click',e=>{ const b=e.target.closest('[data-main]'); if(!b)return; const n=+b.dataset.main;
  if(sel.main.has(n)) sel.main.delete(n); else if(sel.main.size<5) sel.main.add(n); else { toast('Five numbers max — tap one to remove it.'); return; }
  renderPicker(); });
$('#bonusGrid').addEventListener('click',e=>{ const b=e.target.closest('[data-bonus]'); if(!b)return;
  sel.bonus = sel.bonus===+b.dataset.bonus?null:+b.dataset.bonus; renderPicker(); });
$('#quick1').addEventListener('click',()=>{ const q=quickPick(); sel={main:new Set(q.numbers),bonus:q.bonus}; renderPicker(); });
$('#quick5').addEventListener('click',()=>{ let added=0; for(let i=0;i<5;i++){ const q=quickPick(); if(addPick(game,q.numbers,q.bonus)) added++; }
  if(added) toast(`Added ${added} quick pick${added>1?'s':''}.`); });
$('#clearPick').addEventListener('click',()=>{ sel={main:new Set(),bonus:null}; editingId=null; renderPicker(); });
$('#savePick').addEventListener('click',()=>{ if(addPick(game,[...sel.main],sel.bonus)){ sel={main:new Set(),bonus:null}; renderPicker(); } });
$('#pickList').addEventListener('click',e=>{
  const del=e.target.closest('[data-del]'), ed=e.target.closest('[data-edit]');
  if(del){ store.picks=store.picks.filter(p=>p.id!==del.dataset.del); renderPicks(); toast('Pick deleted.'); }
  if(ed){ const p=store.picks.find(p=>p.id===ed.dataset.edit); if(!p)return;
    game=p.game; editingId=p.id; sel={main:new Set(p.numbers),bonus:p.bonus};
    document.querySelectorAll('#gameSeg button').forEach(x=>x.classList.toggle('active',x.dataset.game===game));
    renderPicker(); window.scrollTo({top:0,behavior:'smooth'}); }
});
$('#histGameSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-game]'); if(!b)return;
  histGame=b.dataset.game; document.querySelectorAll('#histGameSeg button').forEach(x=>x.classList.toggle('active',x===b)); loadHistory(); });
$('#histRangeSeg').addEventListener('click',e=>{ const b=e.target.closest('[data-days]'); if(!b)return;
  histDays=+b.dataset.days; document.querySelectorAll('#histRangeSeg button').forEach(x=>x.classList.toggle('active',x===b)); loadHistory(); });
let searchTimer; $('#histSearch').addEventListener('input',()=>{ clearTimeout(searchTimer); searchTimer=setTimeout(loadHistory,350); });

// ---------- Boot ----------
async function loadFeed(){
  try{ feed=await (await fetch('data/latest.json',{cache:'no-store'})).json(); }
  catch{ feed=null; }
  if(feed) $('#feedStamp').textContent='Data updated '+new Date(feed.updatedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'.';
  renderGameCards(); renderPicks(); renderResults(); checkNewDraws(true);
}
renderPicker(); renderPicks(); loadFeed();
setInterval(loadFeed, 5*60*1000);
if('Notification' in window && Notification.permission==='granted') $('#notifyBtn').classList.add('on');
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
