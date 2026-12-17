/* ---------- 물 당번 ----------
   서버(water-duty-reminder)가 경기 당일 08:30에 참석자 중 1명을 추첨해 전원에게 발표하고,
   경기 1시간 전에 당첨자가 '알겠어요'를 안 눌렀으면 한 번 더 알립니다.
   당첨자가 '알겠어요'를 누르면 나머지 참석자에게 '○○님이 물 사가요~' 푸시가 갑니다. 기록은 water_duty 테이블에 있습니다. */
async function wdGet(date){
  try{ if(!supabaseClient) return null; const { data } = await supabaseClient.from('water_duty').select('*').eq('duty_date', date).maybeSingle(); return data || null; }catch(e){ return null; }
}
function wdShow(row){
  try{
    if(!row || document.getElementById('wdPop') || document.getElementById('mcPop')) return;
    const v = (typeof getVenueInfo==='function' && getVenueInfo(row.duty_date)) || {};
    const el = document.createElement('div'); el.id = 'wdPop'; el.className = 'mc-dim';
    el.innerHTML = `<div class="mc-pop wd" role="alertdialog" aria-label="물 당번"><div class="mc-em">💧</div><h3>오늘의 물 당번 당첨!</h3>
      <div class="mc-d">${paLabel(row.duty_date)}${v.name?' · '+escapeHtml(v.name):''}</div>
      <div class="mc-rs" style="text-align:center">🎉 <b>${escapeHtml(row.member_name)}</b>님이 뽑혔어요<br>물 한 통 사 오기!</div>
      <button type="button" class="mc-ok wd-ok">알겠어요 💪 (내가 사갈게요)</button>
      <button type="button" class="pa-later">나중에</button>
      <div class="mc-ft">누르면 다른 참석자에게<br>“${escapeHtml(row.member_name)}님이 물 사가요~” 알림이 가요</div></div>`;
    el.querySelector('.pa-later').addEventListener('click', ()=>el.remove());
    el.querySelector('.wd-ok').addEventListener('click', async ()=>{
      const b = el.querySelector('.wd-ok'); b.disabled = true; b.textContent = '처리 중...';
      try{
        const { error } = await supabaseClient.from('water_duty').update({ ack_at: new Date().toISOString() }).eq('duty_date', row.duty_date);
        if(error) throw error;
        fetch(SUPABASE_URL + '/functions/v1/water-duty-reminder?ack=' + row.duty_date).catch(()=>{});
        el.remove(); toast('확인 완료! 다른 참석자에게 알렸어요 💧'); if(window.__wdRow) window.__wdRow.ack_at = new Date().toISOString(); wdPaint();
      }catch(e){ console.warn(e); b.disabled = false; b.textContent = '알겠어요 💪 (내가 사갈게요)'; toast('저장에 실패했어요. 다시 눌러주세요.'); }
    });
    document.body.appendChild(el);
  }catch(e){ console.warn('[물 팝업]', e); }
}
async function wdMaybe(date){
  try{
    if(!myName || !appData) return;
    const d = date || todayStr();
    const row = await wdGet(d); if(!row) return;
    if(row.member_name===myName && !row.ack_at) wdShow(row);
    else if(date) toast(`오늘의 물 당번은 ${row.member_name}님! 💧${row.ack_at?' (사 오기로 했어요)':''}`);
  }catch(e){}
}
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e)=>{ if(e.data && e.data.type==='water'){ wdMaybe(e.data.date); } });
/* 홈 경기 카드의 물 당번 한 줄 (경기 당일 추첨 후 ~ 경기 시작 전) */
function wdPaint(){
  try{
    const el = document.getElementById('heroMatchCard'); if(!el) return;
    el.querySelectorAll('.wd-row').forEach(x=>x.remove());
    const row = window.__wdRow, d = todayStr();
    if(!row || row.duty_date!==d || paStarted(d) || (typeof mcFor==='function' && mcFor(d))) return;
    const heroDate = Object.keys(appData.votes||{}).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x) && x>=d && (appData.votes[x]||[]).length>0).sort()[0];
    if(heroDate!==d) return;
    const me = row.member_name===myName, ok = !!row.ack_at, nm = escapeHtml(row.member_name);
    const title = me ? '오늘의 물 당번 · 나!' : `오늘의 물 당번 · ${nm}`;
    const sub = ok ? (me ? '내가 사 가는 중! 고마워요 🙏' : '사 오는 중! 믿고 있어요 🙏') : (me ? '물 한 통 부탁해요 🏃 (알겠어요를 눌러주세요)' : '물 한 통 · 나머지는 안 사도 돼요 😮‍💨');
    const html = `<div class="wd-row"><span class="e">💧</span><div><b>${title}</b><small>${sub}</small></div><span class="st ${ok?'ok':''}">${ok?'OK ✅':'확인 전'}</span></div>`;
    const anchor = el.querySelector('.nm3-roster');
    if(anchor) anchor.insertAdjacentHTML('afterend', html); else el.insertAdjacentHTML('beforeend', html);
  }catch(e){}
}
async function wdRefresh(force){
  try{
    if(!myName || !appData) return;
    const now = Date.now();
    if(!force && window.__wdAt && now-window.__wdAt<60000) return;
    window.__wdAt = now;
    window.__wdRow = await wdGet(todayStr());
    wdPaint();
  }catch(e){}
}
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) wdRefresh(true); });
(function(){
  const orig = window.renderHeroMatch;
  if(typeof orig==='function') window.renderHeroMatch = function(){
    const r = orig.apply(this, arguments);
    wdPaint(); wdRefresh();
    if(!window.__wdChecked){ window.__wdChecked = true; setTimeout(()=>{
      const q = new URLSearchParams(location.search).get('water');
      if(q){ history.replaceState(null,'',location.pathname); wdMaybe(q); } else wdMaybe();
    }, 1500); }
    return r;
  };
})();

/* ----- 관리자: 물 당번 현황 ----- */
async function openWaterSheet(){
  if(!requireAdmin()) return;
  const el = nrSheet('<h3>물 당번 현황</h3><div class="sh-sub">불러오는 중...</div>', ()=>{});
  const sheet = el.querySelector('.sh-sheet');
  let rows = [];
  try{ const { data } = await supabaseClient.from('water_duty').select('*').order('duty_date', { ascending:false }).limit(8); rows = data || []; }catch(e){}
  const t = (x)=>{ if(!x) return ''; const o = new Date(x); return `${o.getMonth()+1}/${o.getDate()} ${String(o.getHours()).padStart(2,'0')}:${String(o.getMinutes()).padStart(2,'0')}`; };
  sheet.innerHTML = `<h3>물 당번 현황</h3><div class="sh-sub">경기 당일 08:30 추첨 · 당첨자가 '알겠어요'를 눌렀는지 확인</div>` +
    (rows.length ? rows.map(r=>`<div class="mc-done"><b>${paLabel(r.duty_date)} · 💧 ${escapeHtml(r.member_name)}</b>
      <small>${r.ack_at?`✅ 알겠어요 확인 (${t(r.ack_at)})`:'⏳ 아직 확인 안 함'} · 발표 ${r.announced_at?t(r.announced_at):'-'}${r.remind_at?` · 1시간 전 재알림 ${t(r.remind_at)}`:''}</small>
      ${(!r.ack_at && r.duty_date>=todayStr())?`<button type="button" class="mc-go" data-wn="${escapeHtml(r.member_name)}" data-wd="${r.duty_date}" style="height:42px;font-size:13px;background:#2b3a1a;color:#b6f23a">${escapeHtml(r.member_name)}님에게 지금 푸시</button>`:''}</div>`).join('')
      : `<div class="mc-done"><b>아직 추첨 기록이 없어요</b><small>경기 당일 08:30에 첫 추첨이 진행돼요</small></div>`);
  el.addEventListener('click', (e)=>{
    const b = e.target.closest('[data-wn]'); if(!b) return;
    try{ sendMatchAlert('💧 물 당번 잊지 않으셨죠?', `${paLabel(b.dataset.wd)} 경기 물 한 통! 앱에서 '알겠어요'를 눌러 주세요.`, {kind:'nudge', targets:[b.dataset.wn]}); toast('푸시를 보냈어요'); }catch(err){ toast('푸시 전송에 실패했어요'); }
  });
}
document.addEventListener('click', (e)=>{ if(e.target.closest('[data-a="water"]')){ if(isAdminUser()) openWaterSheet(); } });
