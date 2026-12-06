# PeerClinic - Decentralised Doctor-Patient Video Consultation

## Project Overview
PeerClinic is a simple decentralised web application for one-to-one online consultation between a doctor and a patient. Both users open the same static website, enter the same consultation room and password, and communicate through a direct WebRTC connection.

The project follows the assignment requirement that user data must not be stored or forwarded by an application server or central database. GitHub Pages is used only to host the static HTML, CSS and JavaScript. Trystero uses public relays for initial peer discovery/signaling; after connection, consultation chat and media travel through WebRTC between the browsers.

## Team Members and Roles

| Member | Role / Contribution |
|---|---|
| **Nilanjan Das** | Frontend & P2P Integration - designed the doctor-patient consultation interface, integrated room joining, WebRTC video/audio controls, consultation chat, invite-link flow, and helped test the application on different browser/device sessions. |
| **Aryan Kumar** | Decentralised Data & Reliability - worked on chat synchronization, local browser history, duplicate-message prevention, Lamport ordering, room/password handling, and testing reconnect/late-join behavior. |
| **Member 3 - add name & SAP ID** | Testing & Documentation - add the actual work and commits completed by this member. |
| **Member 4 - add name & SAP ID** | UI/Deployment - add the actual work and commits completed by this member. |

> Important: The assignment requires every member to make commits. Replace the two placeholders with the actual group members and describe only work they really committed.

## Live Link
`https://<your-github-username>.github.io/P2P_App/submissions/<group-name>/`

Replace this placeholder after GitHub Pages deployment.

## What the App Does
1. Doctor and patient open PeerClinic on two devices or browsers.
2. They select their role and enter their name.
3. Both enter the same hard-to-guess consultation room and password.
4. The public relay helps the browsers discover each other.
5. WebRTC establishes the peer-to-peer connection.
6. Doctor and patient can communicate using live video/audio and text chat.
7. Chat history is kept locally in the user's browser rather than in a central database.
8. Either user can leave the consultation and close the direct connection.

## How to Use
1. Open the deployed PeerClinic GitHub Pages link on the doctor's device.
2. Select **Doctor**, enter a name, room code and password, then click **Join Consultation**.
3. Copy the invite link and share it with the patient. Share the password separately.
4. On the patient's device, open the link, select **Patient**, enter a name and the same password, and join.
5. Allow camera and microphone permission on both devices.
6. Wait until the status shows that the peer/video connection is established.
7. Use **Mute Mic**, **Turn Camera Off**, and the consultation chat as needed.
8. Click **Leave** when the consultation is finished.

## P2P Architecture

```text
        GitHub Pages
     (serves static files)
             |
     Doctor Browser       Patient Browser
             \             /
              \ Signaling /
               Public Relay
                    |
        discovery information only

After discovery:

     Doctor Browser <=================> Patient Browser
              WebRTC P2P video/audio/chat
```

The relay is an introducer. It is not the application backend and does not store the consultation chat. WebRTC connections are encrypted by default.

## Technologies, Libraries and Services Used
- **HTML5** - page structure.
- **CSS3** - responsive user interface.
- **JavaScript (ES Modules)** - application logic.
- **WebRTC** - direct browser-to-browser audio/video and data transport.
- **Trystero 0.26.0** - serverless WebRTC peer discovery and room/actions abstraction.
- **Public Trystero/Nostr relays** - signaling/peer discovery only.
- **Browser localStorage** - small local consultation chat history and basic preferences.
- **GitHub Pages** - static application hosting.

No application server or central database is required.

## Decentralised Problems Solved

### 1. Late joiners see no history
**Why it happens:** A message sent before the second peer connects is normally missed.

**Our solution:** Each browser keeps recent chat history locally. When a peer joins, the existing peer sends its recent history directly to the new peer through a dedicated `history` P2P action.

### 2. Data lost on refresh
**Why it happens:** JavaScript memory is cleared when the page refreshes.

**Our solution:** Recent chat messages are saved in browser `localStorage` using a room-specific key. After refresh, that device can restore its locally stored history. No central database is used.

### 3. Messages in the wrong order
**Why it happens:** Device clocks can differ and two users can send messages at nearly the same time.

**Our solution:** Messages contain a Lamport-style logical counter. The UI sorts messages by logical counter and then message ID for a deterministic order.

### 4. Duplicate messages
**Why it happens:** History synchronization or reconnection can cause the same message to be received more than once.

**Our solution:** Every message receives a unique ID. A `seen` set records processed IDs and ignores a message if its ID has already been handled.

### 5. Strangers in the room
**Why it happens:** Simple room names can be guessed.

**Our solution:** PeerClinic expects a hard-to-guess consultation room plus a shared room password. Trystero uses the password while establishing the room connection. Invite links contain the room but not the password.

### 6. Malicious text input
**Why it happens:** A peer could attempt to send HTML/script content or an extremely large text payload.

**Our solution:** Inputs have length limits, incoming text is bounded, and messages are displayed with DOM `textContent` rather than `innerHTML`, preventing received text from being interpreted as executable HTML.

## Problems We Actually Faced While Building

### Problem 1 - Original design depended on a Node.js server
**Why it happened:** The first prototype used a Node/WebSocket backend for appointments and signaling, which is a common design for video applications but did not match this assignment's no-application-server rule.

**What we tried:** We first kept the backend and simplified only the frontend.

**Final solution:** We redesigned PeerClinic as a static GitHub Pages application and used Trystero for serverless peer discovery, removing the application backend/database dependency.

### Problem 2 - Connecting two browsers without knowing each other's address
**Why it happened:** Browsers need signaling information before a WebRTC connection can start.

**What we tried:** Direct browser logic alone cannot discover an unknown peer over the internet.

**Final solution:** We used Trystero public relays only for initial discovery/signaling. Once connected, the consultation communication uses WebRTC peer-to-peer.

### Problem 3 - A patient joining later missed earlier chat
**Why it happened:** P2P messages are delivered only to peers that are connected at that time.

**What we tried:** Initially, chat was displayed only from live messages.

**Final solution:** We added local history plus a `history` synchronization action that sends recent messages directly when a new peer joins.

### Problem 4 - History sync could display the same message twice
**Why it happened:** A message could arrive live and later appear again inside synchronized history.

**What we tried:** Rendering every received object caused repeated messages.

**Final solution:** We assigned unique IDs and track already-seen IDs before adding messages to the interface.

### Problem 5 - Timestamp ordering was unreliable
**Why it happened:** Doctor and patient devices may have different clock times.

**What we tried:** Sorting only by `Date.now()` could produce inconsistent ordering.

**Final solution:** We used a Lamport-style logical counter and a stable message-ID tie breaker.

### Problem 6 - Unsafe chat content
**Why it happened:** Peer input cannot automatically be trusted just because the connection is P2P.

**What we tried:** Normal string rendering can become unsafe if HTML is inserted directly.

**Final solution:** Messages are length-limited and rendered with `textContent`; HTML received from another peer is shown as plain text instead of being executed.

## Privacy and Security Notes
- Consultation media is transported using WebRTC.
- The application does not intentionally upload consultation chat to a central application database.
- Use a different hard-to-guess room and password for each consultation.
- Do not put the password in the invite URL.
- Local chat history remains on each participating browser until its site data is cleared.
- This is an academic demonstration project, not a production medical system.

## Folder Structure
```text
PeerClinic/
|-- index.html
|-- style.css
|-- app.js
`-- README.md
```

## GitHub Pages Deployment
1. Put these files inside `submissions/<group-name>/` in the assignment repository fork.
2. Each group member should commit their own contribution using their own GitHub account.
3. Push the commits to the fork.
4. Enable GitHub Pages from the `main` branch/root.
5. Test the live URL using two different devices.
6. Update the **Live Link** section and add screenshots to this README before submission.
7. Open the required pull request to the teacher's repository.

## Screenshots
Add real screenshots after deploying and testing on two devices:

- `screenshots/join-page.png` - doctor/patient join screen.
- `screenshots/doctor-patient-call.png` - active P2P video consultation.
- `screenshots/chat-sync.png` - consultation chat/history demonstration.

## Assignment Compliance Checklist
- [x] Original application idea: doctor-patient P2P consultation.
- [x] Direct WebRTC communication between peers.
- [x] No application server/database stores or forwards consultation chat.
- [x] Static files suitable for GitHub Pages.
- [x] Public relay used only for peer discovery/signaling.
- [x] At least four decentralised-system problems addressed (six documented above).
- [x] Libraries/services credited.
- [x] Five or more development problems documented with cause, attempt and final solution.
- [ ] Replace Member 3 and Member 4 placeholders.
- [ ] Ensure every member has visible Git commits.
- [ ] Add final GitHub Pages live link.
- [ ] Add real screenshots from the deployed application.
- [ ] Test the final site between two different devices/networks.

## Credits / References
- Assignment and concept notes provided by Yogesh Rathia / Yogesh Ram Rathia, School of Computer Science, UPES.
- Trystero: serverless WebRTC library by dmotz.
- WebRTC API documentation: MDN Web Docs.
- GitHub Pages documentation.
