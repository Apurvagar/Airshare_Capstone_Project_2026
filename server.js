const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ status: "ok", app: "AirShare" }));

// Signaling only: file bytes travel peer-to-peer through WebRTC data channels.
io.on("connection", socket => {
  socket.on("join-room", rawCode => {
    const code = String(rawCode || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    if (code.length < 4) return socket.emit("room-error", "Enter a room code with at least 4 characters.");
    const room = io.sockets.adapter.rooms.get(code);
    if (room && room.size >= 2 && !room.has(socket.id)) {
      return socket.emit("room-error", "That room already has two devices. Use another code.");
    }
    socket.join(code);
    socket.data.room = code;
    socket.emit("room-joined", { code, peers: [...(io.sockets.adapter.rooms.get(code) || [])].filter(id => id !== socket.id).length });
    socket.to(code).emit("peer-joined");
  });

  for (const event of ["offer", "answer", "ice-candidate"]) {
    socket.on(event, payload => {
      if (socket.data.room) socket.to(socket.data.room).emit(event, payload);
    });
  }

  socket.on("disconnect", () => {
    if (socket.data.room) socket.to(socket.data.room).emit("peer-left");
  });
});

server.listen(PORT, "0.0.0.0", () => console.log(`AirShare running on http://localhost:${PORT}`));