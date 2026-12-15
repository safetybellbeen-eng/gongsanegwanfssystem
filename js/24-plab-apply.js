/* ---------- 플랩 경기 신청 알림 ----------
   서버(plab-apply-reminder)가 월·화 08:30/12:30/15:30/18:30에, 경기장이 확정된 이번 주 경기의 참석 투표자 중
   '신청했어요'를 체크하지 않은 사람에게 푸시를 보냅니다. 앱에서는 팝업으로 신청 링크와 체크 버튼을 제공합니다.
   appData.plabApplied[날짜] = { 이름: 체크시각 } */
function paApplied(date){ const a = appData && appData.plabApplied && appData.plabApplied[date]; return (a && typeof a==='object') ? a : {}; }
function paKstDow(){ return new Date(Date.now()+9*3600e3).getUTCDay(); }
function paVenue(date){ const v = (typeof getVenueInfo==='function' && getVenueInfo(date)) || null; return (v && String(v.name||'').trim()) ? v : null; }
function paStarted(date){ const v = paVenue(date)||{}; const m = String(v.time||'').match(/(\d{1,2}):(\d{2})/); if(!m) return false; const t = new Date(`${date}T${m[1].padStart(2,'0')}:${m[2]}:00+09:00`).getTime(); return !isNaN(t) && t <= Date.now(); }
function paLabel(date){ const o = parseYMD(date); const v = paVenue(date)||{}; const m = String(v.time||'').match(/(\d{1,2}):(\d{2})/); return `${o.getMonth()+1}/${o.getDate()}(${weekdayKR[o.getDay()]})${m?' '+m[1].padStart(2,'0')+':'+m[2]:''}`; }
/* 이번 주 경기장 확정 경기 중 아직 시작 전이고 폭파되지 않은 날짜 */
function paDates(){
  try{
    const t = todayStr();
    return getWeekDates(getWeekStart(t)).filter(d=>d>=t && paVenue(d) && !(typeof mcFor==='function' && mcFor(d)) && !paStarted(d) && getEffectiveVotesForDate(d).some(v=>v.choice==='yes'));
  }catch(e){ return []; }
}
function paYes(date){ return getEffectiveVotesForDate(date).filter(v=>v.choice==='yes').map(v=>v.name); }
function paMine(){ return paDates().filter(d=>paYes(d).includes(myName) && !paApplied(d)[myName]); }
function paLink(date){ const v = paVenue(date)||{}; return /^https?:\/\//.test(v.link||'') ? v.link : 'https://www.plabfootball.com/'; }

function paShow(date){
  try{
    if(!myName || document.getElementById('paPop') || document.getElementById('mcPop') || !appData) return;
    const d = date && paMine().includes(date) ? date : paMine()[0];
    if(!d) return;
    const v = paVenue(d);
    const el = document.createElement('div'); el.id = 'paPop'; el.className = 'mc-dim';
    el.innerHTML = `<div class="mc-pop pa" role="alertdialog" aria-label="플랩 경기 신청"><div class="mc-em">📢</div><h3>플랩 경기 신청하세요!</h3>
      <div class="mc-d">${paLabel(d)}</div>
      <div class="mc-rs"><small>확정 경기장</small>${escapeHtml(v.name)}<small style="margin-top:8px">신청 방법</small>플랩 앱에서 해당 경기 → 신청 → 아래 '신청했어요' 체크</div>
      <button type="button" class="mc-ok pa-go">플랩에서 신청하러 가기 ↗</button>
      <button type="button" class="pa-done">✅ 신청했어요 (알림 그만 받기)</button>
      <button type="button" class="pa-later">나중에</button>
      <div class="mc-ft">참석 투표하신 분께만 발송 · 신청 체크한 분 제외</div></div>`;
    el.querySelector('.pa-go').addEventListener('click', ()=>{ window.open(paLink(d), '_blank'); });
    el.querySelector('.pa-later').addEventListener('click', ()=>{ el.remove(); });
    el.querySelector('.pa-done').addEventListener('click', async ()=>{
      el.remove();
      try{ await mutateAppData(x=>{ x.plabApplied = x.plabApplied || {}; x.plabApplied[d] = x.plabApplied[d] || {}; x.plabApplied[d][myName] = Date.now(); }); toast('신청 체크 완료! 알림이 더 오지 않아요.'); }catch(e){ console.warn(e); toast('저장에 실패했어요. 다시 눌러주세요.'); }
      setTimeout(()=>paShow(), 300);
    });
    document.body.appendChild(el);
  }catch(e){ console.warn('[플랩 팝업]', e); }
}
/* 푸시를 눌러 들어왔거나, 월·화에 앱을 열었을 때(세션당 1회) */
function paMaybe(){
  try{
    if(!myName || !appData) return;
    const q = new URLSearchParams(location.search).get('plab');
    if(q){ history.replaceState(null,'',location.pathname); window.__paWant = q; }
    const dow = paKstDow();
    if(window.__paWant){ const w = window.__paWant; window.__paWant = null; window.__paShown = true; paShow(w); return; }
    if((dow===1 || dow===2) && !window.__paShown && paMine().length){ window.__paShown = true; paShow(); }
  }catch(e){}
}
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e)=>{ if(e.data && e.data.type==='plab'){ window.__paWant = e.data.date; paMaybe(); } });
(function(){
  const orig = window.renderHeroMatch;
  if(typeof orig==='function') window.renderHeroMatch = function(){ const r = orig.apply(this, arguments); setTimeout(paMaybe, 900); return r; };
})();

/* ----- 관리자: 신청 현황 ----- */
function openPlabSheet(){
  if(!requireAdmin()) return;
  const el = nrSheet('', ()=>{});
  const sheet = el.querySelector('.sh-sheet');
  const draw = ()=>{
    const ds = paDates();
    sheet.innerHTML = `<h3>플랩 신청 현황</h3><div class="sh-sub">월·화 08:30 · 12:30 · 15:30 · 18:30에 미신청자에게 자동 푸시</div>` +
      (ds.length ? ds.map(d=>{ const ys = paYes(d), ap = paApplied(d), no = ys.filter(n=>!ap[n]), ok = ys.filter(n=>ap[n]);
        return `<div class="mc-done"><b>${paLabel(d)} · ${escapeHtml(paVenue(d).name)}</b><small>신청 ${ok.length} / 참석 ${ys.length}</small>
          <div class="mc-who" style="margin-top:6px">${ok.map(n=>`<i class="ok">✅ ${escapeHtml(n)}</i>`).join('')}${no.map(n=>`<i>${escapeHtml(n)}</i>`).join('')}</div>
          ${no.length?`<button type="button" class="mc-go" data-pn="${d}" style="height:42px;font-size:13px;background:#2b3a1a;color:#b6f23a">미신청 ${no.length}명에게 지금 푸시</button>`:''}</div>`; }).join('')
        : `<div class="mc-done"><b>대상 경기가 없어요</b><small>경기장이 확정되고 참석 투표가 있는 이번 주 경기가 여기에 나와요</small></div>`);
  };
  draw();
  el.addEventListener('click', (e)=>{
    const b = e.target.closest('[data-pn]'); if(!b) return;
    const d = b.dataset.pn, ap = paApplied(d), no = paYes(d).filter(n=>!ap[n]);
    if(!no.length) return;
    try{ sendMatchAlert('🚨 플랩 신청 안 하셨어요!', `${paLabel(d)} · ${paVenue(d).name}\n지금 플랩에서 신청하고 앱에서 '신청했어요'를 체크해 주세요.`, {kind:'nudge', targets:no}); toast(`${no.length}명에게 푸시를 보냈어요`); }catch(err){ toast('푸시 전송에 실패했어요'); }
  });
}
document.addEventListener('click', (e)=>{ if(e.target.closest('[data-a="plab"]')){ if(isAdminUser()) openPlabSheet(); } });
