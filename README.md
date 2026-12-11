# AirShare — Gesture-Based Cross-Device File Transfer

A capstone-ready web prototype for **Hand Gesture Recognition for Human–Computer Interaction**. AirShare pairs two devices with a room code, recognizes hand gestures using MediaPipe, and transfers files peer-to-peer using WebRTC DataChannels.

## Features

- Browser-based UI for laptop and mobile browsers
- Room-code pairing through a lightweight Socket.IO signaling server
- MediaPipe hand tracking using the device camera
- Gesture controls:
  - Open palm: activate gesture mode
  - Thumbs up: arm/confirm sending
  - Closed fist: send the selected file (after arming)
  - Victory sign: reset gesture mode
- Direct WebRTC file transfer with chunking and progress indicator
- File receive triggers a browser download
- Manual buttons remain available as an accessibility/fallback option

## Requirements

- Node.js 18 or newer
- Two modern browsers (Chrome or Edge recommended)
- Internet access for the MediaPipe model/CDN and STUN server
- Camera permission for gesture recognition

## Run locally

```bash
npm install
npm start
```

Open **http://localhost:3000** on the first device. For a second device on the same Wi-Fi, use the computer's LAN IP address, for example `http://192.168.1.10:3000`.

> Camera access is restricted by browsers to secure contexts. `localhost` is usually permitted, but a LAN address using plain HTTP may not be. For camera use on phones or other devices, deploy the app behind HTTPS (for example, a Node hosting service with automatic TLS), or configure HTTPS locally.

## How to use

1. Open the app on both devices.
2. Enter the same room code on both and tap **Join room**.
3. Wait for the status to show **Device connected**.
4. On the sending device, choose a file.
5. Enable the camera and allow permission.
6. Show an open palm or thumbs up to arm gesture sending.
7. Make a closed fist to send the selected file.
8. The receiving device automatically downloads the completed file.

You can also press **Send file** instead of using gestures.

## Architecture

```text
Device A browser                         Device B browser
┌──────────────────────┐                ┌──────────────────────┐
│ MediaPipe Hand Model │                │ MediaPipe Hand Model │
│ File picker + UI     │                │ Receive + download   │
│ WebRTC DataChannel   │◄══════════════►│ WebRTC DataChannel   │
└──────────┬───────────┘   File bytes    └───────────┬──────────┘
           │                                         │
           └──────────────┐       ┌──────────────────┘
                          ▼       ▼
                    ┌─────────────────┐
                    │ Node + Socket.IO│
                    │ Signaling only  │
                    └─────────────────┘
```

- **Frontend:** HTML, CSS, JavaScript
- **Gesture recognition:** MediaPipe Tasks Vision Hand Landmarker
- **Signaling:** Node.js, Express, Socket.IO
- **Data transport:** WebRTC DataChannel
- **NAT traversal:** Google STUN server (a TURN server may be needed on restrictive networks)

The signaling server relays WebRTC offer/answer and ICE candidate messages. The file bytes are sent over the peer connection, not uploaded to the Node server.

## Important prototype limitations

- This is a functional academic MVP, not a hardened production file-transfer product.
- The built-in STUN configuration may not connect across every corporate/mobile network. For reliable internet-wide connectivity, configure a TURN service and add its credentials to `rtcConfig` in `public/app.js`.
- The gesture classifier is a lightweight landmark heuristic. Thumb orientation can vary by camera/mirroring and hand orientation; validate and tune it with different users.
- Browser downloads and maximum file sizes vary by device and available memory. The current receiver buffers a file before creating its download.
- Use HTTPS for camera access outside localhost.
- Room codes are for pairing convenience, not authentication. Do not use this prototype to exchange sensitive files over untrusted networks.

## Suggested capstone evaluation

Test at least:
1. Pairing success rate across two browsers/devices
2. Gesture classification accuracy for each gesture (multiple users and lighting conditions)
3. Transfer time for small, medium, and large files
4. Transfer success rate on same Wi-Fi and across different networks
5. False activation rate while the user is not attempting a gesture

Record actual measured results in your report; do not claim untested accuracy or speed.

## Suggested future enhancements

- QR-code pairing and device names
- TURN server support and encrypted room authentication
- Better gesture model trained on a diverse dataset
- File queue, pause/resume, and checksum verification
- Android wrapper / installable PWA
- Transfer history and accessibility controls
