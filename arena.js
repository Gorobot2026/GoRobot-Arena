'use strict';
const $ = id => document.getElementById(id);
const config = window.arenaConfig;
const previousURL='https://script.google.com/macros/s/AKfycbyW5ETY1czEn7LuM8Dxl_-V4LUYMJwg-sBuP4En7TfW3zHYFf6iROtvID6fRE032dxl/exec';
const previous=new URLSearchParams(location.search).get('source')==='previous';
const sourceBar=document.createElement('div');
sourceBar.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:12px;padding:10px 14px;margin-bottom:15px;background:#292335;color:#ffda7c;border-radius:9px;font-size:14px';
const notice=document.createElement('span'),switchSource=document.createElement('a');
switchSource.style.cssText='color:#53f4d5;text-decoration:underline;font-weight:bold';
switchSource.href=previous?'tournament.html':'tournament.html?source=previous';
switchSource.textContent=previous?'กลับไปใช้ชีตใหม่':'ดูสายจากชีตเดิม';
notice.textContent=previous?'กำลังดูข้อมูลจากชีตเดิม • ตรวจสอบรุ่นการแข่งขันก่อนใช้':'';
sourceBar.append(notice,switchSource);
sourceBar.hidden=!previous;
$('board').prepend(sourceBar);
const node = (tag, cls, text) => {
  const n=document.createElement(tag);
  n.className=cls;
  if(text!==undefined)n.textContent=text;
  return n;
};
const clean = s => /^(?:-|false|x|รอทีม|รอผล|#N\/A)$/i.test(String(s??'').trim())?'':String(s??'').trim();
let data={}, ceremony={}, lastView='', liveUrl='', local=null, cameraToken=0;
const places=['','winner','runner1','runner2'];
function result(rank){
  const team=clean(data[places[rank]]);
  if (!ceremony.sessionId || ['reset','idle'].includes(ceremony.phase)) return '';
  if (!(ceremony.revealed||[]).map(Number).includes(rank)) return '';
  return team && clean(ceremony.top?.[rank])===team ? team : '';
}
function duel(a,b,winner){
  const box=node('div','duel');
  for(const k of [a,b]){
    const name=clean(data[k]);
    box.append(node('div','team'+(!name?' empty':name===winner?' win':''),name||'รอทีม'));
  }
  return box;
}
function side(right,semi){
  const offset=right?2:0;
  const col=node('div','col '+(right?'right ':'')+(semi?'semi':'outer'));
  col.append(node('div','round',(semi?'SEMI-FINAL':'QUARTER-FINAL')+(right?' • B':' • A')));
  const route=node('div','route');
  if(semi)route.append(duel('sf'+(1+offset),'sf'+(2+offset),clean(data[right?'final2':'final1'])));
  else for(let i=offset;i<offset+2;i++)route.append(duel('qf'+(2*i+1),'qf'+(2*i+2),clean(data['sf'+(i+1)])));
  col.append(route);
  return col;
}
function draw(){
  const sig=JSON.stringify([data,result(1),result(2),result(3)]);
  if(sig===lastView)return;
  lastView=sig;
  const center=node('div','col middle');
  center.append($('cup').content.cloneNode(true));
  for(const [label,key,rank] of [['GRAND FINAL','final',1],['3RD PLACE','third',3]]){
    const wrap=node('div','final');
    wrap.append(node('div','tag',label),duel(key+'1',key+'2',result(rank)));
    center.append(wrap);
  }
  $('tree').replaceChildren(side(false,false),side(false,true),center,side(true,true),side(true,false));
  $('medals').replaceChildren(...[1,2,3].map(r=>{
    const item=node('div','medal');
    item.append(node('b','','0'+r),node('strong','',result(r)||'รอประกาศผล'));
    return item;
  }));
  $('replay').hidden=!result(1);
  if(!result(activeRank))hideEffect();
}
let effectTimer,activeRank=0,lastEffect='';
$('trophy').append($('cup').content.cloneNode(true));
function hideEffect(){
  clearTimeout(effectTimer);
  $('celebrate').hidden=true;
  $('sparks').replaceChildren();
  activeRank=0;
}
function showEffect(rank){
  const name=result(rank);
  if(!name)return;
  hideEffect();
  activeRank=rank;
  $('award').textContent=['','CHAMPION','2ND PLACE','3RD PLACE'][rank];
  $('champ').textContent=name;
  for(let i=0;i<94;i++){
    const e=node('em','');
    e.style.cssText='left:'+Math.random()*100+'%;background:'+['#fdcf54','#fdf6ca','#4cead5','#bf94ff'][i%4]+';animation-delay:-'+Math.random()*4+'s;animation-duration:'+(2+Math.random()*3)+'s';
    $('sparks').append(e);
  }
  $('celebrate').hidden=false;
  effectTimer=setTimeout(hideEffect,rank===1?7200:3000);
}
$('dismiss').onclick=hideEffect;
$('replay').onclick=()=>showEffect(1);
addEventListener('keydown',e=>{if(e.key==='Escape')hideEffect()});
function checkAnnouncement(){
  const s=ceremony;
  if(!['pod','done'].includes(s.phase))return;
  const r=Number(s.rank);
  if(![1,2,3].includes(r)||!result(r))return;
  const id=s.sessionId+'-'+r+'-'+s.updatedAt;
  if(lastEffect!==id && Math.abs(Date.now()-Number(s.updatedAt))<30000){
    lastEffect=id;
    showEffect(r);
  }
}
function applyState(s){
  if(!s?.sessionId||!Array.isArray(s.revealed)||Number(s.updatedAt||0)<Number(ceremony.updatedAt||0))return;
  ceremony=s;
  draw();
  checkAnnouncement();
}
function readState(value){try{applyState(JSON.parse(value))}catch{}}
addEventListener('storage',e=>{if(e.key==='GR_TOURNAMENT_V2')readState(e.newValue)});
try{
  const channel=new BroadcastChannel('GOROBOT_LIVE_V2');
  channel.onmessage=e=>{if(e.data?.event==='tournament')applyState(e.data.payload)};
  readState(localStorage.getItem('GR_TOURNAMENT_V2'));
}catch{}
async function scores(){
  try{
    const response=await fetch((previous?previousURL:config.main)+'?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(11000)});
    const d=await response.json();
    if(!response.ok||d.success===false||!d.tournament)throw Error();
    data=d.tournament;
    const count=Object.keys(data).filter(k=>/^qf[1-8]$/.test(k)&&clean(data[k])).length;
    const empty=!places.slice(1).some(k=>clean(data[k])) && !Object.keys(data).some(k=>/^(qf|sf|final|third)\d+$/.test(k)&&clean(data[k]));
    sourceBar.hidden=!previous&&!empty;
    if(!previous&&empty)notice.textContent='ชีตใหม่ยังไม่ส่งชื่อทีม • ตรวจแท็บ Tournament ช่อง A2:A9 ให้เป็น qf1 ถึง qf8 และใส่ชื่อทีมใน B2:B9';
    draw();
    checkAnnouncement();
    liveUrl=String(d.youtube||config.youtube||'').trim();
    renderStream();
    $('health').textContent=(previous?'ชีตเดิม • ':'')+(empty?'เชื่อมต่อแล้ว • ยังไม่มีข้อมูลสายแข่งขัน':'รอบ 8 ทีม '+count+'/8 • อัปเดต '+new Date().toLocaleTimeString('th-TH'));
    $('health').className=empty?'':'ok';
  }catch{
    $('health').className='';
    $('health').textContent='ติดต่อชีตไม่ได้ • กำลังลองใหม่';
  }finally{setTimeout(scores,5000)}
}
// Same JSONP endpoint as the existing spectator page.
function ranks(){
  const key='__grRankV5_'+Date.now()+'_'+Math.floor(Math.random()*1e8);
  const script=document.createElement('script');
  const timeout=setTimeout(()=>finish(null),9000);
  function finish(d){
    clearTimeout(timeout);
    delete window[key];
    script.remove();
    $('rankStatus').textContent=d?.success?'':'รอการเชื่อมต่อระบบประกาศผล';
    if(d?.success)applyState(d.tournament);
    setTimeout(ranks,3000);
  }
  window[key]=finish;
  script.onerror=()=>finish(null);
  script.src=config.rank+'?callback='+key+'&_='+Date.now();
  document.head.append(script);
}
function youtubeId(value){
  let id=value;
  try{
    const u=new URL(value);
    if(!['https:','http:'].includes(u.protocol))return '';
    const host=u.hostname.replace(/^(www|m)\./,'');
    if(host==='youtu.be')id=u.pathname.split('/')[1];
    else if(['youtube.com','youtube-nocookie.com'].includes(host)){
      id=u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|live|shorts)\/([^/]+)/)?.[1];
    }else return '';
  }catch{}
  return /^[\w-]{11}$/.test(id||'')?id:'';
}
let incoming=null,watching=false;
let streamId='';
function renderStream(){
  const value=liveUrl||config.youtube;
  const id=watching||local||$('live').hidden?'':youtubeId(value);
  if(id!==streamId){
    streamId=id;
    $('player').replaceChildren();
    if(id){
      const frame=document.createElement('iframe');
      frame.title='ถ่ายทอดสดจากสนาม';
      frame.allow='autoplay; fullscreen; picture-in-picture';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.src='https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&mute=1&playsinline=1';
      $('player').append(frame);
    }
  }
  $('player').hidden=!id;
  $('waiting').hidden=!!id||!!local||!!incoming;
  $('video').hidden=$('bug').hidden=!(local||incoming);
  $('stop').hidden=!local;
  document.querySelector('.tools').hidden=watching;
  $('camera').hidden=!!local;
  $('devices').hidden=!local||$('devices').length<2;
  $('message').textContent=watching?'กำลังรอภาพจากครู':value&&!id?'ตรวจสอบลิงก์ YouTube Live':'รอสัญญาณจากสนาม';
}
function release(){
  window.closeBroadcast?.();
  cameraToken++;
  local?.getTracks().forEach(track=>track.stop());
  local=null;
  $('video').srcObject=null;
  $('camera').disabled=false;
  renderStream();
}
async function startCamera(device){
  release();
  const token=cameraToken;
  $('camera').disabled=true;
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error();
    const stream=await navigator.mediaDevices.getUserMedia({
      video:device?{deviceId:{exact:device}}:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:24,max:30}},audio:false
    });
    if(token!==cameraToken){stream.getTracks().forEach(track=>track.stop());return}
    local=stream;
    window.previewReady?.();
    $('camera').textContent='เปิดกล้องเครื่องนี้';
    document.querySelector('.tools span').textContent='ภาพตัวอย่าง • กดเริ่มถ่ายทอดสดเพื่อส่งภาพให้ผู้มีรหัสห้อง ไม่มีเสียง';
    const track=stream.getVideoTracks()[0];
    track.onended=()=>{if(local===stream)release()};
    $('video').srcObject=stream;
    renderStream();
    const devices=await navigator.mediaDevices.enumerateDevices().catch(()=>[]);
    if(local!==stream)return;
    $('devices').replaceChildren(...devices.filter(d=>d.kind==='videoinput').map((d,i)=>new Option(d.label||'กล้อง '+(i+1),d.deviceId)));
    $('devices').value=track.getSettings().deviceId||'';
    renderStream();
  }catch{
    if(token===cameraToken){
      release();
      $('camera').textContent='ลองเปิดกล้องอีกครั้ง';
      $('camera').nextElementSibling.hidden=true;
      document.querySelector('.tools span').textContent='เปิดกล้องไม่ได้ ตรวจสอบสิทธิ์กล้องและใช้ HTTPS หรือ localhost';
    }
  }finally{if(token===cameraToken)$('camera').disabled=false}
}
$('camera').onclick=()=>startCamera();
$('devices').onchange=e=>startCamera(e.target.value);
$('stop').onclick=release;
function view(){
  const live=location.hash.split('?')[0]==='#live';
  $('board').hidden=live;
  $('live').hidden=!live;
  $('heading').textContent=live?'LIVE ARENA':'TOURNAMENT';
  for(const id of ['liveLink','bracketLink']){
    if((id==='liveLink')===live)$(id).setAttribute('aria-current','page');
    else $(id).removeAttribute('aria-current');
  }
  if(!live)release();else renderStream();
}
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{$('full').textContent='ใช้ F11'}
};
addEventListener('hashchange',view);
addEventListener('pagehide',()=>{$('live').hidden=true;release()});
addEventListener('pageshow',view);
draw();view();scores();ranks();
