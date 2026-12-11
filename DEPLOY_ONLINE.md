# Deploy AirShare online without installing Node.js on your computer

This project is configured for Render. You will use a web browser to upload the source to GitHub and connect the repository to Render. Render installs dependencies and runs the server in its cloud environment.

## What you need

- A GitHub account
- A Render account
- A browser
- The ZIP extracted on your computer (no Node.js installation required)

## Step 1 — Create a GitHub repository

1. Sign in at https://github.com
2. Click **New repository**.
3. Name it `airshare-capstone`.
4. Choose **Public** (or Private if your Render plan/account supports connecting it).
5. Click **Create repository**.

## Step 2 — Upload the project files using the browser

1. Open your new empty repository.
2. Click **Add file → Upload files**.
3. Open the extracted AirShare project folder on your computer.
4. Upload the contents of the folder, not the ZIP file itself. Make sure `package.json`, `server.js`, `render.yaml`, `README.md`, and the `public` folder are at the repository root.
5. Click **Commit changes**.

Do not upload `node_modules` if it exists.

## Step 3 — Deploy on Render

1. Visit https://render.com and sign up/sign in.
2. Choose **New + → Blueprint** (sometimes labelled **New Blueprint Instance**).
3. Connect your GitHub account and select `airshare-capstone`.
4. Render reads `render.yaml`. Review the service and click **Apply** / **Deploy**.
5. Wait for the first deployment to finish. The build log should show npm installing packages and the server starting.
6. Render will provide a URL similar to `https://airshare-capstone.onrender.com`.

## Step 4 — Test on two devices

1. Open the Render HTTPS URL on your laptop.
2. Open the same URL on your phone.
3. Enter the same room code on both devices and join.
4. Wait for the connection status to say **Device connected**.
5. Select a test file on the sending device.
6. Allow camera access and test the gestures.

The HTTPS website permits camera access after you grant browser permission.

## Important notes

- The Render free service may sleep when idle. The first visit after inactivity can take a little time to start.
- WebRTC direct connectivity depends on both networks. The included public STUN server is not enough for every network. If devices cannot connect, a TURN relay service must be configured in `public/app.js` and its credentials kept private (do not commit secrets to a public GitHub repository).
- This is a capstone prototype. Room codes are not authentication, and this version is not intended for sensitive files.
- The app's signaling server handles pairing messages; file bytes are intended to travel over the WebRTC data channel rather than being uploaded to Render.
- Test with small, non-sensitive files first.
