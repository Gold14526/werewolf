import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from '../server/index.mjs';
import { STANDARD_CONFIG, isWolfRole } from '../web/engine.js';
import { handleApi } from '../worker/api.js';
import { TestD1Database } from './d1-shim.js';

const config = {
  roles: { wolf: 1, wolfKing: 1, whiteWolfKing: 1, villager: 4, fool: 1, knight: 1 },
  victory: 'side', nightSeconds: 30, daySeconds: 60, sheriff: true,
};
const wolfRoles = new Set(['wolf', 'wolfKing', 'whiteWolfKing']);

const thirdWaveRoles = ['gargoyle', 'evilKnight', 'bear', 'whiteCat', 'pufferfish', 'mirrorGirl', 'crow',
  'pureWhiteGirl', 'wolfShaman', 'mechanicalWolf', 'cupid', 'lonelyGirl', 'thief', 'cursedFox'];

async function setup(t, backend, { durable = false } = {}) {
  let now = 1_800_000_000_000;
  let origin = 'https://roles.example';
  let app, db, handler = handleApi;
  const directory = durable ? await mkdtemp(join(process.cwd(), 'moonwolf-api-')) : null;
  const databasePath = directory ? join(directory, 'game.sqlite') : ':memory:';
  async function open() {
    if (backend === 'node') {
      app = createApp({ databasePath, disableRateLimits: true, now: () => now });
      await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
      origin = `http://127.0.0.1:${app.server.address().port}`;
    } else db = new TestD1Database(databasePath);
  }
  async function close() { if (app) await app.close(); else db?.close(); }
  t.after(async () => {
    try { await close(); } finally { if (directory) await rm(directory, { recursive: true, force: true }); }
  });
  await open();
  async function request(route, { token, body } = {}) {
    const input = new Request(origin + route, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const response = app ? await fetch(input) : await handler(input, { DB: db, CLOCK: () => now });
    return { status: response.status, data: await response.json() };
  }
  async function session(name) {
    const response = await request('/api/session', { body: { name } });
    assert.equal(response.status, 201, JSON.stringify(response.data));
    return response.data;
  }
  function editRoom(code, mutate) {
    if (app) mutate(app.state.rooms.get(code));
    else {
      const room = JSON.parse(db.sqlite.prepare("SELECT data FROM moonwolf_entities WHERE kind='rooms' AND entity_key=?").get(code).data);
      mutate(room);
      db.sqlite.prepare("UPDATE moonwolf_entities SET data=? WHERE kind='rooms' AND entity_key=?").run(JSON.stringify(room), code);
    }
  }
  return {
    request, session, editRoom, setNow(value) { now = value; },
    async reloadHandler(legacy) {
      if (durable) {
        await close();
        if (legacy) {
          // Seed an older checkpoint while the server is stopped. Any API
          // request to the new process may immediately settle the room.
          const sqlite = new DatabaseSync(databasePath);
          try {
            if (backend === 'node') {
              const payload = JSON.parse(sqlite.prepare('SELECT payload FROM app_state WHERE id = 1').get().payload);
              legacy.edit(payload.rooms.find(([code]) => code === legacy.code)[1]);
              sqlite.prepare('UPDATE app_state SET payload = ? WHERE id = 1').run(JSON.stringify(payload));
            } else {
              const row = sqlite.prepare("SELECT data FROM moonwolf_entities WHERE kind = 'rooms' AND entity_key = ?").get(legacy.code);
              const room = JSON.parse(row.data);
              legacy.edit(room);
              sqlite.prepare("UPDATE moonwolf_entities SET data = ? WHERE kind = 'rooms' AND entity_key = ?").run(JSON.stringify(room), legacy.code);
            }
          } finally { sqlite.close(); }
        }
        await open();
      }
      if (backend === 'cloud') handler = (await import('../worker/api.js?new-roles-function-instance')).handleApi;
    },
  };
}

async function makeGame(c, overrides = {}) {
  const people = [];
  const settings = { ...config, ...overrides };
  const count = Object.values(settings.roles).reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < count; i++) people.push(await c.session(`新角色${i + 1}`));
  const created = await c.request('/api/rooms', { token: people[0].token, body: { config: settings, visibility: 'public', name: '特殊角色房' } });
  assert.equal(created.status, 200, JSON.stringify(created.data));
  assert.match(created.data.room.code, /^\d{6}$/);
  assert.equal(created.data.room.config.sheriff, settings.sheriff);
  for (const [role, count] of Object.entries(settings.roles)) assert.equal(created.data.room.config.roles[role], count);
  const { code } = created.data.room;
  const listing = await c.request('/api/rooms', { token: people[1].token });
  assert.equal(listing.data.rooms.find(room => room.code === code).config.sheriff, settings.sheriff);
  for (const person of people.slice(1)) {
    assert.equal((await c.request('/api/join', { token: person.token, body: { code } })).status, 200);
    assert.equal((await c.request('/api/ready', { token: person.token, body: { ready: true } })).status, 200);
  }
  assert.equal((await c.request('/api/start', { token: people[0].token, body: {} })).status, 200);
  const views = [];
  for (const person of people) {
    const result = await c.request('/api/room', { token: person.token });
    assert.equal(result.status, 200);
    views.push({ ...person, role: result.data.room.game.myRole, room: result.data.room });
  }
  return { people: views, code };
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} API gives both wolf kings private wolf access and keeps all good roles out`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c);
    const wolves = people.filter(person => wolfRoles.has(person.role));
    const good = people.filter(person => !wolfRoles.has(person.role));
    assert.equal(wolves.length, 3);
    assert.deepEqual(new Set(wolves.map(person => person.role)), wolfRoles);
    assert.equal(people[0].room.game.phase, 'night');
    const target = good.find(person => person.role === 'villager');
    const knight = good.find(person => person.role === 'knight');
    const whiteKing = wolves.find(person => person.role === 'whiteWolfKing');
    assert.equal((await c.request('/api/action', { token: knight.token, body: { type: 'duel', targetId: whiteKing.player.id } })).status, 400, 'knight cannot duel at night');
    assert.equal((await c.request('/api/action', { token: whiteKing.token, body: { type: 'explode', targetId: knight.player.id } })).status, 400, 'white wolf king cannot explode at night');
    for (const person of good) {
      assert.equal((await c.request('/api/chat', { token: person.token, body: { channel: 'wolf', text: '不应发送的消息' } })).status, 400);
      assert.equal((await c.request('/api/action', { token: person.token, body: { type: 'wolf', targetId: target.player.id } })).status, 400);
    }
    for (const person of wolves) {
      assert.equal((await c.request('/api/chat', { token: person.token, body: { channel: 'wolf', text: `${person.role} 的秘密消息` } })).status, 200);
      assert.equal((await c.request('/api/action', { token: person.token, body: { type: 'wolf', targetId: target.player.id } })).status, 200);
    }
    // A freshly imported cloud handler must recover the same roles, settings,
    // private chat and confirmed actions exclusively from durable room state.
    await c.reloadHandler();
    for (const person of people) {
      const restored = await c.request('/api/room', { token: person.token });
      assert.equal(restored.status, 200);
      const room = restored.data.room, game = room.game;
      assert.equal(room.code, code);
      assert.equal(room.config.sheriff, true);
      assert.equal(game.myRole, person.role);
      assert.equal(game.submitted, wolfRoles.has(person.role));
      assert.equal(room.messages.filter(message => message.channel === 'wolf').length, wolfRoles.has(person.role) ? 3 : 0);
      assert.equal(game.players.filter(player => player.role).length, wolfRoles.has(person.role) ? 3 : 1);
      for (const player of game.players.filter(player => player.role)) {
        assert.ok(player.id === person.player.id || wolfRoles.has(player.role));
      }
      assert.equal(Object.hasOwn(game, 'night'), false);
      assert.equal(Object.hasOwn(game, 'actions'), false);
    }
    const revised = await c.request('/api/action', { token: wolves[0].token, body: { type: 'wolf', targetId: null } });
    assert.equal(revised.status, 200);
    assert.equal(revised.data.room.game.privateInfo.wolfVotes.find(ballot => ballot.playerId === wolves[0].player.id).targetId, null);
    c.setNow(people[0].room.game.deadline);
    const morning = (await c.request('/api/room', { token: target.token })).data.room.game;
    assert.equal(morning.phase, 'sheriff_signup');
    assert.equal((await c.request('/api/action', { token: wolves[0].token, body: { type: 'wolf', targetId: target.player.id } })).status, 400);
    assert.equal(morning.players.find(player => player.id === target.player.id).alive, true, 'first-night deaths stay hidden until the sheriff election finishes');
    const signedUp = await c.request('/api/action', { token: target.token, body: { type: 'sheriff_signup', choice: 'join' } });
    assert.equal(signedUp.status, 200);
    assert.equal(signedUp.data.room.game.submitted, true);
    await c.reloadHandler();
    const election = (await c.request('/api/room', { token: target.token })).data.room.game;
    assert.equal(election.phase, 'sheriff_signup');
    assert.equal(election.submitted, true, 'an acknowledged election enrollment survives a function replacement');
  });

  test(`${backend} API credits both wolf kings to the wolf team and persists expanded replay configuration`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c);
    // Completion is injected to isolate API accounting from the engine's win rules.
    c.editRoom(code, room => { room.game.phase = 'finished'; room.game.winner = 'wolf'; room.game.deadline = null; });
    const standings = (await c.request('/api/stats', { token: people[0].token })).data.standings;
    assert.equal(standings.length, 9);
    for (const person of people) {
      const result = standings.find(entry => entry.id === person.player.id);
      assert.equal(result.games, 1);
      assert.equal(result.wins, wolfRoles.has(person.role) ? 1 : 0, `${person.role} belongs to its correct team`);
    }
    const replay = (await c.request(`/api/history/${code}`, { token: people[0].token })).data.room;
    assert.equal(replay.config.sheriff, true);
    assert.equal(replay.game.players.length, 9);
    assert.ok(replay.game.players.every(player => typeof player.role === 'string'));
    for (const role of ['wolfKing', 'whiteWolfKing', 'fool', 'knight']) assert.equal(replay.game.players.filter(player => player.role === role).length, 1);
    const repeated = (await c.request('/api/stats', { token: people[0].token })).data.standings;
    assert.ok(repeated.every(entry => entry.games === 1), 'repeated reads cannot duplicate wins');
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} room roster, playing seats and subsequent reloads agree when seating is shuffled`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c, { shuffleSeats: true });
    const seats = people[0].room.players.map(p => [p.id, p.seat]);
    assert.equal(new Set(seats.map(([, seat]) => seat)).size, people.length);
    for (const person of people) {
      const visible = person.room.game.players.map(p => [p.id, p.seat]);
      assert.deepEqual(new Map(visible), new Map(seats));
    }
    await c.reloadHandler();
    c.setNow(people[0].room.game.deadline);
    const room = (await c.request('/api/room?code=' + code, { token: people[0].token })).data.room;
    assert.equal(room.game.phase, 'sheriff_signup');
    assert.deepEqual(room.players.map(p => [p.id, p.seat]), seats);
    assert.deepEqual(new Map(room.game.players.map(p => [p.id, p.seat])), new Map(seats));
  });

  test(`${backend} serializes competing seats across and within rooms`, async t => {
    const c = await setup(t, backend);
    const hostA = await c.session('甲房房主'), hostB = await c.session('乙房房主');
    const guest = await c.session('跨房玩家'), rival = await c.session('竞争座位');
    const post = (path, user, body) => c.request(path, { token: user.token, body });
    const create = async host => (await post('/api/rooms', host, { config })).data.room.code;
    const [a, b] = [await create(hostA), await create(hostB)];
    const seat = (user, code, n) => post('/api/seat?code=' + code, user, { seat: n });
    const join = (user, code) => post('/api/join', user, { code });
    const read = async (user, code) => (await c.request('/api/room?code=' + code, { token: user.token })).data.room;
    for (const code of [a, b]) {
      assert.equal((await join(guest, code)).status, 200);
      assert.equal((await seat(guest, code, null)).data.room.isSpectator, true);
    }
    const race = await Promise.all([seat(guest, a, 4), seat(guest, b, 4)]);
    assert.equal(race.filter(r => r.status === 200).length, 1);
    const [won, lost] = race[0].status === 200 ? [a, b] : [b, a];
    assert.equal((await read(guest, won)).players.find(p => p.id === guest.player.id).seat, 4);
    assert.equal((await read(guest, lost)).players.some(p => p.id === guest.player.id), false);
    assert.ok((await seat(guest, won, 1)).status >= 400);
    assert.equal((await seat(guest, won, 3)).data.room.players.find(p => p.id === guest.player.id).seat, 3);
    assert.equal((await join(rival, won)).status, 200);
    const sameSeat = await Promise.all([seat(rival, won, 4), seat(guest, won, 4)]);
    assert.equal(sameSeat.filter(r => r.status === 200).length, 1);
    const final = await read(guest, won);
    assert.equal(final.players.length, 3);
    assert.equal(new Set(final.players.map(p => p.seat)).size, 3);
  });

  test(`${backend} observers and eliminated participants may enter another game while original seats remain fixed`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c);
    const outsider = await c.session('临时观众');
    const nextHost = await c.session('下一局房主');
    const next = (await c.request('/api/rooms', { token: nextHost.token, body: { config } })).data.room.code;
    const guest = people.find(p => p.role === 'villager');
    const living = people.find(p => p.role === 'knight');
    // Resolve an actual expulsion, so the public announcement and automatic
    // gallery membership are checked together in both adapters.
    c.editRoom(code, ({ game }) => {
      game.phase = 'vote';
      game.deadline = 1_800_000_030_000;
    });
    const ballot = await c.request('/api/action', { token: living.token, body: { type: 'vote', targetId: guest.player.id } });
    assert.equal(ballot.status, 200, ballot.data.error);
    c.setNow(ballot.data.room.game.deadline);
    const past = (await c.request('/api/room?code=' + code, { token: guest.token })).data.room;
    assert.equal(past.isSpectator, true);
    const firstSeat = past.players.find(p => p.id === guest.player.id).seat;
    assert.ok(past.game.log.some(event => event.text === firstSeat + ' 号玩家被放逐。'));
    assert.equal(past.messages.some(m => m.text.includes('观战席')), false);
    const entered = (await c.request('/api/join', { token: outsider.token, body: { code } })).data.room;
    assert.equal(entered.isSpectator, true);
    assert.equal(entered.messages.filter(m => m.text === '临时观众 加入了观战席').length, 1);
    for (const spectator of [guest, outsider]) {
      const joined = await c.request('/api/join', { token: spectator.token, body: { code: next } });
      assert.equal(joined.status, 200);
      assert.ok(joined.data.room.players.some(p => p.id === spectator.player.id));
      const old = (await c.request('/api/room?code=' + code, { token: spectator.token })).data.room;
      assert.equal(old.isSpectator, true);
      assert.equal(old.players.find(p => p.id === guest.player.id).seat, firstSeat);
    }
    for (const [route, body] of [['/api/join', { code: next }], ['/api/match', {}], ['/api/rooms', { config }]]) {
      const res = await c.request(route, { token: living.token, body });
      assert.ok([200, 400, 403].includes(res.status));
      if (res.status === 200) assert.equal(res.data.room.code, code, 'a repeated request can only preserve the current playing seat');
    }
    assert.ok((await c.request('/api/seat?code=' + code, { token: living.token, body: { seat: 1 } })).status >= 400);
    assert.equal((await c.request('/api/room', { token: nextHost.token })).data.room.players.length, 3);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} keeps spectators read-only and preserves a dead player's outstanding last words across rooms`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c);
    const observer = await c.session('旁观测试'), wolf = people.find(p => wolfRoles.has(p.role));
    const read = (user, roomCode) => c.request('/api/room?code=' + roomCode, { token: user.token });
    const post = (user, path, body = {}) => c.request('/api/' + path, { token: user.token, body });
    await post(wolf, 'chat', { text: '仅同伴可见', channel: 'wolf' });
    const watching = (await post(observer, 'join', { code })).data.room;
    assert.equal(watching.isSpectator, true);
    assert.equal(watching.players.length, people.length);
    assert.equal(watching.messages.filter(m => m.text === '旁观测试 加入了观战席').length, 1);
    assert.equal(watching.messages.some(m => m.text === '仅同伴可见'), false);
    assert.equal(watching.game.myRole, null);
    assert.deepEqual(watching.game.privateInfo, {});
    assert.equal(watching.game.players.some(p => p.role), false);
    assert.equal((await post(observer, 'chat', { text: '观众发言' })).status, 403);
    assert.equal((await post(observer, 'action', { type: 'wolf', targetId: null })).status, 403);
    assert.equal((await post(observer, 'action', { type: 'return' })).status, 403);
    assert.equal((await post(observer, 'leave')).status, 200);
    assert.equal((await read(observer, code)).status, 403);
    assert.equal((await read(wolf, code)).data.room.messages.at(-1).text, '旁观测试 离开了观战席');

    const originalSeat = watching.players.find(p => p.id === wolf.player.id).seat;
    c.editRoom(code, ({ game }) => {
      game.players.find(p => p.id === wolf.player.id).alive = false;
      game.phase = 'lastwords'; game.currentSpeakerId = wolf.player.id;
      game.lastWordsQueue = [wolf.player.id]; game.deadline = 1_800_000_120_000;
      game.inactivityDeadline = 1_800_000_060_000;
    });
    const afterDeath = (await read(wolf, code)).data.room;
    assert.equal(afterDeath.isSpectator, true);
    assert.equal(afterDeath.game.action.type, 'pass');
    assert.equal(afterDeath.game.canSpeak, true);
    assert.equal(afterDeath.game.players.find(p => p.id === wolf.player.id).alive, false);
    assert.deepEqual(afterDeath.game.privateInfo, {});
    assert.equal(afterDeath.messages.some(m => m.channel === 'wolf'), false);
    const second = (await post(wolf, 'rooms', { config })).data;
    assert.notEqual(second.room.code, code);
    assert.deepEqual(new Set(second.memberships.map(m => m.code)), new Set([code, second.room.code]));
    const spoken = await post(wolf, 'chat?code=' + code, { text: '我的遗言' });
    assert.equal(spoken.status, 200, spoken.data.error);
    assert.equal(spoken.data.room.messages.at(-1).seat, originalSeat);
    assert.equal((await post(wolf, 'action?code=' + code, { type: 'pass' })).status, 200);
    assert.equal((await post(wolf, 'action?code=' + code, { type: 'vote', targetId: null })).status, 403);
    await c.reloadHandler();
    assert.equal((await read(wolf, second.room.code)).data.room.isSpectator, false);
    assert.equal((await read(wolf, code)).data.room.isSpectator, true);
  });

  test(`${backend} upgrades an in-progress legacy room and persists real speaking activity independently of voting`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c);
    const speaker = people[0], start = 1_800_000_000_000;
    c.editRoom(code, room => {
      for (const config of [room.config, room.game.config]) {
        config.nightSeconds = 75;
        delete config.otherNightSeconds;
        delete config.witchSelfSave;
        delete config.shuffleSeats;
      }
      room.game.phase = 'wolf';
      room.game.deadline = start + 75_000;
      delete room.game.night.windows;
    });
    const fetchRoom = () => c.request('/api/room', { token: speaker.token });
    const upgraded = (await fetchRoom()).data.room;
    assert.equal(upgraded.game.phase, 'night');
    for (const config of [upgraded.config, upgraded.game.config]) {
      assert.equal(config.nightSeconds, 75);
      assert.equal(config.otherNightSeconds, 30);
      assert.equal(config.witchSelfSave, 'first');
      assert.equal(config.shuffleSeats, false);
    }
    c.editRoom(code, ({ game }) => {
      game.phase = 'discussion';
      game.speechQueue = people.map(p => p.player.id);
      game.currentSpeakerId = speaker.player.id; game.deadline = start + 120_000;
      game.inactivityDeadline = start + 60_000;
    });
    c.setNow(start + 48_000);
    const typed = await c.request('/api/action', { token: speaker.token, body: { type: 'typing' } });
    assert.equal(typed.status, 200, typed.data.error);
    assert.equal(typed.data.room.game.inactivityDeadline, start + 108_000);
    c.setNow(start + 65_000);
    await c.reloadHandler();
    const current = (await fetchRoom()).data.room.game;
    assert.equal(current.currentSpeakerId, speaker.player.id);
    assert.equal(current.myAfk, false);
    c.setNow(start + 109_000);
    const inactive = (await fetchRoom()).data.room.game;
    assert.equal(inactive.myAfk, true);
    assert.notEqual(inactive.currentSpeakerId, speaker.player.id);
    const back = await c.request('/api/action', { token: speaker.token, body: { type: 'return' } });
    assert.equal(back.status, 200, back.data.error);
    assert.equal(back.data.room.game.myAfk, false);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} freezes legacy chat seat numbers before moving seats and shuffling the roster`, async t => {
    const c = await setup(t, backend);
    const people = [];
    for (let i = 0; i < 9; i++) people.push(await c.session('座号测试' + i));
    const [host, later] = people;
    const post = (route, user, body) => c.request('/api/' + route, { token: user.token, body });
    const created = await post('rooms', host, { config: { ...config, shuffleSeats: true } });
    const { code } = created.data.room;
    const oldMessage = (player, text) => ({ playerId: player.player.id, name: player.player.name, channel: 'public', text, at: 1 });
    c.editRoom(code, room => {
      delete room.messageSeatsVersion;
      room.messages.push(oldMessage(host, '原一号发言'), oldMessage(later, '座号无法还原的发言'));
    });
    function checkTranscript(room) {
      assert.equal(room.messages.find(m => m.text === '原一号发言').seat, 1);
      assert.equal(room.messages.find(m => m.text === '座号无法还原的发言').seat, null);
    }
    const moved = await post('seat', host, { seat: 4 });
    assert.equal(moved.data.room.players.find(p => p.id === host.player.id).seat, 4);
    checkTranscript(moved.data.room);
    for (const person of people.slice(1)) {
      assert.equal((await post('join', person, { code })).status, 200);
      assert.equal((await post('ready', person, { ready: true })).status, 200);
    }
    const started = await post('start', host, {});
    assert.equal(started.status, 200, started.data.error);
    checkTranscript(started.data.room);
    c.editRoom(code, checkTranscript);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} restores independent night revisions and results for duplicate roles`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people, code } = await makeGame(c, {
      roles: { guard: 2, wolf: 2, seer: 2, witch: 2, villager: 2 },
      sheriff: false, victory: 'all', nightSeconds: 60, otherNightSeconds: 30,
    });
    const ofRole = role => people.filter(p => p.role === role);
    const guards = ofRole('guard'), wolves = ofRole('wolf'), seers = ofRole('seer');
    const witches = ofRole('witch'), villagers = ofRole('villager');
    for (const group of [guards, wolves, seers, witches, villagers]) assert.equal(group.length, 2);
    async function read(person) {
      const res = await c.request('/api/room?code=' + code, { token: person.token });
      assert.equal(res.status, 200, res.data.error);
      return res.data.room.game;
    }
    async function act(person, target, choice) {
      const game = await read(person);
      assert.equal(game.action.type, person.role);
      const action = { type: person.role, targetId: target?.player.id ?? null, round: game.round, turnDeadline: game.action.deadline };
      if (choice) action.choice = choice;
      const res = await c.request('/api/action?code=' + code, { token: person.token, body: action });
      assert.equal(res.status, 200, res.data.error);
      assert.deepEqual(res.data.room.game.action.selected, { targetId: action.targetId, ...(choice ? { choice } : {}) });
      return res.data.room.game;
    }

    await Promise.all([act(guards[0], villagers[0]), act(guards[1], witches[0])]);
    const guard = await act(guards[0], seers[0]);
    assert.equal((await read(guards[1])).action.selected.targetId, witches[0].player.id);
    assert.equal((await read(villagers[0])).action, null);
    c.setNow(guard.action.deadline);

    await Promise.all([act(wolves[0], villagers[1]), act(wolves[1], villagers[0])]);
    const wolf = await act(wolves[0], villagers[0]);
    c.setNow(wolf.action.deadline);
    await Promise.all([act(seers[0], wolves[0]), act(seers[1], wolves[1]),
      act(witches[0], villagers[0], 'poison'), act(witches[1], null, 'skip')]);
    await act(seers[0], villagers[0]);
    await Promise.all([act(witches[0], villagers[0], 'save'), act(witches[1], villagers[1], 'poison')]);
    await c.reloadHandler();
    const first = await read(seers[0]), second = await read(seers[1]);
    assert.equal(first.action.selected.targetId, villagers[0].player.id);
    assert.equal(second.action.selected.targetId, wolves[1].player.id);
    assert.deepEqual(first.privateInfo.results, [], 'a submitted check is still private and unresolved before the shared deadline');
    assert.deepEqual(second.privateInfo.results, []);
    for (const [witch, choice, target] of [[witches[0], 'save', villagers[0]], [witches[1], 'poison', villagers[1]]]) {
      const view = await read(witch);
      assert.equal(view.privateInfo.nightVictim.id, villagers[0].player.id);
      assert.deepEqual(view.action.selected, { targetId: target.player.id, choice });
      assert.equal(view.action.deadline, first.action.deadline);
      assert.deepEqual(view.privateInfo.potions, { save: true, poison: true });
    }
    const seerResult = async () => {
      for (const [person, target, team] of [[seers[0], villagers[0], 'good'], [seers[1], wolves[1], 'wolf']]) {
        const view = await read(person);
        assert.deepEqual(view.privateInfo.results.map(r => [r.id, r.team]), [[target.player.id, team]]);
        assert.equal(view.privateInfo.potions, undefined);
      }
    };
    c.setNow(first.action.deadline);
    const dawn = await read(villagers[0]);
    assert.notEqual(dawn.phase, 'night');
    assert.equal(dawn.players.find(p => p.id === villagers[0].player.id).alive, true);
    assert.deepEqual(dawn.players.filter(p => !p.alive).map(p => p.id), [villagers[1].player.id]);
    assert.deepEqual(dawn.privateInfo, {});
    await c.reloadHandler();
    await seerResult();
    for (const [witch, potions] of [[witches[0], { save: false, poison: true }], [witches[1], { save: true, poison: false }]]) {
      const view = await read(witch);
      assert.deepEqual(view.privateInfo.potions, potions);
      assert.equal(view.privateInfo.results, undefined);
    }
  });
}

const kingsOnly = {
  roles: { wolfKing: 2, whiteWolfKing: 2, hunter: 3, knight: 2 },
  sheriff: true, victory: 'all',
};

for (const backend of ['node', 'cloud']) {
  test(`${backend} keeps pending death seats through a shot chain and badge transfer across a restart`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { code, people } = await makeGame(c, kingsOnly);
    const king = people.find(p => p.role === 'wolfKing'), hunter = people.find(p => p.role === 'hunter');
    const voter = people.find(p => p.role === 'knight'), secondKing = people.find(p => p.role === 'wolfKing' && p !== king);
    const post = (path, person, body = {}) => c.request('/api/' + path, { token: person.token, body });
    async function original(person) {
      const res = await c.request('/api/room?code=' + code, { token: person.token });
      assert.equal(res.status, 200, res.data.error);
      return res.data.room;
    }
    const action = (person, type, targetId = null) => post('action?code=' + code, person, { type, targetId });
    assert.equal((await post('chat?code=' + code, king, { channel: 'wolf', text: '仅供狼队的旧聊天' })).status, 200);

    // Make a real spectator membership with an available seat in another room.
    const hosts = [];
    for (let i = 0; i < 7; i++) hosts.push(await c.session('旁房玩家' + i));
    const smallConfig = { roles: { wolf: 1, villager: 4, seer: 1 }, victory: 'all' };
    const waiting = (await post('rooms', hosts[0], { config: smallConfig })).data.room.code;
    const third = (await post('rooms', hosts[6], { config: smallConfig })).data.room.code;
    for (const person of hosts.slice(1, 6)) assert.equal((await post('join', person, { code: waiting })).status, 200);
    assert.equal((await post('join', king, { code: waiting })).data.room.isSpectator, true);
    assert.equal((await post('leave', hosts[5])).status, 200);

    c.editRoom(code, ({ game }) => {
      game.phase = 'vote'; game.deadline = 1_800_000_030_000; game.actions = {};
      game.sheriffId = king.player.id; game.sheriffElectionDone = true;
    });
    const ballot = await action(voter, 'vote', king.player.id);
    assert.equal(ballot.status, 200);
    c.setNow(ballot.data.room.game.deadline);
    const shooting = await original(king);
    assert.equal(shooting.isSpectator, false);
    assert.equal(shooting.game.players.find(p => p.id === king.player.id).alive, true);
    assert.equal(shooting.game.phase, 'hunter');
    assert.equal(shooting.game.phaseLabel, '狼王开枪');
    assert.equal(shooting.game.action.type, 'hunter');
    assert.deepEqual(shooting.game.privateInfo, {});
    assert.equal(shooting.game.players.find(p => p.id === secondKing.player.id).role, undefined);
    assert.equal(shooting.messages.some(m => m.channel === 'wolf'), false);
    assert.equal((await original(voter)).game.phase, 'resolution');
    for (const type of ['vote', 'explode', 'return', 'sheriff_transfer']) assert.equal((await action(king, type)).status, 403);
    for (const channel of ['wolf', 'public']) assert.ok((await post('chat?code=' + code, king, { text: '禁止发言', channel })).status >= 400);
    for (const [path, body] of [['rooms', { config: smallConfig }], ['match', {}], ['join', { code: third }], ['seat?code=' + waiting, { seat: 6 }], ['leave?code=' + code, {}]]) {
      assert.ok((await post(path, king, body)).status >= 400, path + ' must preserve the pending seat');
    }

    await c.reloadHandler();
    const restored = await original(king);
    assert.equal(restored.game.action.type, 'hunter');
    assert.equal(restored.config.roles.wolfKing, 2);
    assert.equal(restored.config.roles.whiteWolfKing, 2);
    assert.equal(restored.config.roles.wolf, 0);
    assert.equal(restored.config.roles.villager, 0);
    assert.equal((await action(king, 'hunter', hunter.player.id)).status, 200);
    const queuedBadge = await original(king);
    assert.equal(queuedBadge.isSpectator, false);
    assert.equal(queuedBadge.game.players.find(p => p.id === king.player.id).alive, true);
    assert.equal(queuedBadge.game.action, null);
    assert.equal((await post('seat?code=' + waiting, king, { seat: 6 })).status, 400);
    assert.equal((await original(hunter)).game.action.type, 'hunter');

    // Let the second shooter time out. The king's badge is still outstanding.
    c.setNow((await original(hunter)).game.deadline);
    const badge = await original(king);
    assert.equal(badge.game.action.type, 'sheriff_transfer');
    assert.equal((await original(hunter)).isSpectator, true);
    assert.equal(badge.isSpectator, false);
    assert.ok((await post('join', king, { code: third })).status >= 400);
    await c.reloadHandler();
    assert.equal((await original(king)).game.action.type, 'sheriff_transfer');
    const handed = await action(king, 'sheriff_transfer', voter.player.id);
    assert.equal(handed.status, 200, handed.data.error);
    const out = handed.data.room;
    assert.equal(out.isSpectator, true);
    assert.equal(out.game.players.find(p => p.id === king.player.id).alive, false);
    assert.equal(out.game.sheriffId, voter.player.id);
    assert.equal(out.game.action.type, 'pass');
    assert.equal((await post('seat?code=' + waiting, king, { seat: 6 })).status, 200);
    assert.equal((await action(king, 'pass')).status, 200);
    assert.equal((await original(king)).isSpectator, true);
  });

  test(`${backend} restores a legacy retired shooter's shot and badge without reclaiming another game's seat`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { code, people } = await makeGame(c, kingsOnly);
    const king = people.find(p => p.role === 'wolfKing'), target = people.find(p => p.role === 'knight');
    const token = king.token;
    c.editRoom(code, room => {
      room.players.find(p => p.id === king.player.id).retired = true;
      room.spectators = [king.player.id];
      const game = room.game;
      game.players.find(p => p.id === king.player.id).alive = false;
      game.phase = 'hunter'; game.actions = {}; game.pendingHunters = [king.player.id];
      game.pendingBadgeId = king.player.id; game.sheriffId = null;
      game.resume = 'night'; game.deadline = 1_800_000_030_000;
    });
    const second = (await c.request('/api/rooms', { token, body: { config } })).data.room;
    assert.equal(second.isSpectator, false);
    await c.reloadHandler();
    const view = async () => (await c.request('/api/room?code=' + code, { token })).data.room;
    const act = (type, targetId = null) => c.request('/api/action?code=' + code, { token, body: { type, targetId } });
    let old = await view();
    assert.equal(old.isSpectator, true);
    assert.equal(old.game.myRole, null);
    assert.equal(old.game.phase, 'hunter');
    assert.equal(old.game.phaseLabel, '狼王开枪');
    assert.equal(old.game.action.type, 'hunter');
    assert.deepEqual(old.game.privateInfo, {});
    assert.equal((await act('hunter')).status, 200);
    await c.reloadHandler();
    old = await view();
    assert.equal(old.isSpectator, true);
    assert.equal(old.game.action.type, 'sheriff_transfer');
    const handoff = await act('sheriff_transfer', target.player.id);
    assert.equal(handoff.status, 200, handoff.data.error);
    assert.equal(handoff.data.room.isSpectator, true);
    assert.equal(handoff.data.room.game.players.find(p => p.id === king.player.id).alive, false);
    assert.equal(handoff.data.room.game.sheriffId, target.player.id);
    assert.equal((await c.request('/api/room?code=' + second.code, { token })).data.room.isSpectator, false);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} expelling the last wolf king ends the game before his shot, badge or last words`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people, code } = await makeGame(c, {
      roles: { wolfKing: 1, hunter: 1, villager: 4 }, victory: 'all',
    });
    const king = people.find(p => p.role === 'wolfKing'), voter = people.find(p => p.role === 'villager');
    c.editRoom(code, ({ game }) => {
      game.phase = 'vote'; game.actions = {}; game.deadline = 1_800_000_030_000;
      game.sheriffElectionDone = true; game.sheriffId = king.player.id;
    });
    const vote = await c.request('/api/action', { token: voter.token, body: { type: 'vote', targetId: king.player.id } });
    assert.equal(vote.status, 200);
    c.setNow(vote.data.room.game.deadline);
    const result = (await c.request('/api/room', { token: king.token })).data.room;
    assert.equal(result.game.phase, 'finished');
    assert.equal(result.game.winner, 'good');
    assert.equal(result.game.sheriffId, null);
    assert.equal(result.isSpectator, true);
    assert.equal(result.game.players.find(p => p.id === king.player.id).alive, false);
    assert.equal(result.game.action, null);
    assert.equal(result.game.canSpeak, false);
    for (const type of ['hunter', 'sheriff_transfer', 'pass']) {
      const invalid = await c.request('/api/action', { token: king.token, body: { type, targetId: voter.player.id } });
      assert.ok(invalid.status >= 400);
    }
    await c.reloadHandler();
    const replay = await c.request('/api/history/' + code, { token: voter.token });
    assert.equal(replay.data.room.game.winner, 'good');
    assert.equal(replay.data.room.game.players.find(p => p.id === voter.player.id).alive, true);
    const stats = (await c.request('/api/stats', { token: voter.token })).data.standings;
    assert.equal(stats.length, people.length);
    assert.ok(stats.every(p => p.games === 1 && p.wins === Number(p.id !== king.player.id)));
  });

  for (const [phase, alreadyRetired] of [['hunter', false], ['sheriff_transfer', true]]) {
    test(`${backend} resumes a winning legacy ${phase} checkpoint immediately`, async t => {
      const c = await setup(t, backend, { durable: true });
      const { people, code } = await makeGame(c, { roles: { wolf: 1, hunter: 1, villager: 4 }, victory: 'side' });
      const hunter = people.find(p => p.role === 'hunter'), wolf = people.find(p => p.role === 'wolf');
      await c.reloadHandler({ code, edit(room) {
        const game = room.game;
        game.phase = phase; game.actions = {}; game.deadline = 1_800_000_060_000;
        game.players.find(p => p.id === hunter.player.id).alive = !alreadyRetired;
        game.pendingHunters = phase === 'hunter' ? [hunter.player.id] : [];
        game.pendingBadgeId = hunter.player.id; game.sheriffId = alreadyRetired ? null : hunter.player.id;
        game.lastWordsQueue = [hunter.player.id]; game.resume = 'night'; game.sheriffElectionDone = true;
        if (alreadyRetired) {
          room.players.find(p => p.id === hunter.player.id).retired = true;
          room.spectators = [hunter.player.id];
        }
      } });
      // The saved deadline is a full minute away. Merely reading must settle.
      const out = (await c.request('/api/room', { token: hunter.token })).data.room;
      assert.equal(out.game.phase, 'finished');
      assert.equal(out.game.winner, 'wolf');
      assert.equal(out.isSpectator, true);
      assert.equal(out.game.sheriffId, null);
      assert.equal(out.game.action, null);
      assert.equal(out.game.players.find(p => p.id === hunter.player.id).alive, false);
      assert.equal(out.game.players.find(p => p.id === wolf.player.id).alive, true);
      await c.reloadHandler();
      const replay = await c.request('/api/history/' + code, { token: wolf.token });
      assert.equal(replay.data.room.game.winner, 'wolf');
      const stats = (await c.request('/api/stats', { token: wolf.token })).data.standings;
      assert.ok(stats.length === people.length && stats.every(p => p.games === 1));
    });
  }
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} publishes the same role clock to every seat and spectator without sharing private night actions`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c, {
      roles: { guard: 1, wolf: 1, seer: 1, witch: 1, villager: 2 },
      nightSeconds: 75, otherNightSeconds: 40, sheriff: false, victory: 'all',
    });
    const role = name => people.find(person => person.role === name);
    const visitor = await c.session('纯观战');
    const joined = await c.request('/api/join', { token: visitor.token, body: { code } });
    assert.equal(joined.data.room.isSpectator, true);
    const [villager, eliminated] = people.filter(p => p.role === 'villager');
    c.editRoom(code, ({ game }) => { game.players.find(p => p.id === eliminated.player.id).alive = false; });
    const read = async person => {
      const res = await c.request('/api/room?code=' + code, { token: person.token });
      assert.equal(res.status, 200, res.data.error);
      return res.data.room;
    };
    let deadline = 1_800_000_000_000;
    const labels = { guard: '守卫行动', wolf: '狼人行动', seer: '预言家行动', witch: '女巫行动' };
    for (const [actions, seconds] of [
      [[['guard', role('seer')]], 40], [[['wolf', villager]], 75],
      [[['seer', role('wolf')], ['witch', villager]], 40],
    ]) {
      deadline += seconds * 1000;
      const types = actions.map(([type]) => type);
      const label = types.map(type => labels[type]).join('·');
      const peopleAndVisitor = [...people, visitor];
      const rooms = await Promise.all(peopleAndVisitor.map(read));
      for (const [i, room] of rooms.entries()) {
        const person = peopleAndVisitor[i], game = room.game;
        assert.equal(game.phase, 'night');
        assert.equal(game.phaseLabel, label);
        assert.equal(game.deadline, deadline);
        assert.deepEqual(game.nightStages, types.map(type => ({ type, label: labels[type], deadline })));
        assert.equal(game.actionable, types.includes(person.role));
        if (types.includes(person.role)) {
          assert.equal(game.action.type, person.role);
          assert.equal(game.action.deadline, deadline);
        } else assert.equal(game.action, null);
        if (person === visitor || person === eliminated) {
          assert.equal(room.isSpectator, true);
          assert.equal(game.myRole, null);
          assert.deepEqual(game.privateInfo, {});
          assert.ok(game.players.every(p => p.role === undefined));
        }
        if (person.role !== 'wolf') {
          assert.equal(room.messages.some(m => m.channel === 'wolf'), false);
          assert.equal(game.privateInfo.wolfVotes, undefined);
        }
        if (types.includes('witch') && person.role === 'witch') assert.equal(game.privateInfo.nightVictim.id, villager.player.id);
        else assert.equal(game.privateInfo.nightVictim, undefined);
        if (person.role !== 'seer') assert.equal(game.privateInfo.results, undefined);
      }
      for (const [type, target] of actions) {
        const body = { type, targetId: target.player.id, turnDeadline: deadline, round: 1 };
        if (type === 'witch') body.choice = 'save';
        for (const person of [visitor, eliminated, villager]) {
          const rejected = await c.request('/api/action?code=' + code, { token: person.token, body });
          assert.ok(rejected.status >= 400, 'knowing the current group must not permit another role action');
        }
        if (type === 'wolf') {
          const chat = await c.request('/api/chat', { token: role(type).token, body: { channel: 'wolf', text: '刀口保密' } });
          assert.equal(chat.status, 200);
        }
        const chosen = await c.request('/api/action', { token: role(type).token, body });
        assert.equal(chosen.status, 200, chosen.data.error);
        assert.equal(chosen.data.room.game.action.type, type);
      }
      if (types.includes('seer')) {
        const seer = (await read(role('seer'))).game, witch = (await read(role('witch'))).game;
        assert.equal(seer.action.selected.targetId, role('wolf').player.id);
        assert.equal(witch.action.selected.targetId, villager.player.id);
        assert.deepEqual(seer.privateInfo.results, []);
        assert.deepEqual(witch.privateInfo.potions, { save: true, poison: true });
      }
      const observer = await read(visitor);
      assert.equal(observer.game.deadline, deadline);
      assert.equal(observer.game.action, null);
      assert.deepEqual(observer.game.privateInfo, {});
      c.setNow(deadline);
    }
    const dawn = await read(visitor);
    assert.equal(dawn.game.phase, 'discussion');
    assert.equal(dawn.game.players.find(p => p.id === villager.player.id).alive, true);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} keeps daytime wolf records read-only and revokes team access as soon as elimination starts`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people, code } = await makeGame(c, { sheriff: false });
    const wolves = people.filter(p => wolfRoles.has(p.role));
    const wolf = wolves.find(p => p.role === 'wolf'), king = wolves.find(p => p.role === 'wolfKing');
    const white = wolves.find(p => p.role === 'whiteWolfKing');
    const [victim, survivor] = people.filter(p => p.role === 'villager');
    const visitor = await c.session('观战记录测试');
    const read = async person => {
      const res = await c.request('/api/room?code=' + code, { token: person.token });
      assert.equal(res.status, 200, res.data.error);
      return res.data.room;
    };
    const post = (person, route, body) => c.request('/api/' + route + '?code=' + code, { token: person.token, body });
    assert.equal((await c.request('/api/join', { token: visitor.token, body: { code } })).data.room.isSpectator, true);
    const chat = { channel: 'wolf', text: '只在狼队频道保留的记录' };
    assert.equal((await post(white, 'chat', chat)).status, 200);
    const vote = (person, target) => post(person, 'action', { type: 'wolf', targetId: target?.player.id ?? null });
    assert.equal((await vote(king, survivor)).status, 200);
    assert.equal((await vote(king, victim)).status, 200);
    assert.equal((await vote(wolf, victim)).status, 200);
    assert.equal((await vote(white, null)).status, 200);
    c.setNow((await read(white)).game.deadline);
    assert.equal((await read(victim)).game.phase, 'lastwords');
    assert.equal((await post(victim, 'action', { type: 'pass' })).status, 200);
    await c.reloadHandler();

    const expectedBallots = new Map([[king.player.id, victim.player.id], [wolf.player.id, victim.player.id], [white.player.id, null]]);
    for (const person of wolves) {
      const room = await read(person), game = room.game;
      assert.equal(game.phase, 'discussion');
      assert.equal(game.canWolfChat, false);
      assert.equal(game.privateInfo.wolfVotes, undefined);
      for (const teammate of wolves) {
        const player = game.players.find(p => p.id === teammate.player.id);
        assert.equal(player.role, teammate.role, 'all three wolf variants see each other’s exact identities');
        assert.equal(player.publicRole, undefined);
      }
      assert.deepEqual(new Set(game.privateInfo.wolfTeammates.map(p => p.id)), new Set(wolves.filter(p => p !== person).map(p => p.player.id)));
      assert.deepEqual(room.messages.filter(m => m.channel === 'wolf').map(m => m.text), [chat.text]);
      assert.equal(game.privateInfo.wolfHistory.length, 1);
      const night = game.privateInfo.wolfHistory[0];
      assert.equal(night.round, 1);
      assert.equal(night.targetId, victim.player.id);
      assert.deepEqual(new Map(night.ballots.map(b => [b.playerId, b.targetId])), expectedBallots);
      assert.ok((await post(person, 'chat', chat)).status >= 400);
      assert.ok((await vote(person, survivor)).status >= 400);
    }
    const assertPrivate = (room, ownId = null) => {
      assert.equal(room.messages.some(m => m.channel === 'wolf'), false);
      for (const key of ['wolfHistory', 'wolfVotes', 'wolfTeammates']) assert.equal(room.game.privateInfo[key], undefined);
      for (const key of ['actions', 'night', 'audit', 'wolfHistory']) assert.equal(room.game[key], undefined);
      assert.ok(room.game.log.every(entry => !entry.text.includes('狼人投票')));
      for (const teammate of wolves.filter(p => p.player.id !== ownId)) {
        const publicSeat = room.game.players.find(p => p.id === teammate.player.id);
        assert.equal(publicSeat.role, undefined);
      }
    };
    for (const person of [survivor, victim, visitor]) assertPrivate(await read(person));
    assert.equal((await c.request('/api/history/' + code, { token: visitor.token })).status, 404);

    c.editRoom(code, ({ game }) => { game.phase = 'vote'; game.actions = {}; game.currentSpeakerId = null; });
    const voted = await post(survivor, 'action', { type: 'vote', targetId: king.player.id });
    assert.equal(voted.status, 200, voted.data.error);
    c.setNow(voted.data.room.game.deadline);
    const pending = await read(king);
    assert.equal(pending.isSpectator, false);
    assert.equal(pending.game.action.type, 'hunter');
    assertPrivate(pending, king.player.id);
    assert.ok((await post(king, 'chat', chat)).status >= 400);
    assert.ok((await vote(king, survivor)).status >= 400);
    assert.equal((await post(king, 'action', { type: 'hunter', targetId: null })).status, 200);
    const retired = await read(king);
    assert.equal(retired.isSpectator, true);
    assert.equal(retired.game.myRole, null);
    assertPrivate(retired);
    assert.equal((await read(white)).game.privateInfo.wolfHistory.length, 1);

    // Replays keep their original public audit and participant-only team chat.
    c.editRoom(code, ({ game }) => { game.phase = 'finished'; game.winner = 'good'; game.deadline = null; });
    await read(survivor);
    for (const person of [survivor, white, visitor]) {
      const replay = (await c.request('/api/history/' + code, { token: person.token })).data.room;
      assert.ok(replay.game.players.every(p => p.role));
      assert.ok(replay.game.log.some(entry => entry.text.includes('狼人投票')));
      assert.equal(replay.messages.some(m => m.text === chat.text), person !== visitor);
      assert.equal(replay.game.privateInfo.wolfHistory, undefined);
    }
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} upgrades an old waiting match in place and elects a sheriff before revealing a real first-night victim`, async t => {
    const c = await setup(t, backend, { durable: true });
    const people = [];
    for (let n = 1; n <= 12; n++) people.push(await c.session('标准匹配' + n));
    const match = async p => {
      const response = await c.request('/api/match', { token: p.token, body: {} });
      assert.equal(response.status, 200, response.data.error);
      return response.data.room;
    };
    const first = await match(people[0]);
    assert.equal(first.config.sheriff, true);
    const waiting = await match(people[1]);
    await c.reloadHandler({ code: first.code, edit(room) { room.config.sheriff = false; } });
    const resumed = (await c.request('/api/room', { token: people[0].token })).data.room;
    assert.equal(resumed.code, first.code);
    assert.equal(resumed.config.sheriff, true);
    assert.deepEqual(resumed.players.map(p => [p.id, p.seat]), waiting.players.map(p => [p.id, p.seat]));
    for (const p of people.slice(2)) assert.equal((await match(p)).code, first.code);
    const roomFor = async p => (await c.request('/api/room', { token: p.token })).data.room;
    const views = await Promise.all(people.map(roomFor));
    assert.ok(views.every(r => r.game && r.game.config.sheriff && r.players.length === 12));
    const user = role => people[views.findIndex(r => r.game.myRole === role)];
    const wolf = user('wolf'), victim = user('villager'), candidate = user('seer');
    const post = async (p, body) => {
      const response = await c.request('/api/action', { token: p.token, body });
      assert.equal(response.status, 200, response.data.error);
    };
    let g = views[0].game;
    for (const label of ['守卫行动', '狼人行动', '预言家行动·女巫行动']) {
      assert.equal(g.phaseLabel, label);
      if (label === '狼人行动') await post(wolf, { type: 'wolf', targetId: victim.player.id });
      c.setNow(g.deadline);
      g = (await roomFor(victim)).game;
    }
    assert.equal(g.phase, 'sheriff_signup');
    assert.equal(g.action.type, 'sheriff_signup');
    assert.equal(g.players.find(p => p.id === victim.player.id).alive, true);
    for (const p of people) await post(p, { type: 'sheriff_signup', choice: p === candidate ? 'join' : 'skip' });
    const morning = (await roomFor(candidate)).game;
    assert.equal(morning.sheriffId, candidate.player.id);
    assert.equal(morning.phase, 'lastwords');
    assert.equal(morning.players.find(p => p.id === victim.player.id).alive, false);
  });

  test(`${backend} keeps the original sheriff setting for active legacy matches and private rooms`, async t => {
    const c = await setup(t, backend, { durable: true });
    const roomFor = async p => (await c.request('/api/room', { token: p.token })).data.room;
    const settings = { ...STANDARD_CONFIG, sheriff: false };
    const owner = await c.session('旧自选房主');
    const waiting = (await c.request('/api/rooms', { token: owner.token, body: { visibility: 'private', config: settings } })).data.room;
    await c.reloadHandler();
    assert.equal((await roomFor(owner)).code, waiting.code);
    assert.equal((await roomFor(owner)).config.sheriff, false);

    const dayWithoutElection = async p => {
      let room = await roomFor(p);
      assert.equal(room.config.sheriff, false);
      assert.equal(room.game.config.sheriff, false);
      while (room.game.phase === 'night') {
        c.setNow(room.game.deadline);
        room = await roomFor(p);
      }
      assert.equal(room.game.phase, 'discussion');
      assert.equal(room.game.sheriffId, null);
    };
    const custom = await makeGame(c, settings);
    await dayWithoutElection(custom.people[0]);

    let match, participant;
    for (let i = 0; i < 12; i++) {
      participant = await c.session('旧匹配' + i);
      match = (await c.request('/api/match', { token: participant.token, body: {} })).data.room;
    }
    await c.reloadHandler({ code: match.code, edit(stored) {
      stored.config.sheriff = false;
      stored.game.config.sheriff = false;
    } });
    await dayWithoutElection(participant);
  });
}

const expandedConfig = {
  roles: { nightmare: 1, wolfBeauty: 1, bloodMoonApostle: 1, hiddenWolf: 1,
    dreamer: 1, magician: 1, demonHunter: 1, gravekeeper: 1, miracleMerchant: 1, villager: 5 },
  victory: 'side', nightSeconds: 30, otherNightSeconds: 30, daySeconds: 60, sheriff: false,
};

async function roomFor(c, person) {
  const response = await c.request('/api/room', { token: person.token });
  assert.equal(response.status, 200, response.data.error);
  return response.data.room;
}

async function reachAbility(c, person, type) {
  for (let steps = 0; steps < 16; steps++) {
    const room = await roomFor(c, person);
    if (room.game.action?.type === type) return room;
    assert.equal(room.game.phase, 'night', `expected ${type} before dawn`);
    c.setNow(room.game.deadline);
  }
  assert.fail(`night did not reach ${type}`);
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} accepts all nine roles and protects hidden-wolf and first-night nightmare information`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c, expandedConfig);
    const byRole = role => people.find(p => p.role === role);
    const hidden = byRole('hiddenWolf'), nightmare = byRole('nightmare');
    const beauty = byRole('wolfBeauty'), blood = byRole('bloodMoonApostle');
    const civilian = byRole('villager');
    assert.equal(new Set(people.map(p => p.role)).size, 10);
    c.editRoom(code, room => room.messages.push({ id: 'pack-private', at: 1_800_000_000_000,
      author: beauty.player.name, playerId: beauty.player.id, seat: beauty.room.players.find(p => p.id === beauty.player.id).seat,
      text: 'advanced-roles-private-pack-message', channel: 'wolf' }));
    for (const person of [hidden, nightmare, civilian]) {
      const room = await roomFor(c, person);
      assert.equal(JSON.stringify(room.messages).includes('advanced-roles-private-pack-message'), false);
      for (const key of ['actions', 'night', 'investigations', 'audit']) assert.equal(Object.hasOwn(room.game, key), false);
    }
    const beautyBefore = (await roomFor(c, beauty)).game;
    assert.equal(beautyBefore.players.find(p => p.id === hidden.player.id).role, undefined);
    assert.equal(beautyBefore.players.find(p => p.id === nightmare.player.id).role, undefined);
    assert.equal((await roomFor(c, nightmare)).game.players.filter(p => p.role).length, 1);
    assert.equal((await roomFor(c, hidden)).game.players.find(p => p.id === nightmare.player.id).role, undefined);
    assert.equal((await c.request('/api/action', { token: civilian.token, body: { type: 'nightmare', targetId: blood.player.id } })).status, 400);
    assert.equal((await c.request('/api/action', { token: hidden.token, body: { type: 'wolf', targetId: civilian.player.id } })).status, 400);
    assert.equal((await c.request('/api/chat', { token: hidden.token, body: { channel: 'wolf', text: 'forbidden hidden chat' } })).status, 400);
    const spectator = await c.session('扩展角色观战');
    const observed = await c.request('/api/join', { token: spectator.token, body: { code } });
    assert.equal(observed.status, 200);
    assert.ok(observed.data.room.game.players.every(p => p.role === undefined));
    assert.equal(observed.data.room.messages.some(m => m.channel === 'wolf'), false);
    assert.equal((await c.request('/api/action', { token: spectator.token, body: { type: 'nightmare', targetId: civilian.player.id } })).status, 403);

    assert.equal((await c.request('/api/action', { token: nightmare.token,
      body: { type: 'nightmare', targetId: civilian.player.id } })).status, 200);
    c.setNow(beautyBefore.deadline);
    const hiddenAfter = (await roomFor(c, hidden)).game;
    assert.equal(hiddenAfter.players.filter(p => p.role && isWolfRole(p.role)).length, 4);
    const beautyAfter = await roomFor(c, beauty);
    assert.equal(beautyAfter.game.players.find(p => p.id === hidden.player.id).role, undefined);
    assert.equal(beautyAfter.game.players.find(p => p.id === nightmare.player.id).role, 'nightmare');
    assert.equal(beautyAfter.messages.some(m => m.text === 'advanced-roles-private-pack-message'), true);
    assert.equal((await roomFor(c, nightmare)).messages.some(m => m.channel === 'wolf'), true);
    assert.equal((await roomFor(c, hidden)).messages.some(m => m.channel === 'wolf'), false);

    c.editRoom(code, room => {
      for (const p of room.game.players) if (isWolfRole(p.role) && p.role !== 'hiddenWolf') p.alive = false;
    });
    const knife = await reachAbility(c, hidden, 'wolf');
    assert.equal(knife.game.myRole, 'hiddenWolf');
    const attack = await c.request('/api/action', { token: hidden.token,
      body: { type: 'wolf', targetId: civilian.player.id, round: knife.game.round, turnDeadline: knife.game.action.deadline } });
    assert.equal(attack.status, 200, attack.data.error);
    assert.equal((await c.request('/api/chat', { token: hidden.token, body: { channel: 'wolf', text: 'hidden wolf now has the knife' } })).status, 200);
    assert.equal((await roomFor(c, spectator)).messages.some(m => m.channel === 'wolf'), false);
  });

  test(`${backend} persists a magician pair and a merchant gift without overwriting the recipient's native ability`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people } = await makeGame(c, expandedConfig);
    const byRole = role => people.find(p => p.role === role);
    const magician = byRole('magician'), merchant = byRole('miracleMerchant'), dreamer = byRole('dreamer');
    const [first, second] = people.filter(p => p.role === 'villager');
    assert.equal((await c.request('/api/action', { token: byRole('nightmare').token,
      body: { type: 'nightmare', targetId: second.player.id } })).status, 200);
    let room = await reachAbility(c, magician, 'magician');
    const pair = { type: 'magician', targetId: first.player.id, secondTargetId: second.player.id,
      round: room.game.round, turnDeadline: room.game.action.deadline };
    assert.equal((await c.request('/api/action', { token: magician.token, body: { ...pair, secondTargetId: pair.targetId } })).status, 400);
    let result = await c.request('/api/action', { token: magician.token, body: pair });
    assert.equal(result.status, 200, result.data.error);
    assert.equal(result.data.room.game.action.selected.secondTargetId, second.player.id);
    await c.reloadHandler();
    room = await roomFor(c, magician);
    assert.deepEqual(room.game.action.selected, { targetId: first.player.id, secondTargetId: second.player.id });
    assert.equal(room.game.submitted, true);
    assert.equal((await roomFor(c, first)).game.action, null);

    room = await reachAbility(c, merchant, 'miracleMerchant');
    result = await c.request('/api/action', { token: merchant.token, body: { type: 'miracleMerchant', targetId: dreamer.player.id, choice: 'guard' } });
    assert.equal(result.status, 200, result.data.error);
    c.setNow(room.game.deadline);
    room = await reachAbility(c, dreamer, 'dreamer');
    assert.equal(room.game.myRole, 'dreamer');
    result = await c.request('/api/action', { token: dreamer.token, body: { type: 'dreamer', targetId: first.player.id } });
    assert.equal(result.status, 200, result.data.error);
    await c.reloadHandler();
    room = await reachAbility(c, dreamer, 'luckySkill');
    assert.equal(room.game.action.skill, 'guard');
    assert.equal(room.game.myRole, 'dreamer');
    assert.equal(room.game.submitted, false, 'the earlier dream choice must not consume the lucky ability');
    assert.equal((await c.request('/api/action', { token: first.token, body: { type: 'luckySkill', targetId: first.player.id } })).status, 400);
    result = await c.request('/api/action', { token: dreamer.token, body: { type: 'luckySkill', targetId: first.player.id } });
    assert.equal(result.status, 200, result.data.error);
    await c.reloadHandler();
    const restored = (await roomFor(c, dreamer)).game;
    assert.equal(restored.myRole, 'dreamer');
    assert.equal(restored.action.skill, 'guard');
    assert.equal(restored.action.selected.targetId, first.player.id);
    const other = (await roomFor(c, first)).game;
    assert.equal(other.privateInfo.gift, undefined);
    assert.equal(other.myRole, 'villager');
  });

  test(`${backend} records expanded wolf roles on the correct team in final statistics and replay`, async t => {
    const c = await setup(t, backend);
    const { people, code } = await makeGame(c, expandedConfig);
    c.editRoom(code, room => { room.game.phase = 'finished'; room.game.winner = 'wolf'; room.game.deadline = null; });
    const standings = (await c.request('/api/stats', { token: people[0].token })).data.standings;
    for (const person of people) {
      const record = standings.find(s => s.id === person.player.id);
      assert.ok(record, person.role);
      assert.equal(record.wins, isWolfRole(person.role) ? 1 : 0, person.role);
    }
    const history = (await c.request('/api/history', { token: people[0].token })).data.history;
    const entry = history.find(h => h.code === code);
    assert.ok(entry);
    const replay = (await c.request('/api/history/' + code, { token: people[0].token })).data.room;
    for (const [role, count] of Object.entries(expandedConfig.roles)) assert.equal(replay.config.roles[role], count);
    assert.equal(replay.game.players.filter(p => p.role).length, 14);
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} starts all fourteen new identities at the configured seat count without exposing private state`, async t => {
    const c = await setup(t, backend);
    const roles = { wolf: 1, villager: 1, seer: 1, witch: 1, ...Object.fromEntries(thirdWaveRoles.map(role => [role, 1])) };
    const { people, code } = await makeGame(c, { roles, victory: 'all', sheriff: false, thiefChoices: ['villager', 'seer'] });
    assert.equal(people.length, 18, 'the two thief options must not create two extra seats');
    assert.deepEqual(new Set(people.map(person => person.role)), new Set(Object.keys(roles)));
    for (const person of people) {
      const g = (await c.request('/api/room', { token: person.token })).data.room.game;
      assert.equal(g.players.length, 18);
      assert.equal(g.myRole, person.role);
      assert.equal(g.phase, 'night');
      assert.equal(g.phaseLabel, '盗贼行动');
      for (const secret of ['night', 'actions', 'investigations', 'audit', 'factionId', 'winnerIds']) {
        assert.equal(Object.hasOwn(g, secret), false, `${person.role}: ${secret} cannot leak before the game ends`);
      }
      for (const other of g.players) {
        assert.equal(Object.hasOwn(other, 'objective'), false);
        assert.equal(Object.hasOwn(other, 'factionId'), false);
        assert.equal(Object.hasOwn(other, 'idolId'), false);
        assert.equal(Object.hasOwn(other, 'loverId'), false);
        assert.equal(Object.hasOwn(other, 'learnedRole'), false);
      }
    }
    const observer = await c.session('新角色旁观者');
    assert.equal((await c.request('/api/join', { token: observer.token, body: { code } })).status, 200);
    const watched = (await c.request('/api/room?code=' + code, { token: observer.token })).data.room;
    assert.equal(watched.isSpectator, true);
    assert.equal(watched.game.myRole, null);
    assert.equal(watched.game.action, null);
    assert.deepEqual(watched.game.privateInfo, {});
    assert.ok(watched.game.players.every(p => p.role === undefined));
    assert.equal((await c.request('/api/action?code=' + code, { token: observer.token,
      body: { type: 'thief', cardId: 'seer' } })).status, 403);
  });

  test(`${backend} credits exact third-party winners and preserves their named outcome across a restart`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people, code } = await makeGame(c, {
      roles: { wolf: 2, villager: 2, seer: 1, cupid: 1, lonelyGirl: 1, cursedFox: 1 },
      victory: 'all', sheriff: false,
    });
    const winners = people.filter(p => ['cursedFox', 'lonelyGirl'].includes(p.role)).map(p => p.player.id);
    // Isolate transport/accounting: the engine's relationship and win-condition
    // tests independently verify how this exact winner set is produced.
    c.editRoom(code, ({ game }) => {
      game.phase = 'finished'; game.winner = 'third'; game.winnerLabel = '咒狐获胜';
      game.winnerIds = [...winners]; game.factionId = 'fox'; game.deadline = null;
    });
    const read = async () => {
      const response = await c.request('/api/stats', { token: people[0].token });
      assert.equal(response.status, 200);
      for (const person of people) {
        const stat = response.data.standings.find(p => p.id === person.player.id);
        assert.equal(stat.games, 1);
        assert.equal(stat.wins, winners.includes(person.player.id) ? 1 : 0, person.role);
        assert.equal(stat.winRate, winners.includes(person.player.id) ? 100 : 0, person.role);
      }
      const history = (await c.request('/api/history', { token: people[0].token })).data.history;
      const summary = history.find(g => g.code === code);
      assert.equal(summary.winner, 'third');
      assert.equal(summary.winnerLabel, '咒狐获胜');
      const replay = (await c.request('/api/history/' + code, { token: people[0].token })).data.room.game;
      assert.equal(replay.winnerLabel, '咒狐获胜');
      assert.deepEqual(new Set(replay.winnerIds), new Set(winners));
      assert.ok(replay.players.every(p => p.role), 'completed replay reveals every role');
    };
    await read();
    await c.reloadHandler();
    await read();
  });
}

for (const backend of ['node', 'cloud']) {
  test(`${backend} durably separates thief selection, secret relationships and mechanical learning`, async t => {
    const c = await setup(t, backend, { durable: true });
    const { people } = await makeGame(c, {
      roles: { wolf: 2, villager: 3, seer: 1, witch: 1, guard: 1, mechanicalWolf: 1,
        cupid: 1, lonelyGirl: 1, thief: 1, cursedFox: 1 },
      victory: 'all', sheriff: false, thiefChoices: ['wolf', 'seer'],
    });
    const byRole = role => people.find(p => p.role === role);
    const thief = byRole('thief'), cupid = byRole('cupid'), girl = byRole('lonelyGirl');
    const mechanical = byRole('mechanicalWolf'), wolf = byRole('wolf'), civilian = byRole('villager');
    let room = await roomFor(c, thief);
    assert.equal(room.game.action.type, 'thief');
    assert.equal(room.players.length, 13);
    const cards = room.game.action.cards;
    assert.equal(cards.length, 2);
    const forbidden = cards.find(card => card.role === 'seer'), permitted = cards.find(card => card.role === 'wolf');
    assert.equal(forbidden.allowed, false);
    assert.equal(permitted.allowed, true);
    assert.equal((await c.request('/api/action', { token: thief.token,
      body: { type: 'thief', cardId: forbidden.id } })).status, 400);
    assert.equal((await c.request('/api/action', { token: thief.token,
      body: { type: 'thief', cardId: permitted.id } })).status, 200);
    await c.reloadHandler();
    room = await roomFor(c, thief);
    assert.equal(room.game.myRole, 'thief', 'selection resolves only at the deadline');
    assert.equal(room.game.action.selected.cardId, permitted.id);
    const thiefDeadline = room.game.action.deadline;
    c.setNow(thiefDeadline);
    assert.equal((await roomFor(c, thief)).game.myRole, 'wolf');

    room = await reachAbility(c, cupid, 'cupid');
    assert.deepEqual(room.game.nightStages.map(stage => stage.type), ['cupid', 'lonelyGirl']);
    const relationDeadline = room.game.action.deadline;
    assert.equal((await c.request('/api/action', { token: cupid.token,
      body: { type: 'cupid', targetId: wolf.player.id, secondTargetId: civilian.player.id } })).status, 200);
    assert.equal((await c.request('/api/action', { token: girl.token,
      body: { type: 'lonelyGirl', targetId: girl.player.id } })).status, 400);
    assert.equal((await c.request('/api/action', { token: girl.token,
      body: { type: 'lonelyGirl', targetId: byRole('cursedFox').player.id } })).status, 200);
    await c.reloadHandler();
    assert.equal((await roomFor(c, cupid)).game.action.selected.secondTargetId, civilian.player.id);
    assert.equal((await roomFor(c, girl)).game.action.selected.targetId, byRole('cursedFox').player.id);
    c.setNow(relationDeadline);
    for (const person of [cupid, girl, wolf, civilian]) {
      const g = (await roomFor(c, person)).game;
      assert.equal(g.myTeam, null, 'relationship colors must not reveal the hidden objective');
      assert.ok(g.privateInfo.relationships.length > 0);
      for (const relationship of g.privateInfo.relationships) {
        assert.equal(relationship.objectiveKnown, false);
        assert.equal(Object.hasOwn(relationship, 'team'), false);
        for (const target of relationship.players) {
          assert.equal(Object.hasOwn(target, 'role'), false);
          assert.equal(Object.hasOwn(target, 'team'), false);
        }
      }
    }
    assert.equal((await roomFor(c, byRole('cursedFox'))).game.privateInfo.relationships, undefined,
      'the idol must not learn it was chosen');
    assert.equal((await roomFor(c, byRole('witch'))).game.privateInfo.relationships, undefined);

    room = await reachAbility(c, mechanical, 'mechanicalWolf');
    const learnedTarget = byRole('witch').player.id;
    assert.equal((await c.request('/api/action', { token: mechanical.token,
      body: { type: 'mechanicalWolf', targetId: learnedTarget, round: room.game.round, turnDeadline: room.game.action.deadline } })).status, 200);
    await c.reloadHandler();
    room = await roomFor(c, mechanical);
    assert.equal(room.game.myRole, 'mechanicalWolf');
    assert.equal(room.game.action.selected.targetId, learnedTarget);
    assert.equal((await c.request('/api/action', { token: mechanical.token,
      body: { type: 'mechanicalWolf', targetId: learnedTarget, round: room.game.round, turnDeadline: room.game.action.deadline - 1 } })).status, 400);
    c.setNow(room.game.action.deadline);
    room = await roomFor(c, mechanical);
    assert.equal(room.game.myRole, 'mechanicalWolf', 'learning must not turn the wolf into its disguise');
    assert.ok(room.game.privateInfo.skillMessages.some(message => message.text.includes('女巫')));
    assert.equal((await roomFor(c, byRole('witch'))).game.privateInfo.mechanical, undefined);
  });
}
