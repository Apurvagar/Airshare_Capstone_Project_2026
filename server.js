const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.status(200).send('ok'));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

io.on('connection', (socket) => {
  socket.on('join-room', (rawCode) => {
    const room = String(rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
    if (!room) return socket.emit('app-error', 'Please enter a room code.');
    const existing = Array.from(io.sockets.adapter.rooms.get(room) || []).filter(id => id !== socket.id);
    if (existing.length >= 1) return socket.emit('app-error', 'This room already has two devices. Use another room code.');
    socket.join(room);
    socket.data.room = room;
    socket.emit('room-joined', { room, peers: existing });
    socket.to(room).emit('peer-joined', { peerId: socket.id });
  });

  for (const event of ['offer', 'answer', 'ice-candidate']) {
    socket.on(event, ({ to, payload }) => {
      if (to && payload) io.to(to).emit(event, { from: socket.id, payload });
    });
  }

  socket.on('disconnect', () => {
    if (socket.data.room) socket.to(socket.data.room).emit('peer-left', { peerId: socket.id });
  });
});

server.listen(PORT, () => console.log(`AirShare listening on ${PORT}`));
