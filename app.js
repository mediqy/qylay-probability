const API_URL = "https://script.google.com/macros/s/AKfycbwnMTpxeKHmJPQ-DAtigLTUrxd3pczIg3qxgD_QQbMwrdNe17XsvdPUs0Dwz7zaZ7t9/exec";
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
function showApp(){ mountLearningPage();setDate(); loadData(); }

function navigate(page){document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+page));document.querySelectorAll("#sideNav .nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===page));const labels={learning:"Learning Data",home:"Home Prediksi",reports:"Arsip & Detail Prediksi",validation:"Validasi Prediksi",results:"Hasil Akhir Prediksi",dataset:"All Dataset Prediksi","odds-review":"Odds Review",performance:"Performance Dashboard","odds-pattern":"Odds Pattern Analyzer",quality:"Prediction Quality Monitor"};$("pageTitle").textContent=labels[page]||page;$("sidebar").classList.remove("open");renderAll();}
document.querySelectorAll("#sideNav [data-page]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.page)));
document.querySelectorAll("[data-goto]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.goto)));
$("mobileMenu").addEventListener("click",()=>$("sidebar").classList.toggle("open"));
function normalizeRecord(raw){
 const r={...raw};
 const keyMap=new Map(Object.keys(r).map(k=>[String(k).trim().toLowerCase().replace(/[^a-z0-9]/g,""),k]));
 const pick=names=>{for(const name of names){const k=keyMap.get(name.toLowerCase().replace(/[^a-z0-9]/g,""));if(k!==undefined&&r[k]!==""&&r[k]!=null)return r[k];}return undefined;};
 const assign=(target,names)=>{const v=pick(names);if(v!==undefined)r[target]=v;};
 assign("homeTeam",["homeTeam","home","home_team","teamHome"]);assign("awayTeam",["awayTeam","away","away_team","teamAway"]);
 assign("matchDate",["matchDate","date","match_date"]);assign("status",["status","validationStatus","validation_status"]);
 assign("createdAt",["createdAt","created_at","createdTimestamp"]);assign("validatedAt",["validatedAt","validated_at","validationTimestamp"]);
 assign("oddHome",["oddHome","oddsHome","odds1","odd1","homeOdds","homeOdd"]);assign("oddDraw",["oddDraw","oddsDraw","oddsX","oddX","drawOdds","drawOdd"]);assign("oddAway",["oddAway","oddsAway","odds2","odd2","awayOdds","awayOdd"]);
 assign("oddsPHome",["oddsPHome","oddsProbHome","impliedHome"]);assign("oddsPDraw",["oddsPDraw","oddsProbDraw","impliedDraw"]);assign("oddsPAway",["oddsPAway","oddsProbAway","impliedAway"]);
 assign("pHome",["pHome","probHome"]);assign("pDraw",["pDraw","probDraw"]);assign("pAway",["pAway","probAway"]);
 assign("actualFtHome",["actualFtHome","ftHomeActual","actualHomeFt"]);assign("actualFtAway",["actualFtAway","ftAwayActual","actualAwayFt"]);
 assign("actualHtHome",["actualHtHome","htHomeActual","actualHomeHt"]);assign("actualHtAway",["actualHtAway","htAwayActual","actualAwayHt"]);
 assign("predHtHome",["predHtHome","predictedHtHome"]);assign("predHtAway",["predHtAway","predictedHtAway"]);assign("predFtHome",["predFtHome","predictedFtHome"]);assign("predFtAway",["predFtAway","predictedFtAway"]);
 const status=String(r.status??"").trim().toLowerCase();
 r.status=["validated","valid","tervalidasi","confirmed","complete","sudah validasi","sudah divalidasi"].includes(status)||r.validated===true?"validated":status;
 ["oddHome","oddDraw","oddAway","pHome","pDraw","pAway","oddsPHome","oddsPDraw","oddsPAway","actualFtHome","actualFtAway","actualHtHome","actualHtAway","predHtHome","predHtAway","predFtHome","predFtAway"].forEach(k=>{const n=parseNumeric(r[k]);if(n!==null)r[k]=n;});
 return r;
}
function parseNumeric(value){
 if(value===null||value===undefined||String(value).trim()==="")return null;
 if(typeof value==="number")return Number.isFinite(value)?value:null;
 let s=String(value).trim().replace(/\u00a0/g,"").replace(/[％%]/g,"").replace(/,/g,".");
 const match=s.match(/[-+]?(?:\d+\.?\d*|\.\d+)/);if(!match)return null;
 const n=Number(match[0]);return Number.isFinite(n)?n:null;
}
async function loadData(){try{const res=await callApi("list");records=(res.records||[]).map(normalizeRecord);$("modelStatus").textContent=`${learningSampleRecords().length} data pembelajaran tervalidasi`;$("modelStatus").parentElement.querySelector(".status-dot").style.background="#50c58a";renderAll();}catch(e){$("modelStatus").textContent="Belum terhubung";notify(e.message);}}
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
function oddsClassValue(value){
 if(value===null||value===undefined)return null;
 const text=String(value).trim().replace(",",".");
 const match=text.match(/^(\d+)(?:\.(\d*))?$/);
 if(!match||Number(text)<=0||!Number.isFinite(Number(text)))return null;
 return `${match[1]}.${match[2]?.charAt(0)||"0"}`;
}
function oddsClusterClass(home,draw,away){
 const classes=[oddsClassValue(home),oddsClassValue(draw),oddsClassValue(away)];
 if(classes.some(v=>v===null))return null;
 return classes.join(" / ");
}
function empiricalDistribution(neighbors,period){const counts=new Map();let total=0;neighbors.forEach(({r,d})=>{const rawH=period==="ht"?r.actualHtHome:r.actualFtHome,rawA=period==="ht"?r.actualHtAway:r.actualFtAway;if(rawH===""||rawA===""||rawH==null||rawA==null)return;const hh=Number(rawH),aa=Number(rawA);if(!Number.isFinite(hh)||!Number.isFinite(aa))return;const w=1/(d*d+.0025);const key=`${hh}-${aa}`;counts.set(key,(counts.get(key)||0)+w);total+=w;});return {counts,total};}
function blendDistribution(base,empirical,blend){const keys=new Set([...base.map(x=>`${x.home}-${x.away}`),...empirical.counts.keys()]);const baseMap=new Map(base.map(x=>[`${x.home}-${x.away}`,x.p]));let out=[...keys].map(key=>{const [home,away]=key.split("-").map(Number);const ep=empirical.total?(empirical.counts.get(key)||0)/empirical.total:0;return {home,away,p:(baseMap.get(key)||0)*(1-blend)+ep*blend};});const sum=out.reduce((s,x)=>s+x.p,0)||1;out.forEach(x=>x.p/=sum);return out.sort((a,b)=>b.p-a.p);}
function outcomeIndex(r){return +r.actualFtHome>+r.actualFtAway?0:+r.actualFtHome===+r.actualFtAway?1:2;}
function oddsFeatures(r){
 const snapshotMarket=snapshotFor(r)?.odds?.implied;
 const marketSnapshot=Array.isArray(snapshotMarket)?snapshotMarket:snapshotMarket?[snapshotMarket.home,snapshotMarket.draw,snapshotMarket.away]:null;
 const probabilityCandidates=[marketSnapshot,[r.oddsPHome,r.oddsPDraw,r.oddsPAway]];
 for(const candidate of probabilityCandidates){
  if(!Array.isArray(candidate)||candidate.length!==3)continue;
  const values=candidate.map(Number),sum=values.reduce((a,b)=>a+b,0);
  if(values.every(v=>Number.isFinite(v)&&v>0&&v<=1)&&sum>0)return values.map(v=>v/sum);
 }
 const raw=oddsRawTriplet(r);
 if(raw.length===3&&raw.every(v=>Number.isFinite(v)&&v>1))return normalizedOdds(...raw);
 return [];
}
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
        const cuts=[],stride=Math.max(1,Math.ceil((vals.length-1)/32));
        for(let i=stride;i<vals.length;i+=stride)cuts.push((vals[i-1]+vals[i])/2);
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
const DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES=30;
const DIXON_COLES_MIN_SAMPLES=20;
const DIXON_COLES_MIN_LOW_SCORES=5;
function fitMultinomialLogistic(training){
 const rows=training.filter(r=>r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway)&&oddsFeatures(r).length===3)
  .map(r=>({x:[1,...oddsFeatures(r)],y:outcomeIndex(r)}));
 if(rows.length<DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES)return null;
 const counts=[0,0,0];rows.forEach(row=>counts[row.y]++);
 const weights=counts.map(count=>[Math.log((count+.5)/(rows.length+1.5)),0,0,0]);
 const learningRate=.35,regularization=.02,iterations=250;
 for(let iter=0;iter<iterations;iter++){
  const gradients=weights.map(()=>[0,0,0,0]);
  rows.forEach(row=>{
   const probabilities=softmax(weights.map(weight=>weight.reduce((sum,value,index)=>sum+value*row.x[index],0)));
   weights.forEach((_,classIndex)=>{
    const error=probabilities[classIndex]-(row.y===classIndex?1:0);
    row.x.forEach((value,featureIndex)=>{gradients[classIndex][featureIndex]+=error*value;});
   });
  });
  weights.forEach((weight,classIndex)=>weight.forEach((value,featureIndex)=>{
   const penalty=featureIndex===0?0:regularization*value;
   weight[featureIndex]-=learningRate*(gradients[classIndex][featureIndex]/rows.length+penalty);
  }));
 }
 return {weights,samples:rows.length};
}
function predictMultinomialLogistic(model,odds){
 if(!model||!Array.isArray(odds)||odds.length!==3||odds.some(value=>!Number.isFinite(value)))return null;
 const features=[1,...odds];
 return softmax(model.weights.map(weight=>weight.reduce((sum,value,index)=>sum+value*features[index],0)));
}
function dixonColesTau(home,away,lambdaHome,lambdaAway,rho){
 if(home===0&&away===0)return 1-lambdaHome*lambdaAway*rho;
 if(home===0&&away===1)return 1+lambdaHome*rho;
 if(home===1&&away===0)return 1+lambdaAway*rho;
 if(home===1&&away===1)return 1-rho;
 return 1;
}
function fitDixonColes(training){
 const rows=training.filter(r=>r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway)&&oddsFeatures(r).length===3)
  .map(r=>({home:Number(r.actualFtHome),away:Number(r.actualFtAway)}));
 const lowScores=rows.filter(row=>row.home<=1&&row.away<=1);
 if(rows.length<DIXON_COLES_MIN_SAMPLES||lowScores.length<DIXON_COLES_MIN_LOW_SCORES)
  return {active:false,rho:null,samples:rows.length,lowScoreSamples:lowScores.length};
 const lambdaHome=rows.reduce((sum,row)=>sum+row.home,0)/rows.length;
 const lambdaAway=rows.reduce((sum,row)=>sum+row.away,0)/rows.length;
 let best={loss:Infinity,rho:0};
 for(let step=-60;step<=60;step++){
  const rho=step*.005;
  let loss=0,valid=true;
  lowScores.forEach(row=>{
   const tau=dixonColesTau(row.home,row.away,lambdaHome,lambdaAway,rho);
   if(tau<=0){valid=false;return;}
   loss-=Math.log(tau);
  });
  if(valid&&loss<best.loss)best={loss,rho};
 }
 const shrink=lowScores.length/(lowScores.length+10);
 return {active:true,rho:best.rho*shrink,samples:rows.length,lowScoreSamples:lowScores.length,lambdaHome,lambdaAway};
}
function applyDixonColesCorrection(distribution,lambdaHome,lambdaAway,rho){
 if(!Number.isFinite(rho))return distribution;
 const adjusted=distribution.map(row=>({...row,p:row.p*Math.max(.001,dixonColesTau(row.home,row.away,lambdaHome,lambdaAway,rho))}));
 const total=adjusted.reduce((sum,row)=>sum+row.p,0)||1;
 adjusted.forEach(row=>row.p/=total);
 return adjusted;
}
function calibrateTemperature(probabilities,training){
  if(training.length<12)return {probabilities,temperature:1};
  let best={loss:Infinity,t:1};
  for(let t=.65;t<=2.5;t+=.025){let loss=0,n=0;training.forEach(r=>{const p=softmax([+r.pHome,+r.pDraw,+r.pAway].map(v=>Math.log(Math.max(v,1e-6))/t));loss-=Math.log(Math.max(p[outcomeIndex(r)],1e-9));n++;});if(n&&loss/n<best.loss)best={loss:loss/n,t};}
  return {probabilities:softmax(probabilities.map(v=>Math.log(Math.max(v,1e-6))/best.t)),temperature:best.t};
}

const KNN_K_VALUES=[5,9,15,21,25,31,41,51];
function oddsRawTriplet(r){return [r.oddHome,r.oddDraw,r.oddAway].map(parseNumeric);}
function favoritePosition(raw){if(!raw||raw.length!==3||raw.some(v=>!Number.isFinite(v)||v<=1))return -1;return raw.indexOf(Math.min(...raw));}
function oddsPositionSimilarity(target,record,tolerance=.05){
 const a=target,b=oddsRawTriplet(record);
 if(a.some(v=>!Number.isFinite(v)||v<=1)||b.some(v=>!Number.isFinite(v)||v<=1))return false;
 if(favoritePosition(a)!==favoritePosition(b))return false;
 return a.every((v,i)=>Math.abs(v-b[i])<=tolerance);
}
function knnProbForK(neighbors,k){
 const rows=neighbors.slice(0,Math.min(k,neighbors.length)),counts=[.5,.5,.5];
 rows.forEach(({r,d})=>{counts[outcomeIndex(r)]+=1/(d*d+.0025);});
 const sum=counts.reduce((a,b)=>a+b,0);return counts.map(v=>v/sum);
}
function backtestKValues(training){
 const usable=training.filter(r=>oddsFeatures(r).length===3&&validScorePair(r.actualFtHome,r.actualFtAway))
  .sort((a,b)=>String(a.matchDate||"").localeCompare(String(b.matchDate||"")));
 const test=usable.slice(Math.max(30,usable.length-120));
 const metrics=KNN_K_VALUES.map(k=>({k,brier:0,logLoss:0,n:0,accuracy:0}));
 test.forEach(target=>{
  const targetOdds=oddsFeatures(target),y=outcomeIndex(target);
  const pool=usable.filter(r=>r!==target&&String(r.matchDate||"")<String(target.matchDate||""));
  if(pool.length<5)return;
  const near=pool.map(r=>({r,d:distance(targetOdds,oddsFeatures(r))})).sort((a,b)=>a.d-b.d);
  metrics.forEach(m=>{
   const p=knnProbForK(near,m.k),brier=p.reduce((s,v,i)=>s+Math.pow(v-(i===y?1:0),2),0);
   m.brier+=brier;m.logLoss-=Math.log(Math.max(1e-9,p[y]));m.accuracy+=p.indexOf(Math.max(...p))===y?1:0;m.n++;
  });
 });
 metrics.forEach(m=>{if(m.n){m.brier/=m.n;m.logLoss/=m.n;m.accuracy/=m.n;}else{m.brier=1;m.logLoss=1.1;m.accuracy=0;}});
 const best=metrics.filter(m=>m.n).sort((a,b)=>a.brier-b.brier).slice(0,3);
 const weights=KNN_K_VALUES.map(k=>{const m=metrics.find(x=>x.k===k);return m&&m.n?1/Math.max(.08,m.brier):1;});
 const total=weights.reduce((a,b)=>a+b,0)||1;
 return {metrics,weights:weights.map(w=>w/total),sample:metrics[0]?.n||0,bestK:best.map(x=>x.k)};
}
function multiKnnPrediction(odds,training,backtest){
 const neighbors=training.map(r=>({r,d:distance(odds,oddsFeatures(r))})).sort((a,b)=>a.d-b.d).slice(0,Math.min(51,training.length));
 const probs=KNN_K_VALUES.map(k=>knnProbForK(neighbors,k));
 const blended=[0,0,0];probs.forEach((p,j)=>p.forEach((v,i)=>blended[i]+=v*backtest.weights[j]));
 const sum=blended.reduce((a,b)=>a+b,0)||1;
 return {probabilities:blended.map(v=>v/sum),neighbors:neighbors.slice(0,25),allNeighbors:neighbors,kValues:KNN_K_VALUES,perK:probs,backtest};
}
function smartOddsClassification(rawOdds,training,tolerance=.05){
 const exact=training.filter(r=>oddsPositionSimilarity(rawOdds,r,tolerance));
 let matches=exact,mode="exact";
 if(!matches.length&&favoritePosition(rawOdds)>=0){
  const target=normalizedOdds(...rawOdds);
  matches=training.map(r=>({r,d:distance(target,oddsFeatures(r))}))
   .filter(({r,d})=>favoritePosition(oddsRawTriplet(r))===favoritePosition(rawOdds)&&Number.isFinite(d))
   .sort((a,b)=>a.d-b.d).slice(0,25).map(({r})=>r);
  mode=matches.length?"favorite-nearest":"none";
 }
 const counts=[0,0,0];matches.forEach(r=>counts[outcomeIndex(r)]++);
 const n=matches.length,prob=n?counts.map(v=>v/n):[0,0,0];
 const top=Math.max(...prob),entropy=n?prob.reduce((s,v)=>s+(v>0?-v*Math.log(v):0),0)/Math.log(3):1;
 const confidence=n?Math.round(Math.min(100,(n/(n+20))*100*(1-entropy*.55))):0;
 return {matches,counts,prob,n,top,entropy,confidence,tolerance,mode};
}
function learnPredict(odds){
  const trained=learningSampleRecords(),kBacktest=backtestKValues(trained),multiK=multiKnnPrediction(odds,trained,kBacktest);
  const neighbors=multiK.neighbors;
  const impliedRates=fitGoalRates(odds);let rates={...impliedRates};
  if(neighbors.length){let sh=0,sa=0,sw=0;neighbors.forEach(({r,d})=>{const w=1/(d*d+.0025);sh+=w*Number(r.actualFtHome);sa+=w*Number(r.actualFtAway);sw+=w;});if(sw){const strength=Math.min(.65,neighbors.length/(neighbors.length+12)*.7);rates.home=Math.max(.2,Math.min(4,(1-strength)*impliedRates.home+strength*sh/sw));rates.away=Math.max(.2,Math.min(4,(1-strength)*impliedRates.away+strength*sa/sw));}}
  const poissonMatrix=scoreMatrix(rates.home,rates.away),poissonOutcome=outcomeProb(poissonMatrix);
  const knnProb=multiK.probabilities;
  const boostModel=fitBoostedStumps(trained),boostProb=predictBoosted(boostModel,odds)||odds;
  let weights=trained.length>=8?[.35,.35,.30]:trained.length?[.48,.42,.10]:[0,1,0];
  let ensemble=odds.map((_,i)=>weights[0]*knnProb[i]+weights[1]*poissonOutcome[i]+weights[2]*boostProb[i]);
  const calibrated=calibrateTemperature(ensemble,trained);ensemble=calibrated.probabilities;
  const ftEmp=empiricalDistribution(neighbors,"ft"),htEmp=empiricalDistribution(neighbors,"ht");
  const blend=Math.min(.65,trained.length/(trained.length+14)*.72);
  const ft=blendDistribution(poissonMatrix,ftEmp,blend),ht=blendDistribution(scoreMatrix(rates.home*.44,rates.away*.44,6),htEmp,blend);
  const topFt=ft.slice(0,5),topHt=ht.slice(0,5),best=topFt[0];
  const maxProb=Math.max(...ensemble),entropy=ensemble.reduce((s,v)=>s+(v>0?-v*Math.log(v):0),0)/Math.log(3);
  const support=Math.min(1,trained.length/100),neighborQuality=neighbors.length?Math.max(0,1-(neighbors[0]?.d||1)):0;
  const agreement=Math.max(0,1-entropy),confidence=Math.round(100*(.45*support+.25*neighborQuality+.30*agreement));
  return {oneXtwo:ensemble,ht:topHt,ft:topFt,bestFt:best,ftDistribution:ft,htDistribution:ht,confidence,neighbors:neighbors.length,neighborMatches:neighbors,allNeighborMatches:multiK.allNeighbors,knnPerK:multiK.perK,knnKValues:multiK.kValues,knnBacktest:kBacktest,temperature:calibrated.temperature,method:"Multi-K KNN (5/9/15/21/25/31/41/51) + Poisson + Boosted Trees + calibration"};
}
function pct(value){if(value===null||value===undefined||value==="")return "—";const n=Number(value);return Number.isFinite(n)?(n*100).toFixed(1)+"%":"—";}
function totalGoals(home,away){return Number(home)+Number(away);}
function settlementOutcome(goals,line,side){
 const half=side==="over"?1:-1;
 const fraction=Math.abs(line-Math.trunc(line));
 const components=Math.abs(fraction-.25)<1e-9||Math.abs(fraction-.75)<1e-9?[line-.25,line+.25]:[line];
 const results=components.map(x=>{const diff=goals-x;if(diff===0)return 0;return (diff>0?1:-1)*half;});
 const avg=results.reduce((a,b)=>a+b,0)/results.length;
 if(avg===1)return "fullWin";if(avg===.5)return "halfWin";if(avg===0)return "push";if(avg===-.5)return "halfLoss";return "fullLoss";
}
function settlementLabel(key){return ({fullWin:"Menang penuh",halfWin:"Setengah menang",push:"Push",halfLoss:"Setengah kalah",fullLoss:"Kalah penuh"})[key]||key;}
function totalSettlementDistribution(distribution,line){
 const out={over:{fullWin:0,halfWin:0,push:0,halfLoss:0,fullLoss:0},under:{fullWin:0,halfWin:0,push:0,halfLoss:0,fullLoss:0}};
 let mass=0;
 (distribution||[]).forEach(x=>{const p=Number(x.p),h=Number(x.home),a=Number(x.away);if(!Number.isFinite(p)||p<0||!Number.isInteger(h)||!Number.isInteger(a))return;mass+=p;["over","under"].forEach(side=>out[side][settlementOutcome(h+a,line,side)]+=p);});
 if(mass>0)Object.keys(out).forEach(side=>Object.keys(out[side]).forEach(k=>out[side][k]/=mass));
 return mass>0?{...out,mass}:null;
}
function dominantSignal(dist){
 if(!dist)return {signal:"DATA BELUM MENCUKUPI",confidence:null};
 const over=dist.over.fullWin+dist.over.halfWin,under=dist.under.fullWin+dist.under.halfWin;
 const delta=Math.abs(over-under);
 // Neutral threshold is deliberately conservative and documented as a descriptive 5 percentage-point gap.
 return {signal:delta<.05?"TIDAK ADA ARAH DOMINAN":over>under?"OVER DOMINAN":"UNDER DOMINAN",confidence:delta};
}
function scoreLabel(x){return `${x.home}-${x.away}`;}
function scoreTotalDistribution(distribution){
 const totals=new Map();
 (distribution||[]).forEach(row=>{const total=totalGoals(row.home,row.away);totals.set(total,(totals.get(total)||0)+Number(row.p||0));});
 return [...totals.entries()].map(([goals,p])=>({goals,p})).sort((a,b)=>a.goals-b.goals);
}
function mostLikelyTotal(distribution){
 return scoreTotalDistribution(distribution).reduce((best,row)=>!best||row.p>best.p?row:best,null);
}
function selectCoherentScoreScenario(htDistribution,ftDistribution){
 let best=null;
 (ftDistribution||[]).forEach(ft=>{
  (htDistribution||[]).forEach(ht=>{
   if(ht.home>ft.home||ht.away>ft.away)return;
   const support=Number(ht.p)*Number(ft.p);
   if(!best||support>best.support)best={ht,ft,support};
  });
 });
 return best;
}
function expectedGoalMargin(distribution){
 return (distribution||[]).reduce((sum,row)=>sum+(Number(row.home)-Number(row.away))*Number(row.p||0),0);
}
function handicapProjection(distribution){
 const expected=expectedGoalMargin(distribution),center=Math.round(-expected*2)/2;
 const lines=[-1,-.75,-.5,-.25,0,.25,.5,.75,1].map(offset=>Math.round((center+offset)*4)/4);
 return [...new Set(lines)].map(homeLine=>({homeLine,awayLine:-homeLine,home:handicapSettlementDistribution(distribution,homeLine,"home"),away:handicapSettlementDistribution(distribution,homeLine,"away")}));
}
function mainHandicapProjection(distribution){
 const homeLine=-Math.round(expectedGoalMargin(distribution)*2)/2;
 const row=handicapProjection(distribution).find(item=>Math.abs(item.homeLine-homeLine)<1e-9);
 if(!row)return null;
 const homeWin=(row.home?.fullWin||0)+(row.home?.halfWin||0),awayWin=(row.away?.fullWin||0)+(row.away?.halfWin||0);
 const pick=homeWin>=awayWin?"home":"away",settlement=row[pick];
 return {homeLine,awayLine:row.awayLine,pick,winProbability:pick==="home"?homeWin:awayWin,settlement};
}
function handicapSettlementDistribution(distribution,homeLine,side){
 const out={fullWin:0,halfWin:0,push:0,halfLoss:0,fullLoss:0};let mass=0;
 (distribution||[]).forEach(row=>{
 const probability=Number(row.p),margin=Number(row.home)-Number(row.away);
 if(!Number.isFinite(probability)||probability<0||!Number.isFinite(margin))return;
 const threshold=-homeLine;
 const settlement=settlementOutcome(margin,threshold,side==="home"?"over":"under");
 out[settlement]+=probability;mass+=probability;
 });
 if(!mass)return null;
 Object.keys(out).forEach(key=>out[key]/=mass);
 return out;
}
function distributionOutcomeProbabilities(distribution){
 const mass=(distribution||[]).reduce((sum,row)=>sum+(Number.isFinite(Number(row.p))&&Number(row.p)>=0?Number(row.p):0),0);
 if(!mass)return null;
 const p=[0,0,0];
 distribution.forEach(row=>{const h=Number(row.home),a=Number(row.away),v=Number(row.p);if(!Number.isInteger(h)||!Number.isInteger(a)||!Number.isFinite(v)||v<0)return;p[h>a?0:h===a?1:2]+=v/mass;});
 const sum=p.reduce((a,b)=>a+b,0);return sum>0?p.map(v=>v/sum):null;
}
function renderPeriodMarkets(distribution,period){
 const label=period==='ht'?'HT':'FT';
 const safeDistribution=Array.isArray(distribution)?distribution:[];
 const outcomes=distributionOutcomeProbabilities(safeDistribution);
 if(!outcomes)return `<div class="score-prob-section"><h6>${label} Markets</h6><p class="small text-secondary mb-0">Distribusi skor ${label} tidak tersedia; pasar turunan tidak dihitung.</p></div>`;
 const lines=period==='ht'?[0.5,1,1.5,2,2.5]:[1.5,2,2.5,3,3.5,4.5];
 const totalRows=lines.map(line=>{const d=totalSettlementDistribution(safeDistribution,line);if(!d)return `<tr><td>${line.toFixed(2)}</td><td colspan="4">Tidak tersedia</td></tr>`;const win=x=>x.over.fullWin+x.over.halfWin;const lose=x=>x.under.fullWin+x.under.halfWin;return `<tr><td>${line.toFixed(2)}</td><td>${pct(win(d))}</td><td>${pct(lose(d))}</td><td>${pct(d.over.push)}</td><td>${pct(d.under.push)}</td></tr>`;}).join('');
 const handicapRows=handicapProjection(safeDistribution).map(row=>`<tr><td>${row.homeLine>0?'+':''}${row.homeLine.toFixed(2)}</td><td>${pct((row.home?.fullWin||0)+(row.home?.halfWin||0))}</td><td>${pct(row.home?.push||0)}</td><td>${pct((row.away?.fullWin||0)+(row.away?.halfWin||0))}</td><td>${pct(row.away?.push||0)}</td></tr>`).join('');
 const btts=period==='ft'?(()=>{let yes=0,mass=0;safeDistribution.forEach(row=>{const p=Number(row.p),h=Number(row.home),a=Number(row.away);if(Number.isFinite(p)&&p>=0&&Number.isInteger(h)&&Number.isInteger(a)){mass+=p;if(h>0&&a>0)yes+=p;}});return mass?{yes:yes/mass,no:1-yes/mass}:null;})():null;
 return `<div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">${label} 1X2</span><h6>Probabilitas hasil ${label}</h6></div><strong>Distribusi skor ${label}</strong></div><div class="probability-grid"><div class="probability-card"><span>HOME WIN</span><b>${pct(outcomes[0])}</b></div><div class="probability-card"><span>DRAW</span><b>${pct(outcomes[1])}</b></div><div class="probability-card"><span>AWAY WIN</span><b>${pct(outcomes[2])}</b></div></div><p class="small text-secondary">Probabilitas dijumlahkan dari seluruh distribusi skor ${label} yang valid, bukan skor modal.</p></div>
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">${label} OVER / UNDER</span><h6>Probabilitas settlement total gol ${label}</h6></div></div><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Garis</th><th>Over menang</th><th>Under menang</th><th>Over push</th><th>Under push</th></tr></thead><tbody>${totalRows}</tbody></table></div><p class="small text-secondary">Garis bulat menampilkan kemungkinan push. Garis setengah tidak memiliki push. Peluang menang memasukkan setengah menang pada garis quarter.</p></div>
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">${label} ASIAN HANDICAP</span><h6>Settlement handicap dari distribusi margin ${label}</h6></div></div><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Home line</th><th>Home menang</th><th>Home push</th><th>Away menang</th><th>Away push</th></tr></thead><tbody>${handicapRows}</tbody></table></div></div>
 ${btts?`<div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">FULL TIME BTTS</span><h6>Kedua tim mencetak gol</h6></div></div><div class="probability-grid"><div class="probability-card"><span>BTTS YES</span><b>${pct(btts.yes)}</b></div><div class="probability-card"><span>BTTS NO</span><b>${pct(btts.no)}</b></div></div><p class="small text-secondary">Dihitung dari distribusi skor FT yang sama dengan proyeksi FT dan 1X2.</p></div>`:''}`;
}
function renderAsianHandicaps(distribution){
 const rows=handicapProjection(distribution);
 const values=["fullWin","halfWin","push","halfLoss","fullLoss"];
 return `<div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">PROJECTED ASIAN HANDICAP</span><h6>Proyeksi garis handicap dari distribusi margin FT</h6></div><strong>${expectedGoalMargin(distribution)>=0?"+":""}${expectedGoalMargin(distribution).toFixed(2)} Home</strong></div><p class="small text-secondary">Probabilitas model untuk kedua sisi pada garis handicap sekitar margin harapan. Ini proyeksi skor, bukan odds handicap bookmaker atau klaim akurasi pasar.</p><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Home Hdp</th><th>Away Hdp</th>${values.map(key=>`<th>${settlementLabel(key)}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr><td><b>Home ${row.homeLine>0?"+":""}${row.homeLine.toFixed(2)}</b></td><td>Away ${row.awayLine>0?"+":""}${row.awayLine.toFixed(2)}</td>${values.map(key=>`<td>${pct(row.home?.[key]||0)} / ${pct(row.away?.[key]||0)}</td>`).join("")}</tr>`).join("")}</tbody></table><p class="small text-secondary mb-0">Setiap sel menampilkan peluang Home / Away. Garis quarter menggunakan settlement setengah menang/kalah.</p></div></div>`;
}
function summarizeNeighborScores(neighbors,limit=25){
 const selected=(neighbors||[]).filter(({r})=>validScorePair(r.actualFtHome,r.actualFtAway)).slice(0,limit);
 const summarize=period=>{
  let home=0,away=0,total=0,count=0;
  selected.forEach(({r,d})=>{
   const h=period==="ht"?r.actualHtHome:r.actualFtHome,a=period==="ht"?r.actualHtAway:r.actualFtAway;
   if(!validScorePair(h,a))return;
   const weight=1/(d*d+.0025);home+=Number(h)*weight;away+=Number(a)*weight;total+=weight;count++;
  });
  return {home:total?home/total:null,away:total?away/total:null,count};
 };
 return {ft:summarize("ft"),ht:summarize("ht"),neighbors:selected.length};
}
function renderPredictedScoreAnalysis(pred){
 const mainScore=pred.coherentScenario?.ft||pred.bestFt,{home,away}=mainScore,total=totalGoals(home,away);
 const likelyTotal=mostLikelyTotal(pred.ftDistribution);
 const overLine=likelyTotal&&likelyTotal.goals>0?likelyTotal.goals-.5:null,underLine=likelyTotal?likelyTotal.goals+.5:null;
 const totals=scoreTotalDistribution(pred.ftDistribution);
 const overProbability=overLine===null?null:totals.filter(row=>row.goals>overLine).reduce((sum,row)=>sum+row.p,0);
 const underProbability=underLine===null?null:totals.filter(row=>row.goals<underLine).reduce((sum,row)=>sum+row.p,0);
 const exactTotalProbability=likelyTotal?.p||0,expectedMargin=expectedGoalMargin(pred.ftDistribution);
 const homeDrawAway=pred.oneXtwo,topProbability=Math.max(...homeDrawAway),topOutcome=["Home menang","Draw","Away menang"].filter((_,index)=>Math.abs(homeDrawAway[index]-topProbability)<1e-9).join(" / ");
 const bracket=likelyTotal?(overLine===null
  ?`Under 0.5 <b>${pct(totals.filter(row=>row.goals<.5).reduce((sum,row)=>sum+row.p,0))}</b>`
  :`Over ${overLine.toFixed(1)} <b>${pct(overProbability)}</b> · tepat ${likelyTotal.goals} gol <b>${pct(exactTotalProbability)}</b> · Under ${underLine.toFixed(1)} <b>${pct(underProbability)}</b>`):"Distribusi total gol tidak tersedia.";
 return `<div class="score-prob-section"><span class="eyebrow">KESIMPULAN MODEL FT</span><h6>Hasil, skor, handicap, dan garis gol</h6><p class="mb-1">Hasil 1X2 teratas: <b>${topOutcome}</b> (${pct(Math.max(...homeDrawAway))}). Skor FT pada skenario utama <b>${score(home,away)}</b> memiliki peluang marginal ${pct(mainScore.p)}; ini peluang skor persis, bukan peluang 1X2 atau gabungan HT–FT.</p><p class="mb-1">Total gol paling mungkin: <b>${likelyTotal?.goals??"—"} gol</b> (${pct(exactTotalProbability)} untuk total tepat). Rentang garis yang mengapitnya: ${bracket}.</p><p class="mb-1">Margin FT rata-rata model: <b>${expectedMargin>0?"+":""}${expectedMargin.toFixed(2)} gol Home</b> · margin skenario utama: <b>${home-away>0?"+":""}${home-away}</b>.</p><p class="small text-secondary mb-0">Peluang 1X2 dan distribusi skor FT dibuat konsisten. Handicap adalah proyeksi margin dari skor; odds/garis handicap bookmaker tidak diberikan sebagai input, jadi bukan evaluasi harga pasar.</p></div>`;
}
function renderMatchFlowSummary(pred){
 const scenario=pred.coherentScenario||{ht:pred.ht[0],ft:pred.bestFt},ht=scenario.ht,ft=scenario.ft,homeChange=ft.home-ht.home,awayChange=ft.away-ht.away;
 const htTotal=totalGoals(ht.home,ht.away),ftTotal=totalGoals(ft.home,ft.away);
 const htOver05=totalSettlementDistribution(pred.htDistribution,.5)?.over.fullWin;
 const ftOver25=totalSettlementDistribution(pred.ftDistribution,2.5)?.over.fullWin;
 const ftOver35=totalSettlementDistribution(pred.ftDistribution,3.5)?.over.fullWin;
 const ftUnder35=totalSettlementDistribution(pred.ftDistribution,3.5)?.under.fullWin;
 const formatProbability=value=>value===undefined||value===null?"—":pct(value);
 const halftimeLeader=ht.home>ht.away?`Dalam skenario ini, Home unggul ${ht.home-ht.away} gol pada HT.`:ht.away>ht.home?`Dalam skenario ini, Away unggul ${ht.away-ht.home} gol pada HT.`:"Skenario HT menunjukkan kedudukan imbang.";
 let secondHalfText;
 if(homeChange<0||awayChange<0){
  secondHalfText=`Skenario HT ${score(ht.home,ht.away)} dan FT ${score(ft.home,ft.away)} tidak membentuk urutan skor yang mungkin secara aritmetika.`;
 }else if(homeChange===0&&awayChange===0){
  secondHalfText="Skor HT dan FT pada skenario ini sama; tidak ada gol tambahan tersirat.";
 }else if(ht.home>ht.away&&ft.away>ft.home){
  secondHalfText=`Dalam skenario skor terpilih, Away menambah ${awayChange} gol dan Home ${homeChange}; kedudukan berbalik menjadi ${score(ft.home,ft.away)}.`;
 }else if(ht.away>ht.home&&ft.home>ft.away){
  secondHalfText=`Dalam skenario skor terpilih, Home menambah ${homeChange} gol dan Away ${awayChange}; kedudukan berbalik menjadi ${score(ft.home,ft.away)}.`;
 }else{
  secondHalfText=`Dalam skenario skor terpilih, setelah HT Home menambah ${homeChange} gol dan Away ${awayChange}, menuju ${score(ft.home,ft.away)}.`;
 }
 return `<div class="score-prob-section match-flow-summary"><span class="eyebrow">RINGKASAN SKENARIO HT → FT</span><h6>Skenario skor yang konsisten</h6><div class="match-flow-grid"><div class="match-flow-step"><span>HALF TIME</span><b>${score(ht.home,ht.away)}</b><p>${esc(halftimeLeader)} Total gol HT ${htTotal}; Over 0.5: <strong>${formatProbability(htOver05)}</strong>.</p></div><div class="match-flow-step"><span>PERUBAHAN SKOR SKENARIO</span><b>Home +${homeChange} · Away +${awayChange}</b><p>${esc(secondHalfText)}</p></div><div class="match-flow-step"><span>FULL TIME</span><b>${score(ft.home,ft.away)}</b><p>Total gol FT ${ftTotal}; peluang marginal skor ini ${pct(ft.p)}.</p></div></div><div class="match-flow-markets"><span>Model · Over 2.5 <b>${formatProbability(ftOver25)}</b></span><span>Model · Over 3.5 <b>${formatProbability(ftOver35)}</b></span><span>Model · Under 3.5 <b>${formatProbability(ftUnder35)}</b></span></div><p class="small text-secondary mb-0 mt-2">Pasangan skenario dipilih dari skor HT dan FT bermassa marginal tertinggi yang memenuhi FT Home ≥ HT Home dan FT Away ≥ HT Away. Ini menjaga urutan skor tetap mungkin secara aritmetika, tetapi bukan probabilitas gabungan HT–FT yang terkalibrasi.</p></div>`;
}
function scoreList(items){return `<div class="score-prob-list">${items.map((x,i)=>`<div class="score-prob-row"><span class="rank">${i+1}</span><b>${scoreLabel(x)}</b><span class="prob-track"><i style="width:${Math.max(2,x.p*100)}%"></i></span><strong>${pct(x.p)}</strong></div>`).join("")}</div>`;}
const TOTAL_LINES=[1.5,1.75,2,2.25,2.5,2.75,3,3.25,3.5,3.75,4,4.25,4.5,4.75,5,5.25,5.5];
function knnTotalDistribution(neighbors,line){
 const distribution=[];let total=0;
 (neighbors||[]).forEach(({r,d})=>{if(!validScorePair(r.actualFtHome,r.actualFtAway))return;const w=1/(d*d+.0025);distribution.push({home:Number(r.actualFtHome),away:Number(r.actualFtAway),p:w});total+=w;});
 if(!total)return null;distribution.forEach(x=>x.p/=total);return totalSettlementDistribution(distribution,line);
}
function renderAsianTotals(modelDistribution,neighbors){
 const modelRows=TOTAL_LINES.map(line=>({line,dist:totalSettlementDistribution(modelDistribution,line)}));
 const knnRows=TOTAL_LINES.map(line=>({line,dist:knnTotalDistribution(neighbors,line)}));
 const headers='<th>Garis</th><th>Over menang penuh</th><th>Over setengah menang</th><th>Push</th><th>Over setengah kalah</th><th>Over kalah penuh</th><th>Under menang penuh</th><th>Under setengah menang</th><th>Under setengah kalah</th><th>Under kalah penuh</th>';
 const table=(rows)=>`<div class="table-responsive"><table class="table table-sm align-middle"><thead><tr>${headers}</tr></thead><tbody>${rows.map(({line,dist})=>`<tr><td><b>${line.toFixed(2)}</b></td>${dist?["over.fullWin","over.halfWin","over.push","over.halfLoss","over.fullLoss","under.fullWin","under.halfWin","under.halfLoss","under.fullLoss"].map(k=>{const [side,key]=k.split(".");return `<td>${pct(dist[side][key])}</td>`}).join(""):`<td colspan="9">Data belum tersedia</td>`}</tr>`).join("")}</tbody></table></div>`;
 return `<div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">MODEL FT DISTRIBUTION</span><h6>Asian Total · Probabilitas model</h6></div><strong>${pct((modelDistribution||[]).reduce((a,x)=>a+Number(x.p||0),0))}</strong></div><p class="small text-secondary">Menggunakan seluruh massa distribusi skor FT model, bukan hanya Top 5. Settlement dihitung untuk kedua sisi.</p>${table(modelRows)}</div>
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">KNN NEIGHBOR TOTAL GOALS</span><h6>Asian Total · Probabilitas historis KNN</h6></div><strong>${neighbors.length}/25</strong></div><p class="small text-secondary">Maksimal 25 tetangga aktual FT lengkap, diurutkan berdasarkan jarak odds dan dibobot 1/(jarak² + 0.0025). Tetangga tidak dipilih acak.</p>${table(knnRows)}</div>`;
}
function renderTotalGoalsConclusion(modelDistribution,neighbors){
 const likely=mostLikelyTotal(modelDistribution),model25=totalSettlementDistribution(modelDistribution,2.5),model35=totalSettlementDistribution(modelDistribution,3.5);
 const knn25=knnTotalDistribution(neighbors,2.5),knn35=knnTotalDistribution(neighbors,3.5);
 const value=(distribution,side,key="fullWin")=>distribution?pct(distribution[side][key]):"Data belum tersedia";
 const modelSummary=model25&&model35
  ?`Model: Over 2.5 ${value(model25,"over")} · Under 2.5 ${value(model25,"under")} · Over 3.5 ${value(model35,"over")} · Under 3.5 ${value(model35,"under")}.`
  :"Probabilitas model untuk garis ini belum tersedia.";
 const knnSummary=knn25&&knn35
  ?`KNN (${neighbors.length} tetangga): Over 2.5 ${value(knn25,"over")} · Under 2.5 ${value(knn25,"under")} · Over 3.5 ${value(knn35,"over")} · Under 3.5 ${value(knn35,"under")}.`
  :"Pembanding historis KNN belum tersedia.";
 return `<div class="score-prob-section"><span class="eyebrow">KESIMPULAN ASIAN TOTAL</span><h6>Ringkasan dari distribusi model dan settlement</h6><p class="mb-1">Total gol FT paling mungkin <b>${likely?`${likely.goals} gol`:"—"}</b> dengan peluang total tepat <b>${likely?pct(likely.p):"—"}</b>.</p><p class="mb-1">${modelSummary}</p><p class="mb-1">${knnSummary}</p><p class="small text-secondary mb-0">Persentase mengikuti kategori settlement pada tabel di atas. Pada garis 2.5 dan 3.5, hasilnya menang penuh atau kalah penuh; garis quarter dapat menghasilkan setengah menang/kalah. Model dan KNN adalah sumber berbeda, jadi kesimpulannya tidak harus sama.</p></div>`;
}
function renderOddsNeighborTendencies(neighbors){
 const sample=(neighbors||[]).filter(({r})=>r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway));
 if(!sample.length)return `<div class="score-prob-section"><span class="eyebrow">KEBIASAAN ODDS SERUPA</span><p class="small text-secondary mb-0">Belum ada hasil tervalidasi dari tetangga odds untuk dihitung.</p></div>`;
 const outcomes=[0,0,0];
 sample.forEach(({r})=>outcomes[outcomeIndex(r)]++);
 const cover=[0.5,1.5,2.5].map(line=>sample.filter(({r})=>Number(r.actualFtHome)-Number(r.actualFtAway)>line).length/sample.length);
 const over=[2.5,3.5].map(line=>sample.filter(({r})=>Number(r.actualFtHome)+Number(r.actualFtAway)>line).length/sample.length);
 return `<div class="score-prob-section"><span class="eyebrow">KEBIASAAN ODDS SERUPA</span><h6>Kecenderungan ${sample.length} hasil tervalidasi terdekat</h6><div class="probability-grid"><div class="probability-card"><span>HOME WIN</span><b>${pct(outcomes[0]/sample.length)}</b></div><div class="probability-card"><span>DRAW</span><b>${pct(outcomes[1]/sample.length)}</b></div><div class="probability-card"><span>AWAY WIN</span><b>${pct(outcomes[2]/sample.length)}</b></div></div><p class="small mb-1">Over 2.5: <b>${pct(over[0])}</b> · Over 3.5: <b>${pct(over[1])}</b></p><p class="small text-secondary mb-0">Home menutup garis -0.5 / -1.5 / -2.5: ${cover.map((value,i)=>`<b>${pct(value)}</b> pada -${[0.5,1.5,2.5][i]}`).join(" · ")}. Ini frekuensi historis tetangga odds, bukan jaminan hasil.</p></div>`;
}
function distance(a,b){return Math.sqrt(a.reduce((s,v,i)=>s+Math.pow(v-b[i],2),0));}
function renderDiagnosticModels(pred){
 const probabilityRow=(name,values)=>values
  ?`<p class="mb-1"><b>${name}:</b> Home ${pct(values[0])} · Draw ${pct(values[1])} · Away ${pct(values[2])} <span class="method-status ready">Siap · ${pred.learningSamples}/${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} data</span></p>`
  :`<p class="mb-1"><b>${name}:</b> belum aktif · ${pred.learningSamples}/${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} data eligible sebelum waktu forecast; kurang ${Math.max(0,DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES-pred.learningSamples)}.</p>`;
 const dixonMissing=[];
 if(pred.dixonColes.samples<DIXON_COLES_MIN_SAMPLES)dixonMissing.push(`${DIXON_COLES_MIN_SAMPLES-pred.dixonColes.samples} record`);
 if(pred.dixonColes.lowScoreSamples<DIXON_COLES_MIN_LOW_SCORES)dixonMissing.push(`${DIXON_COLES_MIN_LOW_SCORES-pred.dixonColes.lowScoreSamples} skor rendah`);
 const dixonColes=pred.dixonColes.active
  ?`<p class="small mb-1"><b>Dixon-Coles:</b> aktif sebagai pembanding · ρ ${pred.dixonColes.rho.toFixed(3)} · ${pred.dixonColes.samples} record tervalidasi, ${pred.dixonColes.lowScoreSamples} skor rendah.</p>${scoreList(pred.dixonColesDistribution.slice(0,5))}`
  :`<p class="mb-1"><b>Dixon-Coles:</b> belum aktif · ${pred.dixonColes.samples}/${DIXON_COLES_MIN_SAMPLES} record dan ${pred.dixonColes.lowScoreSamples}/${DIXON_COLES_MIN_LOW_SCORES} skor 0-0 sampai 1-1; ${dixonMissing.length?`kurang ${dixonMissing.join(" dan ")}.`:"syarat data terpenuhi."}</p>`;
 return `<div class="score-prob-section"><span class="eyebrow">METODE TAMBAHAN · DIAGNOSTIK TERPISAH</span><h6>Perbandingan, bukan campuran prediksi utama</h6>${probabilityRow("Multinomial Logistic Regression",pred.logisticProbabilities)}${probabilityRow("Gradient Boosting (decision stumps)",pred.boostedProbabilities)}${dixonColes}<p class="small text-secondary mb-0">Semua metode memakai data tervalidasi sebelum waktu prediksi. Hasilnya disimpan terpisah untuk evaluasi; odds pasar + calibration tetap menjadi prediksi 1X2 utama sampai perbandingan walk-forward mendukung perubahan.</p></div>`;
}
$("predictionForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const submitButton=$("predictBtn");
 if(submitButton.disabled)return;
 const originalButton=submitButton.innerHTML;
 submitButton.disabled=true;
 submitButton.innerHTML='<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Menghitung proyeksi…';
 try {
 const home=$("homeTeam").value.trim(),away=$("awayTeam").value.trim(),h=+$("oddHome").value,d=+$("oddDraw").value,a=+$("oddAway").value;
 if(!home||!away)return notify("Nama kedua tim wajib diisi.");
 if(home.toLowerCase()===away.toLowerCase())return notify("Nama tim home dan away harus berbeda.");
 if(![h,d,a].every(x=>Number.isFinite(x)&&x>1))return notify("Semua odds harus lebih besar dari 1.00.");
 if(!$("matchDate").value)return notify("Tanggal pertandingan wajib diisi.");
 // Q-Lay is online-only: a fresh successful read from the Google Spreadsheet API
 // is required before using historical learning records for any projection.
 const refreshed=await loadData();
 if(!refreshed){
   pendingPrediction=null;
   const output=$("predictionOutput");
   output.classList.remove("d-none");
   output.innerHTML='<div class="alert alert-warning mb-0"><b>Proyeksi dibatalkan.</b><br>Q-Lay berjalan online dan wajib terhubung ke Google Spreadsheet melalui Apps Script. Tidak ada prediksi offline atau fallback dari XLSX lokal.</div>';
   return;
 }
 pendingPrediction=null;
 const probs=normalizedOdds(h,d,a),asOf=localTimestampWita(),historical=predictionTrainingRecords(asOf),pred=learnPredict(probs,[h,d,a],asOf),oddsCluster=smartOddsClassification([h,d,a],historical,.05);
 const scenario=pred.coherentScenario||{ht:pred.ht[0],ft:pred.bestFt};
 const scenarioTotal=totalGoals(scenario.ft.home,scenario.ft.away),likelyTotal=mostLikelyTotal(pred.ftDistribution),model25=totalSettlementDistribution(pred.ftDistribution,2.5),signal=dominantSignal(model25);
  const oddsClusterIdentity=oddsClusterClass(h,d,a);
  if($("modelInsightOddsClass"))$("modelInsightOddsClass").textContent=`Kelas odds H/X/A: ${oddsClusterIdentity||"tidak tersedia"} · ${pred.sameClassScoreSamples} skor FT serupa · bobot prior ${pct(pred.scoreClassShare)}`;
  const dixonScore=pred.dixonColesDistribution;
  const snapshot={
    projectionVersion:QLAY_LEARNING_VERSION,
    createdAt:asOf,
    match:{homeTeam:home,awayTeam:away,matchDate:$("matchDate").value},
    odds:{home:h,draw:d,away:a,implied:{home:probs[0],draw:probs[1],away:probs[2]},cluster:oddsClusterIdentity,clusterParts:[oddsClassValue(h),oddsClassValue(d),oddsClassValue(a)].filter(Boolean)},
    oneXtwo:{home:pred.oneXtwo[0],draw:pred.oneXtwo[1],away:pred.oneXtwo[2]},
    ht:{main:scenario.ht,top5:pred.ht.map(x=>({...x}))},
    ft:{main:scenario.ft,top5:pred.ft.slice(0,5).map(x=>({...x})),distribution:pred.ftDistribution.map(x=>[x.home,x.away,x.p])},
    scoreModels:{dixonColes:{active:pred.dixonColes.active,rho:pred.dixonColes.rho,sampleCount:pred.dixonColes.samples,lowScoreSamples:pred.dixonColes.lowScoreSamples,main:dixonScore?.[0]||null,top5:(dixonScore||[]).slice(0,5).map(x=>({...x}))}},
    totalGoals:{main:scenarioTotal,distribution:scoreTotalDistribution(pred.ftDistribution)},
    asianTotal:{model:Object.fromEntries(TOTAL_LINES.map(line=>[line,totalSettlementDistribution(pred.ftDistribution,line)])),knn:Object.fromEntries(TOTAL_LINES.map(line=>[line,knnTotalDistribution(pred.neighborMatches,line)]))},
    asianHandicap:handicapProjection(pred.ftDistribution),
    asianHandicapMain:mainHandicapProjection(pred.ftDistribution),
    scoreLearning:{ht:pred.htGoalRates.correction,ft:pred.goalRates.correction,validatedOnly:true},
    knn:{neighborCount:pred.neighbors,neighbors:pred.neighborMatches.map(({r,d})=>({id:r.id,distance:d,actualFtHome:Number(r.actualFtHome),actualFtAway:Number(r.actualFtAway)})),weighting:"Gaussian odds-distance kernel with effective-sample shrinkage",kValues:pred.knnKValues,backtest:pred.knnBacktest.metrics,backtestBenchmarks:pred.knnBacktest.benchmarks,backtestSample:pred.knnBacktest.sample,bestK:pred.knnBacktest.bestK,perKProbabilities:pred.knnPerK},
    probabilityModels:{
      market:{home:probs[0],draw:probs[1],away:probs[2]},
      calibratedMarket:{home:pred.oneXtwo[0],draw:pred.oneXtwo[1],away:pred.oneXtwo[2]},
      knn:{home:pred.knnProbabilities[0],draw:pred.knnProbabilities[1],away:pred.knnProbabilities[2]},
      multinomialLogistic:pred.logisticProbabilities,
      gradientBoosting:pred.boostedProbabilities
    },
    calibration:{method:"Shrunk multiclass temperature calibration",temperature:pred.temperature,unshrunkTemperature:pred.calibrationRawTemperature,samples:pred.calibrationSamples,active:pred.calibrationActive},
    confidence:pred.confidence,
    method:pred.method,
    temperature:pred.temperature,
    overUnder:{signal:signal.signal,confidence:signal.confidence,referenceLine:2.5},
    learning:{status:"online dari spreadsheet; validatedAt <= waktu prediksi",samples:pred.learningSamples,validatedOnly:true}
  };
  snapshot.scoreSimilarity={oddsClass:pred.scoreOddsClass,sameClassSamples:pred.sameClassScoreSamples,scoreClassShare:pred.scoreClassShare,htScoreClassShare:pred.htScoreClassShare,blendRule:"Global and same-class score priors use min(cap, effective weighted score sample support / (support + shrinkage constant)); support is bounded by both effective sample size and total kernel weight."};
  snapshot.learning.samples=pred.learningSamples;
  snapshot.methodContributions={
    market:{status:"aktif · acuan utama",role:"De-vigged 1X2 market baseline"},
    calibration:{status:pred.calibrationActive?"aktif · minimum sampel terpenuhi":"nonaktif · memakai baseline tanpa penyesuaian",role:"Temperature fitted only after at least 30 prior validated market/outcome pairs; shrunk toward no adjustment"},
    knn:{status:"aktif · diagnostic dan score prior",role:"Odds-similarity benchmark; not blended into primary 1X2"},
    poisson:{status:"aktif untuk distribusi skor",role:"Market-fitted goal rates combined with weighted validated scores"},
    scoreAlignment:{status:"aktif",role:"FT score distribution is rescaled to match final 1X2 probabilities"},
    dixonColes:{status:pred.dixonColes.active?"diagnostic aktif":"menunggu 20 validasi FT dan minimal 5 skor 0-0 sampai 1-1",role:"Low-score Poisson correction with fitted, sample-shrunk rho; separate from primary FT prediction"},
    multinomialLogistic:{status:pred.logisticProbabilities?"diagnostic aktif":"menunggu minimal 30 record tervalidasi",role:"Standalone 1X2 softmax logistic prediction; archived separately, not blended into the primary prediction"},
    gradientBoosting:{status:pred.boostedProbabilities?"diagnostic aktif":"menunggu minimal 30 record tervalidasi",role:"Standalone gradient-boosted decision stumps; not XGBoost and not blended into the primary prediction"}
  };
  pendingPrediction={homeTeam:home,awayTeam:away,matchDate:$("matchDate").value,oddHome:h,oddDraw:d,oddAway:a,pHome:pred.oneXtwo[0],pDraw:pred.oneXtwo[1],pAway:pred.oneXtwo[2],oddsPHome:probs[0],oddsPDraw:probs[1],oddsPAway:probs[2],predHtHome:scenario.ht.home,predHtAway:scenario.ht.away,predFtHome:scenario.ft.home,predFtAway:scenario.ft.away,confidence:pred.confidence,method:pred.method,top5Ft:JSON.stringify(snapshot.ft.top5),top5Ht:JSON.stringify(snapshot.ht.top5),asianTotalModel:JSON.stringify(snapshot.asianTotal.model),asianTotalKnn:JSON.stringify(snapshot.asianTotal.knn),knnNeighborCount:pred.neighbors,predictedTotalGoals:scenarioTotal,overUnderSignal:signal.signal,overUnderConfidence:signal.confidence==null?"":signal.confidence,projectionSnapshot:JSON.stringify(snapshot),projectionVersion:snapshot.projectionVersion};
 const out=$("predictionOutput");out.classList.remove("d-none");
 out.innerHTML=`<h5><i class="bi bi-stars"></i> Proyeksi: ${esc(home)} vs ${esc(away)}</h5>
 <div class="probability-grid"><div class="probability-card"><span>HOME WIN</span><b>${pct(pred.oneXtwo[0])}</b></div><div class="probability-card"><span>DRAW</span><b>${pct(pred.oneXtwo[1])}</b></div><div class="probability-card"><span>AWAY WIN</span><b>${pct(pred.oneXtwo[2])}</b></div></div>
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">HALF TIME</span><h6>Top 5 probabilitas skor HT (marginal)</h6></div><strong>Skenario ${scoreLabel(scenario.ht)}</strong></div>${scoreList(pred.ht)}</div>
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">FULL TIME</span><h6>Top 5 probabilitas skor FT (marginal)</h6></div><strong>Skenario ${scoreLabel(scenario.ft)}</strong></div>${scoreList(pred.ft)}</div>
 ${renderPeriodMarkets(pred.htDistribution,"ht")}
 ${renderPeriodMarkets(pred.ftDistribution,"ft")}
 ${renderDiagnosticModels(pred)}
 ${renderOddsNeighborTendencies(pred.neighborMatches)}
 ${renderPredictedScoreAnalysis(pred)}
 ${renderMatchFlowSummary(pred)}
 <div class="score-prob-section"><div class="score-section-head"><div><span class="eyebrow">TOTAL GOALS</span><h6>Total gol FT paling mungkin</h6></div><strong>${likelyTotal?`${likelyTotal.goals} gol · ${pct(likelyTotal.p)} total tepat`:"Data belum tersedia"}</strong></div><p class="small text-secondary">Probabilitas dihitung dari seluruh distribusi skor FT. Total gol paling mungkin berbeda maknanya dari skor persis FT paling mungkin.</p></div>
  ${renderAsianTotals(pred.ftDistribution,pred.neighborMatches)}
 ${renderTotalGoalsConclusion(pred.ftDistribution,pred.neighborMatches)}
 <div class="alert alert-light border mt-3"><b>Odds Clustering · H / X / A:</b> ${esc(oddsClusterIdentity||"Tidak valid")} · ${oddsCluster.mode==="exact"?`Kecocokan odds ±${oddsCluster.tolerance.toFixed(2)}: ${oddsCluster.n} record.`:oddsCluster.mode==="favorite-nearest"?`Tidak ada kecocokan ketat; pembanding memakai ${oddsCluster.n} record tervalidasi terdekat dengan posisi favorit sama (bukan kelas odds identik).`:"Tidak ada record valid dengan posisi favorit sama."} ${oddsCluster.n?`Hasil kelompok: Home ${pct(oddsCluster.prob[0])}, Draw ${pct(oddsCluster.prob[1])}, Away ${pct(oddsCluster.prob[2])}.`:""} Prior skor dari kelas odds identik: <b>${pred.sameClassScoreSamples}</b> skor FT; bobot prior distribusi ${pct(pred.scoreClassShare)}. <b>Prediksi 1X2 model:</b> Home ${pct(pred.oneXtwo[0])}, Draw ${pct(pred.oneXtwo[1])}, Away ${pct(pred.oneXtwo[2])}. Pembanding kelompok odds tidak dicampurkan ke peluang 1X2 utama.</div>
 <div class="confidence">Confidence dukungan model: <b>${pred.confidence}/100</b> · ${esc(pred.method)} · ${pred.neighbors} tetangga terdekat</div>
 <div class="small text-secondary mt-2">${pred.knnBacktest.sample?`Walk-forward memakai record yang sudah tervalidasi sebelum waktu prediksi; hasil pada tanggal yang sama ikut tersedia setelah tervalidasi.`:"Backtest KNN menunggu arsip prediksi yang memiliki snapshot odds dan waktu pembuatan sebelum hasil tervalidasi."} K kandidat: ${pred.knnKValues.join(", ")}. KNN K terbaik berdasarkan Brier Score: ${pred.knnBacktest.bestK.join(", ")||"belum tersedia"}. Sampel KNN backtest: ${pred.knnBacktest.sample}. Nilai kosong berarti belum ada bukti evaluasi, bukan skor 0 atau model terbaik.</div>
 <div class="table-responsive mt-2"><table class="table table-sm"><thead><tr><th>K</th><th>Pred H</th><th>Pred X</th><th>Pred A</th><th>Backtest Accuracy</th><th>Brier</th><th>Log Loss</th></tr></thead><tbody>${pred.knnKValues.map((k,i)=>{const m=pred.knnBacktest.metrics.find(x=>x.k===k),p=pred.knnPerK[i];return `<tr><td>${k}</td><td>${pct(p[0])}</td><td>${pct(p[1])}</td><td>${pct(p[2])}</td><td>${m&&m.n?(m.accuracy*100).toFixed(1)+"%":"—"}</td><td>${m&&m.n?m.brier.toFixed(3):"—"}</td><td>${m&&m.n?m.logLoss.toFixed(3):"—"}</td></tr>`;}).join("")}</tbody></table></div>
 <div class="table-responsive mt-2"><table class="table table-sm"><thead><tr><th>Model 1X2</th><th>n</th><th>Akurasi</th><th>Brier</th><th>Log Loss</th></tr></thead><tbody>${pred.knnBacktest.benchmarks.map(model=>`<tr><td>${esc(model.label)}</td><td>${model.n}</td><td>${model.n?(model.accuracy*100).toFixed(1)+"%":"—"}</td><td>${model.n?model.brier.toFixed(3):"—"}</td><td>${model.n?model.logLoss.toFixed(3):"—"}</td></tr>`).join("")}</tbody></table></div>
 <div class="small text-secondary mt-2"><b>Metode aktif:</b> 1X2 memakai odds pasar tanpa margin sebagai baseline. Temperature calibration hanya aktif setelah minimal 30 sampel tervalidasi; di bawah ambang, model memakai baseline tanpa penyesuaian. KNN dan clustering odds menjadi pembanding serta prior skor, bukan campuran 1X2 yang belum terbukti. Skor HT/FT berasal dari distribusi Poisson + skor validasi berbobot; distribusi FT diselaraskan dengan peluang 1X2 akhir. Learning menggunakan ${pred.learningSamples} record dengan waktu validasi sebelum waktu prediksi, termasuk tanggal pertandingan yang sama jika sudah tervalidasi. Calibration temperature: ${pred.temperature.toFixed(3)} dari ${pred.calibrationSamples} sampel. Confidence adalah indikator dukungan model, bukan probabilitas hasil.</div>
 <button class="btn btn-primary" id="savePredictionBtn"><i class="bi bi-database-add"></i> Simpan ke dataset</button>`;
 $("savePredictionBtn").addEventListener("click",savePrediction);

 } catch(error) {
   console.error("Gagal membuat proyeksi skor Q-Lay:",error);
   pendingPrediction=null;
   const output=$("predictionOutput");
   output.classList.remove("d-none");
   output.innerHTML=`<div class="alert alert-danger mb-0"><b>Proyeksi gagal dihitung.</b><br>${esc(error?.message||"Terjadi kesalahan yang tidak diketahui.")}<div class="small mt-1">Periksa input dan Console browser untuk detail teknis.</div></div>`;
   notify(`Proyeksi gagal: ${error?.message||"kesalahan tidak diketahui"}`);
 } finally {
   submitButton.disabled=false;
   submitButton.innerHTML=originalButton;
 }
});
async function savePrediction(){
 if(!pendingPrediction)return notify("Buat proyeksi terlebih dahulu sebelum menyimpan.");
 const button=$("savePredictionBtn");if(button?.disabled)return;
 if(button){button.disabled=true;button.textContent="Menyimpan…";}
 const recordToSave={...pendingPrediction};
 try{
  // Require a successful online read before duplicate checking and saving.
  const refreshed=await loadData();
  if(!refreshed)throw new Error("Tidak dapat membaca Google Spreadsheet. Penyimpanan dibatalkan; periksa koneksi dan deployment Apps Script.");
  const duplicate=records.some(r=>sameDayFixture(r,recordToSave));
  if(duplicate)return notify("Pertandingan dengan tanggal kickoff dan pasangan tim yang sama sudah tercatat, termasuk jika urutan Home/Away berbeda. Pertemuan pada tanggal berbeda tetap diperbolehkan.");
  await callApi("create",{record:recordToSave});
  notify("Prediksi tersimpan ke dataset dan siap menunggu validasi.");
  pendingPrediction=null;$("predictionOutput").classList.add("d-none");$("predictionForm").reset();setDate();await loadData();
 }catch(e){console.error("Gagal menyimpan proyeksi Q-Lay:",e);notify(`Gagal menyimpan prediksi: ${e.message}`);}
 finally{if(button){button.disabled=false;button.innerHTML='<i class="bi bi-database-add"></i> Simpan ke dataset';}}
}
function formatOdds(r){const vals=[r.oddHome,r.oddDraw,r.oddAway].map(parseNumeric);return vals.every(v=>v!==null&&v>1)?vals.map(v=>v.toFixed(2)).join(" / "):"— / — / —";}
function statusBadge(r){return `<span class="status-pill ${r.status==="validated"?"status-validated":"status-pending"}">${r.status==="validated"?"Tervalidasi":"Menunggu"}</span>`;}
function matchName(r){return `<span class="team-cell">${esc(r.homeTeam)} - ${esc(r.awayTeam)}</span>`;}
function normalizeTeam(value){return String(value??"").trim().toLocaleLowerCase("id-ID").replace(/\s+/g," ");}
function matchDay(value){return String(value??"").trim().slice(0,10);}
function recordTimestamp(r){const value=r.createdAt||r.validatedAt||r.matchDate||"";const time=Date.parse(normalizedTimestamp(value)||"");return Number.isFinite(time)?time:0;}
function localTimestampWita(value=new Date()){return new Intl.DateTimeFormat("sv-SE",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(value).replace(" ","T");}
function normalizedTimestamp(value){
 const text=String(value??"").trim().replace(" ","T");
 const local=text.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/);
 if(local)return `${local[1]}T${local[2]}:${local[3]||"00"}.${(local[4]||"000").padEnd(3,"0")}`;
 const parsed=new Date(text);
 return Number.isFinite(parsed.getTime())?localTimestampWita(parsed):"";
}
function newestFirst(a,b){return recordTimestamp(b)-recordTimestamp(a);}
function fixtureKey(r){const date=matchDay(r.matchDate),teams=[normalizeTeam(r.homeTeam),normalizeTeam(r.awayTeam)].sort();return date&&teams[0]&&teams[1]?`${date}|${teams[0]}|${teams[1]}`:"";}
function sameDayFixture(a,b){const ka=fixtureKey(a),kb=fixtureKey(b);return !!ka&&ka===kb;}
function validScorePair(home,away){return home!==""&&home!=null&&away!==""&&away!=null&&Number.isInteger(Number(home))&&Number.isInteger(Number(away))&&Number(home)>=0&&Number(away)>=0;}
function hasCompleteFt(r){return r.status==="validated"&&validScorePair(r.predFtHome,r.predFtAway)&&validScorePair(r.actualFtHome,r.actualFtAway);}
function uniqueByFixture(list){const seen=new Set(),out=[];[...list].sort((a,b)=>normalizedTimestamp(b.validatedAt||b.createdAt||b.matchDate).localeCompare(normalizedTimestamp(a.validatedAt||a.createdAt||a.matchDate))).forEach(r=>{const key=fixtureKey(r)||`id:${String(r.id??"")}`;if(!key||key==="id:")return;if(seen.has(key))return;seen.add(key);out.push(r);});return out;}
function evaluationRecords(){return uniqueByFixture(records.filter(hasCompleteFt));}
function forecastTimestamp(r){return normalizedTimestamp(snapshotFor(r)?.createdAt||r.createdAt);}
function eligibleLearningRecords(){return records.filter(r=>r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway)&&oddsFeatures(r).length===3&&oddsFeatures(r).every(v=>Number.isFinite(v)&&v>0&&v<=1));}
function learningSampleRecords(){return uniqueByFixture(eligibleLearningRecords());}
function predictionTrainingRecords(asOf=null){
 const eligible=eligibleLearningRecords();
 if(asOf==null)return uniqueByFixture(eligible);
 const cutoff=normalizedTimestamp(asOf);
 if(!cutoff)throw new Error("Waktu batas data learning tidak valid.");
 return uniqueByFixture(eligible.filter(r=>{const validated=normalizedTimestamp(r.validatedAt);return !!validated&&validated<=cutoff;}));
}
function outcomeName(index){return ["Home Win","Draw","Away Win"][index];}
function mountLearningPage(){
 if($("page-learning"))return;
 const side=$("sideNav")||document.querySelector(".sidebar nav")||document.querySelector("nav");
 if(side&&!side.querySelector('[data-page="learning"]')){const nav=document.createElement("button");nav.className="nav-link";nav.dataset.page="learning";nav.innerHTML='<i class="bi bi-mortarboard"></i> Learning Data';side.appendChild(nav);nav.addEventListener("click",()=>navigate("learning"));}
 const page=document.createElement("section");page.className="page";page.id="page-learning";page.innerHTML=`<div class="page-intro"><div><h3>Learning Data</h3><p>Hanya record tervalidasi dengan odds valid yang dapat dipakai. Skor prediksi dan aktual HT/FT dipasangkan sebagai koreksi model; skor historis HT/FT aktual menjadi prior skor. Pending tidak pernah masuk learning.</p></div></div><div class="stats-grid"><div class="stat-card"><span>Total record API</span><strong id="learnTotal">0</strong></div><div class="stat-card"><span>Validated</span><strong id="learnValidated">0</strong></div><div class="stat-card"><span>Pending (belum learning)</span><strong id="learnPending">0</strong></div><div class="stat-card"><span>Eligible learning</span><strong id="learnEligible">0</strong></div><div class="stat-card"><span>Excluded tervalidasi</span><strong id="learnExcluded">0</strong></div></div><div class="card mt-3"><div class="card-body"><h5>Record tervalidasi yang dipakai · terbaru dahulu</h5><div class="table-responsive"><table class="table"><thead><tr><th>Tanggal</th><th>Pertandingan</th><th>Odds 1-X-2</th><th>Prediksi HT</th><th>Aktual HT</th><th>Prediksi FT</th><th>Aktual FT</th><th>Status learning</th></tr></thead><tbody id="learningRows"></tbody></table></div></div></div>`;
 const root=$("mainArea")||document.querySelector("main.main-area")||document.querySelector("main")||document.body;root.appendChild(page);
}
function renderLearning(){
 const all=records.filter(r=>r.status==="validated"),sample=learningSampleRecords(),ids=new Set(sample.map(r=>fixtureKey(r)||String(r.id)));
 $("learnTotal").textContent=records.length;$("learnValidated").textContent=all.length;$("learnEligible").textContent=sample.length;$("learnExcluded").textContent=all.length-sample.length;
 $("learningRows").innerHTML=sample.length?sample.map(r=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td>${score(r.actualFtHome,r.actualFtAway)}</td><td>${statusBadge(r)}</td></tr>`).join(""):'<tr><td colspan="5" class="empty-state">Belum ada record validated yang memenuhi skor FT dan odds 1X2.</td></tr>';
}
function renderAll(){renderStats();renderLatest();renderReports();renderValidation();renderResults();renderDataset();renderOddsReview();renderPerformance();renderQuality();if($("page-learning"))renderLearning();}
function renderStats(){const valid=records.filter(r=>r.status==="validated"),eligible=evaluationRecords(),oneXtwo=eligible.filter(r=>performanceProbabilities(r,"ensemble")),correct=oneXtwo.filter(r=>performancePredictedOutcome(r)===outcomeIndex(r)).length,learning=learningSampleRecords().length;$("statPredictions").textContent=records.length;$("statValidated").textContent=valid.length;$("statLearning").textContent=learning;$("statAccuracy").textContent=oneXtwo.length?(correct/oneXtwo.length*100).toFixed(1)+"%":"—";if($("modelInsightLearning"))$("modelInsightLearning").textContent=`${learning} record tervalidasi layak learning`;}
const SETTLEMENT_KEYS=["fullWin","halfWin","push","halfLoss","fullLoss"];
function mostLikelySettlement(probabilities){
 if(!probabilities)return null;
 const total=SETTLEMENT_KEYS.reduce((sum,key)=>sum+Number(probabilities[key]||0),0);
 if(!Number.isFinite(total)||total<=0)return null;
 return SETTLEMENT_KEYS.reduce((best,key)=>Number(probabilities[key]||0)>Number(probabilities[best]||0)?key:best,"fullWin");
}
function evaluateAsianTotalLine(record,line){
 const model=snapshotFor(record)?.asianTotal?.model?.[String(line)];
 if(!model||!validScorePair(record.actualFtHome,record.actualFtAway))return null;
 const overProbability=Number(model.over?.fullWin||0)+Number(model.over?.halfWin||0);
 const underProbability=Number(model.under?.fullWin||0)+Number(model.under?.halfWin||0);
 if(!Number.isFinite(overProbability)||!Number.isFinite(underProbability))return null;
 const side=overProbability>=underProbability?"over":"under";
 const predicted=mostLikelySettlement(model[side]);
 if(!predicted)return null;
 const actual=settlementOutcome(totalGoals(record.actualFtHome,record.actualFtAway),line,side);
 return {side,predicted,actual,hit:predicted===actual,pushCorrect:actual==="push"&&predicted==="push"};
}
function scoreDistributionFromSnapshot(record){
 const source=snapshotFor(record)?.ft?.distribution;
 if(!Array.isArray(source))return null;
 const distribution=source.map(row=>Array.isArray(row)
  ?{home:Number(row[0]),away:Number(row[1]),p:Number(row[2])}
  :{home:Number(row?.home),away:Number(row?.away),p:Number(row?.p)});
 return distribution.length&&distribution.every(row=>Number.isInteger(row.home)&&Number.isInteger(row.away)&&Number.isFinite(row.p)&&row.p>=0)?distribution:null;
}
function evaluateFixedHandicap(record,side,line){
 const distribution=scoreDistributionFromSnapshot(record);
 if(!distribution||!validScorePair(record.actualFtHome,record.actualFtAway))return null;
 const homeLine=side==="home"?line:-line;
 const probabilities=handicapSettlementDistribution(distribution,homeLine,side);
 const predicted=mostLikelySettlement(probabilities);
 if(!predicted)return null;
 const margin=Number(record.actualFtHome)-Number(record.actualFtAway);
 const actual=settlementOutcome(margin,-homeLine,side==="home"?"over":"under");
 return {predicted,actual,hit:predicted===actual,pushCorrect:actual==="push"&&predicted==="push"};
}
function renderPerformance(){
 const allList=evaluationRecords(),list=performanceFilteredRecords(allList),n=list.length,validated=records.filter(r=>r.status==="validated").length;
 const scoreHits=list.filter(r=>+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway).length;
 const oneXtwoRows=list.filter(r=>performanceProbabilities(r,"ensemble"));
 const winHits=oneXtwoRows.filter(r=>outcomeIndex(r)===performancePredictedOutcome(r)).length;
 const htRows=list.filter(r=>validScorePair(r.predHtHome,r.predHtAway)&&validScorePair(r.actualHtHome,r.actualHtAway));
 const htHits=htRows.filter(r=>+r.predHtHome===+r.actualHtHome&&+r.predHtAway===+r.actualHtAway).length;
 const scoreAcc=n?scoreHits/n*100:null,htAcc=htRows.length?htHits/htRows.length*100:null,winAcc=oneXtwoRows.length?winHits/oneXtwoRows.length*100:null;
 $("perfScore").textContent=scoreAcc===null?"—":scoreAcc.toFixed(1)+"%";
 $("perfHtScore").textContent=htAcc===null?"—":htAcc.toFixed(1)+"%";
 $("perfWin").textContent=winAcc===null?"—":winAcc.toFixed(1)+"%";
 $("perfScoreDetail").textContent=`${scoreHits} / ${n} tepat`;
 $("perfHtScoreDetail").textContent=`${htHits} / ${htRows.length} tepat`;
 $("perfWinDetail").textContent=`${winHits} / ${oneXtwoRows.length} tepat`;
 $("perfSample").textContent=n;
 $("perfTotal").textContent=records.length;$("perfPending").textContent=records.filter(r=>r.status!=="validated").length;$("perfValidated").textContent=validated;
 const ouMetrics=[2.5,3.5].map(line=>{
  const rows=list.map(record=>{
   const model=snapshotFor(record)?.asianTotal?.model?.[String(line)];
   if(!model||!validScorePair(record.actualFtHome,record.actualFtAway))return null;
   const side=Number(model.over?.fullWin||0)>=Number(model.under?.fullWin||0)?"over":"under";
   const goals=totalGoals(record.actualFtHome,record.actualFtAway),actual=goals>line?"over":"under";
   return {side,actual,hit:side===actual};
  }).filter(Boolean);
  const overRows=rows.filter(row=>row.side==="over"),underRows=rows.filter(row=>row.side==="under");
  return {
   line,rows,hits:rows.filter(row=>row.hit).length,
   overHits:overRows.filter(row=>row.hit).length,overN:overRows.length,
   underHits:underRows.filter(row=>row.hit).length,underN:underRows.length
  };
 });
 const ou25=ouMetrics[0],ou35=ouMetrics[1];
 const ou25Acc=ou25.rows.length?ou25.hits/ou25.rows.length*100:null,ou35Acc=ou35.rows.length?ou35.hits/ou35.rows.length*100:null;
 $("perfOuAccuracy").textContent=ou25Acc===null?"—":ou25Acc.toFixed(1)+"%";
 $("perfOu35Accuracy").textContent=ou35Acc===null?"—":ou35Acc.toFixed(1)+"%";
 $("perfOu25Detail").textContent=`${ou25.hits} / ${ou25.rows.length} tepat`;
 $("perfOu35Detail").textContent=`${ou35.hits} / ${ou35.rows.length} tepat`;
 const hdpRows=list.map(r=>{
  const projection=snapshotFor(r)?.asianHandicapMain;
  if(!projection||!validScorePair(r.actualFtHome,r.actualFtAway))return null;
  const line=Number(projection.homeLine),side=projection.pick;
  if(!Number.isFinite(line)||!["home","away"].includes(side))return null;
  const settlement=settlementOutcome(Number(r.actualFtHome)-Number(r.actualFtAway),-line,side==="home"?"over":"under");
  return settlement==="push"?null:{hit:settlement==="fullWin"||settlement==="halfWin"};
 }).filter(Boolean);
 const hdpHits=hdpRows.filter(x=>x.hit).length,hdpAcc=hdpRows.length?hdpHits/hdpRows.length*100:null;
 $("perfHdpAccuracy").textContent=hdpAcc===null?"—":hdpAcc.toFixed(1)+"%";
 $("perfHdpDetail").textContent=`${hdpHits} / ${hdpRows.length} tepat; push tidak masuk`;
 // Evaluate the model's more probable side independently on every archived Asian line.
 const counts={overWin:0,underWin:0,push:0,halfWin:0,halfLoss:0,fullLoss:0};let asianHits=0,asianN=0,pushCorrect=0;
 const asianMetrics=TOTAL_LINES.map(line=>{
  const rows=list.map(record=>evaluateAsianTotalLine(record,line)).filter(Boolean);
  rows.forEach(row=>{
   if(row.side==="over"&&row.actual==="fullWin")counts.overWin++;
   if(row.side==="under"&&row.actual==="fullWin")counts.underWin++;
   if(row.actual==="push")counts.push++;
   if(row.actual==="halfWin")counts.halfWin++;
   if(row.actual==="halfLoss")counts.halfLoss++;
   if(row.actual==="fullLoss")counts.fullLoss++;
   if(row.pushCorrect)pushCorrect++;
  });
  const hits=rows.filter(row=>row.hit).length;
  asianHits+=hits;asianN+=rows.length;
  return {
   line,rows,hits,pushes:rows.filter(row=>row.actual==="push").length,
   predictedPushes:rows.filter(row=>row.predicted==="push").length,
   pushCorrect:rows.filter(row=>row.pushCorrect).length
  };
 });
 $("perfAsianAccuracy").textContent=asianN?(asianHits/asianN*100).toFixed(1)+"%":"—";
 $("perfAsianDetail").textContent=`${asianHits} / ${asianN} settlement tepat`;
 $("perfOverWins").textContent=counts.overWin;$("perfUnderWins").textContent=counts.underWin;$("perfPush").textContent=counts.push;$("perfPushCorrect").textContent=pushCorrect;$("perfHalf").textContent=counts.halfWin+counts.halfLoss;$("perfLoss").textContent=counts.fullLoss;
 const handicapLines=[-2.5,-1.5,-.5,.5,1.5,2.5];
 const fixedHandicapMetrics=["home","away"].flatMap(side=>handicapLines.map(line=>{
  const rows=list.map(record=>evaluateFixedHandicap(record,side,line)).filter(Boolean);
  const hits=rows.filter(row=>row.hit).length;
  return {
   side,line,rows,hits,pushes:rows.filter(row=>row.actual==="push").length,
   predictedPushes:rows.filter(row=>row.predicted==="push").length,
   pushCorrect:rows.filter(row=>row.pushCorrect).length
  };
 }));
 const fixedHandicapN=fixedHandicapMetrics.reduce((sum,metric)=>sum+metric.rows.length,0);
 const fixedHandicapHits=fixedHandicapMetrics.reduce((sum,metric)=>sum+metric.hits,0);
 const fixedHandicapAccuracy=fixedHandicapN?fixedHandicapHits/fixedHandicapN*100:null;
 $("perfFixedHdpAccuracy").textContent=fixedHandicapAccuracy===null?"—":fixedHandicapAccuracy.toFixed(1)+"%";
 $("perfFixedHdpDetail").textContent=`${fixedHandicapHits} / ${fixedHandicapN} settlement tepat`;
 const overallComponents=[];
 [
  {accuracy:winAcc,weight:.30},{accuracy:htAcc,weight:.15},{accuracy:scoreAcc,weight:.15},
  {accuracy:ou25Acc,weight:.075},{accuracy:ou35Acc,weight:.075},
  {accuracy:asianN?asianHits/asianN*100:null,weight:.10},{accuracy:fixedHandicapAccuracy,weight:.15}
 ].forEach(component=>{if(component.accuracy!==null)overallComponents.push(component);});
 const overallWeight=overallComponents.reduce((sum,item)=>sum+item.weight,0);
 $("perfOverall").textContent=overallWeight?(overallComponents.reduce((sum,item)=>sum+item.accuracy*item.weight,0)/overallWeight).toFixed(1)+"%":"—";
 $("perfOverallDetail").textContent=overallWeight?`Bobot tersedia dinormalisasi · ${(overallWeight*100).toFixed(1)}% aktif`:"Belum ada sampel untuk metrik berbobot";
 const outcomeRows=[0,1,2].map(i=>{
  const subset=oneXtwoRows.filter(r=>outcomeIndex(r)===i),predicted=oneXtwoRows.filter(r=>performancePredictedOutcome(r)===i).length,correct=subset.filter(r=>performancePredictedOutcome(r)===i).length;
  return `<tr><td>${outcomeName(i)}</td><td>${subset.length}</td><td>${predicted}</td><td>${correct}</td><td>${subset.length?(correct/subset.length*100).toFixed(1)+"%":"—"}</td><td>${predicted?(correct/predicted*100).toFixed(1)+"%":"—"}</td></tr>`;
 }).join("");
 const exactRows=[
  {label:"HT tepat",rows:htRows,hits:htHits},
  {label:"FT tepat",rows:list,hits:scoreHits}
 ].map(metric=>`<tr><td>${metric.label}</td><td>${metric.rows.length}</td><td>${metric.hits}</td><td>${metric.rows.length?(metric.hits/metric.rows.length*100).toFixed(1)+"%":"—"}</td></tr>`).join("");
 const ouDetailRows=ouMetrics.map(({line,rows,hits,overHits,overN,underHits,underN})=>{
  const predictedOver=rows.filter(row=>row.side==="over").length,predictedUnder=rows.length-predictedOver;
  const actualOver=rows.filter(row=>row.actual==="over").length,actualUnder=rows.length-actualOver;
  return `<tr><td>${line.toFixed(1)}</td><td>${predictedOver}</td><td>${predictedUnder}</td><td>${actualOver}</td><td>${actualUnder}</td><td>${overHits} / ${overN} (${overN?(overHits/overN*100).toFixed(1):"—"}%)</td><td>${underHits} / ${underN} (${underN?(underHits/underN*100).toFixed(1):"—"}%)</td><td>${hits} / ${rows.length}</td><td>${rows.length?(hits/rows.length*100).toFixed(1)+"%":"—"}</td></tr>`;
 }).join("");
 const asianDetailRows=asianMetrics.map(({line,rows,hits,pushes,predictedPushes,pushCorrect:correctPushes})=>`<tr><td>${line.toFixed(2)}</td><td>${rows.length}</td><td>${hits} / ${rows.length}</td><td>${rows.length?(hits/rows.length*100).toFixed(1)+"%":"—"}</td><td>${predictedPushes}</td><td>${pushes}</td><td>${correctPushes} / ${pushes}</td></tr>`).join("");
 const fixedHdpDetailRows=fixedHandicapMetrics.map(({side,line,rows,hits,pushes,predictedPushes,pushCorrect:correctPushes})=>{
  const label=side==="home"?"Home":"Away",sign=line>0?"+":"";
  return `<tr><td>${label}</td><td>${sign}${line.toFixed(1)}</td><td>${rows.length}</td><td>${hits} / ${rows.length}</td><td>${rows.length?(hits/rows.length*100).toFixed(1)+"%":"—"}</td><td>${predictedPushes}</td><td>${pushes}</td><td>${correctPushes} / ${pushes}</td></tr>`;
 }).join("");
 const detailSection=(title,table)=>`<article class="accuracy-detail-card"><h5>${title}</h5><div class="table-responsive">${table}</div></article>`;
 $("perfAccuracyDetails").innerHTML=[
  detailSection("1X2 · frekuensi dan akurasi per hasil",`<table class="table table-sm"><thead><tr><th>Hasil</th><th>Aktual</th><th>Prediksi kelas</th><th>Benar</th><th>Akurasi aktual</th><th>Presisi prediksi</th></tr></thead><tbody>${outcomeRows}</tbody></table>`),
  detailSection("Skor tepat HT dan FT",`<table class="table table-sm"><thead><tr><th>Metrik</th><th>Sampel</th><th>Tepat</th><th>Akurasi</th></tr></thead><tbody>${exactRows}</tbody></table>`),
  detailSection("Over / Under · ketepatan per sisi",`<table class="table table-sm"><thead><tr><th>Garis</th><th>Pred. O</th><th>Pred. U</th><th>Aktual O</th><th>Aktual U</th><th>Over benar / pred.</th><th>Under benar / pred.</th><th>Benar total / n</th><th>Akurasi total</th></tr></thead><tbody>${ouDetailRows}</tbody></table>`),
  detailSection("Asian Total · settlement & push",`<table class="table table-sm"><thead><tr><th>Garis</th><th>Sampel</th><th>Settlement benar</th><th>Akurasi</th><th>Push prediksi</th><th>Push aktual</th><th>Push benar / aktual</th></tr></thead><tbody>${asianDetailRows}</tbody></table>`),
  detailSection("Handicap tetap · settlement & push",`<table class="table table-sm"><thead><tr><th>Sisi</th><th>Garis</th><th>Sampel</th><th>Settlement benar</th><th>Akurasi</th><th>Push prediksi</th><th>Push aktual</th><th>Push benar / aktual</th></tr></thead><tbody>${fixedHdpDetailRows}</tbody></table>`)
 ].join("");
 $("perfOutcomeRows").innerHTML=outcomeRows;
 const minSamples=performanceMinimumSamples(),periods=new Map();list.forEach(r=>{const key=matchDay(r.matchDate).slice(0,7)||"Tanggal tidak tersedia";if(!periods.has(key))periods.set(key,[]);periods.get(key).push(r);});
 $("perfPeriodRows").innerHTML=[...periods.entries()].filter(([,items])=>items.length>=minSamples).sort((a,b)=>b[0].localeCompare(a[0])).map(([period,items])=>{const exact=items.filter(r=>+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway).length,oneXtwo=items.filter(r=>performanceProbabilities(r,"ensemble")),correct=oneXtwo.filter(r=>performancePredictedOutcome(r)===outcomeIndex(r)).length;return `<tr><td>${esc(period)}</td><td>${items.length}</td><td>${oneXtwo.length}</td><td>${(exact/items.length*100).toFixed(1)}%</td><td>${oneXtwo.length?(correct/oneXtwo.length*100).toFixed(1)+"%":"—"}</td></tr>`;}).join("")||`<tr><td colspan="5" class="empty-state">Belum ada bulan yang memenuhi minimum ${minSamples} sampel untuk filter ini.</td></tr>`;
 renderPerformanceVisuals(list);
}

let performanceWalkForwardCache=null,performanceWalkForwardSource=null;

function performanceMinimumSamples(){
 const value=Number($("perfMinSamples")?.value);
 return Number.isInteger(value)&&value>0?value:3;
}

function performancePredictedOutcome(record){
 const probabilities=performanceProbabilities(record,"ensemble");
 return probabilities?probabilities.indexOf(Math.max(...probabilities)):null;
}

function performanceFilteredRecords(list){
 const from=$("perfStartDate")?.value||"",to=$("perfEndDate")?.value||"";
 const outcome=$("perfOutcomeFilter")?.value||"all",ouSide=$("perfOverUnderFilter")?.value||"all";
 return list.filter(r=>{
  const date=matchDay(r.matchDate);
  if(from&&(!date||date<from))return false;
  if(to&&(!date||date>to))return false;
  if(outcome!=="all"&&outcomeIndex(r)!==Number(outcome))return false;
  const goals=totalGoals(r.actualFtHome,r.actualFtAway);
  if(ouSide==="over"&&goals<=2.5)return false;
  if(ouSide==="under"&&goals>2.5)return false;
  return true;
 });
}

function performanceBucket(date,granularity){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return "";
 if(granularity==="all")return "Semua data";
 if(granularity==="month")return date.slice(0,7);
 if(granularity==="week"){
  const d=new Date(`${date}T00:00:00Z`);
  const day=(d.getUTCDay()+6)%7;
  d.setUTCDate(d.getUTCDate()-day);
  return d.toISOString().slice(0,10);
 }
 return date;
}

function performanceProbabilities(record,source){
 const snapshot=snapshotFor(record)||{};
 let values=null;
 if(source==="market"){
  const odds=snapshot.odds?.implied;
  if(odds)values=[odds.home,odds.draw,odds.away];
  else if([record.oddsPHome,record.oddsPDraw,record.oddsPAway].every(v=>v!==""&&v!=null))values=[record.oddsPHome,record.oddsPDraw,record.oddsPAway];
  else{
   const raw=oddsRawTriplet(record);
   if(raw.length===3&&raw.every(v=>Number.isFinite(v)&&v>1))values=normalizedOdds(...raw);
  }
 }else if(source==="calibratedMarket"){
  const p=snapshot.probabilityModels?.calibratedMarket;
  values=p?[p.home,p.draw,p.away]:null;
 }else if(source==="ensemble"){
  const p=snapshot.oneXtwo;
  values=p?[p.home,p.draw,p.away]:[record.pHome,record.pDraw,record.pAway];
 }else if(source==="knn25"){
  const knn=snapshot.knn||{},perK=knn.perKProbabilities,kValues=knn.kValues||[];
  const index=kValues.indexOf(25);
  const candidate=Array.isArray(perK)?perK[index>=0?index:4]:null;
  values=Array.isArray(candidate)?candidate:(candidate&&typeof candidate==="object"?[candidate.home,candidate.draw,candidate.away]:null);
 }else if(source==="multinomialLogistic"){
  values=snapshot.probabilityModels?.multinomialLogistic||null;
 }else if(source==="gradientBoosting"){
  values=snapshot.probabilityModels?.gradientBoosting||null;
 }
 if(!Array.isArray(values)||values.length!==3)return null;
 const probabilities=values.map(Number),sum=probabilities.reduce((a,b)=>a+b,0);
 if(probabilities.some(v=>!Number.isFinite(v)||v<0||v>1)||sum<=0)return null;
 return probabilities.map(v=>v/sum);
}

function performanceComparison(list){
 const rows=list.map(record=>({
  record,
  market:performanceProbabilities(record,"market"),
  calibrated:performanceProbabilities(record,"calibratedMarket"),
  ensemble:performanceProbabilities(record,"ensemble"),
  knn:performanceProbabilities(record,"knn25"),
  logistic:performanceProbabilities(record,"multinomialLogistic"),
  boosted:performanceProbabilities(record,"gradientBoosting")
 }));
 const current=rows.some(row=>row.market&&row.calibrated);
 const primaryProbability=row=>current?row.calibrated:row.ensemble;
 const paired=rows.filter(row=>row.market&&primaryProbability(row));
 const definitions=[
  {key:"market",label:"Probabilitas odds 1X2",probability:row=>row.market},
  {key:current?"calibrated":"ensemble",label:current?"Pasar + calibration online":"Legacy ensemble tersimpan",probability:row=>current?row.calibrated:row.ensemble},
  {key:"knn",label:"KNN K=25 · diagnostik",probability:row=>row.knn},
  {key:"multinomialLogistic",label:"Multinomial Logistic · diagnostik",probability:row=>row.logistic},
  {key:"gradientBoosting",label:"Gradient Boosting stumps · diagnostik",probability:row=>row.boosted}
 ];
 const metrics=definitions.map(definition=>{
  let correct=0,brier=0,logLoss=0;
  const available=definition.key==="market"
   ?paired
   :rows.filter(row=>row.market&&definition.probability(row));
  available.forEach(row=>{
   const p=definition.probability(row),actual=outcomeIndex(row.record);
   if(p.indexOf(Math.max(...p))===actual)correct++;
   brier+=p.reduce((sum,value,index)=>sum+Math.pow(value-(index===actual?1:0),2),0);
   logLoss-=Math.log(Math.max(1e-9,p[actual]));
  });
  const n=available.length;
  return {key:definition.key,label:definition.label,n,accuracy:n?correct/n:null,brier:n?brier/n:null,logLoss:n?logLoss/n:null};
 });
 return {paired,metrics,current};
}

function performanceSvgLineChart(series,labels,ariaLabel){
 if(!labels.length)return '<div class="empty-state">Data yang memenuhi filter belum tersedia.</div>';
 const width=720,height=270,left=56,right=18,top=24,bottom=52,plotW=width-left-right,plotH=height-top-bottom;
 const xAt=i=>left+(labels.length===1?plotW/2:i*plotW/(labels.length-1));
 const yAt=value=>top+plotH-(Math.max(0,Math.min(1,value))*plotH);
 const grid=[0,0.5,1].map(value=>`<line x1="${left}" y1="${yAt(value)}" x2="${width-right}" y2="${yAt(value)}" class="chart-gridline"/><text x="${left-10}" y="${yAt(value)+4}" text-anchor="end" class="chart-axis-label">${Math.round(value*100)}%</text>`).join("");
 const paths=series.map(item=>{
  const segments=[];let segment=[];
  item.values.forEach((value,index)=>{
   if(Number.isFinite(value))segment.push(`${xAt(index)},${yAt(value)}`);
   else if(segment.length){segments.push(segment);segment=[];}
  });
  if(segment.length)segments.push(segment);
  const lines=segments.filter(points=>points.length>1).map(points=>`<polyline points="${points.join(" ")}" fill="none" stroke="${item.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join("");
  const dots=item.values.map((value,index)=>Number.isFinite(value)?`<circle cx="${xAt(index)}" cy="${yAt(value)}" r="3.5" fill="${item.color}"><title>${esc(labels[index])}: ${(value*100).toFixed(1)}%</title></circle>`:"").join("");
  return `${lines}${dots}`;
 }).join("");
 const labelStep=Math.max(1,Math.ceil(labels.length/8));
 const xLabels=labels.map((label,index)=>index%labelStep===0||index===labels.length-1?`<text x="${xAt(index)}" y="${height-22}" text-anchor="middle" class="chart-axis-label">${esc(label.length>12?label.slice(0,12):label)}</text>`:"").join("");
 const legend=series.map(item=>`<span class="chart-legend-item"><i style="background:${item.color}"></i>${esc(item.label)}</span>`).join("");
 return `<div class="chart-legend">${legend}</div><svg class="perf-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(ariaLabel)}">${grid}${paths}${xLabels}</svg>`;
}

function renderPerformanceTrend(list){
 const granularity=$("perfTrendGranularity")?.value||"month",minimum=performanceMinimumSamples(),groups=new Map();
 list.forEach(record=>{
  const key=performanceBucket(matchDay(record.matchDate),granularity);
  if(!key)return;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(record);
 });
 const ordered=[...groups.entries()].filter(([,rows])=>rows.length>=minimum).sort((a,b)=>a[0].localeCompare(b[0]));
 if(!ordered.length){$("perfTrendChart").innerHTML=`<div class="empty-state">Belum ada periode ${granularity==="all"?"":granularity==="day"?"harian":granularity==="week"?"mingguan":"bulanan"} dengan minimal ${minimum} sampel bertanggal.</div>`;return;}
 const labels=ordered.map(([key])=>granularity==="week"?`Mgg ${key}`:key);
 const win=ordered.map(([,rows])=>{const forecastRows=rows.filter(r=>performanceProbabilities(r,"ensemble"));return forecastRows.length?forecastRows.filter(r=>performancePredictedOutcome(r)===outcomeIndex(r)).length/forecastRows.length:null;});
 const exact=ordered.map(([,rows])=>rows.filter(r=>+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway).length/rows.length);
 $("perfTrendChart").innerHTML=performanceSvgLineChart([{label:"Akurasi 1X2",values:win,color:"#2563eb"},{label:"FT tepat",values:exact,color:"#1a9b70"}],labels,"Grafik akurasi 1X2 dan skor FT tepat dari waktu ke waktu");
}

function renderPerformanceComparison(list){
 const {paired,metrics,current}=performanceComparison(list),metricKey=$("perfMetricSelect")?.value||"accuracy";
 const direction=metricKey==="accuracy"?-1:1,sorted=[...metrics].sort((a,b)=>!a.n?(b.n?1:0):!b.n?-1:direction*(a[metricKey]-b[metricKey]));
 const ranks=new Map(sorted.filter(item=>item.n).map((item,index)=>[item.key,index+1]));
 const availableEvaluation=evaluationRecords();
 const archivedCount=source=>availableEvaluation.filter(record=>performanceProbabilities(record,"market")&&performanceProbabilities(record,source)).length;
 const walkForward=performanceWalkForward();
 const walkForwardModels=new Map((walkForward?.benchmarks||[]).map(model=>[model.key,model]));
 const walkForwardCoverage=`Walk-forward klasifier: Logistic ${walkForwardModels.get("logistic")?.n||0}, Gradient Boosting ${walkForwardModels.get("boosted")?.n||0} sampel; maksimum ${walkForward?.maxPriorSamples||0} data eligible tersedia sebelum forecast (ambang ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES}).`;
 const coverage=$("perfBenchmarkCoverage");
 if(coverage)coverage.textContent=current
  ?`Setiap metode arsip dibandingkan pada fixture yang memiliki kedua output. Snapshot tervalidasi: calibration ${archivedCount("calibratedMarket")}, KNN K=25 ${archivedCount("knn25")}, Logistic ${archivedCount("multinomialLogistic")}, Gradient Boosting ${archivedCount("gradientBoosting")}. ${walkForwardCoverage}`
  :`Belum ada output calibration model baru. Arsip legacy ditampilkan terpisah bila tersedia. ${walkForwardCoverage}`;
 if(!paired.length){
  $("perfComparisonChart").innerHTML='<div class="empty-state">Belum ada prediksi tervalidasi yang cukup untuk membandingkan model 1X2. Hasilnya akan muncul setelah forecast versi baru divalidasi.</div>';
  $("perfComparisonRows").innerHTML='<tr><td colspan="6" class="empty-state">Perbandingan belum tersedia.</td></tr>';
  return {paired,metrics,current};
 }
 const eligibleMetrics=metrics.filter(item=>item.n&&Number.isFinite(item[metricKey]));
 const maximum=metricKey==="accuracy"?1:Math.max(...eligibleMetrics.map(m=>m[metricKey]),0.001),bars=sorted.filter(item=>item.n).map(item=>{
  const value=item[metricKey],width=Math.max(2,Math.min(100,value/maximum*100)),formatted=metricKey==="accuracy"?`${(value*100).toFixed(1)}%`:value.toFixed(3);
  return `<div class="metric-bar-row"><span>${esc(item.label)} · n=${item.n}</span><div class="metric-bar-track"><i style="width:${width}%"></i></div><b>${formatted}</b></div>`;
 }).join("");
 $("perfComparisonChart").innerHTML=`<div class="small text-secondary mb-2">Odds dan model utama dihitung pada ${paired.length} fixture yang sama. Sampel tiap model diagnostik dicantumkan pada label · ${metricKey==="accuracy"?"nilai lebih tinggi lebih baik":"nilai lebih rendah lebih baik"}</div>${bars}`;
 $("perfComparisonRows").innerHTML=sorted.map(item=>`<tr><td>${ranks.get(item.key)||"—"}</td><td>${esc(item.label)}</td><td>${item.n}</td><td>${item.accuracy===null?"—":(item.accuracy*100).toFixed(1)+"%"}</td><td>${item.brier===null?"—":item.brier.toFixed(3)}</td><td>${item.logLoss===null?"—":item.logLoss.toFixed(3)}</td></tr>`).join("");
 return {paired,metrics,current};
}

function renderPerformanceConfusion(list){
 const matrix=[[0,0,0],[0,0,0],[0,0,0]],labels=["Home","Draw","Away"];
 list.forEach(record=>{
  const p=performanceProbabilities(record,"ensemble");
  if(!p)return;
  const actual=outcomeIndex(record),predicted=p.indexOf(Math.max(...p));
  matrix[actual][predicted]++;
 });
 const total=matrix.reduce((sum,row)=>sum+row.reduce((a,b)=>a+b,0),0);
 $("perfConfusionMatrix").innerHTML=total?`<div class="table-responsive"><table class="table confusion-matrix"><thead><tr><th>Aktual ↓ / Prediksi →</th>${labels.map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${matrix.map((row,index)=>`<tr><th>${labels[index]}</th>${row.map(value=>`<td>${value}</td>`).join("")}</tr>`).join("")}</tbody></table></div><p class="small text-secondary mb-0">Sampel dengan probabilitas 1X2 tersimpan: ${total}.</p>`:'<div class="empty-state">Probabilitas 1X2 tersimpan belum tersedia.</div>';
}

function renderPerformanceReliability(list){
 const rows=[];
 list.forEach(record=>{
  const p=performanceProbabilities(record,"ensemble");
  if(!p)return;
  p.forEach((value,index)=>rows.push({value,observed:outcomeIndex(record)===index?1:0}));
 });
 if(rows.length<30){$("perfReliabilityChart").innerHTML=`<div class="empty-state">Perlu minimal 10 pertandingan dengan probabilitas 1X2 tersimpan; saat ini ${Math.floor(rows.length/3)}.</div>`;return;}
 const bins=Array.from({length:10},()=>({sum:0,observed:0,n:0}));
 rows.forEach(row=>{const index=Math.min(9,Math.floor(row.value*10)),bin=bins[index];bin.sum+=row.value;bin.observed+=row.observed;bin.n++;});
 const points=bins.map((bin,index)=>bin.n?{x:bin.sum/bin.n,y:bin.observed/bin.n,n:bin.n,label:`${index*10}-${(index+1)*10}%`}:null).filter(Boolean);
 const width=420,height=280,left=50,right=18,top=20,bottom=45,plotW=width-left-right,plotH=height-top-bottom,x=value=>left+value*plotW,y=value=>top+plotH-value*plotH;
 const grid=[0,0.5,1].map(value=>`<line x1="${left}" y1="${y(value)}" x2="${width-right}" y2="${y(value)}" class="chart-gridline"/><line x1="${x(value)}" y1="${top}" x2="${x(value)}" y2="${top+plotH}" class="chart-gridline"/><text x="${left-9}" y="${y(value)+4}" text-anchor="end" class="chart-axis-label">${Math.round(value*100)}%</text><text x="${x(value)}" y="${height-18}" text-anchor="middle" class="chart-axis-label">${Math.round(value*100)}%</text>`).join("");
 const dots=points.map(point=>`<circle cx="${x(point.x)}" cy="${y(point.y)}" r="${Math.min(8,3+point.n/5)}" fill="#2563eb" fill-opacity=".72"><title>Prediksi ${(point.x*100).toFixed(1)}%, aktual ${(point.y*100).toFixed(1)}%, n=${point.n}</title></circle>`).join("");
 $("perfReliabilityChart").innerHTML=`<svg class="perf-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Diagram reliabilitas probabilitas 1X2"><line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#92a0b2" stroke-dasharray="5 5"/>${grid}${dots}</svg><div class="chart-legend"><span class="chart-legend-item"><i style="background:#2563eb"></i>Rata-rata aktual per bin</span><span class="chart-legend-item"><i style="background:#92a0b2"></i>Kalibrasi ideal</span></div>`;
}

function renderPerformanceScoreErrors(list){
 const bins=Array.from({length:11},()=>({total:0,home:0,away:0}));
 list.forEach(record=>{
  const totalError=Number(record.predFtHome)+Number(record.predFtAway)-Number(record.actualFtHome)-Number(record.actualFtAway);
  const index=Math.max(0,Math.min(10,Math.round(totalError)+5));
  bins[index].total++;
  bins[index].home+=Number(record.predFtHome)-Number(record.actualFtHome);
  bins[index].away+=Number(record.predFtAway)-Number(record.actualFtAway);
 });
 if(!list.length){$("perfScoreErrorChart").innerHTML='<div class="empty-state">Data skor tervalidasi belum tersedia.</div>';return;}
 const maximum=Math.max(1,...bins.map(bin=>bin.total)),labels=["≤-5","-4","-3","-2","-1","0","+1","+2","+3","+4","≥+5"];
 const bars=bins.map((bin,index)=>`<div class="error-bar-item"><span>${labels[index]}</span><i style="height:${Math.max(2,bin.total/maximum*100)}%" title="${bin.total} sampel"></i><b>${bin.total}</b></div>`).join("");
 const mae=(values)=>values.reduce((sum,value)=>sum+Math.abs(value),0)/list.length;
 const homeErrors=list.map(r=>Number(r.predFtHome)-Number(r.actualFtHome)),awayErrors=list.map(r=>Number(r.predFtAway)-Number(r.actualFtAway));
 const homeMae=mae(homeErrors),awayMae=mae(awayErrors),totalMae=list.reduce((sum,r)=>sum+Math.abs(Number(r.predFtHome)+Number(r.predFtAway)-Number(r.actualFtHome)-Number(r.actualFtAway)),0)/list.length;
 $("perfScoreErrorChart").innerHTML=`<div class="small text-secondary mb-2">Kesalahan total = total gol prediksi dikurangi total gol aktual · n=${list.length}</div><div class="error-bar-chart">${bars}</div><div class="error-summary"><span>MAE Home <b>${homeMae.toFixed(2)}</b></span><span>MAE Away <b>${awayMae.toFixed(2)}</b></span><span>MAE total <b>${totalMae.toFixed(2)}</b></span></div>`;
}

function renderPerformanceOverUnder(list){
 const lines=[2.5,3.5],rows=lines.map(line=>{
  const scored=list.map(record=>{
   const model=snapshotFor(record)?.asianTotal?.model?.[String(line)];
   if(!model)return null;
   const predicted=Number(model.over?.fullWin||0)>=Number(model.under?.fullWin||0);
   const actual=totalGoals(record.actualFtHome,record.actualFtAway)>line;
   return {predicted,actual};
  }).filter(Boolean);
  const correct=scored.filter(item=>item.predicted===item.actual).length;
  return {line,n:scored.length,correct,accuracy:scored.length?correct/scored.length:null};
 });
 if(!rows.some(row=>row.n)){$("perfOverUnderChart").innerHTML='<div class="empty-state">Snapshot O/U 2.5 dan 3.5 belum tersedia untuk data tervalidasi.</div>';return;}
 const bars=rows.filter(row=>row.n).map(row=>`<div class="metric-bar-row"><span>Garis ${row.line.toFixed(1)} · n=${row.n}</span><div class="metric-bar-track"><i style="width:${(row.accuracy*100).toFixed(1)}%"></i></div><b>${(row.accuracy*100).toFixed(1)}%</b></div>`).join("");
 $("perfOverUnderChart").innerHTML=bars;
}

function renderPerformanceConfidence(list){
 const buckets=[{label:"0-29",min:0,max:29},{label:"30-49",min:30,max:49},{label:"50-69",min:50,max:69},{label:"70-100",min:70,max:100}];
 const grouped=buckets.map(bucket=>{
  const rows=list.filter(record=>{
   const value=Number(snapshotFor(record)?.confidence??record.confidence);
   return Number.isFinite(value)&&value>=bucket.min&&value<=bucket.max&&performanceProbabilities(record,"ensemble");
  });
  const correct=rows.filter(record=>performancePredictedOutcome(record)===outcomeIndex(record)).length;
  return {label:bucket.label,n:rows.length,accuracy:rows.length?correct/rows.length:null};
 }).filter(bucket=>bucket.n);
 if(!grouped.length){$("perfConfidenceChart").innerHTML='<div class="empty-state">Arsip confidence tidak tersedia untuk pertandingan pada filter ini.</div>';return;}
 $("perfConfidenceChart").innerHTML=grouped.map(row=>`<div class="metric-bar-row"><span>${row.label} · n=${row.n}</span><div class="metric-bar-track"><i style="width:${(row.accuracy*100).toFixed(1)}%"></i></div><b>${(row.accuracy*100).toFixed(1)}%</b></div>`).join("");
}

function performanceWalkForward(){
 if(performanceWalkForwardSource===records&&performanceWalkForwardCache)return performanceWalkForwardCache;
 performanceWalkForwardSource=records;
 const training=eligibleLearningRecords().filter(record=>/^\d{4}-\d{2}-\d{2}$/.test(matchDay(record.matchDate)));
 performanceWalkForwardCache=training.length?qlayWalkForwardBacktest(training):null;
 return performanceWalkForwardCache;
}

function renderPerformanceWalkForward(){
 const backtest=performanceWalkForward();
 if(!backtest||(!backtest.metrics.some(metric=>metric.n)&&!backtest.benchmarks.some(metric=>metric.n))){
  $("perfWalkForwardChart").innerHTML='<div class="empty-state">Belum ada sampel bertimestamp yang cukup untuk evaluasi walk-forward.</div>';
  return;
 }
 const valid=backtest.metrics.filter(metric=>metric.n);
 const rows=valid.map(metric=>`<tr><td>${metric.k}${backtest.bestK.includes(metric.k)?' <span class="best-k-tag">Brier terendah</span>':""}</td><td>${metric.n}</td><td>${(metric.accuracy*100).toFixed(1)}%</td><td>${metric.brier.toFixed(3)}</td><td>${metric.logLoss.toFixed(3)}</td></tr>`).join("");
 const benchmarkRows=backtest.benchmarks.map(metric=>{
  const diagnostic=["logistic","boosted"].includes(metric.key),status=metric.n
   ?"Terukur · walk-forward"
   :diagnostic
    ?`Tidak ada target dengan ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES}+ data saat forecast; maksimum ${backtest.maxPriorSamples}.`
    :"Belum tersedia";
  return `<tr><td>${esc(metric.label)}</td><td>${metric.n}</td><td>${metric.n?(metric.accuracy*100).toFixed(1)+"%":"—"}</td><td>${metric.n?metric.brier.toFixed(3):"—"}</td><td>${metric.n?metric.logLoss.toFixed(3):"—"}</td><td>${esc(status)}</td></tr>`;
 }).join("");
 const knnRows=rows?`<div class="table-responsive mt-3"><table class="table"><thead><tr><th>KNN K</th><th>Sampel</th><th>Akurasi</th><th>Brier</th><th>Log Loss</th></tr></thead><tbody>${rows}</tbody></table></div>`:"";
 $("perfWalkForwardChart").innerHTML=`<p class="small text-secondary">Walk-forward dibatasi waktu: target hanya memakai hasil tervalidasi sebelum waktu forecast, tanpa memasukkan fixture yang sedang diuji. Logistic dan Gradient Boosting dilatih ulang pada setiap titik waktu dan hanya dinilai jika data pra-forecast memenuhi minimum ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES}.</p><div class="table-responsive"><table class="table"><thead><tr><th>Model 1X2</th><th>Sampel</th><th>Akurasi</th><th>Brier</th><th>Log Loss</th><th>Status</th></tr></thead><tbody>${benchmarkRows||'<tr><td colspan="6">Benchmark 1X2 belum tersedia.</td></tr>'}</tbody></table></div>${knnRows}`;
}

function renderPerformanceOddsClusters(list){
 const output=$("perfOddsSimilarityOutput"),targetOdds=["perfOddsHome","perfOddsDraw","perfOddsAway"].map(id=>parseNumeric($(id).value));
 if(targetOdds.some(value=>value===null||value<=1)){
  output.innerHTML='<div class="alert alert-warning mb-0">Masukkan ketiga odds lebih besar dari 1.00 untuk menjalankan pencarian.</div>';
  return;
 }
 const tolerance=Number($("perfOddsDistance").value),targetProbabilities=normalizedOdds(...targetOdds);
 const ranked=list.map(record=>{
  const probabilities=performanceProbabilities(record,"market");
  if(!probabilities||probabilities.some(value=>!Number.isFinite(value)))return null;
  const distance=Math.sqrt(probabilities.reduce((sum,value,index)=>sum+(value-targetProbabilities[index])**2,0));
  return {record,distance};
 }).filter(Boolean).sort((a,b)=>a.distance-b.distance);
 const matches=ranked.filter(item=>item.distance<=tolerance),count=matches.length||1;
 const outcomeCounts=[0,0,0],goals={home:0,away:0,total:0},over={twoFive:0,threeFive:0};
 matches.forEach(({record})=>{
  outcomeCounts[outcomeIndex(record)]++;
  const home=Number(record.actualFtHome),away=Number(record.actualFtAway),total=home+away;
  goals.home+=home;goals.away+=away;goals.total+=total;
  if(total>2.5)over.twoFive++;
  if(total>3.5)over.threeFive++;
 });
 const outcomeNames=["Home","Draw","Away"],outcomeCards=outcomeNames.map((name,index)=>`<div class="probability-card"><span>HASIL ${name.toUpperCase()}</span><b>${matches.length?(outcomeCounts[index]/count*100).toFixed(1)+"%":"—"}</b><small>${outcomeCounts[index]} dari ${matches.length} pertandingan</small></div>`).join("");
 const handicapLines=[-2.5,-1.5,-.5,.5,1.5,2.5],handicapRows=["home","away"].flatMap(side=>handicapLines.map(line=>{
  let covered=0,pushes=0;
  matches.forEach(({record})=>{
   const homeLine=side==="home"?line:-line,margin=Number(record.actualFtHome)-Number(record.actualFtAway);
   const settlement=settlementOutcome(margin,-homeLine,side==="home"?"over":"under");
   if(settlement==="fullWin"||settlement==="halfWin")covered++;
   if(settlement==="push")pushes++;
  });
  return `<tr><td>${side==="home"?"Home":"Away"}</td><td>${line>0?"+":""}${line.toFixed(1)}</td><td>${covered} / ${matches.length}</td><td>${matches.length?(covered/count*100).toFixed(1)+"%":"—"}</td><td>${pushes}</td></tr>`;
 })).join("");
 const matchRows=matches.map(({record,distance})=>`<tr><td>${fmtDate(record.matchDate)}</td><td>${matchName(record)}</td><td>${formatOdds(record)}</td><td><b>${score(record.actualFtHome,record.actualFtAway)}</b></td><td>${outcomeName(outcomeIndex(record))}</td><td>${distance.toFixed(4)}</td></tr>`).join("");
 const noMatches='<div class="empty-state">Tidak ada pertandingan tervalidasi dalam toleransi ini. Coba tingkatkan toleransi atau ubah odds target.</div>';
 output.innerHTML=`<div class="similarity-summary"><b>${matches.length}</b> pertandingan serupa dari ${ranked.length} record tervalidasi dengan odds lengkap · target ${targetOdds.map(value=>value.toFixed(2)).join(" / ")} · jarak probabilitas maksimum ${tolerance.toFixed(2)}</div>
 ${matches.length?`<div class="probability-grid similarity-outcome-grid">${outcomeCards}</div>
 <div class="similarity-facts"><span>Rata-rata skor <b>${(goals.home/count).toFixed(2)} – ${(goals.away/count).toFixed(2)}</b></span><span>Rata-rata gol <b>${(goals.total/count).toFixed(2)}</b></span><span>Over 2.5 <b>${over.twoFive} / ${matches.length} (${(over.twoFive/count*100).toFixed(1)}%)</b></span><span>Over 3.5 <b>${over.threeFive} / ${matches.length} (${(over.threeFive/count*100).toFixed(1)}%)</b></span></div>
 <h6 class="mt-4">Handicap berdasarkan margin FT aktual</h6><div class="table-responsive"><table class="table table-sm"><thead><tr><th>Sisi</th><th>Garis</th><th>Cover</th><th>Cover %</th><th>Push</th></tr></thead><tbody>${handicapRows}</tbody></table></div>
 <h6 class="mt-4">Pertandingan pembanding</h6><div class="table-responsive"><table class="table"><thead><tr><th>Tanggal</th><th>Pertandingan</th><th>Odds H/D/A</th><th>Skor FT</th><th>Hasil</th><th>Jarak</th></tr></thead><tbody>${matchRows}</tbody></table></div>`:noMatches}`;
}

function renderPerformanceMethodAudit(comparison,filteredRecords){
 const metricByKey=new Map(comparison.metrics.map(metric=>[metric.key,metric]));
 const learning=predictionTrainingRecords(localTimestampWita());
 const lowScoreSamples=learning.filter(r=>Number(r.actualFtHome)<=1&&Number(r.actualFtAway)<=1).length;
 const dixonEvaluations=(filteredRecords||evaluationRecords()).filter(r=>snapshotFor(r)?.scoreModels?.dixonColes?.active&&validScorePair(snapshotFor(r)?.scoreModels?.dixonColes?.main?.home,snapshotFor(r)?.scoreModels?.dixonColes?.main?.away));
 const dixonExact=dixonEvaluations.filter(r=>{const main=snapshotFor(r).scoreModels.dixonColes.main;return Number(main.home)===Number(r.actualFtHome)&&Number(main.away)===Number(r.actualFtAway);}).length;
 const diagnosticArchiveCount=key=>records.filter(record=>performanceProbabilities(record,key)).length;
 const dixonArchiveCount=records.filter(record=>snapshotFor(record)?.scoreModels?.dixonColes?.active).length;
 const scoreForecasts=records.filter(record=>validScorePair(snapshotFor(record)?.ft?.main?.home,snapshotFor(record)?.ft?.main?.away));
 const scoreFtEvaluations=scoreForecasts.filter(record=>record.status==="validated"&&validScorePair(record.actualFtHome,record.actualFtAway));
 const scoreFtExact=scoreFtEvaluations.filter(record=>Number(snapshotFor(record).ft.main.home)===Number(record.actualFtHome)&&Number(snapshotFor(record).ft.main.away)===Number(record.actualFtAway)).length;
 const scoreHtEvaluations=scoreForecasts.filter(record=>record.status==="validated"&&validScorePair(snapshotFor(record)?.ht?.main?.home,snapshotFor(record)?.ht?.main?.away)&&validScorePair(record.actualHtHome,record.actualHtAway));
 const scoreHtExact=scoreHtEvaluations.filter(record=>Number(snapshotFor(record).ht.main.home)===Number(record.actualHtHome)&&Number(snapshotFor(record).ht.main.away)===Number(record.actualHtAway)).length;
 const oddsClusterForecasts=records.filter(record=>snapshotFor(record)?.scoreSimilarity);
 const oddsClusterPriorForecasts=oddsClusterForecasts.filter(record=>Number(snapshotFor(record).scoreSimilarity.sameClassSamples)>0);
 const oddsClusterPriorValidated=oddsClusterPriorForecasts.filter(record=>record.status==="validated"&&validScorePair(record.actualFtHome,record.actualFtAway));
 const trainingFtScores=learning.filter(record=>validScorePair(record.actualFtHome,record.actualFtAway)).length;
 const trainingHtScores=learning.filter(record=>validScorePair(record.actualHtHome,record.actualHtAway)).length;
 const classifierReady=learning.length>=DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES;
 const dixonReady=learning.length>=DIXON_COLES_MIN_SAMPLES&&lowScoreSamples>=DIXON_COLES_MIN_LOW_SCORES;
 const dixonMissing=[];
 if(learning.length<DIXON_COLES_MIN_SAMPLES)dixonMissing.push(`${DIXON_COLES_MIN_SAMPLES-learning.length} record`);
 if(lowScoreSamples<DIXON_COLES_MIN_LOW_SCORES)dixonMissing.push(`${DIXON_COLES_MIN_LOW_SCORES-lowScoreSamples} skor rendah`);
 const readinessCard=(name,ready,progress,counts,detail,stored)=>`<article class="readiness-card ${ready?"is-ready":"is-waiting"}"><div class="readiness-card-head"><h5>${esc(name)}</h5><span class="method-status ${ready?"ready":"insufficient"}">${ready?"Siap":"Menunggu data"}</span></div><strong class="readiness-count">${counts}</strong><div class="readiness-progress" role="progressbar" aria-label="Kesiapan ${esc(name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><i style="width:${Math.max(0,Math.min(100,progress))}%"></i></div><p>${esc(detail)}</p><small>Snapshot tersimpan: ${stored}</small></article>`;
 $("methodReadinessCards").innerHTML=[
  readinessCard("Multinomial Logistic",classifierReady,learning.length/DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES*100,`${learning.length} / ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} record`,`Syarat forecast baru: ${classifierReady?"terpenuhi":`kurang ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES-learning.length} record eligible`}.`,diagnosticArchiveCount("multinomialLogistic")),
  readinessCard("Gradient Boosting",classifierReady,learning.length/DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES*100,`${learning.length} / ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} record`,`Syarat forecast baru: ${classifierReady?"terpenuhi":`kurang ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES-learning.length} record eligible`}.`,diagnosticArchiveCount("gradientBoosting")),
  readinessCard("Dixon-Coles",dixonReady,Math.min(learning.length/DIXON_COLES_MIN_SAMPLES,lowScoreSamples/DIXON_COLES_MIN_LOW_SCORES)*100,`${learning.length} / ${DIXON_COLES_MIN_SAMPLES} record · ${lowScoreSamples} / ${DIXON_COLES_MIN_LOW_SCORES} skor rendah`,`Syarat forecast baru: ${dixonReady?"terpenuhi":`kurang ${dixonMissing.join(" dan ")}`}.`,dixonArchiveCount)
 ].join("");
 const describe=(key,name)=>{
  if(key==null){
   if(name==="Poisson + empirical scores")return `FT tepat ${scoreFtExact}/${scoreFtEvaluations.length}; HT tepat ${scoreHtExact}/${scoreHtEvaluations.length}. Ini evaluasi skor persis, bukan akurasi 1X2.`;
   if(name==="Odds clustering")return `Prior kelas odds identik tersedia pada ${oddsClusterPriorForecasts.length} forecast; ${oddsClusterPriorValidated.length} sudah tervalidasi. Tidak menghasilkan prediksi 1X2 mandiri.`;
  }
  if(key==="dixonColes")return dixonEvaluations.length
   ?`FT exact ${((dixonExact/dixonEvaluations.length)*100).toFixed(1)}%; n=${dixonEvaluations.length}.`
   :"Belum ada hasil valid dengan output Dixon-Coles tersimpan.";
  const metric=metricByKey.get(key);
  return metric&&metric.n?`Akurasi ${(metric.accuracy*100).toFixed(1)}%; Brier ${metric.brier.toFixed(3)}; Log Loss ${metric.logLoss.toFixed(3)}; n=${metric.n}.`:"Belum tersedia: tidak ada sampel berpasangan yang cukup.";
 };
 const methods=[
  ["Implied Odds","Probabilitas pasar tanpa margin menjadi baseline utama 1X2.","market",true,"0 record historis; 3 odds valid pada prediksi"],
  ["Online Temperature Calibration","Temperature scaling dipasang pada probabilitas pasar dan di-shrink menuju baseline bila data tervalidasi sedikit.",comparison.current?"calibrated":null,true,"Minimal 1 record tervalidasi ber-odds untuk fitting; stabilitas bertambah seiring sampel"],
  ["KNN odds similarity","KNN menjadi diagnostik dan pendukung distribusi skor; tidak dicampur ke 1X2 utama tanpa bukti benchmark.","knn",true,"Minimal 1 tetangga tervalidasi untuk prediksi; 5 record historis sebelum benchmark walk-forward KNN"],
  ["Poisson + empirical scores",`Forecast tersimpan ${scoreForecasts.length}; FT tervalidasi ${scoreFtEvaluations.length}; HT tervalidasi ${scoreHtEvaluations.length}.`,null,true,`Skor historis tervalidasi: FT ${trainingFtScores}, HT ${trainingHtScores}`],
  ["Odds clustering",`Forecast ${oddsClusterForecasts.length}; prior kelas identik ${oddsClusterPriorForecasts.length}; sudah tervalidasi ${oddsClusterPriorValidated.length}.`,null,true,`Forecast dengan prior kelas identik: ${oddsClusterPriorForecasts.length}/${oddsClusterForecasts.length}`],
  ["Dixon-Coles","Koreksi low-score Poisson sebagai distribusi skor pembanding; rho di-fit dan di-shrink dari skor tervalidasi.", "dixonColes",true,"Minimal 20 record tervalidasi dengan FT dan odds valid, termasuk 5 skor 0-0 sampai 1-1"],
  ["Multinomial Logistic Regression","Model softmax multinomial standalone untuk peluang 1X2; disimpan sebagai diagnostik, bukan dicampur ke model utama.","multinomialLogistic",true,`Minimal ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} record tervalidasi dengan odds dan hasil FT`],
  ["Gradient Boosting (decision stumps)","Model boosted decision stumps standalone untuk peluang 1X2; diagnostik terpisah, bukan XGBoost.","gradientBoosting",true,`Minimal ${DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES} record tervalidasi dengan odds dan hasil FT`]
 ];
 const html=methods.map(([name,evidence,key,active,minimum])=>{
  const metric=key?metricByKey.get(key):null;
  const ready=key==="dixonColes"
   ?dixonReady
   :key==="multinomialLogistic"||key==="gradientBoosting"
    ?classifierReady
    :true;
  const measured=key==="dixonColes"?dixonEvaluations.length>0:key?metric&&metric.n>0:name==="Poisson + empirical scores"?scoreFtEvaluations.length>0:oddsClusterPriorValidated.length>0;
  const status=!active?"Tidak digunakan":name==="Poisson + empirical scores"
   ?scoreFtEvaluations.length?`Terukur · ${scoreFtEvaluations.length} forecast FT tervalidasi`:scoreForecasts.length?`Menunggu validasi · ${scoreForecasts.length} forecast tersimpan`:"Menunggu forecast · 0 tersimpan"
   :name==="Odds clustering"
    ?`Prior kelas identik · ${oddsClusterPriorValidated.length} validasi / ${oddsClusterPriorForecasts.length} forecast`
    :!ready?measured?"Belum siap sekarang · arsip terukur":"Menunggu minimum data":measured?"Siap · terukur":"Siap · menunggu forecast tervalidasi";
  const statusClass=!active?"not-implemented":!ready?"insufficient":measured?"evaluated":"ready";
  return `<tr><td>${esc(name)}</td><td><span class="method-status ${statusClass}">${status}</span></td><td>${esc(minimum)}</td><td>${esc(evidence)}</td><td>${esc(describe(key,name))}</td></tr>`;
 }).join("");
 $("methodAuditRows").innerHTML=html;
}

function renderPerformanceVisuals(list){
 renderPerformanceTrend(list);
 const comparison=renderPerformanceComparison(list);
 renderPerformanceConfusion(list);
 renderPerformanceReliability(list);
 renderPerformanceScoreErrors(list);
 renderPerformanceOverUnder(list);
 renderPerformanceConfidence(list);
 renderPerformanceWalkForward();
 renderPerformanceOddsClusters(list);
 renderPerformanceMethodAudit(comparison,list);
}
function oddsSampleRecords(){
 return uniqueByFixture(records.filter(r=>r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway)&&oddsFeatures(r).length===3&&oddsFeatures(r).every(v=>Number.isFinite(v)&&v>0&&v<=1)));
}
function renderOddsTree(side,target){
 const out=$("patternOutput"),training=oddsSampleRecords(),index={home:0,draw:1,away:2}[side],label={home:"Home Win",draw:"Draw",away:"Away Win"}[side];
 if(!training.length){out.innerHTML='<div class="empty-state">Belum ada hasil pertandingan tervalidasi dengan odds lengkap untuk OddsTree.</div>';return;}
 const ranked=training.map(r=>({r,odd:oddsRawTriplet(r)[index]})).filter(x=>Number.isFinite(x.odd)).map(x=>({...x,d:Math.abs(x.odd-target)})).sort((a,b)=>a.d-b.d);
 const inBand=ranked.filter(x=>x.d<=.05),cohort=inBand.length?inBand:ranked.slice(0,5),topFive=ranked.slice(0,5);
 const counts=[0,0,0];cohort.forEach(({r})=>counts[outcomeIndex(r)]++);
 const denom=cohort.length||1,labels=["Home Win","Draw","Away Win"];
 const cards=labels.map((name,i)=>`<div class="probability-card"><span>${name.toUpperCase()}</span><b>${pct(counts[i]/denom)}</b><small>${counts[i]} dari ${cohort.length} pertandingan</small></div>`).join("");
 const rows=topFive.map(({r,odd,d})=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td><b>${score(r.actualFtHome,r.actualFtAway)}</b></td><td>${outcomeName(outcomeIndex(r))}</td><td>${odd.toFixed(2)}</td><td>${d.toFixed(3)}</td></tr>`).join("");
 out.innerHTML=`<h5>OddsTree · pencarian odds ${esc(label)}</h5><p class="small text-secondary">Pencarian hanya membandingkan odds ${esc(label)}; nilai odds draw dan sisi lain boleh berbeda. Seluruh sumber adalah record tervalidasi dengan skor FT lengkap.</p><div class="alert alert-light border"><b>Odds yang dicari:</b> ${target.toFixed(2)} · <b>${inBand.length}</b> data dalam toleransi ±0.05${inBand.length?"":"; tidak ada pada rentang itu, jadi kecenderungan memakai lima tetangga terdekat."}</div><div class="probability-grid">${cards}</div><p class="small text-secondary">Persentase hasil adalah frekuensi pada ${cohort.length} record kelompok pencarian, bukan akurasi prediksi atau jaminan hasil.</p><div class="table-responsive"><table class="table"><thead><tr><th>Tanggal</th><th>Pertandingan</th><th>Odds H/D/A</th><th>Skor aktual FT</th><th>Hasil</th><th>Odds ${esc(label)}</th><th>Selisih odds</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function renderQuality(){
 const validated=records.filter(r=>r.status==="validated"),eligible=evaluationRecords(),dupeMap=new Map();
 records.forEach(r=>{const key=fixtureKey(r);if(key)dupeMap.set(key,(dupeMap.get(key)||0)+1);});
 const duplicates=[...dupeMap.values()].reduce((sum,count)=>sum+Math.max(0,count-1),0);
 const missingFt=validated.filter(r=>!hasCompleteFt(r)).length;
 const missingHt=validated.filter(r=>!validScorePair(r.predHtHome,r.predHtAway)||!validScorePair(r.actualHtHome,r.actualHtAway)).length;
 const badOdds=records.filter(r=>![r.oddHome,r.oddDraw,r.oddAway].every(v=>Number.isFinite(Number(v))&&Number(v)>1)).length;
 $("qualityTotal").textContent=records.length;$("qualityValidated").textContent=validated.length;$("qualityEligible").textContent=eligible.length;$("qualityDuplicates").textContent=duplicates;
 const snapshots=records.map(r=>({r,s:snapshotFor(r)}));
 const missingSnapshot=snapshots.filter(x=>!x.s).length;
 const badProb=snapshots.filter(({s})=>s&&[s.oneXtwo?.home,s.oneXtwo?.draw,s.oneXtwo?.away].some(v=>!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1)).length;
 const badDistribution=snapshots.filter(({s})=>s&&Array.isArray(s.ft?.distribution)&&Math.abs(s.ft.distribution.reduce((sum,x)=>sum+Number(Array.isArray(x)?x[2]:(x.p||0)),0)-1)>.001).length;
 const badTop5=snapshots.filter(({s})=>{if(!s)return false;const a=s.ft?.top5||[],keys=a.map(x=>`${x.home}-${x.away}`);return new Set(keys).size!==keys.length||a.some((x,i)=>i>0&&Number(a[i-1].p)<Number(x.p));}).length;
 const badTotal=snapshots.filter(({r,s})=>s&&Number(s.totalGoals?.main)!==Number(r.predFtHome)+Number(r.predFtAway)).length;
 const badNeighbor=snapshots.filter(({s})=>s&&(!Number.isInteger(Number(s.knn?.neighborCount))||Number(s.knn.neighborCount)<0||Number(s.knn.neighborCount)>25)).length;
 $("qualityRows").innerHTML=[
  ["Validasi FT lengkap",eligible.length,"Tervalidasi, skor prediksi FT dan aktual FT lengkap; sudah dihitung unik."],
  ["Validasi FT belum lengkap",missingFt,"Tidak masuk evaluasi akurasi FT sampai seluruh skor FT tersedia."],
  ["Validasi HT belum lengkap",missingHt,"Tidak memengaruhi indikator akurasi FT."],
  ["Odds tidak lengkap/tidak valid",badOdds,"Perlu diperiksa jika record digunakan sebagai sampel odds."],
  ["Snapshot belum tersedia",missingSnapshot,"Arsip lama tidak direkonstruksi; data historis tetap apa adanya."],
  ["Probabilitas 1X2 tidak valid",badProb,"Memeriksa nilai 1X2 pada rentang 0–1."],
  ["Distribusi FT tidak konsisten",badDistribution,"Memeriksa jumlah massa distribusi mendekati 1."],
  ["Top 5 duplikat/tidak berurutan",badTop5,"Memeriksa skor duplikat dan urutan probabilitas menurun."],
  ["Total gol tidak konsisten",badTotal,"Total harus sama dengan gol Home + gol Away."],
  ["Jumlah tetangga KNN tidak valid",badNeighbor,"Jumlah tetangga snapshot harus 0 sampai 25."],
  ["Record duplikat hari yang sama",duplicates,"Kunci: tanggal kickoff + tim Home + tim Away. Tidak ada record yang dihapus."]
 ].map(row=>`<tr><td>${row[0]}</td><td><b>${row[1]}</b></td><td>${row[2]}</td></tr>`).join("");
}

function rowCells(r,includeActual=false){return `<td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td><b>${score(r.predFtHome,r.predFtAway)}</b></td>${includeActual?`<td>${r.status==="validated"?score(r.actualFtHome,r.actualFtAway):"—"}</td>`:""}<td>${statusBadge(r)}</td>`;}
function renderLatest(){const list=[...records].sort(newestFirst).slice(0,6);$("latestRows").innerHTML=list.length?list.map(r=>`<tr>${rowCells(r)}</tr>`).join(""):`<tr><td colspan="6" class="empty-state">Belum ada prediksi.</td></tr>`;}
function parseJsonField(value,fallback=null){try{return value?JSON.parse(value):fallback;}catch(e){return fallback;}}
function snapshotFor(r){return parseJsonField(r.projectionSnapshot,null);}
function archivedScores(r,key,legacyKey){const snap=snapshotFor(r);const arr=snap?.[key]?.top5||parseJsonField(r[legacyKey],[]);return Array.isArray(arr)?arr.filter(x=>x&&validScorePair(x.home,x.away)&&Number.isFinite(Number(x.p))).slice(0,5):[];}
function reportDetail(r){
 const snap=snapshotFor(r),missing="Data belum tersedia pada arsip prediksi ini.";
 const one=snap?.oneXtwo,ht=archivedScores(r,"ht","top5Ht"),ft=archivedScores(r,"ft","top5Ft"),distribution=snap?.ft?.distribution;
 const cards=[["Home Win",one?.home??r.pHome],["Draw",one?.draw??r.pDraw],["Away Win",one?.away??r.pAway]].map(([label,value])=>`<div class="report-prob-card"><span>${label}</span><b>${Number.isFinite(Number(value))?pct(Number(value)):"—"}</b></div>`).join("");
 const scoreRows=(items)=>items.length?items.map((x,i)=>`<div class="report-score-row"><span class="report-score-rank">${i+1}</span><b>${score(x.home,x.away)}</b><span class="report-score-bar"><i style="width:${Math.max(2,Math.min(100,x.p*100))}%"></i></span><strong>${pct(x.p)}</strong></div>`).join(""):`<p class="small text-secondary">${missing}</p>`;
 const asian=snap?.asianTotal,settleText=(d,side)=>d?`${pct(d[side].fullWin)} / ${pct(d[side].halfWin)} / ${pct(d[side].push)} / ${pct(d[side].halfLoss)} / ${pct(d[side].fullLoss)}`:missing,lines=TOTAL_LINES.map(line=>{const m=asian?.model?.[line],k=asian?.knn?.[line];return `<tr><td>${line.toFixed(2)}</td><td>${settleText(m,"over")}</td><td>${settleText(m,"under")}</td><td>${settleText(k,"over")}</td><td>${settleText(k,"under")}</td></tr>`}).join("");
 const distRows=Array.isArray(distribution)?distribution.map(x=>Array.isArray(x)?{home:x[0],away:x[1],p:x[2]}:x).sort((a,b)=>Number(b.p)-Number(a.p)).slice(0,5).map(item=>`<tr><td>${score(item.home,item.away)}</td><td>${pct(item.p)}</td><td>${totalGoals(item.home,item.away)}</td></tr>`).join(""):`<tr><td colspan="3">${missing}</td></tr>`;
 return `<div class="report-detail-grid">
 <section class="report-detail-block"><span class="eyebrow">PROBABILITAS 1X2 TERSIMPAN</span><div class="report-prob-grid">${cards}</div><p class="small">Prediksi HT utama: <b>${snap?.ht?.main?score(snap.ht.main.home,snap.ht.main.away):score(r.predHtHome,r.predHtAway)}</b></p><span class="eyebrow">TOP 5 HT</span>${scoreRows(ht)}</section>
 <section class="report-detail-block"><span class="eyebrow">TOP 5 SKOR FT</span>${scoreRows(ft)}<p class="small">Prediksi FT utama: <b>${snap?.ft?.main?score(snap.ft.main.home,snap.ft.main.away):score(r.predFtHome,r.predFtAway)}</b></p><span class="eyebrow">DISTRIBUSI FT MODEL · TOP 5</span><div class="table-responsive"><table class="table"><thead><tr><th>Skor</th><th>Probabilitas</th><th>Total gol</th></tr></thead><tbody>${distRows}</tbody></table></div><p class="small text-secondary mb-0">Skor lainnya tetap tersedia dalam distribusi model untuk perhitungan probabilitas, tetapi tidak ditampilkan di detail.</p></section>
 <section class="report-detail-block report-meta"><span class="eyebrow">SNAPSHOT PREDIKSI</span><div><span>Kelas Odds H / X / 2</span><b>${esc(snap?.odds?.cluster||oddsClusterClass(r.oddHome,r.oddDraw,r.oddAway)||missing)}</b></div><div><span>Tanggal prediksi</span><b>${esc(snap?.createdAt||r.createdAt||"—")}</b></div><div><span>Total gol FT utama</span><b>${snap?.totalGoals?.main??r.predictedTotalGoals??missing}</b></div><div><span>KNN tetangga valid</span><b>${snap?.knn?.neighborCount??r.knnNeighborCount??missing}/25 scored-neighbors · K set 5–51</b></div><div><span>Over/Under signal</span><b>${esc(snap?.overUnder?.signal||r.overUnderSignal||missing)}</b></div><div><span>Confidence</span><b>${r.confidence!==""&&r.confidence!=null?esc(r.confidence)+"/100":missing}</b></div><div><span>Metode</span><b>${esc(snap?.method||r.method||"—")}</b></div><div><span>Versi</span><b>${esc(snap?.projectionVersion||r.projectionVersion||missing)}</b></div><div><span>Skor aktual FT</span><b>${r.status==="validated"&&validScorePair(r.actualFtHome,r.actualFtAway)?score(r.actualFtHome,r.actualFtAway):"Belum divalidasi"}</b></div></section>
 </div><section class="report-detail-block mt-3"><span class="eyebrow">ASIAN TOTAL SETTLEMENT</span><p class="small text-secondary">Urutan probabilitas pada setiap sisi: menang penuh / setengah menang / push / setengah kalah / kalah penuh. Snapshot KNN tersimpan terpisah dari model FT.</p><div class="table-responsive"><table class="table"><thead><tr><th>Garis</th><th>Model · Over</th><th>Model · Under</th><th>KNN · Over</th><th>KNN · Under</th></tr></thead><tbody>${lines}</tbody></table></div></section>`;
}
function renderReports(){
 const q=($("reportSearch")?.value||"").toLowerCase(),filter=$("reportFilter")?.value||"all";
 const list=[...records].sort(newestFirst).filter(r=>(filter==="all"||r.status===filter)&&(`${r.homeTeam} ${r.awayTeam} ${r.status}`).toLowerCase().includes(q));
 $("reportRows").innerHTML=list.length?list.map(r=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${[r.oddHome,r.oddDraw,r.oddAway].map(v=>Number.isFinite(Number(v))?Number(v).toFixed(2):"—").join(" / ")}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td><b>${score(r.predFtHome,r.predFtAway)}</b></td><td>${r.status==="validated"?score(r.actualFtHome,r.actualFtAway):"—"}</td><td>${statusBadge(r)}</td><td><button class="btn btn-sm btn-outline-primary report-detail-toggle" type="button" data-report-toggle="${esc(r.id)}" aria-expanded="false"><i class="bi bi-chevron-down"></i> Lihat detail</button></td></tr><tr class="report-detail-row d-none" data-detail-for="${esc(r.id)}"><td colspan="8">${reportDetail(r)}</td></tr>`).join(""):`<tr><td colspan="8" class="empty-state">Tidak ada data yang cocok.</td></tr>`;
}
function renderValidation(){const q=($("validationSearch")?.value||"").toLowerCase(),list=[...records].filter(r=>r.status!=="validated"&&(`${r.homeTeam} ${r.awayTeam}`).toLowerCase().includes(q)).sort(newestFirst);$("validationList").innerHTML=list.length?list.map(r=>`<div class="validation-item"><div><b>${matchName(r)}</b><small>${fmtDate(r.matchDate)} · Prediksi HT ${score(r.predHtHome,r.predHtAway)} · FT ${score(r.predFtHome,r.predFtAway)}</small><small>Odds: ${formatOdds(r)}</small></div><button class="btn btn-primary btn-sm" onclick="openValidation('${r.id}')"><i class="bi bi-check2"></i> Validasi skor</button></div>`).join(""):`<div class="empty-state">Tidak ada prediksi yang menunggu validasi.</div>`;}
function renderResults(){const list=evaluationRecords().sort(newestFirst);let ht=0,htN=0,ft=0,error=0;list.forEach(r=>{if(validScorePair(r.predHtHome,r.predHtAway)&&validScorePair(r.actualHtHome,r.actualHtAway)){htN++;if(+r.predHtHome===+r.actualHtHome&&+r.predHtAway===+r.actualHtAway)ht++;}if(+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway)ft++;error+=Math.abs(+r.predFtHome-+r.actualFtHome)+Math.abs(+r.predFtAway-+r.actualFtAway);});$("htExact").textContent=htN?ht:"—";$("ftExact").textContent=ft;$("avgError").textContent=list.length?(error/list.length).toFixed(2):"—";let logLoss=0,brier=0,mae=0,top5=0,top5n=0;list.forEach(r=>{const p=[+r.pHome,+r.pDraw,+r.pAway].map(v=>Math.max(1e-6,Math.min(1-1e-6,v))),y=outcomeIndex(r);logLoss-=Math.log(p[y]);brier+=p.reduce((sum,v,i)=>sum+Math.pow(v-(i===y?1:0),2),0);mae+=(Math.abs(+r.predFtHome-+r.actualFtHome)+Math.abs(+r.predFtAway-+r.actualFtAway))/2;try{const top=JSON.parse(r.top5Ft||"[]");if(top.length){top5n++;if(top.some(x=>+x.home===+r.actualFtHome&&+x.away===+r.actualFtAway))top5++;}}catch(e){}});$("metricLogLoss").textContent=list.length?(logLoss/list.length).toFixed(3):"—";$("metricBrier").textContent=list.length?(brier/list.length).toFixed(3):"—";$("metricMae").textContent=list.length?(mae/list.length).toFixed(2):"—";$("metricTop5").textContent=top5n?(top5/top5n*100).toFixed(1)+"%":"—";$("resultRows").innerHTML=list.length?list.map(r=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td>${score(r.actualHtHome,r.actualHtAway)}</td><td>${score(r.predFtHome,r.predFtAway)}</td><td><b>${score(r.actualFtHome,r.actualFtAway)}</b></td><td>${+r.predFtHome===+r.actualFtHome&&+r.predFtAway===+r.actualFtAway?'<span class="text-success">FT tepat</span>':'<span class="text-secondary">Belum tepat</span>'}</td></tr>`).join(""):`<tr><td colspan="7" class="empty-state">Belum ada hasil tervalidasi.</td></tr>`;}
function renderDataset(){const q=($("datasetSearch")?.value||"").toLowerCase(),list=[...records].sort(newestFirst).filter(r=>`${r.id} ${r.homeTeam} ${r.awayTeam} ${r.matchDate}`.toLowerCase().includes(q));$("datasetCount").textContent=`${list.length} data`;$("datasetRows").innerHTML=list.length?list.map(r=>`<tr><td>${esc(r.id)}</td><td>${fmtDate(r.createdAt)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td>${score(r.predHtHome,r.predHtAway)}</td><td>${score(r.predFtHome,r.predFtAway)}</td><td>${r.status==="validated"?score(r.actualHtHome,r.actualHtAway):"—"}</td><td>${r.status==="validated"?score(r.actualFtHome,r.actualFtAway):"—"}</td><td>${statusBadge(r)}</td><td><button class="action-btn" title="Edit hasil" onclick="editRecord('${r.id}')"><i class="bi bi-pencil"></i></button> <button class="action-btn danger" title="Hapus" onclick="deleteRecord('${r.id}')"><i class="bi bi-trash"></i></button></td></tr>`).join(""):`<tr><td colspan="10" class="empty-state">Dataset kosong.</td></tr>`;}
function renderOddsReview(){
 const out=$("oddsReviewOutput");if(!out)return;
 const inputs=["reviewHome","reviewDraw","reviewAway"].map(id=>Number($(id).value));
 if(inputs.some(v=>!Number.isFinite(v)||v<=1))return;
 const market=normalizedOdds(...inputs);
 const matches=oddsSampleRecords()
   .map(r=>({r,d:distance(market,oddsFeatures(r))})).sort((a,b)=>a.d-b.d).slice(0,25);
 const historical=[.5,.5,.5];let histN=0;
 matches.forEach(({r,d})=>{const w=1/(d*d+.0025);historical[outcomeIndex(r)]+=w;histN+=w;});
 const histTotal=historical.reduce((a,b)=>a+b,0),histProb=historical.map(v=>v/histTotal);
 const prediction=learnPredict(market),model=prediction.oneXtwo,classification=smartOddsClassification(inputs,oddsSampleRecords(),.05);
 const names=["Home","Draw","Away"],pct=n=>(n*100).toFixed(1)+"%";
 const deltas=model.map((v,i)=>v-market[i]);
 const bias=deltas.map((v,i)=>Math.abs(v)>=.08?`${names[i]} ${v>0?"lebih tinggi":"lebih rendah"} ${pct(Math.abs(v))} dari pasar`:null).filter(Boolean);
 const valueRows=names.map((name,i)=>({name,odds:inputs[i],market:market[i],model:model[i],fair:1/Math.max(model[i],1e-9),edge:model[i]-market[i],ev:model[i]*inputs[i]-1}));
 const valueHtml=valueRows.map(x=>`<tr><td>${x.name}</td><td>${x.odds.toFixed(2)}</td><td>${pct(x.market)}</td><td><b>${pct(x.model)}</b></td><td>${x.fair.toFixed(2)}</td><td>${x.edge>=0?"+":""}${pct(x.edge)}</td><td>${(x.ev*100).toFixed(1)}%</td></tr>`).join("");
 const histHtml=names.map((n,i)=>`<div class="probability-card"><span>HISTORIS ${n.toUpperCase()}</span><b>${pct(histProb[i])}</b></div>`).join("");
 const sampleRows=matches.length?matches.map(({r,d})=>`<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td><b>${score(r.actualFtHome,r.actualFtAway)}</b></td><td>${d.toFixed(4)}</td></tr>`).join(""):`<tr><td colspan="5" class="empty-state">Belum ada sampel historis tervalidasi.</td></tr>`;
 out.innerHTML=`<h5>Market Bias & Value Review</h5>
 <p class="small text-secondary">Perbandingan pasar, hasil historis serupa, dan estimasi model. Bukan jaminan hasil atau rekomendasi taruhan.</p>
 <h6 class="mt-3">Probabilitas pasar vs model</h6>
 <div class="probability-grid">${names.map((n,i)=>`<div class="probability-card"><span>${n.toUpperCase()} · PASAR</span><b>${pct(market[i])}</b><small>Model: ${pct(model[i])}</small></div>`).join("")}</div>
 <h6 class="mt-3">Distribusi historis nearest KNN (${matches.length} pertandingan)</h6><div class="probability-grid">${histHtml}</div>
 <div class="alert alert-light border mt-2"><b>Smart Odds Classification:</b> ${classification.n} data odds serupa pada posisi H/D/A (toleransi ±0.05, favorit wajib sama). Kelompok hasil: Home ${pct(classification.prob[0])} · Draw ${pct(classification.prob[1])} · Away ${pct(classification.prob[2])}. Confidence dukungan kelompok ${classification.confidence}/100.</div>
 <p class="small text-secondary">KNN multi-K diuji pada ${prediction.knnBacktest.sample} target historis. Kandidat K ${prediction.knnKValues.join(", ")}; K terbaik Brier ${prediction.knnBacktest.bestK.join(", ")||"belum tersedia"}. Prediksi model, Pattern Analyzer, dan Odds Review mengambil records eligible yang sama.</p>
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
$("reportRows").addEventListener("click",e=>{const button=e.target.closest("[data-report-toggle]");if(!button)return;const id=button.getAttribute("data-report-toggle"),detail=[...$("reportRows").querySelectorAll("[data-detail-for]")].find(row=>row.getAttribute("data-detail-for")===id);if(!detail)return;const opening=detail.classList.contains("d-none");detail.classList.toggle("d-none",!opening);button.setAttribute("aria-expanded",String(opening));button.innerHTML=opening?'<i class="bi bi-chevron-up"></i> Tutup detail':'<i class="bi bi-chevron-down"></i> Lihat detail';});
["reportSearch","reportFilter","validationSearch","datasetSearch"].forEach(id=>$(id).addEventListener(id==="reportFilter"?"change":"input",renderAll));
["perfStartDate","perfEndDate","perfOutcomeFilter","perfOverUnderFilter","perfTrendGranularity","perfMetricSelect","perfMinSamples"].forEach(id=>$(id).addEventListener(id==="perfMinSamples"?"input":"change",renderPerformance));
$("perfFilterReset").addEventListener("click",()=>{$("perfStartDate").value="";$("perfEndDate").value="";$("perfOutcomeFilter").value="all";$("perfOverUnderFilter").value="all";$("perfTrendGranularity").value="month";$("perfMetricSelect").value="accuracy";$("perfMinSamples").value="3";renderPerformance();});
$("perfOddsSearchBtn").addEventListener("click",()=>renderPerformanceOddsClusters(performanceFilteredRecords(evaluationRecords())));
$("refreshBtn").addEventListener("click",loadData);
$("patternSearchBtn").addEventListener("click",()=>{const side=$("patternSide").value,target=parseNumeric($("patternOddsValue").value);if(!["home","draw","away"].includes(side))return notify("Pilih odds Home, Draw, atau Away yang valid.");if(target===null||target<=1)return notify("Masukkan odds yang lebih besar dari 1.00.");renderOddsTree(side,target);});
showApp();
$("exportBtn").addEventListener("click",()=>{const cols=["id","createdAt","matchDate","homeTeam","awayTeam","oddHome","oddDraw","oddAway","predHtHome","predHtAway","predFtHome","predFtAway","actualHtHome","actualHtAway","actualFtHome","actualFtAway","status"];const csv=[cols.join(","),...records.map(r=>cols.map(k=>`"${String(r[k]??"").replace(/"/g,'""')}"`).join(","))].join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));a.download="q-lay-dataset.csv";a.click();URL.revokeObjectURL(a.href);});

/* ============================================================
   Q-LAY PROBABILITY — DATA-DRIVEN LEARNING ENGINE
   Version: 3.0
   Scope:
   - Historical validated data from the existing API only
   - No synthetic or supplemental learning records
   - Adaptive KNN + Boosted Trees + Empirical Score Learning
   - No fixed Home/Away/Favorite preference
   ============================================================ */

const QLAY_LEARNING_VERSION = "4.0-online-validation-calibration";

/* ============================================================
   1. DATA VALIDATION
   ============================================================ */

function qlayHasValidOdds(r) {
  const odds = oddsRawTriplet(r);

  return odds.length === 3 &&
    odds.every(v =>
      Number.isFinite(v) &&
      v > 1 &&
      v < 1000
    );
}

function qlayHasActualResult(r) {
  return String(r.status || "").toLowerCase() === "validated" &&
    validScorePair(r.actualFtHome, r.actualFtAway);
}

function qlayLearningRecords() {
  const eligible = records.filter(r =>
    qlayHasActualResult(r) &&
    qlayHasValidOdds(r)
  );

  return uniqueByFixture(eligible);
}


/*
 * Override original learning source.
 * All eligible validated records are used.
 */
function learningSampleRecords() {
  return qlayLearningRecords();
}

function oddsSampleRecords() {
  return qlayLearningRecords();
}


/* ============================================================
   2. BETTER ODDS FEATURES
   ============================================================ */

function oddsFeatures(r) {
  const raw = oddsRawTriplet(r);

  if (
    raw.length !== 3 ||
    raw.some(v => !Number.isFinite(v) || v <= 1 || v >= 1000)
  ) {
    return [];
  }

  const inverse = raw.map(v => 1 / v);
  const sum = inverse.reduce((a, b) => a + b, 0);

  if (!sum || !Number.isFinite(sum)) return [];

  return inverse.map(v => v / sum);
}


/*
 * Additional market structure features.
 * The model does not automatically favor Home or Away.
 */
function qlayAdvancedFeatures(odds) {
  const [h, d, a] = odds;

  const sorted = [...odds].sort((x, y) => y - x);

  return [
    h,
    d,
    a,

    h - a,
    h - d,
    d - a,

    Math.max(...odds),
    Math.min(...odds),

    sorted[0] - sorted[1],
    sorted[1] - sorted[2],

    Math.abs(h - a),
    Math.abs(h - d),
    Math.abs(d - a),

    h / Math.max(a, 0.0001),
    d / Math.max(Math.max(h, a), 0.0001)
  ];
}


/* ============================================================
   3. ADAPTIVE HISTORICAL WEIGHTING
   ============================================================ */

function qlayHistoricalWeight(distanceValue, bandwidth = 0.20) {
  const d = Math.max(0, Number(distanceValue) || 0);

  return Math.exp(
    -(d * d) / (2 * bandwidth * bandwidth)
  ) + 0.000001;
}

function qlayAllNeighbors(targetOdds, training) {
  if (!Array.isArray(training) || training.length < 30) return [];
  return training
    .map(r => ({
      r,
      d: distance(targetOdds, oddsFeatures(r))
    }))
    .filter(x => Number.isFinite(x.d))
    .sort((a, b) => a.d - b.d);
}


/*
 * All historical observations contribute.
 * Nearby matches receive greater weight.
 * No fixed outcome preference.
 */
function qlayWeightedOutcome(neighbors) {
  const counts = [0, 0, 0];
  let total = 0;

  const bandwidth = Math.max(
    0.035,
    Math.min(
      0.30,
      neighbors.length
        ? neighbors[Math.min(9, neighbors.length - 1)].d + 0.035
        : 0.20
    )
  );

  neighbors.forEach(({ r, d }) => {
    const w = qlayHistoricalWeight(d, bandwidth);

    counts[outcomeIndex(r)] += w;
    total += w;
  });

  if (!total) return {
    probabilities: [1 / 3, 1 / 3, 1 / 3],
    sample: 0
  };

  /*
   * Small symmetric smoothing prevents zero probabilities.
   * No Home, Draw or Away prior advantage.
   */
  const smoothing = Math.max(0.15, total * 0.025);

  const adjusted = counts.map(v => v + smoothing);
  const sum = adjusted.reduce((a, b) => a + b, 0);

  return {
    probabilities: adjusted.map(v => v / sum),
    sample: neighbors.length,
    bandwidth
  };
}

function qlayApplyTemperature(probabilities, temperature) {
  const safeTemperature=Math.max(0.5,Math.min(2,Number(temperature)||1));
  return softmax(probabilities.map(value=>Math.log(Math.max(value,1e-9))/safeTemperature));
}

function qlayFitMarketTemperature(training) {
  const samples=training.filter(r=>validScorePair(r.actualFtHome,r.actualFtAway)&&oddsFeatures(r).length===3);
  if(samples.length<30)return {temperature:1,rawTemperature:1,samples:samples.length,active:false,reason:"Minimum 30 validated FT samples required"};
  let best={loss:Infinity,temperature:1};
  for(let temperature=.65;temperature<=1.5001;temperature+=.025){
    let loss=0;
    samples.forEach(r=>{
      const calibrated=qlayApplyTemperature(oddsFeatures(r),temperature);
      loss-=Math.log(Math.max(1e-9,calibrated[outcomeIndex(r)]));
    });
    loss/=samples.length;
    if(loss<best.loss)best={loss,temperature};
  }
  const support=samples.length/(samples.length+25);
  const temperature=Math.exp(Math.log(best.temperature)*support);
  return {temperature,rawTemperature:best.temperature,samples:samples.length,loss:best.loss};
}


/* ============================================================
   4. LEARN ACTUAL SCORE DISTRIBUTION
   ============================================================ */

function qlayEmpiricalScores(neighbors, period = "ft") {
  const counts = new Map();

  let total = 0;
  let squaredWeightTotal = 0;
  let sampleCount = 0;

  const bandwidth = Math.max(
    0.035,
    Math.min(
      0.30,
      neighbors.length
        ? neighbors[Math.min(9, neighbors.length - 1)].d + 0.035
        : 0.20
    )
  );

  neighbors.forEach(({ r, d }) => {
    const home = period === "ht"
      ? r.actualHtHome
      : r.actualFtHome;

    const away = period === "ht"
      ? r.actualHtAway
      : r.actualFtAway;

    if (!validScorePair(home, away)) return;

    const h = Number(home);
    const a = Number(away);

    const weight = qlayHistoricalWeight(d, bandwidth);

    const key = `${h}-${a}`;

    counts.set(
      key,
      (counts.get(key) || 0) + weight
    );

    total += weight;
    squaredWeightTotal += weight * weight;
    sampleCount++;
  });

  return {
    counts,
    total,
    sampleCount,
    effectiveSampleSize: squaredWeightTotal
      ? total * total / squaredWeightTotal
      : 0
  };
}


/*
 * Merge the empirical historical score distribution
 * with a statistical Poisson distribution.
 *
 * Empirical influence increases with locally weighted score evidence.
 */
function qlayScoreDistribution(poissonRows, empirical) {
  if (!empirical.total || (empirical.sampleCount || 0) < 10) return poissonRows;

  const empiricalEvidence = Math.min(
    empirical.effectiveSampleSize,
    empirical.total
  );
  const empiricalStrength = Math.min(
    0.85,
    empiricalEvidence / (empiricalEvidence + 12)
  );

  const base = new Map(
    poissonRows.map(x => [
      `${x.home}-${x.away}`,
      x.p
    ])
  );

  const keys = new Set([
    ...base.keys(),
    ...empirical.counts.keys()
  ]);

  const output = [];

  keys.forEach(key => {
    const [home, away] = key.split("-").map(Number);

    const pBase = base.get(key) || 0;

    const pHistorical =
      (empirical.counts.get(key) || 0) /
      empirical.total;

    const p =
      pBase * (1 - empiricalStrength) +
      pHistorical * empiricalStrength;

    output.push({ home, away, p });
  });

  const sum = output.reduce((s, x) => s + x.p, 0) || 1;

  output.forEach(x => x.p /= sum);

  return output.sort((a, b) => b.p - a.p);
}

function qlayBlendScoreDistributions(base, classSpecific, share) {
  if (!classSpecific.length || share <= 0) return base;
  const probabilities = new Map(
    base.map(x => [`${x.home}-${x.away}`, x.p * (1 - share)])
  );
  classSpecific.forEach(x => {
    const key = `${x.home}-${x.away}`;
    probabilities.set(key, (probabilities.get(key) || 0) + x.p * share);
  });
  const output = [...probabilities.entries()].map(([key, p]) => {
    const [home, away] = key.split("-").map(Number);
    return { home, away, p };
  });
  const total = output.reduce((sum, x) => sum + x.p, 0) || 1;
  output.forEach(x => x.p /= total);
  return output.sort((a, b) => b.p - a.p);
}

function qlayReconcileScoreOutcomes(distribution, targetOutcomes) {
  const current=outcomeProb(distribution),output=distribution.map(row=>{
    const outcome=row.home>row.away?0:row.home===row.away?1:2;
    return {...row,p:current[outcome]>0?row.p*targetOutcomes[outcome]/current[outcome]:0};
  });
  const total=output.reduce((sum,row)=>sum+row.p,0);
  if(!total)return distribution;
  output.forEach(row=>row.p/=total);
  return output.sort((a,b)=>b.p-a.p);
}


/* ============================================================
   5. LEARN GOAL RATES FROM HISTORICAL DATA
   ============================================================ */

function qlayLearnGoalRates(neighbors, marketOdds, period = "ft") {
  const fitted = fitGoalRates(marketOdds);
  const implied = period === "ht"
    ? { home:fitted.home*0.44, away:fitted.away*0.44 }
    : fitted;

  let homeSum = 0;
  let awaySum = 0;
  let weightSum = 0;
  let squaredWeightSum = 0;
  const scoreNeighbors=neighbors.filter(({r})=>validScorePair(
    period==="ht"?r.actualHtHome:r.actualFtHome,
    period==="ht"?r.actualHtAway:r.actualFtAway
  ));
  const bandwidth=Math.max(0.035,Math.min(0.30,
    scoreNeighbors.length?scoreNeighbors[Math.min(9,scoreNeighbors.length-1)].d+0.035:0.20
  ));

  scoreNeighbors.forEach(({ r, d }) => {
    const observedHome=period==="ht"?r.actualHtHome:r.actualFtHome;
    const observedAway=period==="ht"?r.actualHtAway:r.actualFtAway;

    const weight = qlayHistoricalWeight(d, bandwidth);

    homeSum += Number(observedHome) * weight;
    awaySum += Number(observedAway) * weight;

    weightSum += weight;
    squaredWeightSum += weight * weight;
  });

  if (!weightSum) return implied;

  const empiricalHome = homeSum / weightSum;
  const empiricalAway = awaySum / weightSum;
  const effectiveSamples=squaredWeightSum?weightSum*weightSum/squaredWeightSum:0;
  const support=Math.min(effectiveSamples,weightSum);
  const strength=Math.min(0.70,support/(support+5));

  return {
    home: Math.max(
      0.10,
      Math.min(
        6,
        implied.home * (1 - strength) +
        empiricalHome * strength
      )
    ),

    away: Math.max(
      0.10,
      Math.min(
        6,
        implied.away * (1 - strength) +
        empiricalAway * strength
      )
    )
  };
}

function qlayApplyValidatedScoreCorrections(rates, neighbors, period) {
  const pairs = (neighbors || []).filter(({ r }) => validScorePair(
    period === "ht" ? r.predHtHome : r.predFtHome,
    period === "ht" ? r.predHtAway : r.predFtAway
  ) && validScorePair(
    period === "ht" ? r.actualHtHome : r.actualFtHome,
    period === "ht" ? r.actualHtAway : r.actualFtAway
  ));
  if (!pairs.length) return { ...rates, correction: { samples: 0, home: 0, away: 0 } };

  const bandwidth = Math.max(0.035, Math.min(0.30, pairs[Math.min(9, pairs.length - 1)].d + 0.035));
  let total = 0, squared = 0, homeDelta = 0, awayDelta = 0;
  pairs.forEach(({ r, d }) => {
    const weight = qlayHistoricalWeight(d, bandwidth);
    homeDelta += (Number(period === "ht" ? r.actualHtHome : r.actualFtHome) -
      Number(period === "ht" ? r.predHtHome : r.predFtHome)) * weight;
    awayDelta += (Number(period === "ht" ? r.actualHtAway : r.actualFtAway) -
      Number(period === "ht" ? r.predHtAway : r.predFtAway)) * weight;
    total += weight;
    squared += weight * weight;
  });

  const effective = squared ? total * total / squared : 0;
  const shrink = Math.min(0.6, effective / (effective + 8));
  const homeCorrection = Math.max(-1.5, Math.min(1.5, homeDelta / total * shrink));
  const awayCorrection = Math.max(-1.5, Math.min(1.5, awayDelta / total * shrink));
  return {
    home: Math.max(0.1, Math.min(6, rates.home + homeCorrection)),
    away: Math.max(0.1, Math.min(6, rates.away + awayCorrection)),
    correction: { samples: pairs.length, home: homeCorrection, away: awayCorrection }
  };
}


/* ============================================================
   6. IMPROVED WALK-FORWARD BACKTEST
   ============================================================ */

function qlayWalkForwardBacktest(training) {
  const ordered = training
    .filter(r =>
      qlayHasValidOdds(r) &&
      validScorePair(r.actualFtHome, r.actualFtAway) &&
      forecastTimestamp(r)
    )
    .sort((a, b) =>
      forecastTimestamp(a).localeCompare(forecastTimestamp(b))
    );
  const targetFixtures=new Set();
  const usable=ordered.filter(record=>{
    const key=fixtureKey(record)||`id:${String(record.id??"")}`;
    if(!key||targetFixtures.has(key))return false;
    targetFixtures.add(key);
    return true;
  });

  const metrics = KNN_K_VALUES.map(k => ({
    k,
    brier: 0,
    logLoss: 0,
    accuracy: 0,
    n: 0
  }));

  const benchmarks={
    market:{key:"market",label:"Implied odds",correct:0,brier:0,logLoss:0,n:0},
    calibrated:{key:"calibrated",label:"Online temperature calibration",correct:0,brier:0,logLoss:0,n:0},
    knn25:{key:"knn25",label:"KNN K=25",correct:0,brier:0,logLoss:0,n:0},
    logistic:{key:"logistic",label:"Multinomial Logistic · walk-forward",correct:0,brier:0,logLoss:0,n:0},
    boosted:{key:"boosted",label:"Gradient Boosting stumps · walk-forward",correct:0,brier:0,logLoss:0,n:0}
  };
  const start = Math.max(0, usable.length - 150);
  let maxPriorSamples=0;
  const addBenchmark=(metric,probabilities,actual)=>{
    if(!Array.isArray(probabilities)||probabilities.length!==3||probabilities.some(value=>!Number.isFinite(value)))return;
    if(probabilities.indexOf(Math.max(...probabilities))===actual)metric.correct++;
    metric.brier+=probabilities.reduce((sum,value,index)=>sum+Math.pow(value-(index===actual?1:0),2),0);
    metric.logLoss-=Math.log(Math.max(1e-9,probabilities[actual]));
    metric.n++;
  };

  for (let i = start; i < usable.length; i++) {
    const target = usable[i];
    const targetTime=forecastTimestamp(target);
    const targetKey=fixtureKey(target)||`id:${String(target.id??"")}`;
    const pool = uniqueByFixture(ordered.filter(r =>
      (fixtureKey(r)||`id:${String(r.id??"")}`)!==targetKey &&
      normalizedTimestamp(r.validatedAt) &&
      normalizedTimestamp(r.validatedAt) <= targetTime
    ));
    maxPriorSamples=Math.max(maxPriorSamples,pool.length);
    const targetOdds = oddsFeatures(target);
    const actual = outcomeIndex(target);
    const temperature=qlayFitMarketTemperature(pool).temperature;
    const market=targetOdds;
    const calibrated=qlayApplyTemperature(market,temperature);
    [market,calibrated].forEach((p,index)=>{
      const metric=benchmarks[index===0?"market":"calibrated"];
      if(p.indexOf(Math.max(...p))===actual)metric.correct++;
      metric.brier+=p.reduce((sum,value,j)=>sum+Math.pow(value-(j===actual?1:0),2),0);
      metric.logLoss-=Math.log(Math.max(1e-9,p[actual]));
      metric.n++;
    });

    if(pool.length>=DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES){
      const logistic=predictMultinomialLogistic(fitMultinomialLogistic(pool),targetOdds);
      const boosted=predictBoosted(fitBoostedStumps(pool,15),targetOdds);
      addBenchmark(benchmarks.logistic,logistic,actual);
      addBenchmark(benchmarks.boosted,boosted,actual);
    }

    if(pool.length<5)continue;
    const neighbors=qlayAllNeighbors(targetOdds,pool);
    const knn25=qlayWeightedOutcome(neighbors.slice(0,25)).probabilities;
    const knnMetric=benchmarks.knn25;
    if(knn25.indexOf(Math.max(...knn25))===actual)knnMetric.correct++;
    knnMetric.brier+=knn25.reduce((sum,value,j)=>sum+Math.pow(value-(j===actual?1:0),2),0);
    knnMetric.logLoss-=Math.log(Math.max(1e-9,knn25[actual]));
    knnMetric.n++;

    metrics.forEach(metric => {
      const k = Math.min(metric.k, neighbors.length);

      const selected = neighbors.slice(0, k);

      const result = qlayWeightedOutcome(selected);
      const p = result.probabilities;

      metric.brier += p.reduce(
        (sum, v, j) =>
          sum + Math.pow(v - (j === actual ? 1 : 0), 2),
        0
      );

      metric.logLoss -= Math.log(
        Math.max(0.0000001, p[actual])
      );

      if (p.indexOf(Math.max(...p)) === actual) {
        metric.accuracy++;
      }

      metric.n++;
    });
  }

  Object.values(benchmarks).forEach(metric=>{
    if(!metric||typeof metric!=="object"||!("brier" in metric))return;
    if(metric.n){
      metric.accuracy=metric.correct/metric.n;
      metric.brier/=metric.n;
      metric.logLoss/=metric.n;
    }else{
      metric.accuracy=null;
      metric.brier=null;
      metric.logLoss=null;
    }
  });
  metrics.forEach(m => {
    if (m.n) {
      m.brier /= m.n;
      m.logLoss /= m.n;
      m.accuracy /= m.n;
    } else {
      m.brier = 1;
      m.logLoss = 1.1;
      m.accuracy = 0;
    }
  });

  const available = metrics.filter(m => m.n > 0);

  const best = [...available]
    .sort((a, b) => a.brier - b.brier);

  const weights = metrics.map(m => {
    if (!m.n) return 0;

    return 1 / Math.max(0.01, m.brier);
  });

  const sum = weights.reduce((a, b) => a + b, 0);

  return {
    metrics,
    benchmarks:Object.values(benchmarks).filter(metric=>metric&&typeof metric==="object"&&"brier" in metric),
    maxPriorSamples,
    weights: sum
      ? weights.map(w => w / sum)
      : weights.map(() => 1 / weights.length),

    sample: metrics.reduce((max, m) => Math.max(max, m.n),0),

    bestK: best.slice(0, 3).map(x => x.k)
  };
}


/* ============================================================
   7. FINAL LEARNING ENGINE
   ============================================================ */

function learnPredict(odds, rawOdds = null, asOf = null) {
  const training = predictionTrainingRecords(asOf);

  if (!Array.isArray(odds) ||
      odds.length !== 3 ||
      odds.some(v => !Number.isFinite(v) || v <= 0)) {
    throw new Error("Fitur odds prediksi tidak valid.");
  }

  /*
   * Every eligible historical record is loaded.
   */
  const neighbors = qlayAllNeighbors(
    odds,
    training
  );
  const scoreOddsClass=Array.isArray(rawOdds)&&rawOdds.length===3
    ?oddsClusterClass(...rawOdds)
    :null;
  const sameClassNeighbors=scoreOddsClass
    ?neighbors.filter(({r})=>oddsClusterClass(...oddsRawTriplet(r))===scoreOddsClass)
    :[];

  /*
   * Keep the de-vigged market as the 1X2 anchor. Historical validated
   * outcomes only adjust its temperature, with stronger shrinkage on small samples.
   */
  const calibration=qlayFitMarketTemperature(training);
  const ensemble=qlayApplyTemperature(odds,calibration.temperature);
  const logisticModel=fitMultinomialLogistic(training);
  const logisticProbabilities=predictMultinomialLogistic(logisticModel,odds);
  const boostedModel=training.length>=DIAGNOSTIC_CLASSIFIER_MIN_SAMPLES
    ?fitBoostedStumps(training,15)
    :null;
  const boostedProbabilities=predictBoosted(boostedModel,odds);
  const dixonColes=fitDixonColes(training);

  const backtest = qlayWalkForwardBacktest(training);

  const multiK = multiKnnPrediction(
    odds,
    training,
    backtest
  );

  /*
   * Score-rate learning.
   */
  const ftRates = qlayApplyValidatedScoreCorrections(
    qlayLearnGoalRates(neighbors, ensemble, "ft"),
    neighbors,
    "ft"
  );
  const htRates = qlayApplyValidatedScoreCorrections(
    qlayLearnGoalRates(neighbors, ensemble, "ht"),
    neighbors,
    "ht"
  );
  const rates = ftRates;

  const poissonFt = scoreMatrix(
    rates.home,
    rates.away
  );

  const poissonHt = scoreMatrix(
    htRates.home,
    htRates.away,
    8
  );

  /*
   * All historical score records contribute to the
   * empirical distribution, not just the first 25.
   */
  const ftEmpirical = qlayEmpiricalScores(
    neighbors,
    "ft"
  );

  const htEmpirical = qlayEmpiricalScores(
    neighbors,
    "ht"
  );

  const globalFtDistribution = qlayScoreDistribution(
    poissonFt,
    ftEmpirical
  );

  const globalHtDistribution = qlayScoreDistribution(
    poissonHt,
    htEmpirical
  );
  const sameClassFtEmpirical=qlayEmpiricalScores(sameClassNeighbors,"ft");
  const sameClassHtEmpirical=qlayEmpiricalScores(sameClassNeighbors,"ht");
  const sameClassFtDistribution=qlayScoreDistribution(
    poissonFt,
    sameClassFtEmpirical
  );
  const sameClassHtDistribution=qlayScoreDistribution(
    poissonHt,
    sameClassHtEmpirical
  );
  const scoreClassEvidence=Math.min(
    sameClassFtEmpirical.effectiveSampleSize,
    sameClassFtEmpirical.total
  );
  const scoreClassShare=Math.min(
    0.5,
    scoreClassEvidence / (scoreClassEvidence + 25)
  );
  const htScoreClassEvidence=Math.min(
    sameClassHtEmpirical.effectiveSampleSize,
    sameClassHtEmpirical.total
  );
  const htScoreClassShare=Math.min(
    0.5,
    htScoreClassEvidence / (htScoreClassEvidence + 25)
  );
  const ftDistribution=qlayReconcileScoreOutcomes(qlayBlendScoreDistributions(
    globalFtDistribution,
    sameClassFtDistribution,
    scoreClassShare
  ),ensemble);
  const htDistribution=sameClassHtEmpirical.total
    ?qlayBlendScoreDistributions(globalHtDistribution,sameClassHtDistribution,htScoreClassShare)
    :globalHtDistribution;
  const dixonColesDistribution=dixonColes.active
    ?qlayReconcileScoreOutcomes(qlayBlendScoreDistributions(
      applyDixonColesCorrection(globalFtDistribution,rates.home,rates.away,dixonColes.rho),
      applyDixonColesCorrection(sameClassFtDistribution,rates.home,rates.away,dixonColes.rho),
      scoreClassShare
    ),ensemble)
    :null;

  const topFt = ftDistribution.slice(0, 5);
  const topHt = htDistribution.slice(0, 5);
  const bestFt = topFt[0];
  const coherentScenario=selectCoherentScoreScenario(htDistribution,ftDistribution);

  /*
   * Confidence measures evidence and agreement.
   * It is NOT a guaranteed accuracy percentage.
   */
  const entropy = ensemble.reduce(
    (s, v) => s + (
      v > 0 ? -v * Math.log(v) : 0
    ),
    0
  ) / Math.log(3);

  const dataSupport = Math.min(
    1,
    training.length / 100
  );

  const nearestDistance = neighbors.length
    ? neighbors[0].d
    : 1;

  const neighborQuality = Math.max(
    0,
    Math.exp(-nearestDistance * 2)
  );

  const confidence = Math.round(
    100 * (
      0.40 * dataSupport +
      0.30 * neighborQuality +
      0.30 * (1 - entropy)
    )
  );

  return {
    oneXtwo: ensemble,

    ht: topHt,
    ft: topFt,
    bestFt,
    coherentScenario,

    ftDistribution,
    htDistribution,

    confidence,

    neighbors: Math.min(25, neighbors.length),

    neighborMatches: neighbors.slice(0, 25),

    allNeighborMatches: neighbors,

    knnPerK: multiK.perK,
    knnKValues: multiK.kValues,
    knnBacktest: backtest,

    temperature: calibration.temperature,
    calibrationSamples:calibration.samples,
    calibrationActive:calibration.active !== false && calibration.samples >= 30,
    calibrationRawTemperature:calibration.rawTemperature,
    marketProbabilities:odds,
    knnProbabilities:multiK.probabilities,
    logisticProbabilities,
    boostedProbabilities,
    dixonColes,
    dixonColesDistribution,

    method:"De-vigged 1X2 market + online temperature calibration; outcome-aligned Poisson and odds-neighbor score distribution",

    learningSamples: training.length,

    learningVersion: QLAY_LEARNING_VERSION,

    goalRates: rates,
    htGoalRates: htRates,
    scoreOddsClass,
    sameClassScoreSamples: sameClassFtEmpirical.sampleCount,
    scoreClassShare,
    htScoreClassShare
  };
}


/* ============================================================
   8. LEARNING PAGE
   ============================================================ */

function renderLearning() {
  const sample = learningSampleRecords().sort(newestFirst);
  const validated = records.filter(r => r.status === "validated");
  $("learnTotal").textContent = records.length;
  $("learnValidated").textContent = validated.length;
  $("learnPending").textContent = records.length - validated.length;
  $("learnEligible").textContent = sample.length;
  $("learnExcluded").textContent = Math.max(0, validated.length - sample.length);
  $("learningRows").innerHTML = sample.length
    ? sample.map(r => `<tr><td>${fmtDate(r.matchDate)}</td><td>${matchName(r)}</td><td>${formatOdds(r)}</td><td>${validScorePair(r.predHtHome,r.predHtAway)?score(r.predHtHome,r.predHtAway):"—"}</td><td>${validScorePair(r.actualHtHome,r.actualHtAway)?score(r.actualHtHome,r.actualHtAway):"Belum tersedia"}</td><td>${score(r.predFtHome,r.predFtAway)}</td><td>${score(r.actualFtHome,r.actualFtAway)}</td><td>${statusBadge(r)}</td></tr>`).join("")
    : '<tr><td colspan="8" class="empty-state">Belum ada record tervalidasi yang memenuhi syarat learning.</td></tr>';
}


/* ============================================================
   9. UPDATE MODEL STATUS
   ============================================================ */

function setPerformanceDataSourceStatus(message, state="info"){
  const element=$("perfDataSourceStatus");
  if(!element)return;
  element.className=`alert alert-${state} py-2 small`;
  element.textContent=message;
}

async function loadData() {
  let response;
  try {
    response = await callApi("list");
  } catch (e) {
    $("modelStatus").textContent = "Belum terhubung";
    setPerformanceDataSourceStatus("Tidak dapat terhubung ke API Apps Script. Dataset tetap berada di Google Spreadsheet; periksa koneksi, deployment Web App, dan izin akses.", "warning");
    console.error("Gagal membaca data dari API.", e);
    notify(e.message);
    return false;
  }

  if (!response || !Array.isArray(response.records)) {
    const error = new Error("Respons API tidak berisi daftar records. Data yang sudah tampil tidak dikosongkan.");
    $("modelStatus").textContent = "Respons API tidak valid";
    setPerformanceDataSourceStatus("API Apps Script terjangkau, tetapi respons daftar record tidak valid. Data yang sudah tampil tetap dipertahankan.", "warning");
    console.error(error);
    notify(error.message);
    return false;
  }

  let nextRecords;
  try {
    nextRecords = response.records.map(normalizeRecord);
  } catch (e) {
    $("modelStatus").textContent = "Format data tidak valid";
    setPerformanceDataSourceStatus("API Apps Script merespons, tetapi format record gagal dibaca. Data yang sudah tampil tetap dipertahankan.", "warning");
    console.error("API berhasil dibaca, tetapi record gagal diproses.", e);
    notify(`Data API diterima, tetapi format record gagal diproses: ${e.message}`);
    return false;
  }

  records = nextRecords;
  let sampleCount;
  try {
    sampleCount = learningSampleRecords().length;
  } catch (e) {
    $("modelStatus").textContent = `${records.length} record API · learning gagal diproses`;
    setPerformanceDataSourceStatus(`API Apps Script terhubung · ${records.length} record dibaca, tetapi ringkasan learning gagal diproses.`, "warning");
    console.error("Data API berhasil dibaca, tetapi sampel learning gagal dihitung.", e);
    notify(`Data berhasil dibaca (${records.length} record), tetapi data learning gagal diproses: ${e.message}`);
    return false;
  }
  $("modelStatus").textContent =
    `${sampleCount} data pembelajaran · ${records.length} record API`;
  $("modelStatus").closest(".model-status").querySelector(".status-dot").style.background = "#50c58a";
  setPerformanceDataSourceStatus(`Terhubung ke Google Spreadsheet melalui API Apps Script · ${records.length} record dibaca dari sumber online.`, "success");

  try {
    renderAll();
  } catch (e) {
    console.error("Data berhasil dibaca, tetapi sebagian tampilan gagal dirender.", e);
    notify(`Data berhasil dibaca (${records.length} record), tetapi tampilan gagal diperbarui: ${e.message}`);
  }
  return true;
}


/* ============================================================
   10. PREDICTION SNAPSHOT VERSION
   ============================================================ */

console.info(
  "Q-Lay Learning Engine initialized:",
  QLAY_LEARNING_VERSION
);
