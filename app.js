const API_URL = "https://script.google.com/macros/s/AKfycbyCBz-EaOpB4SfnDahPfhzT6I1oZjwxDHswU9guZSGshwUDLlkyPbfVi1Ekmj6N2zQt/exec";
const TZ = "Asia/Makassar";
let records = [];
let pendingPrediction = null;
let toastInstance;

const $ = id => document.getElementById(id);
const fmtDate = value => value ? new Date(value).toLocaleDateString("id-ID",{timeZone:TZ,day:"2-digit",month:"short",year:"numeric"}) : "—";
const nowWita = () => new Intl.DateTimeFormat("sv-SE",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const score = (h,a) => `${h} - ${a}`;
const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function notify(message){$("toastText").textContent=message;toastInstance ||= new bootstrap.Toast($("appToast"));toastInstance.show();}
function setDate(){ $("todayDate").textContent=new Intl.DateTimeFormat("id-ID",{weekday:"short",day:"2-digit",month:"short",year:"numeric",timeZone:TZ}).format(new Date())+" · WITA"; $("matchDate").value=nowWita(); }
function callApi(action,payload={}) {
  if(API_URL.includes("PASTE_YOUR")) return Promise.reject(new Error("Tambahkan URL Web App Google Apps Script di app.js."));
  return fetch(API_URL,{method:"POST",redirect:"follow",cache:"no-store",body:JSON.stringify({action,...payload})}).then(async r=>{const raw=await r.text();let data;try{data=JSON.parse(raw);}catch(e){throw new Error(`Respons API bukan JSON (HTTP ${r.status}). Periksa URL deployment Apps Script dan akses Web App.`);}if(!r.ok)throw new Error(`HTTP ${r.status}: ${data.error||"Permintaan API gagal"}`);if(!data.ok)throw new Error(data.error||"Permintaan gagal");return data;});
}
function showApp(){ setDate(); loadData(); }

function navigate(page){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+page));document.querySelectorAll("#sideNav .nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const labels={home:"Home Prediksi",reports:"Laporan Prediksi",validation:"Validasi Prediksi",results:"Hasil Akhir Prediksi",dataset:"All Dataset Prediksi","odds-review":"Odds Review"};$("pageTitle").textContent=labels[page]||page;$("sidebar").classList.remove("open");renderAll();}
document.querySelectorAll("#sideNav [data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
async function loadData(){try{const res=await callApi("list");records=res.records||[];$("modelStatus").textContent=`${records.filter(x=>x.status==="validated").length} data tervalidasi`;$("modelStatus").parentElement.querySelector(".status-dot").style.background="#50c58a";renderAll();}catch(e){$("modelStatus").textContent="Belum terhubung";notify(e.message);}}
function normalizedOdds(h,d,a){const raw=[1/h,1/d,1/a],sum=raw.reduce((x,y)=>x+y,0);return raw.map(x=>x/sum);}
function poisson(lambda,k){let p=Math.exp(-lambda);for(let i=1;i<=k;i++)p*=lambda/i;return p;}
function scoreMatrix(lh,la,max=null){
  // Cover the practical Poisson mass rather than imposing the old fixed 0..7 score ceiling.
  const safeH=Math.max(0,Number(lh)||0),safeA=Math.max(0,Number(la)||0);
  const boundH=max===null?Math.min(40,Math.max(10,Math.ceil(safeH+8*Math.sqrt(safeH+1)+8))):max;
  const boundA=max===null?Math.min(40,Math.max(10,Math.ceil(safeA+8*Math.sqrt(safeA+1)+8))):max;
  const rows=[];
  for(let h=0;h<=boundH;h++)for(let a=0;a<=boundA;a++)rows.push({home:h,away:a,p:poisson(safeH,h)*poisson(safeA,a)});
  const total=rows.reduce((s,x)=>s+x.p,0)||1;rows.forEach(x=>x.p/=total);return rows;
}
function outcomeProb(matrix){let p=[0,0,0];matrix.forEach(x=>{p[x.home>x.away?0:x.home===x.away?1:2]+=x.p;});return p;}
function fitGoalRates(target){let best={loss:Infinity,home:1.35,away:1.05};for(let h=.25;h<=3.8;h+=.05){for(let a=.2;a<=3.5;a+=.05){const p=outcomeProb(scoreMatrix(h,a,8));const loss=p.reduce((s,v,i)=>s+Math.pow(v-target[i],2),0);if(loss<best.loss)best={loss,home:h,away:a};}}return best;}
function empiricalDistribution(neighbors,period){const counts=new Map();let total=0;neighbors.forEach(({r,d})=>{const rawH=period==="ht"?r.actualHtHome:r.actualFtHome,rawA=period==="ht"?r.actualHtAway:r.actualFtAway;if(rawH===""||rawA===""||rawH==null||rawA==null)return;const hh=Number(rawH),aa=Number(rawA);if(!Number.isFinite(hh)||!Number.isFinite(aa))return;const w=1/(d*d+.0025);const key=`${hh}-${aa}`;counts.set(key,(counts.get(key)||0)+w);total+=w;});return {counts,total};}
function blendDistribution(base,empirical,blend){const keys=new Set([...base.map(x=>`${x.home}-${x.away}`),...empirical.counts.keys()]);const baseMap=new Map(base.map(x=>[`${x.home}-${x.away}`,x.p]));let out=[...keys].map(key=>{const [home,away]=key.split("-").map(Number);const ep=empirical.total?(empirical.counts.get(key)||0)/empirical.total:0;return {home,away,p:(baseMap.get(key)||0)*(1-blend)+ep*blend};});const sum=out.reduce((s,x)=>s+x.p,0)||1;out.forEach(x=>x.p/=sum);return out.sort((a,b)=>b.p-a.p);}
function outcomeIndex(r){return +r.actualFtHome>+r.actualFtAway?0:+r.actualFtHome===+r.actualFtAway?1:2;}
function oddsFeatures(r){return [Number(r.oddsPHome??r.pHome),Number(r.oddsPDraw??r.pDraw),Number(r.oddsPAway??r.pAway)];}
function softmax(v){const m=Math.max(...v),e=v.map(x=>Math.exp(x-m)),sum=e.reduce((a,b)=>a+b,0)||1;return e.map(x=>x/sum);}
function fitBoostedStumps(training,rounds=45){
  if(training.length<8)return null;
  const featureNames=["pHome","pDraw","pAway","edge","drawBias"];
  const rows=training.map(r=>{const f=oddsFeatures(r),x=[f[0],f[1],f[2],f[0]-f[2],f[1]-Math.max(f[0],f[2])];return {x,y:outcomeIndex(r)};});
  const models=[];
  for(let c=0;c<3;c++){
    const prior=(rows.filter(r=>r.y===c).length+.5)/(rows.length+1.5);
    let base=Math.log(prior/(1-prior)),pred=rows.map(()=>base),trees=[];
    for(let iter=0;iter<rounds;iter++){
      const residual=rows.map((r,i)=>(r.y===c?1:0)-1/(1+Math.exp(-pred[i])));
      let best=null;
      for(let f=0;f<featureNames.length;f++){
        const vals=[...new Set(rows.map(r=>r.x[f]))].sort((a,b)=>a-b);
        const cuts=vals.slice(1).map((v,i)=>(v+vals[i])/2);
        for(const cut of cuts){let left=[],right=[];rows.forEach((r,i)=>(r.x[f]<=cut?left:right).push(i));if(left.length<3||right.length<3)continue;
          const mean=a=>a.reduce((sum,i)=>sum+residual[i],0)/(a.length+1.5);
          const lv=mean(left),rv=mean(right),gain=left.length*lv*lv+right.length*rv*rv;
          if(!best||gain>best.gain)best={f,cut,lv,rv,gain};
        }
      }
      if(!best)break;
      const tree={f:best.f,cut:best.cut,lv:best.lv,rv:best.rv};trees.push(tree);
      rows.forEach((r,i)=>{pred[i]+=.12*(r.x[tree.f]<=tree.cut?tree.lv:tree.rv);});
    }
    models.push({base,trees});
  }
  return {featureNames,models};
}
function predictBoosted(model,odds){
  if(!model)return null;const x=[odds[0],odds[1],odds[2],odds[0]-odds[2],odds[1]-Math.max(odds[0],odds[2])];
  return softmax(model.models.map(m=>{let z=m.base;m.trees.forEach(t=>z+=.12*(x[t.f]<=t.cut?t.lv:t.rv));return z;}));
}
function calibrateTemperature(probabilities,training){
  if(training.length<12)return {probabilities,temperature:1};
  let best={loss:Infinity,t:1};
  for(let t=.65;t<=2.5;t+=.025){let loss=0,n=0;training.forEach(r=>{const p=softmax([+r.pHome,+r.pDraw,+r.pAway].map(v=>Math.log(Math.max(v,1e-6))/t));loss-=Math.log(Math.max(p[outcomeIndex(r)],1e-9));n++;});if(n&&loss/n<best.loss)best={loss:loss/n,t};}
  return {probabilities:softmax(probabilities.map(v=>Math.log(Math.max(v,1e-6))/best.t)),temperature:best.t};
}
function learnPredict(odds){
  const trained=records.filter(r=>r.status==="validated"&&r.actualFtHome!==""&&r.actualFtAway!==""&&oddsFeatures(r).every(v=>Number.isFinite(v))&&[r.pHome,r.pDraw,r.pAway].every(v=>Number.isFinite(Number(v))));
  const neighbors=trained.map(r=>({r,d:distance(odds,oddsFeatures(r))})).sort((a,b)=>a.d-b.d).slice(0,Math.min(25,trained.length));
  const impliedRates=fitGoalRates(odds);let rates={...impliedRates};
  if(neighbors.length){let sh=0,sa=0,sw=0;neighbors.forEach(({r,d})=>{const w=1/(d*d+.0025);sh+=w*Number(r.actualFtHome);sa+=w*Number(r.actualFtAway);sw+=w;});if(sw){const strength=Math.min(.65,neighbors.length/(neighbors.length+12)*.7);rates.home=Math.max(.2,Math.min(4,(1-strength)*impliedRates.home+strength*sh/sw));rates.away=Math.max(.2,Math.min(4,(1-strength)*impliedRates.away+strength*sa/sw));}}
  const poissonMatrix=scoreMatrix(rates.home,rates.away),poissonOutcome=outcomeProb(poissonMatrix);
  const knnCounts=[.25,.25,.25];neighbors.forEach(({r,d})=>{const w=1/(d*d+.0025);knnCounts[outcomeIndex(r)]+=w;});const knnTotal=knnCounts.reduce((a,b)=>a+b,0),knnProb=knnCounts.map(x=>x/knnTotal);
  const boostModel=fitBoostedStumps(trained),boostProb=predictBoosted(boostModel,odds)||odds;
  let weights=trained.length>=8?[.35,.35,.30]:trained.length?[.48,.42,.10]:[0,1,0];
  let ensemble=odds.map((_,i)=>weights[0]*knnProb[i]+weights[1]*poissonOutcome[i]+weights[2]*boostProb[i]);
  const calibrated=calibrateTemperature(ensemble,trained);ensemble=calibrated.probabilities;
  const ftEmp=empiricalDistribution(neighbors,"ft"),htEmp=empiricalDistribution(neighbors,"ht");
  const blend=Math.min(.65,trained.length/(trained.length+14)*.72);
  const ft=blendDistribution(poissonMatrix,ftEmp,blend),ht=blendDistribution(scoreMatrix(rates.home*.44,rates.away*.44,6),htEmp,blend);
  const topFt=ft.slice(0,5),topHt=ht.slice(0,5),best=topFt[0];
  const confidence=Math.min(90,Math.round(30+Math.min(trained.length,100)*.4+Math.max(0,1-(neighbors[0]?.d||1))*10));
  return {oneXtwo:ensemble,ht:topHt,ft:topFt,bestFt:best,confidence,neighbors:neighbors.length,temperature:calibrated.temperature,method:"KNN + Poisson + XGBoost-style Gradient Boosting + calibration"};
}
function pct(value){return (value*100).toFixed(1)+"%";}
function scoreLabel(x){return `${x.home}-${x.away}`;}
function scoreList(items){return `<div class="score-prob-list">${items.map((x,i)=>`<div class="score-prob-row"><span class="rank">${i+1}</span><b>${scoreLabel(x)}</b><span class="prob-track"><i style="width:${Math.max(2,x.p*100)}%"></i></span><strong>${pct(x.p)}</strong></div>`).join("")}</div>`;}
function distance(a,b){return Math.sqrt(a.reduce((s,v,i)=>s+Math.pow(v-b[i],2),0));}
$("predictionForm").addEventListener("submit",async e=>{e.preventDefault();const home=$("homeTeam").value.trim(),away=$("awayTeam").value.trim(),h=+$("oddHome").value,d=+$("oddDraw").value,a=+$("oddAway").value;if(home.toLowerCase()===away.toLowerCase())return notify("Nama tim home dan away harus berbeda.");if([h,d,a].some(x=>!Number.isFinite(x)||x<=1))return notify("Semua odds harus lebih besar dari 1.00.");const probs=normalizedOdds(h,d,a),pred=learnPredict(probs);pendingPrediction={homeTeam:home,awayTeam:away,matchDate:$("matchDate").value,oddHome:h,oddDraw:d,oddAway:a,pHome:pred.oneXtwo[0],pDraw:pred.oneXtwo[1],pAway:pred.oneXtwo[2],oddsPHome:probs[0],oddsPDraw:probs[1],oddsPAway:probs[2],predHtHome:pred.ht[0].home,predHtAway:pred.ht[0].away,predFtHome:pred.bestFt.home,predFtAway:pred.bestFt.away,confidence:pred.confidence,method:pred.method,top5Ft:JSON.stringify(pred.ft.map(x=>({home:x.home,away:x.away,p:x.p})))};const out=$("predictionOutput");out.classList.remove("d-none");out.innerHTML=`<h5><i class="bi bi-stars"></i> Proyeksi: ${esc(home)} vs ${esc(away)}</h5><div class="probability-grid"><div class="probability-card"><span>HOME WIN</span><b>${pct(pred.oneXtwo[0])}</b></div><div class="probability-card"><span>DRAW</span><b>${pct(pred.oneXtwo[1])}</b></div><div class="probability-card"><span>AWAY WIN</span><b>${pct(pred.oneXtwo[2])}</b></div></div><div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">HALF TIME</span><h6>Top 5 probabilitas skor HT</h6></div><strong>${scoreLabel(pred.ht[0])}</strong></div>${scoreList(pred.ht)}</div><div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">FULL TIME</span><h6>Top 5 probabilitas skor FT</h6></div><strong>${scoreLabel(pred.bestFt)}</strong></div>${scoreList(pred.ft)}</div><div class="confidence">Indeks dukungan data (heuristik): <b>${pred.confidence}/100</b> · ${esc(pred.method)} · ${pred.neighbors} data tetangga tervalidasi</div><div class="small text-secondary mt-2">Probabilitas 1X2 adalah ensemble KNN, Poisson, dan gradient-boosted trees yang dikalibrasi bila data historis memadai. XGBoost-style di sini adalah implementasi boosting pohon ringan di browser, bukan library XGBoost native. Probabilitas skor berasal dari Poisson + KNN.</div><button class="btn btn-primary" id="savePredictionBtn"><i class="bi bi-database-add"></i> Simpan ke dataset</button>`;$("savePredictionBtn").addEventListener("click",savePrediction);});
async function savePrediction(){if(!pendingPrediction)return;try{await callApi("create",{record:pendingPrediction});notify("Prediksi tersimpan ke dataset.");pendingPrediction=null;$("predictionOutput").classList.add("d-none");$("predictionForm").reset();setDate();await loadData();}catch(e){notify(e.message);}}
function statusBadge(r){return `<span class="status-pill ${r.status==="validated"?"status-validated":"status-pending"}">${r.status==="validated"?"Tervalidasi":"Menunggu"}</span>`;}
function matchName(r){return `<span class="team-cell">${esc(r.homeTeam)} - ${esc(r.awayTeam)}</span>`;}
function renderAll(){renderStats();renderLatest();renderReports();renderValidation();renderResults();renderDataset();renderOddsReview();}
function renderStats(){const valid=records.filter(r=>r.status==="validated"),exact=valid.filter(r=>+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway);$("statPredictions").textContent=records.length;$("statValidated").textContent=valid.length;$("statLearning").textContent=valid.length;$("statAccuracy").textContent=valid.length?Math.round(exact.length/valid.length*100)+"%":"—";}
function rowCells(r,includeActual=false){return `<td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${(+r.oddHome).toFixed(2)} / ${(+r.oddDraw).toFixed(2)} / ${(+r.oddAway).toFixed(2)}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td><b>${score(r.predFtHome,r.predFtAway)}</b></td>${includeActual?`<td>${r.status==="validated"?score(r.actualFtHome,r.actualFtAway):"—"}</td>`:""}<td>${statusBadge(r)}</td>`;}
function renderLatest(){const list=[...records].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,6);$("latestRows").innerHTML=list.length?list.map(r=>`<tr>${rowCells(r)}</tr>`).join(""):`<tr><td colspan="6" class="empty-state">Belum ada prediksi.</td></tr>`;}
function renderReports(){const q=($("reportSearch")?.value||"").toLowerCase(),filter=$("reportFilter")?.value||"all";const list=[...records].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).filter(r=>(filter==="all"||r.status===filter)&&(`${r.homeTeam} ${r.awayTeam} ${r.status}`).toLowerCase().includes(q));$("reportRows").innerHTML=list.length?list.map(r=>`<tr>${rowCells(r,true)}</tr>`).join(""):`<tr><td colspan="7" class="empty-state">Tidak ada data yang cocok.</td></tr>`;}
function renderValidation(){const q=($("validationSearch")?.value||"").toLowerCase(),list=[...records].filter(r=>r.status!=="validated"&&(`${r.homeTeam} ${r.awayTeam}`).toLowerCase().includes(q)).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));$("validationList").innerHTML=list.length?list.map(r=>`<div class="validation-item"><div><b>${matchName(r)}</b><small>${fmtDate(r.matchDate)} · Prediksi HT ${score(r.predHtHome,r.predHtAway)} · FT ${score(r.predFtHome,r.predFtAway)}</small><small>Odds: ${r.oddHome} / ${r.oddDraw} / ${r.oddAway}</small></div><button class="btn btn-primary btn-sm" onclick="openValidation('${r.id}')"><i class="bi bi-check2"></i> Validasi skor</button></div>`).join(""):`<div class="empty-state">Tidak ada prediksi yang menunggu validasi.</div>`;}
function renderResults(){const list=records.filter(r=>r.status==="validated").sort((a,b)=>String(b.validatedAt).localeCompare(String(a.validatedAt)));let ht=0,ft=0,error=0;list.forEach(r=>{if(+r.predHtHome===+r.actualHtHome&&+r.predHtAway===+r.actualHtAway)ht++;if(+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway)ft++;error+=Math.abs(+r.predFtHome-+r.actualFtHome)+Math.abs(+r.predFtAway-+r.actualFtAway);});$("htExact").textContent=ht;$("ftExact").textContent=ft;$("avgError").textContent=list.length?(error/list.length).toFixed(2):"—";let logLoss=0,brier=0,mae=0,top5=0,top5n=0;list.forEach(r=>{const p=[+r.pHome,+r.pDraw,+r.pAway].map(v=>Math.max(1e-6,Math.min(1-1e-6,v))),y=outcomeIndex(r);logLoss-=Math.log(p[y]);brier+=p.reduce((sum,v,i)=>sum+Math.pow(v-(i===y?1:0),2),0);mae+=(Math.abs(+r.predFtHome-+r.actualFtHome)+Math.abs(+r.predFtAway-+r.actualFtAway))/2;try{const top=JSON.parse(r.top5Ft||"[]");if(top.length){top5n++;if(top.some(x=>+x.home===+r.actualFtHome&&+x.away===+r.actualFtAway))top5++;}}catch(e){}});$("metricLogLoss").textContent=list.length?(logLoss/list.length).toFixed(3):"—";$("metricBrier").textContent=list.length?(brier/list.length).toFixed(3):"—";$("metricMae").textContent=list.length?(mae/list.length).toFixed(2):"—";$("metricTop5").textContent=top5n?(top5/top5n*100).toFixed(1)+"%":"—";$("resultRows").innerHTML=list.length?list.map(r=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td>${score(r.actualHtHome,r.actualHtAway)}</td><td>${score(r.predFtHome,r.predFtAway)}</td><td><b>${score(r.actualFtHome,r.actualFtAway)}</b></td><td>${+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway?'<span class="text-success">FT tepat</span>':'<span class="text-secondary">Belum tepat</span>'}</td></tr>`).join(""):`<tr><td colspan="7" class="empty-state">Belum ada hasil tervalidasi.</td></tr>`;}
function renderDataset(){const q=($("datasetSearch")?.value||"").toLowerCase(),list=[...records].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).filter(r=>`${r.id} ${r.homeTeam} ${r.awayTeam} ${r.matchDate}`.toLowerCase().includes(q));$("datasetCount").textContent=`${list.length} data`;$("datasetRows").innerHTML=list.length?list.map(r=>`<tr><td>${esc(r.id)}</td><td>${fmtDate(r.createdAt)}</td><td>${matchName(r)}</td><td>${r.oddHome}/${r.oddDraw}/${r.oddAway}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td>${score(r.predFtHome,r.predFtAway)}</td><td>${r.status==="validated"?score(r.actualHtHome,r.actualHtAway):"—"}</td><td>${r.status==="validated"?score(r.actualFtHome,r.actualFtAway):"—"}</td><td>${statusBadge(r)}</td><td><button class="action-btn" title="Edit hasil" onclick="editRecord('${r.id}')"><i class="bi bi-pencil"></i></button> <button class="action-btn danger" title="Hapus" onclick="deleteRecord('${r.id}')"><i class="bi bi-trash"></i></button></td></tr>`).join(""):`<tr><td colspan="10" class="empty-state">Dataset kosong.</td></tr>`;}
function renderOddsReview(){
 const out=$("oddsReviewOutput");if(!out)return;
 const inputs=["reviewHome","reviewDraw","reviewAway"].map(id=>Number($(id).value));
 if(inputs.some(v=>!Number.isFinite(v)||v<=1))return;
 const market=normalizedOdds(...inputs);
 const matches=records.filter(r=>r.status==="validated"&&r.actualFtHome!==""&&r.actualFtAway!=="")
   .map(r=>({r,d:distance(market,oddsFeatures(r))})).sort((a,b)=>a.d-b.d).slice(0,15);
 const historical=[.5,.5,.5];let histN=0;
 matches.forEach(({r,d})=>{const w=1/(d*d+.0025);historical[outcomeIndex(r)]+=w;histN+=w;});
 const histTotal=historical.reduce((a,b)=>a+b,0),histProb=historical.map(v=>v/histTotal);
 const prediction=learnPredict(market),model=prediction.oneXtwo;
 const names=["Home","Draw","Away"],pct=n=>(n*100).toFixed(1)+"%";
 const deltas=model.map((v,i)=>v-market[i]);
 const bias=deltas.map((v,i)=>Math.abs(v)>=.08?`${names[i]} ${v>0?"lebih tinggi":"lebih rendah"} ${pct(Math.abs(v))} dari pasar`:null).filter(Boolean);
 const valueRows=names.map((name,i)=>({name,odds:inputs[i],market:market[i],model:model[i],fair:1/Math.max(model[i],1e-9),edge:model[i]-market[i],ev:model[i]*inputs[i]-1}));
 const valueHtml=valueRows.map(x=>`<tr><td>${x.name}</td><td>${x.odds.toFixed(2)}</td><td>${pct(x.market)}</td><td><b>${pct(x.model)}</b></td><td>${x.fair.toFixed(2)}</td><td>${x.edge>=0?"+":""}${pct(x.edge)}</td><td>${(x.ev*100).toFixed(1)}%</td></tr>`).join("");
 const histHtml=names.map((n,i)=>`<div class="probability-card"><span>HISTORIS ${n.toUpperCase()}</span><b>${pct(histProb[i])}</b></div>`).join("");
 const sampleRows=matches.length?matches.map(({r,d})=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${(+r.oddHome).toFixed(2)} / ${(+r.oddDraw).toFixed(2)} / ${(+r.oddAway).toFixed(2)}</td><td><b>${score(r.actualFtHome,r.actualFtAway)}</b></td><td>${d.toFixed(4)}</td></tr>`).join(""):`<tr><td colspan="5" class="empty-state">Belum ada sampel historis tervalidasi.</td></tr>`;
 out.innerHTML=`<h5>Market Bias & Value Review</h5>
 <p class="small text-secondary">Perbandingan pasar, hasil historis serupa, dan estimasi model. Bukan jaminan hasil atau rekomendasi taruhan.</p>
 <h6 class="mt-3">Probabilitas pasar vs model</h6>
 <div class="probability-grid">${names.map((n,i)=>`<div class="probability-card"><span>${n.toUpperCase()} · PASAR</span><b>${pct(market[i])}</b><small>Model: ${pct(model[i])}</small></div>`).join("")}</div>
 <h6 class="mt-3">Distribusi historis odds serupa (${matches.length} pertandingan)</h6><div class="probability-grid">${histHtml}</div>
 <div class="alert alert-light border mt-3 mb-3"><b>Indikasi perbedaan:</b> ${bias.length?esc(bias.join("; ")):"Tidak ada selisih model-pasar ≥ 8 poin persentase."} <div class="small text-secondary mt-1">Ambang 8 pp hanya penanda deskriptif, bukan batas statistik. Model Q-lay saat ini terutama menggunakan odds dan hasil historis.</div></div>
 <h6>Value Finder (estimasi)</h6><div class="table-responsive"><table class="table"><thead><tr><th>Outcome</th><th>Odds</th><th>Pasar</th><th>Model</th><th>Fair odds</th><th>Edge</th><th>EV teoritis</th></tr></thead><tbody>${valueHtml}</tbody></table></div>
 <small class="text-secondary">EV teoritis = probabilitas model × odds − 1, sebelum biaya dan dengan asumsi probabilitas model benar. Nilai positif bukan bukti keuntungan. Sampel historis: ${matches.length}; model neighbors: ${prediction.neighbors}.</small>
 <h6 class="mt-4">Pertandingan historis pembanding</h6><div class="table-responsive"><table class="table"><thead><tr><th>Tanggal</th><th>Pertandingan</th><th>Odds 1-X-2</th><th>Skor aktual</th><th>Jarak</th></tr></thead><tbody>${sampleRows}</tbody></table></div>`;
}
$("reviewOddsBtn").addEventListener("click",()=>{const vals=["reviewHome","reviewDraw","reviewAway"].map(id=>Number($(id).value));if(vals.some(x=>!Number.isFinite(x)||x<=1))return notify("Masukkan ketiga odds lebih besar dari 1.00.");renderOddsReview();});
window.openValidation=id=>{const r=records.find(x=>x.id===id);if(!r)return;$("editId").value=id;$("editHtHome").value="";$("editHtAway").value="";$("editFtHome").value="";$("editFtAway").value="";$("editModal").querySelector(".modal-title").textContent=`Validasi: ${r.homeTeam} vs ${r.awayTeam}`;bootstrap.Modal.getOrCreateInstance($("editModal")).show();};
window.editRecord=id=>{const r=records.find(x=>x.id===id);if(!r)return;$("editId").value=id;$("editHtHome").value=r.actualHtHome??"";$("editHtAway").value=r.actualHtAway??"";$("editFtHome").value=r.actualFtHome??"";$("editFtAway").value=r.actualFtAway??"";$("editModal").querySelector(".modal-title").textContent="Perbaiki data validasi";bootstrap.Modal.getOrCreateInstance($("editModal")).show();};
$("saveEditBtn").addEventListener("click",async()=>{const vals=["editHtHome","editHtAway","editFtHome","editFtAway"].map(id=>$(id).value);if(vals.some(v=>v===""||!Number.isInteger(+v)||+v<0))return notify("Isi seluruh skor dengan bilangan bulat nol atau lebih.");try{await callApi("validate",{id:$("editId").value,actualHtHome:+vals[0],actualHtAway:+vals[1],actualFtHome:+vals[2],actualFtAway:+vals[3]});bootstrap.Modal.getInstance($("editModal")).hide();notify("Validasi tersimpan. Dataset pembelajaran diperbarui.");await loadData();}catch(e){notify(e.message);}});
window.deleteRecord=async id=>{if(!confirm("Hapus data prediksi ini dari dataset?"))return;try{await callApi("delete",{id});notify("Data dihapus.");await loadData();}catch(e){notify(e.message);}};
["reportSearch","reportFilter","validationSearch","datasetSearch"].forEach(id=>$(id).addEventListener(id==="reportFilter"?"change":"input",renderAll));
$("refreshBtn").addEventListener("click",loadData);
showApp();
$("exportBtn").addEventListener("click",()=>{const cols=["id","createdAt","matchDate","homeTeam","awayTeam","oddHome","oddDraw","oddAway","predHtHome","predHtAway","predFtHome","predFtAway","actualHtHome","actualHtAway","actualFtHome","actualFtAway","status"];const csv=[cols.join(","),...records.map(r=>cols.map(k=>`"${String(r[k]??"").replace(/"/g,'""')}"`).join(","))].join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="q-lay-dataset.csv";a.click();URL.revokeObjectURL(a.href);});
