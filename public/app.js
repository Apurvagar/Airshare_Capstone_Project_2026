import { HandLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

const $ = id => document.getElementById(id);
const socket = io();
let pc = null, channel = null, localStream = null, landmarker = null;
let selectedFile = null, joined = false, peerConnected = false, gestureArmed = false;
let lastGesture = "", lastGestureAt = 0, receiveMeta = null, receiveChunks = [], receiveBytes = 0;

const rtcConfig = { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] };
function log(message) {
  const row = document.createElement("div"); row.className = "log-entry";
  row.innerHTML = '<span class="log-dot"></span><span></span><time>Now</time>';
  row.children[1].textContent = message;
  $("activityLog").prepend(row);
}
function toast(message) { const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2600); }
function setConnection(connected, text) {
  peerConnected=connected; $("connectionBadge").textContent=connected?"Device connected":"Not connected";
  $("connectionBadge").className="badge "+(connected?"good":"muted");
  $("peerDot").classList.toggle("connected",connected); $("peerStatus").textContent=text;
  updateSendButton();
}
function updateSendButton(){ $("sendBtn").disabled=!(selectedFile && peerConnected && channel && channel.readyState==="open"); }
function setState(title, detail) { $("transferState").querySelector("strong").textContent=title; $("transferState").querySelector("p").textContent=detail; }
function progress(value){const v=Math.max(0,Math.min(100,value));$("progressBar").style.width=v+"%";$("progressPercent").textContent=Math.round(v)+"%";}
function makePeer() {
  if(pc) pc.close();
  pc=new RTCPeerConnection(rtcConfig);
  pc.onicecandidate=e=>{if(e.candidate)socket.emit("ice-candidate",e.candidate);};
  pc.onconnectionstatechange=()=>{if(pc.connectionState==="connected"){setConnection(true,"Connected · ready to transfer");log("Secure peer connection established");} if(["failed","disconnected","closed"].includes(pc.connectionState)){setConnection(false,"Device disconnected");}};
  pc.ondatachannel=e=>setupChannel(e.channel);
  return pc;
}
function setupChannel(ch) {
  channel=ch; channel.binaryType="arraybuffer"; channel.bufferedAmountLowThreshold=256*1024;
  channel.onopen=()=>{setConnection(true,"Connected · ready to transfer");updateSendButton();toast("Devices connected successfully");};
  channel.onclose=()=>{setConnection(false,"Transfer connection closed");updateSendButton();};
  channel.onmessage=handleData;
}
async function handleData(event) {
  if(typeof event.data==="string"){
    const msg=JSON.parse(event.data);
    if(msg.type==="file-meta"){receiveMeta=msg;receiveChunks=[];receiveBytes=0;progress(0);setState("Receiving "+msg.name,"Receiving file from connected device…");log("Receiving "+msg.name);}
    if(msg.type==="file-end" && receiveMeta){
      const blob=new Blob(receiveChunks,{type:receiveMeta.mime||"application/octet-stream"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=receiveMeta.name;a.click();URL.revokeObjectURL(url);
      setState("File received successfully",receiveMeta.name+" · "+formatBytes(blob.size));progress(100);log("Received "+receiveMeta.name);toast("File received — download started");receiveMeta=null;receiveChunks=[];
    }
  } else if(receiveMeta){
    receiveChunks.push(event.data);receiveBytes+=event.data.byteLength;
    progress(receiveBytes/receiveMeta.size*100);
  }
}
socket.on("room-joined", async ({code,peers})=>{
  joined=true;$("roomCode").value=code;log("Joined room "+code);
  if(peers>0){const peer=makePeer();setupChannel(peer.createDataChannel("airshare"));const offer=await peer.createOffer();await peer.setLocalDescription(offer);socket.emit("offer",offer);}
  else setState("Waiting for device","Share room code "+code+" with your second device.");
});
socket.on("peer-joined",()=>{log("Another device joined the room");if(!pc)setState("Device found","Establishing secure connection…");});
socket.on("offer",async offer=>{const peer=makePeer();await peer.setRemoteDescription(offer);const answer=await peer.createAnswer();await peer.setLocalDescription(answer);socket.emit("answer",answer);});
socket.on("answer",async answer=>{if(pc)await pc.setRemoteDescription(answer);});
socket.on("ice-candidate",async candidate=>{try{if(pc)await pc.addIceCandidate(candidate);}catch(e){console.warn(e);}});
socket.on("peer-left",()=>{setConnection(false,"Other device left the room");setState("Device disconnected","Waiting for the other device to reconnect.");log("Other device disconnected");});
socket.on("room-error",msg=>toast(msg));
$("joinBtn").onclick=()=>{const code=$("roomCode").value.trim();if(code.length<4)return toast("Enter a room code with at least 4 characters.");socket.emit("join-room",code);$("joinBtn").disabled=true;$("joinBtn").textContent="Joining…";setTimeout(()=>{$("joinBtn").disabled=false;$("joinBtn").innerHTML='Join room <span>→</span>';},1200);};
$("fileInput").onchange=e=>{selectedFile=e.target.files[0]||null;renderFile();};
$("clearFile").onclick=()=>{selectedFile=null;$("fileInput").value="";renderFile();};
function renderFile(){const has=!!selectedFile;$("selectedFile").hidden=!has;$("fileTitle").textContent=has?"File selected":"Choose a file to send";$("fileSub").textContent=has?"Select another file if needed":"Any file type · Select from this device";$("selectedName").textContent=has?selectedFile.name:"";$("selectedSize").textContent=has?formatBytes(selectedFile.size):"";updateSendButton();}
function formatBytes(n){if(n<1024)return n+" B";const units=["KB","MB","GB"];let i=-1;do{n/=1024;i++;}while(n>=1024&&i<2);return n.toFixed(1)+" "+units[i];}
async function sendFile(){
  if(!selectedFile||!channel||channel.readyState!=="open")return toast("Connect another device and choose a file first.");
  const file=selectedFile;channel.send(JSON.stringify({type:"file-meta",name:file.name,size:file.size,mime:file.type}));
  setState("Sending "+file.name,"Transferring directly to the other device…");log("Sending "+file.name);progress(0);
  const chunkSize=64*1024;let offset=0;
  while(offset<file.size){
    if(channel.readyState!=="open")throw new Error("Connection lost");
    if(channel.bufferedAmount>1024*1024)await new Promise(resolve=>{channel.onbufferedamountlow=resolve;});
    const chunk=file.slice(offset,offset+chunkSize);channel.send(await chunk.arrayBuffer());offset+=chunk.size;progress(offset/file.size*100);
  }
  channel.send(JSON.stringify({type:"file-end"}));setState("File sent successfully",file.name+" · "+formatBytes(file.size));log("Sent "+file.name);toast("File sent successfully");
}
$("sendBtn").onclick=()=>sendFile().catch(e=>toast(e.message));
$("cameraBtn").onclick=async()=>{
  if(localStream){localStream.getTracks().forEach(t=>t.stop());localStream=null;$("camera").srcObject=null;$("cameraPlaceholder").style.display="flex";$("cameraBadge").textContent="Camera off";$("cameraBadge").className="badge muted";$("cameraBtn").textContent="Enable camera";return;}
  try{
    localStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"user",width:640,height:480},audio:false});
    $("camera").srcObject=localStream;$("cameraPlaceholder").style.display="none";$("cameraBadge").textContent="Camera active";$("cameraBadge").className="badge good";$("cameraBtn").textContent="Disable camera";
    await initGestureRecognition();
  }catch(e){toast("Camera unavailable. Allow camera access and use HTTPS or localhost.");console.error(e);}
};
async function initGestureRecognition(){
  try{
    const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
    landmarker=await HandLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",delegate:"GPU"},runningMode:"VIDEO",numHands:1});
    detectLoop();
  }catch(e){toast("Gesture model could not load. Check your internet connection.");console.error(e);}
}
function fingerUp(lm,tip,pip){return lm[tip].y<lm[pip].y;}
function classify(lm){
  const index=fingerUp(lm,8,6),middle=fingerUp(lm,12,10),ring=fingerUp(lm,16,14),pinky=fingerUp(lm,20,18);
  const thumb=lm[4].x<lm[3].x; // mirrored front-camera heuristic
  if(index&&middle&&!ring&&!pinky)return "Victory sign";
  if(index&&middle&&ring&&pinky)return "Open palm";
  if(!index&&!middle&&!ring&&!pinky)return "Closed fist";
  if(thumb&&!index&&!middle&&!ring&&!pinky)return "Thumbs up";
  return "Unknown";
}
let lastVideoTime=-1;
function detectLoop(){
  if(!landmarker||!localStream)return;
  const video=$("camera");
  if(video.readyState>=2&&video.currentTime!==lastVideoTime){
    lastVideoTime=video.currentTime;
    const result=landmarker.detectForVideo(video,performance.now());
    const gesture=result.landmarks?.length?classify(result.landmarks[0]):"None";
    $("gestureName").textContent=gesture;
    $("gestureOverlay").textContent=gesture==="None"?"No hand detected":gesture;
    const now=Date.now();
    if(gesture!=="Unknown"&&gesture!=="None"&&gesture!==lastGesture&&now-lastGestureAt>1000){
      lastGesture=gesture;lastGestureAt=now;onGesture(gesture);
    }
    if(gesture==="None")lastGesture="";
  }
  requestAnimationFrame(detectLoop);
}
function onGesture(gesture){
  if(gesture==="Open palm"){gestureArmed=true;toast("Gesture mode activated");log("Open palm detected · gesture mode active");}
  else if(gesture==="Thumbs up"){gestureArmed=true;toast("Ready — make a fist to send");log("Thumbs up detected · send armed");}
  else if(gesture==="Closed fist"){
    if(gestureArmed&&selectedFile&&peerConnected){gestureArmed=false;sendFile().catch(e=>toast(e.message));}
    else toast("Choose a file, connect a device, then show an open palm or thumbs up first.");
  }else if(gesture==="Victory sign"){gestureArmed=false;toast("Gesture mode reset");}
}
window.addEventListener("beforeunload",()=>{if(localStream)localStream.getTracks().forEach(t=>t.stop());if(pc)pc.close();});
