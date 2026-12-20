const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 2e6, transports: ['polling'] }); // photos capped ~2MB
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ ok: true, rooms: rooms.size }));

const rooms = new Map(); // code -> {code, hostId, state, players:Map, photos:[], endsAt, timer}
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function makeCode() {
  let c;
  do { c = Array.from({length:4}, () => LETTERS[Math.floor(Math.random()*LETTERS.length)]).join(''); }
  while (rooms.has(c));
  return c;
}
function publicState(room) {
  return {
    code: room.code, state: room.state, hostId: room.hostId, endsAt: room.endsAt,
    players: [...room.players.values()].map(p => ({ id:p.id, name:p.name, hp:p.hp, alive:p.hp>0, hits:p.hits })),
    photoCount: room.photos.length,
  };
}
function broadcast(room) { io.to(room.code).emit('state', publicState(room)); }
function endMatch(room, reason) {
  if (room.state !== 'playing') return;
  room.state = 'ended';
  clearTimeout(room.timer);
  const ranked = [...room.players.values()].sort((a,b) => b.hp - a.hp || b.hits - a.hits);
  io.to(room.code).emit('matchEnd', {
    reason, winner: ranked[0] ? { id: ranked[0].id, name: ranked[0].name, hp: ranked[0].hp } : null,
    players: publicState(room).players, photos: room.photos,
  });
  broadcast(room);
}

io.on('connection', (socket) => {
  let myRoom = null;

  socket.on('createRoom', ({ name }, cb) => {
    const code = makeCode();
    const room = { code, hostId: socket.id, state: 'lobby', players: new Map(), photos: [], endsAt: null, timer: null };
    room.players.set(socket.id, { id: socket.id, name: (name||'Player').slice(0,20), hp: 5, hits: 0 });
    rooms.set(code, room);
    myRoom = room; socket.join(code);
    cb && cb({ ok: true, code, you: socket.id });
    broadcast(room);
  });

  socket.on('joinRoom', ({ code, name }, cb) => {
    code = (code||'').toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) return cb && cb({ ok: false, error: 'Room পাওয়া যায়নি / Room not found' });
    if (room.state !== 'lobby') return cb && cb({ ok: false, error: 'Match শুরু হয়ে গেছে / Match already started' });
    if (room.players.size >= 6) return cb && cb({ ok: false, error: 'Room full (6)' });
    room.players.set(socket.id, { id: socket.id, name: (name||'Player').slice(0,20), hp: 5, hits: 0 });
    myRoom = room; socket.join(code);
    cb && cb({ ok: true, code, you: socket.id });
    broadcast(room);
  });

  socket.on('startMatch', ({ minutes } = {}) => {
    const room = myRoom;
    if (!room || room.hostId !== socket.id || room.state !== 'lobby') return;
    if (room.players.size < 2) return socket.emit('errorMsg', 'কমপক্ষে ২ জন লাগবে / Need at least 2 players');
    const mins = Math.min(10, Math.max(1, minutes || 3));
    room.state = 'playing';
    room.endsAt = Date.now() + mins * 60 * 1000;
    room.photos = [];
    for (const p of room.players.values()) { p.hp = 5; p.hits = 0; }
    room.timer = setTimeout(() => endMatch(room, 'time'), mins * 60 * 1000);
    io.to(room.code).emit('matchStart', publicState(room));
    broadcast(room);
  });

  // photo: small JPEG data URL; targetId: opponent id or null = miss
  socket.on('shoot', ({ photo, targetId } = {}, cb) => {
    const room = myRoom;
    if (!room || room.state !== 'playing') return cb && cb({ ok:false, error:'Match চলছে না' });
    const me = room.players.get(socket.id);
    if (!me || me.hp <= 0) return cb && cb({ ok:false, error:'তুমি out / You are out' });
    if (photo && typeof photo === 'string' && photo.startsWith('data:image/jpeg') && photo.length < 600000) {
      room.photos.push({ by: me.name, byId: me.id, targetId: targetId || null,
        targetName: targetId && room.players.get(targetId) ? room.players.get(targetId).name : null,
        photo, at: Date.now() });
      if (room.photos.length > 60) room.photos.shift();
    }
    let hit = null;
    if (targetId && targetId !== socket.id) {
      const target = room.players.get(targetId);
      if (target && target.hp > 0) {
        target.hp -= 1; me.hits += 1; hit = { targetId, hp: target.hp };
        io.to(targetId).emit('youGotHit', { by: me.name, hp: target.hp });
        io.to(room.code).emit('hitEvent', { by: me.name, target: target.name, hp: target.hp });
      }
    }
    cb && cb({ ok: true, hit });
    broadcast(room);
    const alive = [...room.players.values()].filter(p => p.hp > 0);
    if (alive.length <= 1) endMatch(room, 'lastAlive');
  });

  socket.on('disconnect', () => {
    const room = myRoom;
    if (!room) return;
    room.players.delete(socket.id);
    if (room.players.size === 0) { clearTimeout(room.timer); rooms.delete(room.code); return; }
    if (room.hostId === socket.id) room.hostId = [...room.players.keys()][0];
    broadcast(room);
    if (room.state === 'playing') {
      const alive = [...room.players.values()].filter(p => p.hp > 0);
      if (alive.length <= 1) endMatch(room, 'lastAlive');
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`LaserTag running on http://localhost:${PORT}`));
