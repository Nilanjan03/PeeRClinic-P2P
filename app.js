import { joinRoom } from 'https://esm.run/trystero@0.27.0';

const $ = id => document.getElementById(id);
const APP_ID = 'peerclinic-scheduled-consult-v3';
let appointments = JSON.parse(localStorage.getItem('pc_appointments') || '[]');
let doctor = localStorage.getItem('pc_doctor') || '';
let room = null, stream = null, chat = null, role = '', currentCode = '', currentPatient = '';
let messages = [], lamport = 0;
const seen = new Set();

const show = id => {
  ['landing','login','patientJoin','dashboard','waiting','call'].forEach(x => $(x).classList.add('hidden'));
  $(id).classList.remove('hidden');
};
const safe = s => String(s ?? '').replace(/[<>]/g,'').slice(0,300);
const norm = s => safe(s).toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^PC/,'').slice(0,6);
const full = s => `PC-${norm(s)}`;
function randomCode(){const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',a=new Uint32Array(6);crypto.getRandomValues(a);return 'PC-'+[...a].map(n=>chars[n%chars.length]).join('')}
function inviteURL(code){const u=new URL(location.href);u.search='';u.hash='';u.searchParams.set('join',full(code));return u.toString()}
function save(){localStorage.setItem('pc_appointments',JSON.stringify(appointments))}
function setStatus(text){ if(role==='patient' && !$('waiting').classList.contains('hidden')) $('waitStatus').textContent=text; $('callStatus').textContent=text; }

function renderQueue(){
  const q=$('queue'); q.replaceChildren(); $('empty').classList.toggle('hidden',appointments.length>0);
  const sorted=[...appointments].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  for(const a of sorted){
    const r=document.createElement('div'); r.className='patientRow';
    r.innerHTML=`<div class="time"><b>${a.time}</b><small>${a.date}</small></div><div class="pinfo"><b>${safe(a.name)}</b><small>📱 ${safe(a.phone)} · ${safe(a.reason||'Online consultation')}</small></div><div class="inviteData"><small>Joining code</small><code>${a.code}</code></div><span class="badge ${a.status==='Completed'?'completed':''}">${a.status}</span><div class="actions"><button class="mini copy">Copy invite</button><button class="mini wa">WhatsApp</button><button class="mini start">Start</button></div>`;
    r.querySelector('.copy').onclick=async()=>{const text=`PeerClinic consultation\nCode: ${a.code}\nJoin: ${inviteURL(a.code)}\nDate: ${a.date} ${a.time}`;try{await navigator.clipboard.writeText(text)}catch{prompt('Copy this invitation:',text)}r.querySelector('.copy').textContent='Copied!';setTimeout(()=>r.querySelector('.copy').textContent='Copy invite',1000)};
    r.querySelector('.wa').onclick=()=>{const text=encodeURIComponent(`Hello ${a.name}, your PeerClinic video consultation is scheduled for ${a.date} at ${a.time}.\nJoining code: ${a.code}\nJoin here: ${inviteURL(a.code)}`);window.open(`https://wa.me/${String(a.phone).replace(/\D/g,'')}?text=${text}`,'_blank')};
    r.querySelector('.start').onclick=()=>startConsult('doctor',doctor,a.code,a.name,false);
    q.append(r);
  }
  $('totalCount').textContent=appointments.length;
  $('waitingCount').textContent=appointments.filter(a=>a.status!=='Completed').length;
  $('doneCount').textContent=appointments.filter(a=>a.status==='Completed').length;
}

$('doctorPortal').onclick=()=>doctor?(show('dashboard'),$('docName').textContent=doctor,renderQueue()):show('login');
$('patientPortal').onclick=()=>show('patientJoin');
document.querySelectorAll('.backHome').forEach(b=>b.onclick=()=>show('landing'));
$('loginBtn').onclick=()=>{const n=safe($('loginName').value.trim());if(!n)return alert('Enter doctor name.');doctor=n;localStorage.setItem('pc_doctor',doctor);$('docName').textContent=doctor;show('dashboard');renderQueue()};
$('logout').onclick=()=>{localStorage.removeItem('pc_doctor');doctor='';show('landing')};
function modal(on){$('scheduleModal').classList.toggle('hidden',!on)}
$('newAppt').onclick=()=>modal(true); $('newApptSide').onclick=()=>modal(true); $('closeModal').onclick=()=>modal(false);
$('scheduleForm').onsubmit=e=>{e.preventDefault();appointments.push({id:crypto.randomUUID(),name:safe($('apptName').value),phone:safe($('apptPhone').value),date:$('apptDate').value,time:$('apptTime').value,reason:safe($('apptReason').value),code:randomCode(),status:'Scheduled'});save();e.target.reset();modal(false);renderQueue()};
$('patientJoinBtn').onclick=()=>{const n=safe($('patientName').value.trim()),c=full($('patientCode').value);if(!n||norm(c).length!==6)return alert('Enter your name and a valid consultation code.');startConsult('patient',n,c,n,true)};

async function getMedia(video){
  if(stream?.active){ video.srcObject=stream; return true; }
  if(!navigator.mediaDevices?.getUserMedia){ alert('Camera/microphone require HTTPS and a supported browser.'); return false; }
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},facingMode:'user'},audio:{echoCancellation:true,noiseSuppression:true}});
    video.srcObject=stream; await video.play().catch(()=>{}); return true;
  }catch(e){console.error('getUserMedia',e);alert(`Camera/microphone could not start (${e.name}). Allow permissions and reload.`);return false}
}

async function startConsult(r,name,code,patient,waiting=false){
  await cleanupRoom(false);
  role=r; currentCode=full(code); currentPatient=patient;
  const a=appointments.find(x=>x.code===currentCode);
  if(a&&r==='doctor'){a.status='Ready / In room';save();renderQueue()}
  if(waiting){show('waiting');$('waitingCode').textContent=currentCode;$('waitingTitle').textContent=`Hello, ${name}`;$('waitingText').textContent='Camera ready. Keep this page open while your doctor joins.';const ok=await getMedia($('waitingVideo'));if(!ok)return;$('cameraMsg').style.display='none';$('waitStatus').textContent='● Joining private consultation room…'}
  else {show('call');$('callStatus').textContent='● Starting camera…';const ok=await getMedia($('localVideo'));if(!ok)return}
  await connect(name,waiting);
}

async function connect(name,fromWaiting){
  try{
    const roomId=norm(currentCode);
    const password=`pc-${roomId}-secure`;
    room=joinRoom({appId:APP_ID,password},roomId);

    room.onError(err=>{console.error('Trystero error',err);setStatus(`● Connection error: ${err?.message||err?.code||'WebRTC failed'}`)});

    room.onPeerJoin(async ({userId,peerId})=>{
      console.log('Peer joined',userId,peerId);
      setStatus('● Participant found · negotiating video…');
      try{if(stream) await room.addStream(stream,{target:userId,metadata:{type:'webcam',role}})}catch(e){console.error('target stream',e)}
    },{replay:true});

    room.onPeerLeave(()=>{setStatus('● Participant left');$('remotePlaceholder').classList.remove('hidden');$('remoteVideo').srcObject=null});

    room.onPeerStream(async (remoteStream,{userId,metadata})=>{
      console.log('Remote stream',userId,metadata);
      $('remoteVideo').srcObject=remoteStream;
      await $('remoteVideo').play().catch(()=>{});
      $('remotePlaceholder').classList.add('hidden');
      if(fromWaiting){show('call');$('localVideo').srcObject=stream;await $('localVideo').play().catch(()=>{})}
      setStatus('● Secure P2P video connected');
    },{replay:true});

    chat=room.makeAction('chat');
    chat.onMessage((m)=>acceptMessage(m));

    await room.ready;
    const me=await room.getSelf(); console.log('Room ready',roomId,me);
    $('callCode').textContent=currentCode;
    $('callPatient').textContent=role==='doctor'?`Consulting ${currentPatient}`:'Consultation with your doctor';
    if(!fromWaiting){$('localVideo').srcObject=stream;await $('localVideo').play().catch(()=>{})}

    await room.addStream(stream,{metadata:{type:'webcam',role}});
    setStatus(role==='patient'?'● Waiting for doctor to join…':'● Waiting for patient to join…');
  }catch(e){console.error('connect failed',e);setStatus(`● Could not join room: ${e?.message||e}`)}
}

function acceptMessage(m){if(!m||seen.has(m.id))return;seen.add(m.id);messages.push(m);const d=document.createElement('div');d.className='msg';const t=document.createElement('div');t.textContent=safe(m.text);const s=document.createElement('small');s.textContent=safe(m.name);d.append(t,s);$('messages').append(d);$('messages').scrollTop=$('messages').scrollHeight}
$('chatForm').onsubmit=async e=>{e.preventDefault();const text=safe($('chatInput').value.trim());if(!text||!chat)return;const m={id:`${Date.now()}-${++lamport}-${crypto.randomUUID()}`,text,name:role==='doctor'?doctor:safe($('patientName').value)};acceptMessage(m);try{await chat.send(m)}catch(err){console.error('chat send',err)}$('chatInput').value=''};
$('micBtn').onclick=()=>{const t=stream?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;$('micBtn').innerHTML=t.enabled?'🎙<span>Mute</span>':'🔇<span>Unmute</span>'}};
$('camBtn').onclick=()=>{const t=stream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;$('camBtn').innerHTML=t.enabled?'📹<span>Camera</span>':'🚫<span>Camera off</span>'}};

async function cleanupRoom(stopMedia=true){
  try{if(room)await room.leave()}catch(e){console.warn(e)} room=null; chat=null;
  $('remoteVideo').srcObject=null; $('remotePlaceholder').classList.remove('hidden');
  if(stopMedia&&stream){stream.getTracks().forEach(t=>t.stop());stream=null;$('localVideo').srcObject=null;$('waitingVideo').srcObject=null}
}
async function endCall(){await cleanupRoom(true);if(role==='doctor'){const a=appointments.find(x=>x.code===currentCode);if(a){a.status='Completed';save()}show('dashboard');renderQueue()}else show('landing')}
$('endBtn').onclick=endCall; $('waitLeave').onclick=endCall;
window.addEventListener('beforeunload',()=>{try{room?.leave()}catch{}});

const p=new URLSearchParams(location.search),incoming=p.get('join');
if(incoming){$('patientCode').value=full(incoming);show('patientJoin')}else show('landing');
