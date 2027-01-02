// One local review at a time, only while the stopped screen remains open.
export function bindSignalReview(panel, input, status, recording) {
  let job, timer;
  const stop=()=>{
    clearTimeout(timer);
    job?.terminate();
    job=null;
  };
  const finish=text=>{stop(); status.textContent=text;};
  const allowed=()=>panel.visible && panel.allowed() && !recording() && !document.hidden;
  input.addEventListener("change",()=>{
    const file=input.files?.[0];
    input.value="";
    if(!file) return;
    stop();
    if(!allowed()) return finish("기록을 마치고 정차 중에 열어 주세요.");
    const failed=()=>finish("분석할 수 없습니다. 신호등 사진이 담긴 주행 기록을 선택해 주세요.");
    try {
      const worker=job=new Worker(new URL("./signal-review.mjs",import.meta.url),{type:"module"});
      status.textContent="휴대폰에서 분석 중…";
      worker.onmessage=({data:r})=>{
        if(job!==worker) return;
        if(!r) return failed();
        finish(r.photos ? "사진 "+r.photos+"장 · 적색 후보 "+r.red+" · 황색 "+r.amber+" · 녹색 "+r.green+" · 미판정 "+r.unknown + (r.runs ? " · 지도 교차로 3장 연속 후보(건) 적색 "+r.runs.red+" · 황색 "+r.runs.amber+" · 녹색 "+r.runs.green : " · 지도 교차로 3장 연속 후보 없음") + (r.shapes ? " · 표지 모양 후보(사진) 원형 "+r.shapes.round+"장 · 방향판 "+r.shapes.board+"장"+(r.strokeBoards?" (글자 획 후보 "+r.strokeBoards+"장)":"") : "") : "신호등 사진이 없는 파일입니다.");
      };
      worker.onerror=failed;
      timer=setTimeout(failed,60000);
      worker.postMessage(file);
    } catch { failed(); }
  });
  const check=()=>{ if(job && !allowed()) finish("분석을 중단했습니다."); };
  new MutationObserver(check).observe(panel.root,{attributes:true,attributeFilter:["hidden"]});
  document.addEventListener("visibilitychange",check);
  return check;
}
