# AirShare Gesture Upgrade

An upgraded browser-based gesture-assisted file transfer app for the AirShare capstone.

## Features
- Room-code pairing for two devices.
- Peer-to-peer file transfer using WebRTC DataChannel.
- Select multiple files with the browser's file picker.
- Use gestures to navigate and choose among selected files:
  - Open palm: activate gesture control.
  - Swipe left/right: previous/next file.
  - Thumbs up: confirm the highlighted file.
  - Closed fist: send the confirmed file.
  - Victory sign: cancel confirmation.
- Manual buttons remain available as a fallback.

## Browser limitation
A webpage cannot open the operating system file picker from a camera gesture. Click **Choose files** once and select one or more files. After that, gestures can navigate and select a file from the chosen list.

## Deploy on Render
This project includes `render.yaml`. Upload the project contents to your GitHub repository (with `server.js`, `package.json`, `render.yaml`, and the `public` folder at the repository root). Render can deploy it as a Blueprint or as a Node web service.

## Local run (optional)
Requires Node.js only if running locally:

```bash
npm install
npm start
```

Open http://localhost:3000.

## Notes and limitations
- Camera access requires HTTPS (Render provides HTTPS).
- Hand tracking loads MediaPipe Tasks Vision from a CDN and needs internet access.
- WebRTC uses public STUN servers. Some networks require a TURN relay; without TURN, peer-to-peer connection may fail on restrictive networks.
- This is a capstone prototype, not a production-secure file sharing service. Use private room codes and avoid sensitive files.
