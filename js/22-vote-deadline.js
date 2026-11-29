/* ---------- 투표 마감 (주간 가능일 투표) ----------
   기본 규칙: 대상 주의 시작일(일요일) 15:00(KST)에 마감. 관리자는 주마다 바꾸거나 기본값을 바꿀 수 있습니다.
   마감 후에는 일반 회원이 투표를 바꿀 수 없고 관리자만 수정할 수 있습니다. */
const VD_DOW = ['일','월','화','수','목','금','토'];
const VD_DEFAULT = { off:0, time:'15:00' };
function vdRule(){
  const r = (appData && appData.voteDeadline && appData.voteDeadline.rule) || {};
  return { off: (Number.isInteger(r.off) && r.off>=0 && r.off<=6) ? r.off : VD_DEFAULT.off, time: /^\d{2}:\d{2}$/.test(r.time||'') ? r.time : VD_DEFAULT.time };
}
function vdFor(weekKey){
  const ov = appData && appData.voteDeadline && appData.voteDeadline.weeks && appData.voteDeadline.weeks[weekKey];
  const r = (ov && Number.isInteger(ov.off) && /^\d{2}:\d{2}$/.test(ov.time||'')) ? ov : vdRule();
  const d = parseYMD(weekKey); d.setDate(d.getDate()+r.off);
  const ds = fmtDate(d);
  return { date:ds, time:r.time, off:r.off, custom: r===ov, ms: new Date(`${ds}T${r.time}:00+09:00`).getTime(), label: `${VD_DOW[d.getDay()]}요일 ${r.time}` };
}
/* 관리자 수동 설정: 'closed'(지금 마감) / 'open'(마감 시각이 지나도 다시 열어 둠). 없으면 시각 규칙을 따릅니다. */
function vdManual(weekKey){ const m = appData && appData.voteDeadline && appData.voteDeadline.manual && appData.voteDeadline.manual[weekKey]; return (m==='closed'||m==='open') ? m : null; }
function vdClosed(weekKey){ const m = vdManual(weekKey); if(m) return m==='closed'; return Date.now() >= vdFor(weekKey).ms; }
/* 일반 회원에게만 적용(관리자는 마감 후에도 수정 가능) */
function vdIsLocked(weekKey){ try{ return vdClosed(weekKey) && !isAdminUser(); }catch(e){ return false; } }
function vdNotifyLocked(weekKey){ toast(`투표가 마감되었습니다. (${vdFor(weekKey).label}) 변경이 필요하면 관리자에게 요청해 주세요.`); }
/* 홈 투표 카드 제목 옆 상태 배지 */
function vdPillHtml(weekKey){
  try{
    const v = vdFor(weekKey), left = v.ms - Date.now(), man = vdManual(weekKey);
    if(man==='closed') return `<span class="vd-pill x" title="관리자가 마감함">🔒 마감</span>`;
    if(man==='open') return `<span class="vd-pill g" title="관리자가 다시 열어 둠">🔓 투표 중</span>`;
    if(left <= 0) return `<span class="vd-pill x" title="${escapeHtml(v.label)} 마감">🔒 마감</span>`;
    const h = left/3600000;
    if(h <= 3){ const m = Math.max(1, Math.ceil(left/60000)); return `<span class="vd-pill o" title="${escapeHtml(v.label)} 마감">⏰ ${m>=60?Math.floor(m/60)+'시간 '+(m%60?m%60+'분 ':''):m+'분 '}남음</span>`; }
    if(h < 24) return `<span class="vd-pill g" title="${escapeHtml(v.label)} 마감">${Math.floor(h)}시간 후 마감</span>`;
    return `<span class="vd-pill g" title="${escapeHtml(v.label)} 마감">D-${Math.ceil(h/24)} 마감</span>`;
  }catch(e){ return ''; }
}
/* 마감 후에는 일반 회원의 저장·불참 선언/취소를 막습니다. */
['saveWeekVotes','declareWeekAbsence','cancelWeekAbsence'].forEach(fn=>{
  const orig = window[fn]; if(typeof orig!=='function') return;
  window[fn] = function(weekKey){ if(vdIsLocked(weekKey)){ vdNotifyLocked(weekKey); return Promise.resolve(); } return orig.apply(this, arguments); };
});
(function(){
  const orig = window.toggleWeekDay; if(typeof orig!=='function') return;
  window.toggleWeekDay = function(dateStr){ const wk = getWeekStart(dateStr); if(vdIsLocked(wk)){ vdNotifyLocked(wk); return Promise.resolve(); } return orig.apply(this, arguments); };
})();

/* ---------- 관리자: 투표 마감 설정 시트 ---------- */
function openDeadlineSheet(){
  const cur = getWeekStart(todayStr());
  const nx = fmtDate((()=>{ const d = parseYMD(cur); d.setDate(d.getDate()+7); return d; })());
  const weeks = [{ wk:nx, tag:'다음 주' }, { wk:cur, tag:'이번 주' }];
  const S = { wk: (typeof defaultWsWeek==='function' && defaultWsWeek()===1) ? nx : cur, off:0, time:'15:00' };
  const TIMES = ['12:00','15:00','18:00','21:00','23:59'];
  const el = nrSheet('', ()=>{});
  const sheet = el.querySelector('.sh-sheet');
  const draw = ()=>{
    const v = vdFor(S.wk), man = vdManual(S.wk);
    S.off = S.off==null ? v.off : S.off; S.time = S.time==null ? v.time : S.time;
    const d = parseYMD(S.wk); d.setDate(d.getDate()+S.off); const dsp = fmtDate(d);
    const pv = new Date(`${dsp}T${S.time}:00+09:00`).getTime();
    const left = pv - Date.now();
    const leftTx = left<=0 ? '이미 마감된 시각입니다' : (left>=86400000 ? `${Math.floor(left/86400000)}일 ${Math.floor(left%86400000/3600000)}시간 남음` : `${Math.floor(left/3600000)}시간 ${Math.floor(left%3600000/60000)}분 남음`);
    sheet.innerHTML = `<h3>투표 마감 설정</h3><div class="sh-sub">마감 후에는 팀원이 투표를 바꿀 수 없고 관리자만 수정할 수 있습니다</div>
      <div class="sh-hd" style="margin-top:0">적용할 주</div><div class="sh-chips">${weeks.map(w=>`<button type="button" data-wk="${w.wk}" class="${S.wk===w.wk?'on':''}">${w.tag} (${nrWeekLabel(w.wk)})</button>`).join('')}</div>
      <div class="sh-hd">마감 요일 <small>그 주 일요일 기준</small></div><div class="sh-chips">${VD_DOW.map((n,i)=>`<button type="button" data-off="${i}" class="${S.off===i?'on':''}">${n}</button>`).join('')}</div>
      <div class="sh-hd">마감 시간</div><div class="sh-chips">${TIMES.map(t=>`<button type="button" data-time="${t}" class="${S.time===t?'on':''}">${t}</button>`).join('')}</div>
      <div class="sh-res" style="margin-top:12px">⏰ <b>${dsp.slice(5).replace('-','/')}(${VD_DOW[d.getDay()]}) ${S.time}</b> 마감 · ${leftTx}</div>
      <div class="sh-btns" style="margin-top:12px"><button type="button" class="sh-ghost" data-a="all">매주 기본값으로</button><button type="button" class="sh-save" data-a="week">이 주만 적용</button></div>
      <div class="sh-hd">수동 마감 <small>${man==='closed'?'지금 관리자가 마감한 상태':(man==='open'?'마감 시각이 지나도 열어 둔 상태':(vdClosed(S.wk)?'시각이 지나 마감된 상태':'지금은 열려 있음'))}</small></div>
      <div class="sh-btns">${vdClosed(S.wk)?`<button type="button" class="sh-save" data-a="reopen" style="background:#2f7df6;color:#fff">🔓 다시 열기</button>`:`<button type="button" class="sh-save" data-a="close" style="background:#ff6b6e;color:#fff">🔒 지금 바로 마감</button>`}${man?`<button type="button" class="sh-ghost" data-a="auto">자동으로 되돌리기</button>`:''}</div>`;
  };
  S.off = vdFor(S.wk).off; S.time = vdFor(S.wk).time; draw();
  el.addEventListener('click', async (e)=>{
    const b = e.target.closest('button'); if(!b || !sheet.contains(b)) return;
    if(b.dataset.wk){ S.wk = b.dataset.wk; const v = vdFor(S.wk); S.off = v.off; S.time = v.time; draw(); return; }
    if(b.dataset.off!==undefined){ S.off = +b.dataset.off; draw(); return; }
    if(b.dataset.time){ S.time = b.dataset.time; draw(); return; }
    if(!b.dataset.a || !requireAdmin()) return;
    b.disabled = true;
    await mutateAppData(d=>{
      d.voteDeadline = d.voteDeadline || { rule:{ off:0, time:'15:00' }, weeks:{} };
      if(!d.voteDeadline.weeks) d.voteDeadline.weeks = {};
      if(!d.voteDeadline.manual) d.voteDeadline.manual = {};
      if(b.dataset.a==='close') d.voteDeadline.manual[S.wk] = 'closed';
      else if(b.dataset.a==='reopen') d.voteDeadline.manual[S.wk] = 'open';
      else if(b.dataset.a==='auto') delete d.voteDeadline.manual[S.wk];
      else if(b.dataset.a==='all'){ d.voteDeadline.rule = { off:S.off, time:S.time }; delete d.voteDeadline.weeks[S.wk]; }
      else if(b.dataset.a==='week') d.voteDeadline.weeks[S.wk] = { off:S.off, time:S.time };
    });
    nrClose(); try{ renderNoticeHub(); renderHomeTab(); }catch(_){}
    toast({all:'매주 기본 마감을 저장했습니다.', week:'이 주의 마감 시각을 저장했습니다.', close:'투표를 마감했습니다.', reopen:'투표를 다시 열었습니다.', auto:'마감을 자동 규칙으로 되돌렸습니다.'}[b.dataset.a]);
  });
}
