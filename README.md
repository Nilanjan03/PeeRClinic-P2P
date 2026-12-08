# PeerClinic - Scheduled Doctor-Patient P2P Video Consultation

## Project Overview
PeerClinic is a decentralised browser-based telemedicine prototype for scheduled online doctor-patient consultations. A doctor logs into the frontend portal, schedules patients, and receives a separate private joining code and invitation link for every appointment. The doctor can copy the invitation or open a pre-filled WhatsApp message. The patient opens the link (or manually enters the code), enters the waiting room, enables camera/microphone, and joins the doctor for a direct WebRTC consultation. When the consultation is complete, the doctor ends the meeting and the appointment is marked Completed.

> Assignment design: the portal does not use an application database/server to store or forward consultation messages/media. Doctor login and appointment queue are demonstration features stored in the doctor's browser using localStorage. WebRTC/Trystero is used for peer discovery and direct browser-to-browser consultation communication.

## Members and Contributions
| Member | Role / Contribution | 
|---|---|
| **Nilanjan Das** | Frontend design and doctor dashboard; appointment scheduling and patient queue; unique consultation code/link generation; WhatsApp invitation workflow; integration and testing of the doctor consultation flow. |
| **Aryan Kumar** | WebRTC/Trystero P2P consultation logic; patient waiting-room and joining flow; camera/microphone and chat controls; peer connection handling; testing patient-side consultation and P2P communication. |


## Main Workflow
1. Doctor opens PeerClinic and enters the Doctor Portal.
2. Doctor signs in using the frontend demonstration login.
3. Doctor selects **Schedule Patient** and enters patient name, WhatsApp number, date, time, and consultation reason.
4. PeerClinic generates a unique code such as `PC-7K4M9Q` and a patient invitation URL.
5. The appointment appears in the doctor's consultation queue with its own code and actions.
6. Doctor uses **Copy invite** or **WhatsApp** to send the patient the joining information.
7. Patient opens the link or enters the joining code manually.
8. Patient enters their name and reaches the waiting room. Camera and microphone permission is requested.
9. Doctor clicks **Start** for that patient. Both browsers join the same private P2P room.
10. WebRTC carries video/audio directly between the browsers. The consultation also includes a small P2P text chat.
11. Doctor clicks **End consultation**. The appointment is marked **Completed** in the local doctor queue.

## How to Run
The project is static and can be hosted on GitHub Pages. Upload `index.html`, `style.css`, and `app.js` to the group's submission folder and enable GitHub Pages.

Live link: ** https://nilanjan03.github.io/PeeRClinic-P2P/ **

For testing, open the deployed HTTPS link on two devices. On one device use Doctor Portal and create an appointment. On the second device open the generated patient link. Allow camera and microphone access on both devices.

## Libraries and Services
- **WebRTC** - browser real-time audio/video and peer communication.
- **Trystero 0.26.0** - serverless WebRTC peer discovery/signaling through public relays.
- **Browser MediaDevices API (`getUserMedia`)** - camera and microphone access.
- **localStorage** - doctor profile and appointment queue on the doctor's own browser only.
- **GitHub Pages** - static hosting.
- **WhatsApp URL sharing** - opens a pre-filled patient invitation; PeerClinic itself does not send WhatsApp messages.

## Decentralised Problems Addressed
### 1. Data lost on refresh
The doctor's appointment queue is stored in localStorage, so scheduled appointments remain after refreshing that same browser.

### 2. Strangers in the room
Each appointment receives a randomly generated six-character consultation code. The code is also used to derive the private Trystero room password, making accidental room collisions harder.

### 3. Malicious text input
User-entered text is sanitized/limited and chat content is inserted using DOM text nodes/textContent instead of rendering peer-supplied HTML.

### 4. Peers cannot find each other without an application server
Trystero uses public signaling infrastructure to introduce the two browsers. After the WebRTC connection is established, consultation media/data is exchanged peer-to-peer.

### 5. Sharing room names is error-prone
Every appointment has a generated invitation URL containing the consultation code. The doctor can copy the complete invitation or open a pre-filled WhatsApp message.

## Problems Faced During Development
### Problem 1 - Patient and doctor were joining different rooms
**Why:** Formatting differences such as `PC-ABC123` versus `ABC123` can produce mismatched room names.  
**Tried:** Passing the visible code directly to the P2P library.  
**Final solution:** Normalize every code to the same six-character room identifier before joining.

### Problem 2 - Camera preview did not appear
**Why:** Browser camera/microphone permission can be blocked, and media APIs require a secure context on deployed sites.  
**Tried:** Starting the video only after another peer connected.  
**Final solution:** Request `getUserMedia()` when the participant enters the consultation/waiting room, show a local preview immediately, and deploy through HTTPS on GitHub Pages.

### Problem 3 - Patient invitation was difficult to type
**Why:** Manually copying room identifiers is error-prone.  
**Tried:** Displaying only a room code.  
**Final solution:** Generate both a short joining code and URL query parameter, plus Copy Invite and WhatsApp actions.

### Problem 4 - A server-based appointment system would violate the assignment rule
**Why:** A normal login/database/backend would centrally store patient data.  
**Tried:** An earlier Node/WebSocket-style design.  
**Final solution:** Keep the assignment prototype static: demonstration login and appointments stay in the doctor's localStorage, while consultation communication uses WebRTC P2P.

### Problem 5 - Doctor needed to know which consultation was completed
**Why:** With several patients, a single generic room does not represent a real consultation queue.  
**Tried:** Reusing one room for every patient.  
**Final solution:** Generate a separate room code/link for each scheduled appointment and maintain Scheduled / Ready / Completed status locally.

### Problem 6 - Remote video can take time to appear
**Why:** Peer discovery and WebRTC negotiation are asynchronous and network-dependent.  
**Tried:** Showing an empty video panel.  
**Final solution:** Add explicit Waiting, Participant connected, and Secure P2P video connected states so users can see connection progress.

## Privacy and Assignment Scope
This is an academic P2P prototype, not a production medical-record system. Do not use real sensitive medical information. A production telemedicine system would require secure authentication, access control, compliant patient-data storage, auditing, TURN infrastructure, consent handling, and other healthcare/security controls beyond this assignment.

## Mobile + PC support
This build includes responsive layouts for phones, tablets, laptops and desktop browsers. Video elements use inline playback, controls are touch-friendly, and the same consultation code can be used across phone-to-PC, phone-to-phone and PC-to-PC sessions. Camera/microphone access still requires HTTPS and browser permission. Network environments that block direct WebRTC may require TURN infrastructure.
