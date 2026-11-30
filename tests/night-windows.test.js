import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, canChat, createGame, migrateNightConfig, validateConfig, viewGame } from '../web/engine.js';

const roster = Array.from({ length: 7 }, (_, i) => ({ id: 'p' + i, name: '玩家' + i, seat: i + 1 }));
const config = { roles: { wolf: 2, guard: 1, seer: 1, witch: 1, villager: 2 }, victory: 'all', nightSeconds: 75 };
const game = (changes = {}) => createGame(roster, { ...config, ...changes }, { now: 1000, random: () => 0.99 });
const member = (g, role) => g.players.find(p => p.role === role);
const view = (g, role) => viewGame(g, member(g, role).id);
const choose = (g, role, targetId, at, choice) => act(g, member(g, role).id, { type: role, targetId, choice }, at);

const stageLabels = {
  nightmare: '噩梦之影行动', magician: '魔术师行动', miracleMerchant: '奇迹商人行动',
  dreamer: '摄梦人行动', guard: '守卫行动', wolf: '狼人行动', wolfBeauty: '狼美人行动',
  seer: '预言家行动', witch: '女巫行动', demonHunter: '猎魔人行动', gravekeeper: '守墓人行动', luckySkill: '幸运儿行动',
};

function stage(type, deadline) {
  return { type, label: stageLabels[type], deadline };
}

test('guard and wolves stay separate while seer and witch share one public deadline', () => {
  const g = game({ otherNightSeconds: 40 });
  const villager = member(g, 'villager');
  const groups = [
    [['guard'], 1000, 41000], [['wolf'], 41000, 116000],
    [['seer', 'witch'], 116000, 156000],
  ];
  assert.equal(g.night.scheduleVersion, 2);
  for (const [roles, start, end] of groups) {
    advance(g, start);
    for (const candidate of ['guard', 'wolf', 'seer', 'witch']) assert.equal(view(g, candidate).actionable, roles.includes(candidate));
    assert.equal(canChat(g, member(g, 'wolf').id, 'wolf'), roles.includes('wolf'));
    for (const role of roles) {
      assert.equal(view(g, role).action.deadline, end);
      if (role === 'witch') {
        assert.deepEqual(view(g, 'seer').privateInfo.results, [], 'same-group investigations stay private and unsettled until the common deadline');
        assert.equal(view(g, role).privateInfo.nightVictim.id, villager.id);
        assert.throws(() => choose(g, role, null, start + 1, 'save'));
        assert.throws(() => choose(g, role, member(g, 'guard').id, start + 1, 'save'));
        choose(g, role, villager.id, start + 1, 'save');
      } else {
        const target = role === 'seer' ? member(g, 'wolf').id : villager.id;
        choose(g, role, target, start + 1);
      }
    }
    advance(g, end - 1);
    const v = view(g, 'villager');
    assert.equal(v.phase, 'night');
    assert.equal(v.deadline, end);
    assert.equal(v.phaseLabel, roles.map(role => stageLabels[role]).join('·'));
    assert.deepEqual(v.nightStages, roles.map(role => stage(role, end)));
    const observer = viewGame(g, null);
    assert.deepEqual(observer.nightStages, v.nightStages);
    assert.equal(observer.deadline, end);
    assert.equal(observer.action, null);
    assert.deepEqual(observer.privateInfo, {});
    assert.equal(v.action, null);
    assert.deepEqual(v.privateInfo, {});
  }
  advance(g, 156000);
  assert.equal(view(g, 'seer').privateInfo.results[0].team, 'wolf');
  assert.equal(view(g, 'witch').privateInfo.potions.save, false);
  assert.equal(villager.alive, false, 'guard protection plus antidote still kills');
});

test('a persisted parallel night completes as scheduled, then starts the next night in groups', () => {
  const snapshot = game();
  delete snapshot.night.sequential;
  delete snapshot.night.scheduleVersion;
  snapshot.night.windows = [
    { role: 'guard', offset: 0 }, { role: 'seer', offset: 0 },
    { role: 'wolf', offset: 45000 }, { role: 'witch', offset: 75000 },
  ];
  const victim = member(snapshot, 'villager').id;
  choose(snapshot, 'wolf', victim, 5000);
  choose(snapshot, 'seer', victim, 5000);
  const g = JSON.parse(JSON.stringify(snapshot));
  advance(g, 20000);
  const watching = viewGame(g, null);
  assert.deepEqual(watching.nightStages, [stage('guard', 31000), stage('wolf', 76000), stage('seer', 31000)]);
  assert.equal(watching.phaseLabel, '守卫行动·狼人行动·预言家行动');
  assert.equal(watching.deadline, 31000);
  assert.equal(watching.action, null);
  assert.deepEqual(watching.privateInfo, {});
  assert.equal(view(g, 'wolf').action.deadline, 76000);
  assert.equal(view(g, 'guard').actionable, true);
  assert.equal(view(g, 'wolf').submitted, true);
  assert.equal(view(g, 'seer').submitted, true);
  advance(g, 31000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('wolf', 76000)]);
  assert.equal(view(g, 'seer').privateInfo.results[0].id, victim);
  advance(g, 76000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('witch', 106000)]);
  assert.equal(view(g, 'witch').privateInfo.nightVictim.id, victim);
  choose(g, 'witch', victim, 76001, 'save');
  advance(g, 106000);
  assert.deepEqual(viewGame(g, null).nightStages, []);
  while (g.currentSpeakerId) act(g, g.currentSpeakerId, { type: 'pass' }, 106001);
  advance(g, g.deadline);
  assert.equal(g.round, 2);
  assert.equal(view(g, 'guard').actionable, true);
  assert.equal(view(g, 'wolf').actionable, false);
  assert.equal(view(g, 'seer').actionable, false);
  assert.equal(g.night.scheduleVersion, 2);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['wolf']);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['seer', 'witch']);
});

test('tied or empty wolf votes show no victim and allow poison on any living seat', () => {
  for (const tie of [false, true]) {
    const g = game(), wolves = g.players.filter(p => p.role === 'wolf');
    advance(g, 31000);
    if (tie) {
      act(g, wolves[0].id, { type: 'wolf', targetId: member(g, 'seer').id }, 32000);
      act(g, wolves[1].id, { type: 'wolf', targetId: member(g, 'guard').id }, 32000);
    }
    advance(g, 106000);
    const witch = view(g, 'witch');
    assert.equal(witch.privateInfo.nightVictim, null);
    assert.deepEqual(witch.action.choices, ['skip', 'poison']);
    assert.deepEqual(new Set(witch.action.targets.map(p => p.id)), new Set(g.players.map(p => p.id)));
    choose(g, 'witch', member(g, 'witch').id, 106001, 'poison');
    advance(g, 136000);
    assert.equal(member(g, 'witch').alive, false);
  }
});

test('all three self-save policies apply to the first and later nights', () => {
  assert.equal(validateConfig(config).witchSelfSave, 'first');
  for (const policy of ['none', 'first', 'always']) for (const round of [1, 2]) {
    const g = game({ witchSelfSave: policy }); g.round = round;
    const witch = member(g, 'witch');
    choose(g, 'wolf', witch.id, 31001);
    advance(g, 106000);
    const permitted = policy === 'always' || (policy === 'first' && round === 1);
    assert.equal(view(g, 'witch').action.choices.includes('save'), permitted);
    if (permitted) choose(g, 'witch', witch.id, 107000, 'save');
    else assert.throws(() => choose(g, 'witch', witch.id, 107000, 'save'), /本晚不能自救/);
    advance(g, 136000);
    assert.equal(witch.alive, permitted);
  }
  assert.throws(() => validateConfig({ ...config, otherNightSeconds: 75 }));
  assert.throws(() => validateConfig({ ...config, witchSelfSave: true }));
});

test('old night upgrades in place using elapsed time, preserves submitted actions and resumes once', () => {
  for (const role of ['guard', 'wolf', 'seer', 'witch']) {
    const g = game(), witch = member(g, 'witch'), victim = member(g, 'villager');
    g.phase = role; g.deadline = 76000; delete g.night.windows;
    delete g.config.otherNightSeconds; delete g.config.shuffleSeats; delete g.config.witchSelfSave;
    g.night.victim = ['seer', 'witch'].includes(role) ? victim.id : null;
    if (role === 'witch') g.actions[witch.id] = { choice: 'save', targetId: null };
    const before = g.players.map(p => [p.id, p.seat, p.role]);
    assert.equal(migrateNightConfig(g, 11000), true);
    assert.deepEqual(g.players.map(p => [p.id, p.seat, p.role]), before);
    assert.equal(g.config.shuffleSeats, false);
    assert.equal(g.config.otherNightSeconds, 30);
    assert.equal(g.config.nightSeconds, 75);
    assert.deepEqual(viewGame(g, null).nightStages, [stage(role, role === 'wolf' ? 76000 : 31000)]);
    assert.equal(g.config.witchSelfSave, 'first');
    assert.equal(migrateNightConfig(g, 12000), false);
    if (role === 'witch') {
      assert.equal(g.actions[witch.id].targetId, victim.id);
      assert.equal(g.deadline, 31000);
    } else {
      const expected = role === 'wolf' ? 76000 : 31000;
      assert.equal(view(g, role).action.deadline, expected);
    }
    const publicEnd = view(g, 'villager').deadline;
    const reloaded = JSON.parse(JSON.stringify(g));
    reloaded.deadline += 8000;
    assert.equal(view(reloaded, 'villager').deadline, publicEnd + 8000);
    const order = ['guard', 'wolf', 'seer', 'witch'];
    for (const expected of order.slice(order.indexOf(role))) {
      const current = viewGame(reloaded, null);
      assert.deepEqual(current.nightStages, [stage(expected, current.deadline)]);
      advance(reloaded, current.deadline);
    }
    assert.notEqual(reloaded.phase, 'night');
    if (role === 'witch') {
      assert.equal(view(reloaded, 'witch').privateInfo.potions.save, false);
      assert.equal(member(reloaded, 'villager').alive, true);
    }
  }
});

test('optional opening seat shuffle preserves all players and roles without changing lobby input', () => {
  const original = structuredClone(roster);
  const games = [false, true].map(shuffleSeats => createGame(roster, { ...config, shuffleSeats }, { now: 1, random: () => 0 }));
  assert.deepEqual(games[0].players.map(p => p.id), roster.map(p => p.id));
  const shuffled = games[1].players;
  assert.notDeepEqual(shuffled.map(p => p.id), roster.map(p => p.id));
  assert.deepEqual(shuffled.map(p => p.seat), roster.map(p => p.seat));
  assert.deepEqual(new Set(shuffled.map(p => p.id)), new Set(roster.map(p => p.id)));
  assert.deepEqual(roster, original);
  assert.throws(() => validateConfig({ ...config, shuffleSeats: 'true' }));
});

test('the other action duration covers non-speech daytime actions and migrates old votes once', () => {
  const g = game({ otherNightSeconds: 40, sheriff: true });
  while (g.phase === 'night') advance(g, view(g, 'villager').deadline);
  assert.equal(g.phase, 'sheriff_signup');
  assert.equal(g.deadline, 196000);
  const old = game();
  old.phase = 'vote'; old.deadline = 76000; delete old.config.otherNightSeconds;
  assert.equal(migrateNightConfig(old, 11000), true);
  assert.equal(old.deadline, 31000);
  assert.equal(migrateNightConfig(old, 12000), false);
  assert.equal(old.deadline, 31000);
});

test('every wolf and other timer setting gives all seats and observers the exact current interval', () => {
  for (const nightSeconds of [60, 75, 90]) for (const otherNightSeconds of [30, 40, 50]) {
    const g = game({ nightSeconds, otherNightSeconds });
    let end = 1000;
    for (const roles of [['guard'], ['wolf'], ['seer', 'witch']]) {
      end += 1000 * (roles.includes('wolf') ? nightSeconds : otherNightSeconds);
      for (const id of [null, ...g.players.map(p => p.id)]) {
        const v = viewGame(g, id);
        assert.equal(v.deadline, end);
        assert.deepEqual(v.nightStages, roles.map(role => stage(role, end)));
        assert.equal(v.phaseLabel, roles.map(role => stageLabels[role]).join('·'));
      }
      advance(g, end - 1);
      assert.equal(viewGame(g, null).deadline, end);
      advance(g, end);
    }
    assert.equal(g.phase, 'discussion');
    assert.deepEqual(viewGame(g, null).nightStages, []);
  }
});

test('only configured stages appear, even if everyone with that role has died', () => {
  const g = game({ roles: { wolfKing: 1, seer: 1, villager: 5 } });
  const seer = member(g, 'seer');
  seer.alive = false;
  assert.deepEqual(viewGame(g, null).nightStages, [stage('wolf', 76000)]);
  advance(g, 76000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('seer', 106000)]);
  for (const p of g.players) assert.equal(viewGame(g, p.id).action, null);
  advance(g, 106000);
  assert.equal(g.phase, 'discussion');
  assert.deepEqual(viewGame(g, null).nightStages, []);
});

test('the complete deck uses seven groups with one exclusive wolf window in the first and later nights', () => {
  const roles = {
    wolf: 1, nightmare: 1, wolfBeauty: 1, hiddenWolf: 1, bloodMoonApostle: 1,
    magician: 1, miracleMerchant: 1, dreamer: 1, guard: 1, seer: 1, witch: 1, demonHunter: 1, gravekeeper: 1, villager: 3,
  };
  const count = Object.values(roles).reduce((total, n) => total + n, 0);
  const players = Array.from({ length: count }, (_, i) => ({ id: `full${i}`, name: `玩家${i}`, seat: i + 1 }));
  const g = createGame(players, { ...config, roles, otherNightSeconds: 40 }, { now: 1000, random: () => 0.99 });
  const villagers = g.players.filter(p => p.role === 'villager');
  for (const round of [1, 2]) {
    const groups = [
      ['nightmare'], ['magician'], ['miracleMerchant'], ['dreamer', 'guard'], ['wolf'],
      ['wolfBeauty', 'seer', 'witch', ...(round === 1 ? [] : ['demonHunter', 'gravekeeper'])], ['luckySkill'],
    ];
    assert.equal(g.round, round);
    assert.equal(g.night.scheduleVersion, 2);
    let end = g.deadline - 40000;
    for (const group of groups) {
      end += group.includes('wolf') ? 75000 : 40000;
      for (const viewerId of [null, ...g.players.map(p => p.id)]) {
        const v = viewGame(g, viewerId);
        assert.equal(v.deadline, end);
        assert.equal(v.phaseLabel, group.map(role => stageLabels[role]).join('·'));
        assert.deepEqual(v.nightStages, group.map(role => stage(role, end)));
        if (v.action) {
          assert.ok(group.includes(v.action.type));
          assert.equal(v.action.deadline, end);
        }
      }
      assert.equal(canChat(g, member(g, 'wolf').id, 'wolf'), group.includes('wolf'));
      for (const mandatory of ['nightmare', 'dreamer']) {
        if (group.includes(mandatory)) choose(g, mandatory, villagers[round - 1].id, end - 1);
      }
      advance(g, end - 1);
      assert.deepEqual(viewGame(g, null).nightStages, group.map(role => stage(role, end)));
      advance(g, end);
    }
    assert.equal(g.phase, 'discussion');
    assert.ok(g.players.every(p => p.alive));
    if (round === 1) {
      while (g.currentSpeakerId) act(g, g.currentSpeakerId, { type: 'pass' }, end + 1);
      advance(g, g.deadline);
    }
  }
});

test('shared actions stay revisable and produce neither information nor effects before their common cutoff', () => {
  const g = game(), wolf = member(g, 'wolf'), victim = member(g, 'villager');
  choose(g, 'wolf', victim.id, 31001);
  advance(g, 106000);
  choose(g, 'seer', victim.id, 106001);
  choose(g, 'witch', wolf.id, 106001, 'poison');
  assert.equal(view(g, 'seer').submitted, true);
  assert.equal(view(g, 'witch').submitted, true);
  advance(g, 135998);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('seer', 136000), stage('witch', 136000)]);
  assert.deepEqual(view(g, 'seer').privateInfo.results, []);
  assert.deepEqual(view(g, 'witch').privateInfo.potions, { save: true, poison: true });
  assert.ok(g.players.every(p => p.alive));
  choose(g, 'seer', wolf.id, 135999);
  choose(g, 'witch', victim.id, 135999, 'save');
  assert.equal(view(g, 'seer').action.selected.targetId, wolf.id);
  assert.deepEqual(view(g, 'witch').action.selected, { targetId: victim.id, choice: 'save' });
  advance(g, 136000);
  assert.equal(g.phase, 'discussion');
  assert.equal(view(g, 'seer').privateInfo.results.length, 1);
  assert.equal(view(g, 'seer').privateInfo.results[0].id, wolf.id);
  assert.equal(view(g, 'seer').privateInfo.results[0].team, 'wolf');
  assert.deepEqual(view(g, 'witch').privateInfo.potions, { save: false, poison: true });
  assert.ok(g.players.every(p => p.alive));
  for (const role of ['seer', 'witch']) assert.throws(() => act(g, member(g, role).id, {
    type: role, targetId: null, choice: 'skip', turnDeadline: 136000, round: 1,
  }, 136000));
  advance(g, 136000);
  assert.equal(view(g, 'seer').privateInfo.results.length, 1, 'repeated advances do not settle the batch twice');
});

test('restoring a grouped night moves all countdowns together and rejects stale pending deadlines', () => {
  const snapshot = game(), wolf = member(snapshot, 'wolf'), victim = member(snapshot, 'villager');
  advance(snapshot, 106000);
  choose(snapshot, 'seer', wolf.id, 106001);
  choose(snapshot, 'witch', victim.id, 106001, 'poison');
  const g = JSON.parse(JSON.stringify(snapshot)), oldDeadline = g.deadline;
  g.deadline += 8000;
  assert.equal(migrateNightConfig(g, 107000), false);
  assert.equal(g.night.scheduleVersion, 2);
  for (const viewerId of [null, ...g.players.map(p => p.id)]) {
    const v = viewGame(g, viewerId);
    assert.equal(v.deadline, 144000);
    assert.deepEqual(v.nightStages, [stage('seer', 144000), stage('witch', 144000)]);
    if (v.action) assert.equal(v.action.deadline, 144000);
  }
  for (const role of ['seer', 'witch']) {
    const selected = view(g, role).action.selected;
    assert.equal(view(g, role).submitted, true);
    assert.throws(() => act(g, member(g, role).id, {
      type: role, targetId: null, choice: 'skip', turnDeadline: oldDeadline, round: 1,
    }, oldDeadline), /行动时间已变更/);
    assert.deepEqual(view(g, role).action.selected, selected);
  }
  advance(g, oldDeadline);
  assert.deepEqual(view(g, 'seer').privateInfo.results, []);
  assert.deepEqual(view(g, 'witch').privateInfo.potions, { save: true, poison: true });
  advance(g, 144000);
  assert.equal(view(g, 'seer').privateInfo.results.length, 1);
  assert.equal(view(g, 'seer').privateInfo.results[0].id, wolf.id);
  assert.equal(member(g, 'villager').alive, false);
  assert.deepEqual(view(g, 'witch').privateInfo.potions, { save: true, poison: false });
});

test('a persisted sequential night retains separate remaining windows and switches versions only next night', () => {
  const snapshot = game({ otherNightSeconds: 40 });
  delete snapshot.night.scheduleVersion;
  snapshot.night.windows = [
    { role: 'guard', offset: 0 }, { role: 'wolf', offset: 75000 },
    { role: 'seer', offset: 115000 }, { role: 'witch', offset: 155000 },
  ];
  choose(snapshot, 'guard', member(snapshot, 'guard').id, 1001);
  const g = JSON.parse(JSON.stringify(snapshot)), victim = member(g, 'villager');
  const savedWindows = structuredClone(g.night.windows);
  assert.equal(migrateNightConfig(g, 5000), false);
  assert.equal(g.night.scheduleVersion, undefined);
  assert.deepEqual(g.night.windows, savedWindows);
  assert.equal(view(g, 'guard').action.selected.targetId, member(g, 'guard').id);
  advance(g, 41000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('wolf', 116000)]);
  choose(g, 'wolf', victim.id, 41001);
  advance(g, 116000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('seer', 156000)]);
  assert.equal(view(g, 'witch').action, null);
  choose(g, 'seer', member(g, 'wolf').id, 116001);
  advance(g, 155999);
  assert.deepEqual(view(g, 'seer').privateInfo.results, []);
  advance(g, 156000);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('witch', 196000)]);
  assert.equal(view(g, 'seer').privateInfo.results.length, 1);
  choose(g, 'witch', victim.id, 156001, 'save');
  advance(g, 196000);
  assert.equal(g.phase, 'discussion');
  assert.equal(g.night.scheduleVersion, undefined);
  assert.ok(g.players.every(p => p.alive));
  while (g.currentSpeakerId) act(g, g.currentSpeakerId, { type: 'pass' }, 196001);
  advance(g, g.deadline);
  assert.equal(g.round, 2);
  assert.equal(g.night.scheduleVersion, 2);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['wolf']);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages, [stage('seer', g.deadline), stage('witch', g.deadline)]);
});
