
const $ = id => document.getElementById(id);
const socket = io();

let pc = null;
let channel = null;
let localStream = null;
let selectedFile = null;
let peerConnected = false;
let remotePeerId = null;
let receiveMeta = null;
let receiveChunks = [];
let receiveBytes = 0;
let pendingIce = [];

const rtcConfig = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
};

function log(message) {
  const row = document.createElement("div");
  row.className = "log-entry";
  row.innerHTML = '<span class="log-dot"></span><span></span><time>Now</time>';
  row.children[1].textContent = message;
  $("activityLog").prepend(row);
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}

function setConnection(connected, text) {
  peerConnected = connected;
  $("connectionBadge").textContent = connected ? "Device connected" : "Not connected";
  $("connectionBadge").className = "badge " + (connected ? "good" : "muted");
  $("peerDot").classList.toggle("connected", connected);
  $("peerStatus").textContent = text;
  updateSendButton();
}

function updateSendButton() {
  $("sendBtn").disabled = !(
    selectedFile &&
    peerConnected &&
    channel &&
    channel.readyState === "open"
  );
}

function setState(title, detail) {
  $("transferState").querySelector("strong").textContent = title;
  $("transferState").querySelector("p").textContent = detail;
}

function progress(value) {
  const v = Math.max(0, Math.min(100, value));
  $("progressBar").style.width = v + "%";
  $("progressPercent").textContent = Math.round(v) + "%";
}

function makePeer() {
  if (pc) pc.close();

  pc = new RTCPeerConnection(rtcConfig);
  pendingIce = [];

  pc.onicecandidate = e => {
    if (e.candidate && remotePeerId) {
      socket.emit("ice-candidate", {
        to: remotePeerId,
        payload: e.candidate
      });
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") {
      setConnection(true, "Connected · ready to transfer");
      log("Secure peer connection established");
    }

    if (["failed", "disconnected", "closed"].includes(pc.connectionState)) {
      setConnection(false, "Device disconnected");
    }
  };

  pc.ondatachannel = e => setupChannel(e.channel);

  return pc;
}

function setupChannel(ch) {
  channel = ch;
  channel.binaryType = "arraybuffer";
  channel.bufferedAmountLowThreshold = 256 * 1024;

  channel.onopen = () => {
    setConnection(true, "Connected · ready to transfer");
    updateSendButton();
    toast("Devices connected successfully");
  };

  channel.onclose = () => {
    setConnection(false, "Transfer connection closed");
    updateSendButton();
  };

  channel.onmessage = handleData;
}

async function addPendingIce() {
  for (const candidate of pendingIce) {
    await pc.addIceCandidate(candidate);
  }
  pendingIce = [];
}

async function handleData(event) {
  if (typeof event.data === "string") {
    const msg = JSON.parse(event.data);

    if (msg.type === "file-meta") {
      receiveMeta = msg;
      receiveChunks = [];
      receiveBytes = 0;
      progress(0);
      setState("Receiving " + msg.name, "Receiving file from connected device…");
      log("Receiving " + msg.name);
    }

    if (msg.type === "file-end" && receiveMeta) {
      const blob = new Blob(receiveChunks, {
        type: receiveMeta.mime || "application/octet-stream"
      });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = receiveMeta.name;
      a.click();

      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setState("File received successfully", receiveMeta.name + " · " + formatBytes(blob.size));
      progress(100);
      log("Received " + receiveMeta.name);
      toast("File received — download started");

      receiveMeta = null;
      receiveChunks = [];
    }
  } else if (receiveMeta) {
    receiveChunks.push(event.data);
    receiveBytes += event.data.byteLength;
    progress(receiveBytes / receiveMeta.size * 100);
  }
}

// ROOM CONNECTION
socket.on("room-joined", async data => {
  const room = data.room;
  const peers = data.peers || [];

  if (room) {
    $("roomCode").value = room;
  }

  log("Joined room " + (room || ""));
  $("peerStatus").textContent = "Waiting for another device";

  if (peers.length > 0) {
    remotePeerId = peers[0];

    const peer = makePeer();
    setupChannel(peer.createDataChannel("airshare"));

    const offer = await peer.createOffer();
    await peer.setLocalDescription(offer);

    socket.emit("offer", {
      to: remotePeerId,
      payload: offer
    });

    setState("Connecting", "Contacting the other device…");
  } else {
    setState("Waiting for device", "Share this room code with your second device.");
  }
});

socket.on("peer-joined", () => {
  log("Another device joined the room");
  $("peerStatus").textContent = "Device found · connecting…";
  setState("Device found", "Establishing secure connection…");
});

// RECEIVE WEBRTC OFFER
socket.on("offer", async message => {
  const peer = makePeer();
  remotePeerId = message.from;

  await peer.setRemoteDescription(message.payload);
  await addPendingIce();

  const answer = await peer.createAnswer();
  await peer.setLocalDescription(answer);

  socket.emit("answer", {
    to: remotePeerId,
    payload: answer
  });
});

// RECEIVE WEBRTC ANSWER
socket.on("answer", async message => {
  if (pc) {
    remotePeerId = message.from;
    await pc.setRemoteDescription(message.payload);
    await addPendingIce();
  }
});

// RECEIVE ICE CANDIDATES
socket.on("ice-candidate", async message => {
  if (!pc) return;

  try {
    if (pc.remoteDescription) {
      await pc.addIceCandidate(message.payload);
    } else {
      pendingIce.push(message.payload);
    }
  } catch (e) {
    console.warn("ICE candidate error:", e);
  }
});

socket.on("peer-left", () => {
  setConnection(false, "Other device left the room");
  setState("Device disconnected", "Waiting for the other device to reconnect.");
  remotePeerId = null;
  log("Other device disconnected");
});

socket.on("app-error", message => {
  toast(message);
  $("joinBtn").disabled = false;
  $("joinBtn").innerHTML = 'Join room <span>→</span>';
});

// MANUAL ROOM ENTRY
$("joinBtn").onclick = () => {
  const code = $("roomCode").value.trim();

  if (code.length < 4) {
    return toast("Enter a room code with at least 4 characters.");
  }

  socket.emit("join-room", code);
  $("joinBtn").disabled = true;
  $("joinBtn").textContent = "Joining…";

  setTimeout(() => {
    $("joinBtn").disabled = false;
    $("joinBtn").innerHTML = 'Join room <span>→</span>';
  }, 2000);
};

// MANUAL FILE SELECTION
$("fileInput").onchange = e => {
  selectedFile = e.target.files[0] || null;
  renderFile();
};

$("clearFile").onclick = () => {
  selectedFile = null;
  $("fileInput").value = "";
  renderFile();
};

function renderFile() {
  const has = !!selectedFile;

  $("selectedFile").hidden = !has;
  $("fileTitle").textContent = has ? "File selected" : "Choose a file to send";
  $("fileSub").textContent = has
    ? "Select another file if needed"
    : "Any file type · Select from this device";

  $("selectedName").textContent = has ? selectedFile.name : "";
  $("selectedSize").textContent = has ? formatBytes(selectedFile.size) : "";

  updateSendButton();
}

function formatBytes(n) {
  if (n < 1024) return n + " B";

  const units = ["KB", "MB", "GB"];
  let i = -1;

  do {
    n /= 1024;
    i++;
  } while (n >= 1024 && i < 2);

  return n.toFixed(1) + " " + units[i];
}

// MANUAL FILE SENDING
async function sendFile() {
  if (!selectedFile || !channel || channel.readyState !== "open") {
    return toast("Connect another device and choose a file first.");
  }

  const file = selectedFile;

  channel.send(JSON.stringify({
    type: "file-meta",
    name: file.name,
    size: file.size,
    mime: file.type
  }));

  setState("Sending " + file.name, "Transferring directly to the other device…");
  log("Sending " + file.name);
  progress(0);

  const chunkSize = 64 * 1024;
  let offset = 0;

  while (offset < file.size) {
    if (channel.readyState !== "open") {
      throw new Error("Connection lost");
    }

    if (channel.bufferedAmount > 1024 * 1024) {
      await new Promise(resolve => {
        channel.onbufferedamountlow = resolve;
      });
    }

    const chunk = file.slice(offset, offset + chunkSize);
    channel.send(await chunk.arrayBuffer());

    offset += chunk.size;
    progress(offset / file.size * 100);
  }

  channel.send(JSON.stringify({ type: "file-end" }));

  setState("File sent successfully", file.name + " · " + formatBytes(file.size));
  log("Sent " + file.name);
  toast("File sent successfully");
}

$("sendBtn").onclick = () => {
  sendFile().catch(e => toast(e.message));
};

// CAMERA PREVIEW ONLY — NO GESTURE RECOGNITION
$("cameraBtn").onclick = async () => {
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
    localStream = null;

    $("camera").srcObject = null;
    $("cameraPlaceholder").style.display = "flex";
    $("cameraBadge").textContent = "Camera off";
    $("cameraBadge").className = "badge muted";
    $("cameraBtn").textContent = "Enable camera";
    return;
  }

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: 640, height: 480 },
      audio: false
    });

    $("camera").srcObject = localStream;
    $("cameraPlaceholder").style.display = "none";
    $("cameraBadge").textContent = "Camera active";
    $("cameraBadge").className = "badge good";
    $("cameraBtn").textContent = "Disable camera";
  } catch (e) {
    toast("Camera unavailable. Allow camera access and use HTTPS or localhost.");
    console.error(e);
  }
};

window.addEventListener("beforeunload", () => {
  if (localStream) {
    localStream.getTracks().forEach(track => track.stop());
  }

  if (pc) pc.close();
});
