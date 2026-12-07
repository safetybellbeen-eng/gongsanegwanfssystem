/* ---------- 경기 폭파(취소) ----------
   관리자가 확정 경기를 폭파하고 사유를 쓰면, 참석 투표 인원에게 푸시 + 앱을 열 때 팝업으로 전달됩니다.
   appData.matchCancels[날짜] = { reason, at, by, targets:[이름], readBy:{이름:시각} } */
function mcFor(date){ const c = appData && appData.matchCancels && appData.matchCancels[date]; return (c && typeof c==='object') ? c : null; }
function mcDateLabel(date){ const o = parseYMD(date); const v = (typeof getVenueInfo==='function' && getVenueInfo(date)) || {}; return `${o.getMonth()+1}/${o.getDate()}(${weekdayKR[o.getDay()]})${v.time?' '+String(v.time).slice(0,5):''}`; }
/* 한 주의 확정 경기가 전부 폭파됐는지(그런 주는 미투표 통계에서도 제외) */
function mcWeekAllCancelled(wk){ try{ const ds = getWeekDates(wk).filter(d=>((appData.votes||{})[d]||[]).length>0); return ds.length>0 && ds.every(d=>mcFor(d)); }catch(e){ return false; } }
function mcUpcomingCancelled(){ const t = todayStr(); return Object.keys((appData&&appData.matchCancels)||{}).filter(d=>d>=t && mcFor(d)).sort(); }

/* ----- 관리자 시트 ----- */
const MC_REASONS = [
  ['주도자 없음','이번 주는 경기를 주도할 사람이 없어서 진행이 어렵습니다. 다음 주에 다시 모일게요!'],
  ['인원 부족','참석 인원이 부족해 이번 주 경기는 진행하지 않습니다.'],
  ['구장 문제','구장 사정으로 이번 주 경기를 진행하지 못하게 되었습니다.'],
  ['날씨','기상 악화로 이번 주 경기를 진행하지 않습니다.'],
  ['직접 입력','']
];
function openCancelSheet(){
  if(!requireAdmin()) return;
  const S = { date:null, chip:0, text:MC_REASONS[0][1], push:true };
  const cand = ()=> (typeof mvConfirmedDates==='function' ? mvConfirmedDates() : []).filter(d=>!mcFor(d));
  S.date = cand()[0] || null;
  const el = nrSheet('', ()=>{});
  const sheet = el.querySelector('.sh-sheet');
  const draw = ()=>{
    const cs = cand(), done = mcUpcomingCancelled();
    const tg = S.date ? getEffectiveVotesForDate(S.date).filter(v=>v.choice==='yes').map(v=>v.name) : [];
    const newPart = S.date ? `
      <div class="sh-sub">폭파하면 참석 투표한 인원에게 바로 전달돼요</div>
      ${cs.length>1?`<div class="sh-chips" style="margin-bottom:8px">${cs.map(d=>`<button type="button" data-d="${d}" class="${S.date===d?'on':''}">${mcDateLabel(d)}</button>`).join('')}</div>`:''}
      <div class="mc-mt"><span>⚽</span><div><b>${mcDateLabel(S.date)}</b><small>${escapeHtml((getVenueInfo(S.date)||{}).name||'경기장 미정')}</small></div></div>
      <div class="sh-hd">폭파 사유 <small>그대로 전달됩니다</small></div>
      <div class="sh-chips">${MC_REASONS.map((r,i)=>`<button type="button" data-chip="${i}" class="${S.chip===i?'on':''}">${r[0]}</button>`).join('')}</div>
      <textarea id="mcText" class="sh-date" rows="3" maxlength="200" style="resize:vertical;font-family:inherit;margin-top:8px" placeholder="팀원에게 전달할 사유를 적어 주세요">${escapeHtml(S.text)}</textarea>
      <div class="sh-hd">전달 대상 · 참석 투표 ${tg.length}명</div>
      <div class="mc-who">${tg.map(n=>`<i>${escapeHtml(n)}</i>`).join('')||'<span class="sh-empty">참석 투표한 인원이 없습니다</span>'}</div>
      <label class="mc-ck"><input type="checkbox" id="mcPush" ${S.push?'checked':''}> 푸시 알림도 함께 보내기</label>
      <button type="button" class="mc-go" data-a="go">💥 경기 폭파 확정</button>` : `<div class="sh-sub">${done.length?'':'폭파할 확정 경기가 없습니다'}</div>`;
    const doneHtml = done.length ? `<div class="sh-hd" style="margin-top:16px">폭파된 경기</div>` + done.map(d=>{
      const c = mcFor(d), t = c.targets||[], rd = c.readBy||{};
      const n = t.filter(x=>rd[x]).length;
      return `<div class="mc-done"><b>${mcDateLabel(d)}</b><small>${escapeHtml(c.reason||'')}</small>
        <div class="sh-hd" style="margin:8px 0 4px">팝업 확인 ${n} / ${t.length}명</div>
        <div class="mc-who">${t.map(x=>rd[x]?`<i class="ok">✓ ${escapeHtml(x)}</i>`:`<i>${escapeHtml(x)} · 미확인</i>`).join('')}</div>
        <div class="sh-btns" style="margin-top:8px"><button type="button" class="sh-ghost" data-a="renotify" data-d="${d}" ${n>=t.length?'disabled':''}>미확인자에게 푸시</button><button type="button" class="sh-ghost" data-a="restore" data-d="${d}">폭파 취소(되살리기)</button></div></div>`;
    }).join('') : '';
    sheet.innerHTML = `<h3>💥 경기 폭파</h3>${newPart}${doneHtml}`;
  };
  draw();
  el.addEventListener('input', (e)=>{ if(e.target.id==='mcText') S.text = e.target.value; });
  el.addEventListener('change', (e)=>{ if(e.target.id==='mcPush') S.push = e.target.checked; });
  el.addEventListener('click', async (e)=>{
    const b = e.target.closest('button'); if(!b || !sheet.contains(b)) return;
    if(b.dataset.d && !b.dataset.a){ S.date = b.dataset.d; draw(); return; }
    if(b.dataset.chip!==undefined){ S.chip = +b.dataset.chip; S.text = MC_REASONS[S.chip][1]; draw(); const t = sheet.querySelector('#mcText'); if(t) t.focus(); return; }
    if(!b.dataset.a || !requireAdmin()) return;
    const a = b.dataset.a;
    try{
      if(a==='go'){
        const reason = (sheet.querySelector('#mcText').value||'').trim();
        if(!reason){ toast('팀원에게 전달할 사유를 입력해 주시기 바랍니다.'); return; }
        const date = S.date; const targets = getEffectiveVotesForDate(date).filter(v=>v.choice==='yes').map(v=>v.name);
        if(!confirm(`${mcDateLabel(date)} 경기를 폭파할까요?\n\n사유: ${reason}\n전달 대상: ${targets.length}명 (${targets.join(', ')})`)) return;
        b.disabled = true;
        await mutateAppData(d=>{ d.matchCancels = d.matchCancels || {}; d.matchCancels[date] = { reason, at:Date.now(), by:myName||'', targets, readBy:{} }; });
        let msg = '경기를 폭파했습니다.';
        if(S.push && targets.length){ try{ msg += ' ' + await sendMatchAlert(`💥 경기 폭파 · ${mcDateLabel(date)}`, reason, { kind:'match', targets }); }catch(_){ } }
        toast(msg, 4500); S.date = cand()[0] || null; draw(); mcRefreshViews();
      } else if(a==='renotify'){
        const d = b.dataset.d, c = mcFor(d); const rd = c.readBy||{}; const left = (c.targets||[]).filter(x=>!rd[x]);
        toast(await sendMatchAlert(`💥 경기 폭파 · ${mcDateLabel(d)}`, c.reason, { kind:'match', targets:left }), 4500);
      } else if(a==='restore'){
        const d = b.dataset.d; if(!confirm(`${mcDateLabel(d)} 경기 폭파를 취소하고 경기를 되살릴까요?\n(이미 받은 팝업은 그대로 남습니다)`)) return;
        await mutateAppData(x=>{ if(x.matchCancels) delete x.matchCancels[d]; });
        S.date = S.date || cand()[0] || null; toast('경기를 되살렸습니다.'); draw(); mcRefreshViews();
      }
    }catch(err){ console.error(err); toast('처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
  });
}
function mcRefreshViews(){ try{ computeAttendanceStats(); }catch(_){} try{ if(typeof renderAttendStatus==='function') renderAttendStatus(); }catch(_){} try{ if(typeof renderRanking==='function') renderRanking(); }catch(_){} try{ if(typeof renderMatchStats==='function') renderMatchStats(); }catch(_){} try{ renderHeroMatch(); }catch(_){} try{ renderHomeTab(); }catch(_){} try{ if(typeof mfRenderSheet==='function' && MF && MF.sel) mfRenderSheet(); }catch(_){} }

/* ----- 팀원 팝업 ----- */
function mcMaybePopup(){
  try{
    if(!myName || document.getElementById('mcPop') || !appData) return;
    window.__mcShown = window.__mcShown || {};
    const d = mcUpcomingCancelled().find(x=>{ const c = mcFor(x); return (c.targets||[]).includes(myName) && !(c.readBy||{})[myName] && !window.__mcShown[x]; });
    if(!d) return;
    window.__mcShown[d] = true;
    const c = mcFor(d), v = getVenueInfo(d) || {};
    const el = document.createElement('div'); el.id = 'mcPop'; el.className = 'mc-dim';
    el.innerHTML = `<div class="mc-pop" role="alertdialog" aria-label="경기 폭파 안내"><div class="mc-em">💥</div><h3>경기가 폭파됐어요</h3>
      <div class="mc-d">${mcDateLabel(d)}${v.name?' · '+escapeHtml(v.name):''}</div>
      <div class="mc-rs"><small>폭파 사유</small>${escapeHtml(c.reason||'').replace(/\n/g,'<br>')}</div>
      <button type="button" class="mc-ok">확인했어요</button><div class="mc-ft">참석 투표하신 분께만 전달된 안내입니다</div></div>`;
    el.querySelector('.mc-ok').addEventListener('click', async ()=>{
      el.remove();
      try{ await mutateAppData(x=>{ const cc = x.matchCancels && x.matchCancels[d]; if(cc){ cc.readBy = cc.readBy || {}; cc.readBy[myName] = Date.now(); } }); }catch(e){ console.warn(e); }
      setTimeout(mcMaybePopup, 300);
    });
    document.body.appendChild(el);
  }catch(e){ console.warn('[폭파 팝업]', e); }
}

/* ----- 화면 반영 ----- */
(function(){
  const orig = window.renderHeroMatch;
  if(typeof orig==='function') window.renderHeroMatch = function(){
    const r = orig.apply(this, arguments);
    try{
      const el = document.getElementById('heroMatchCard'); if(el){
        const t = todayStr();
        const d = Object.keys(appData.votes||{}).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x) && x>=t && (appData.votes[x]||[]).length>0).sort()[0];
        const c = d && mcFor(d);
        if(c){ el.classList.add('nm-cancelled'); el.insertAdjacentHTML('afterbegin', `<div class="mc-ban"><div class="mc-ban-in"><div class="mc-em">💥</div><h3>경기 폭파</h3><div class="mc-d">${mcDateLabel(d)}</div><div class="mc-rs"><small>폭파 사유</small>${escapeHtml(c.reason||'').replace(/\n/g,'<br>')}</div></div></div>`); }
        else el.classList.remove('nm-cancelled');
      }
    }catch(e){}
    setTimeout(mcMaybePopup, 400);
    return r;
  };
  const oc = window.mfConfirmedCardHtml;
  if(typeof oc==='function') window.mfConfirmedCardHtml = function(c){
    const x = mcFor(c.date);
    if(!x) return oc.apply(this, arguments);
    const tm = c.v && c.v.time ? escapeHtml(String(c.v.time).slice(0,5)) : '';
    return `<div class="mf-conf mc"><div class="mf-conf-tg"><span>💥 우리 팀 경기 폭파</span></div>
      <div class="mf-conf-m"><b class="mf-conf-t">${tm}</b><div class="mf-conf-i"><b>${mcDateLabel(c.date).split(' ')[0]}</b><small>${escapeHtml(x.reason||'이번 주는 경기를 진행하지 않아요')}</small></div></div></div>`;
  };
})();
document.addEventListener('click', (e)=>{ if(e.target.closest && e.target.closest('#mcOpenBtn')) openCancelSheet(); });
