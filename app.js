import { joinRoom, selfId } from 'https://esm.run/trystero@0.26.0';

const $ = id => document.getElementById(id);
const APP_ID = 'peerclinic-scheduled-consult-v3';
let appointments = JSON.parse(localStorage.getItem('pc_appointments') || '[]');
let doctor = localStorage.getItem('pc_doctor') || '';
let room = null, stream = null, sendChat = null;
let role = '', currentCode = '', currentPatient = '', currentName = '';
let lamport = 0;
const seen = new Set();

const safe = s => String(s ?? '').replace(/[<>]/g, '').slice(0, 300);
const norm = s => safe(s).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PC/, '').slice(0, 6);
const full = s => `PC-${norm(s)}`;
const show = id => {
  ['landing','login','patientJoin','dashboard','waiting','call'].forEach(x => $(x).classList.add('hidden'));
  $(id).classList.remove('hidden');
};

function save(){ localStorage.setItem('pc_appointments', JSON.stringify(appointments)); }
function randomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', a=new Uint32Array(6);
  crypto.getRandomValues(a);
  return 'PC-' + [...a].map(n => chars[n % chars.length]).join('');
}
function inviteURL(code){
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  u.searchParams.set('join', full(code));
  return u.toString();
}

function renderQueue(){
  const q=$('queue'); q.replaceChildren();
  $('empty').classList.toggle('hidden', appointments.length > 0);
  const sorted=[...appointments].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  for(const a of sorted){
    const r=document.createElement('div'); r.className='patientRow';
    r.innerHTML=`<div class="time"><b>${safe(a.time)}</b><small>${safe(a.date)}</small></div><div class="pinfo"><b>${safe(a.name)}</b><small>📱 ${safe(a.phone)} · ${safe(a.reason||'Online consultation')}</small></div><div class="inviteData"><small>Joining code</small><code>${safe(a.code)}</code></div><span class="badge ${a.status==='Completed'?'completed':''}">${safe(a.status)}</span><div class="actions"><button class="mini copy">Copy invite</button><button class="mini wa">WhatsApp</button><button class="mini start">Start</button></div>`;
    r.querySelector('.copy').onclick=async()=>{
      const text=`PeerClinic consultation\nCode: ${a.code}\nJoin: ${inviteURL(a.code)}\nDate: ${a.date} ${a.time}`;
      try { await navigator.clipboard.writeText(text); } catch { prompt('Copy this invitation:', text); }
      r.querySelector('.copy').textContent='Copied!'; setTimeout(()=>r.querySelector('.copy').textContent='Copy invite',1000);
    };
    r.querySelector('.wa').onclick=()=>{
      const text=encodeURIComponent(`Hello ${a.name}, your PeerClinic video consultation is scheduled for ${a.date} at ${a.time}.\nJoining code: ${a.code}\nJoin here: ${inviteURL(a.code)}`);
      window.open(`https://wa.me/${String(a.phone).replace(/\D/g,'')}?text=${text}`,'_blank','noopener');
    };
    r.querySelector('.start').onclick=()=>startConsult('doctor', doctor, a.code, a.name, false);
    q.append(r);
  }
  $('totalCount').textContent=appointments.length;
  $('waitingCount').textContent=appointments.filter(a=>a.status!=='Completed').length;
  $('doneCount').textContent=appointments.filter(a=>a.status==='Completed').length;
}

$('doctorPortal').onclick=()=>doctor?(show('dashboard'),$('docName').textContent=doctor,renderQueue()):show('login');
$('patientPortal').onclick=()=>show('patientJoin');
document.querySelectorAll('.backHome').forEach(b=>b.onclick=()=>show('landing'));
$('loginBtn').onclick=()=>{ const n=safe($('loginName').value.trim()); if(!n)return alert('Enter doctor name.'); doctor=n; localStorage.setItem('pc_doctor',doctor); $('docName').textContent=doctor; show('dashboard'); renderQueue(); };
$('logout').onclick=()=>{ localStorage.removeItem('pc_doctor'); doctor=''; show('landing'); };
function modal(on){ $('scheduleModal').classList.toggle('hidden',!on); }
$('newAppt').onclick=()=>modal(true); $('newApptSide').onclick=()=>modal(true); $('closeModal').onclick=()=>modal(false);
$('scheduleForm').onsubmit=e=>{
  e.preventDefault();
  appointments.push({id:crypto.randomUUID(),name:safe($('apptName').value),phone:safe($('apptPhone').value),date:$('apptDate').value,time:$('apptTime').value,reason:safe($('apptReason').value),code:randomCode(),status:'Scheduled'});
  save(); e.target.reset(); modal(false); renderQueue();
};
$('patientJoinBtn').onclick=()=>{
  const n=safe($('patientName').value.trim()), c=full($('patientCode').value);
  if(!n || norm(c).length!==6) return alert('Enter your name and a valid 6-character consultation code.');
  startConsult('patient', n, c, n, true);
};

async function getMedia(video){
  if(stream?.active){ video.srcObject=stream; await video.play().catch(()=>{}); return true; }
  if(!navigator.mediaDevices?.getUserMedia){ alert('Camera/microphone requires HTTPS or localhost and a supported browser.'); return false; }
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720}},audio:{echoCancellation:true,noiseSuppression:true}});
    video.srcObject=stream; await video.play().catch(()=>{}); return true;
  }catch(e){
    console.error('getUserMedia failed',e);
    alert(`Camera/microphone could not start (${e.name || 'permission error'}). Allow camera and microphone for this HTTPS site, then reload.`);
    return false;
  }
}

async function startConsult(r,name,code,patient,waiting){
  await cleanup(false);
  role=r; currentName=name; currentCode=full(code); currentPatient=patient;
  const a=appointments.find(x=>x.code===currentCode);
  if(a && r==='doctor'){ a.status='Ready / In room'; save(); renderQueue(); }
  if(waiting){
    show('waiting'); $('waitingCode').textContent=currentCode; $('waitingTitle').textContent=`Hello, ${name}`;
    $('waitingText').textContent='Your camera is ready. Keep this page open while waiting for your doctor.';
    $('waitStatus').textContent='● Starting camera…';
    if(!await getMedia($('waitingVideo'))){ $('waitStatus').textContent='● Camera/microphone permission required'; return; }
    $('cameraMsg').style.display='none'; $('waitStatus').textContent='● Joining private consultation room…';
  } else {
    show('call'); $('callStatus').textContent='● Starting camera…';
    if(!await getMedia($('localVideo'))){ $('callStatus').textContent='● Camera/microphone permission required'; return; }
  }
  connect(waiting);
}

function connect(fromWaiting){
  const roomId=norm(currentCode);
  const config={appId:APP_ID, password:`peerclinic-${roomId}-private`};
  try { room=joinRoom(config, roomId); }
  catch(e){ console.error('joinRoom failed',e); setStatus(fromWaiting,'● Could not join room. Reload and try again.'); return; }

  const [send, get] = room.makeAction('chat'); sendChat=send;
  get((m)=>acceptMessage(m));

  room.onPeerJoin(peerId=>{
    console.log('Peer joined',peerId);
    if(stream) room.addStream(stream, peerId);
    if(fromWaiting){
      show('call'); $('localVideo').srcObject=stream; $('localVideo').play().catch(()=>{});
    }
    $('callCode').textContent=currentCode;
    $('callPatient').textContent=role==='doctor'?`Consulting ${currentPatient}`:'Consultation with your doctor';
    $('callStatus').textContent='● Participant connected · negotiating video…';
  });

  room.onPeerLeave(peerId=>{
    console.log('Peer left',peerId);
    $('callStatus').textContent='● Participant left';
    $('remotePlaceholder').classList.remove('hidden');
    $('remoteVideo').srcObject=null;
  });

  room.onPeerStream((remoteStream,peerId)=>{
    console.log('Remote stream received',peerId);
    $('remoteVideo').srcObject=remoteStream;
    $('remoteVideo').play().catch(()=>{});
    $('remotePlaceholder').classList.add('hidden');
    $('callStatus').textContent='● Secure P2P video connected';
  });

  $('callCode').textContent=currentCode;
  $('callPatient').textContent=role==='doctor'?`Consulting ${currentPatient}`:'Consultation with your doctor';
  if(stream) room.addStream(stream);
  setStatus(fromWaiting, fromWaiting?'● Waiting for doctor to join…':'● Waiting for patient…');
}

function setStatus(waiting,text){ if(waiting) $('waitStatus').textContent=text; else $('callStatus').textContent=text; }
function acceptMessage(m){
  if(!m?.id || seen.has(m.id))return; seen.add(m.id);
  const d=document.createElement('div'); d.className='msg';
  const t=document.createElement('div'); t.textContent=safe(m.text);
  const s=document.createElement('small'); s.textContent=safe(m.name);
  d.append(t,s); $('messages').append(d); $('messages').scrollTop=$('messages').scrollHeight;
}
$('chatForm').onsubmit=e=>{
  e.preventDefault(); const text=safe($('chatInput').value.trim()); if(!text||!sendChat)return;
  const m={id:`${selfId}-${Date.now()}-${++lamport}`,text,name:currentName}; acceptMessage(m); sendChat(m); $('chatInput').value='';
};
$('micBtn').onclick=()=>{ const t=stream?.getAudioTracks()[0]; if(t){t.enabled=!t.enabled;$('micBtn').innerHTML=t.enabled?'🎙<span>Mute</span>':'🔇<span>Unmute</span>';} };
$('camBtn').onclick=()=>{ const t=stream?.getVideoTracks()[0]; if(t){t.enabled=!t.enabled;$('camBtn').innerHTML=t.enabled?'📹<span>Camera</span>':'🚫<span>Camera off</span>';} };

async function cleanup(stopMedia=true){
  try{ room?.leave(); }catch(e){ console.warn(e); }
  room=null; sendChat=null;
  if(stopMedia && stream){ stream.getTracks().forEach(t=>t.stop()); stream=null; }
  $('remoteVideo').srcObject=null; $('localVideo').srcObject=null; $('waitingVideo').srcObject=null;
  $('remotePlaceholder').classList.remove('hidden'); $('messages').replaceChildren(); seen.clear();
}
async function endCall(){
  const wasDoctor=role==='doctor', code=currentCode;
  await cleanup(true);
  if(wasDoctor){ const a=appointments.find(x=>x.code===code); if(a){a.status='Completed';save();} show('dashboard');renderQueue(); }
  else show('landing');
}
$('endBtn').onclick=endCall; $('waitLeave').onclick=endCall;
window.addEventListener('beforeunload',()=>{ try{room?.leave();}catch{} stream?.getTracks().forEach(t=>t.stop()); });

const incoming=new URLSearchParams(location.search).get('join');
if(incoming){ $('patientCode').value=full(incoming); show('patientJoin'); } else show('landing');
