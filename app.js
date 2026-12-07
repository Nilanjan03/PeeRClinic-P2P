import { joinRoom } from 'https://esm.run/trystero@0.27.0';

const $ = id => document.getElementById(id);
const APP_ID = 'peerclinic-scheduled-consult-v4';
const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ],
  iceCandidatePoolSize: 10
};
let appointments = [];
let doctor = '';
let doctorId = '';
let doctorSession = false;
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
const ACCOUNTS_KEY='pc_doctor_accounts_v2', SESSION_KEY='pc_active_doctor_v2';
function getAccounts(){try{return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)||'{}')}catch{return {}}}
function normalizeDoctorName(name){return safe(name).trim().replace(/\s+/g,' ').toLowerCase()}
async function sha256(text){const data=new TextEncoder().encode(text);const digest=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')}
async function accountIdFor(name){return (await sha256('peerclinic-doctor:'+normalizeDoctorName(name))).slice(0,24)}
function appointmentKey(id=doctorId){return `pc_appointments_${id}`}
function loadAppointments(){if(!doctorId){appointments=[];return}try{appointments=JSON.parse(localStorage.getItem(appointmentKey())||'[]')}catch{appointments=[]}}
function save(){if(doctorId)localStorage.setItem(appointmentKey(),JSON.stringify(appointments))}
function saveSession(){if(doctorId)localStorage.setItem(SESSION_KEY,doctorId)}
function clearSession(){localStorage.removeItem(SESSION_KEY)}
function activateDoctor(id, account, remember){doctorId=id;doctor=account.name;doctorSession=!!remember;loadAppointments();if(remember)saveSession();else clearSession();$('docName').textContent=doctor;show('dashboard');renderQueue()}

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

$('doctorPortal').onclick=()=>{
  if(doctor && doctorId && doctorSession){ show('dashboard'); $('docName').textContent=doctor; renderQueue(); }
  else { $('loginName').value=doctor; show('login'); }
};
$('patientPortal').onclick=()=>show('patientJoin');
document.querySelectorAll('.backHome').forEach(b=>b.onclick=()=>show('landing'));

$('createDoctorBtn').onclick=async()=>{
  const n=safe($('loginName').value.trim());
  const pin=$('loginPin').value.trim();
  if(!n)return alert('Enter the doctor name for the new account.');
  if(pin.length<4)return alert('Create a PIN with at least 4 characters.');
  const id=await accountIdFor(n), accounts=getAccounts();
  if(accounts[id])return alert('A doctor account with this name already exists on this device. Use Login instead.');
  const salt=crypto.randomUUID();
  accounts[id]={name:n,salt,pinHash:await sha256(`${salt}:${pin}`),createdAt:new Date().toISOString()};
  localStorage.setItem(ACCOUNTS_KEY,JSON.stringify(accounts));
  $('loginPin').value='';
  activateDoctor(id,accounts[id],$('rememberDoctor').checked);
};

$('loginBtn').onclick=async()=>{
  const n=safe($('loginName').value.trim());
  const pin=$('loginPin').value.trim();
  if(!n)return alert('Enter doctor name.');
  if(!pin)return alert('Enter your portal PIN.');
  const id=await accountIdFor(n), accounts=getAccounts(), account=accounts[id];
  if(!account)return alert('Doctor account not found on this device. Click “Create New Doctor Account” first.');
  const candidate=await sha256(`${account.salt}:${pin}`);
  if(candidate!==account.pinHash)return alert('Incorrect PIN for this doctor account.');
  $('loginPin').value='';
  activateDoctor(id,account,$('rememberDoctor').checked);
};

$('logout').onclick=()=>{
  clearSession();
  doctor=''; doctorId=''; doctorSession=false; appointments=[];
  $('loginName').value=''; $('loginPin').value='';
  show('landing');
};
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
  let connected=false;
  let timeoutId=null;
  try{
    const roomId=norm(currentCode);
    const password=`pc-${roomId}-secure`;

    room=joinRoom({
      appId:APP_ID,
      password,
      maxUsers:2,
      rtcConfig:RTC_CONFIG,
      identity:'none'
    },roomId);

    room.onError(err=>{
      console.error('PeerClinic room error',err);
      const code=err?.code||'';
      if(code==='room-full') setStatus('● Consultation room already has two participants');
      else if(code==='peer-connect-failed') setStatus('● P2P connection failed · network may require TURN');
      else if(code==='relay-failed') setStatus('● Signaling relay unavailable · retrying may help');
      else setStatus(`● Connection error: ${err?.message||code||'WebRTC failed'}`);
    });

    room.onPeerJoin(async ({userId,peerId})=>{
      console.log('Peer connected', {userId,peerId});
      setStatus('● Participant found · establishing secure video…');
      try{
        if(stream) await room.addStream(stream,{target:userId,metadata:{type:'webcam',role}});
      }catch(e){console.error('Targeted media publish failed',e)}
    },{replay:true});

    room.onUserJoin(async ({userId})=>{
      console.log('User joined',userId);
      setStatus('● Participant found · negotiating WebRTC…');
      try{
        if(stream) await room.addStream(stream,{target:userId,metadata:{type:'webcam',role}});
      }catch(e){console.error('User media publish failed',e)}
    },{replay:true});

    room.onPeerLeave(()=>{
      connected=false;
      setStatus('● Participant left the consultation');
      $('remotePlaceholder').classList.remove('hidden');
      $('remoteVideo').srcObject=null;
    });

    room.onPeerStream(async (remoteStream,{userId,peerId,metadata})=>{
      console.log('Remote media received',{userId,peerId,metadata,tracks:remoteStream.getTracks().map(t=>t.kind)});
      connected=true;
      if(timeoutId) clearTimeout(timeoutId);
      $('remoteVideo').srcObject=remoteStream;
      $('remoteVideo').muted=false;
      await $('remoteVideo').play().catch(err=>console.warn('Remote autoplay blocked',err));
      $('remotePlaceholder').classList.add('hidden');
      if(fromWaiting){
        show('call');
        $('localVideo').srcObject=stream;
        $('localVideo').muted=true;
        await $('localVideo').play().catch(()=>{});
      }
      setStatus('● Secure P2P video connected');
    },{replay:true});

    chat=room.makeAction('chat');
    chat.onMessage(m=>acceptMessage(m));

    await room.ready;
    const me=await room.getSelf();
    console.log('PeerClinic room ready',{roomId,...me});

    $('callCode').textContent=currentCode;
    $('callPatient').textContent=role==='doctor'?`Consulting ${currentPatient}`:'Consultation with your doctor';
    if(!fromWaiting){
      $('localVideo').srcObject=stream;
      $('localVideo').muted=true;
      await $('localVideo').play().catch(()=>{});
    }

    // Publish once for current/future participants. The join callbacks above
    // publish again to the newly discovered user, which is intentional and idempotent.
    await room.addStream(stream,{metadata:{type:'webcam',role}});
    setStatus(role==='patient'?'● Room ready · waiting for doctor…':'● Room ready · waiting for patient…');

    timeoutId=setTimeout(()=>{
      if(!connected && room){
        const peerCount=Object.keys(room.getPeers?.()||{}).length;
        if(peerCount===0) setStatus('● Still searching for participant · verify both devices use the same code and latest site');
        else setStatus('● Participant found but video is blocked · this network may require a TURN relay');
      }
    },15000);
  }catch(e){
    console.error('PeerClinic connect failed',e);
    setStatus(`● Could not join consultation: ${e?.message||e}`);
  }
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
if(incoming){
  $('patientCode').value=full(incoming);
  show('patientJoin');
}else{
  const savedId=localStorage.getItem(SESSION_KEY), accounts=getAccounts(), account=savedId?accounts[savedId]:null;
  if(account){
    doctorId=savedId; doctor=account.name; doctorSession=true; loadAppointments();
    $('docName').textContent=doctor; show('dashboard'); renderQueue();
  }else{
    if(savedId)clearSession();
    show('landing');
  }
}
