import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_INFO, STANDARD_CONFIG, act, advance, canReadWolfChat, createGame, isWolfKnifeParticipant, playerWon, validateConfig, viewGame } from '../web/engine.js';

// New games only: all actions use the v3 public capability contract. Tests never
// install an ability, change a player role, or rewrite a resolution inventory.
function game(roles, config = {}, seats) {
  const total = Object.values(roles).reduce((sum, count) => sum + count, 0);
  const g = createGame(Array.from({ length: total }, (_, index) => ({
    id: `advanced-${index}`, name: `角色${index + 1}`, seat: seats?.[index] ?? index + 1,
  })), { roles, victory: 'all', sheriff: false, nightSeconds: 30, otherNightSeconds: 30, daySeconds: 60, ...config },
  { now: 1000, random: () => 0.99 });
  assert.equal(g.rulesVersion, 3);
  return g;
}
const members = (g, role) => g.players.filter(p => p.role === role);
const member = (g, role) => members(g, role)[0];
const view = (g, actor) => viewGame(g, actor.id);
function submit(g, actor, body) {
  const v = view(g, actor);
  assert(v.action, `${actor.role} needs an offered action`);
  act(g, actor.id, { type: v.action.type, ...(v.action.deadline ? { round: v.round, turnDeadline: v.action.deadline } : {}), ...body }, g.deadline - 1);
}
function choose(g, actor, target, extra = {}) { submit(g, actor, { targetId: target?.id ?? null, ...extra }); }
function night(g, plan = () => {}) {
  for (let step = 0; g.phase === 'night'; step++) {
    assert(step < 40, 'night must finish');
    const deadline = g.deadline;
    const stages = viewGame(g, null).nightStages;
    assert(stages.length && stages.every(stage => stage.deadline === deadline));
    for (const actor of g.players) {
      const action = view(g, actor).action;
      if (action) plan(actor, action);
    }
    assert.equal(g.deadline, deadline, 'submissions do not advance the shared clock');
    advance(g, deadline);
  }
}
function reach(g, actor, type) {
  for (let step = 0; step < 40; step++) {
    if (view(g, actor).action?.type === type) return view(g, actor).action;
    assert.equal(g.phase, 'night', `expected ${type} before dawn`);
    advance(g, g.deadline);
  }
  assert.fail(`missing ${type}`);
}
function idle(g) {
  const phase = g.phase, deadline = g.deadline;
  for (const actor of g.players) {
    const action = view(g, actor).action;
    if (!action) continue;
    if (action.type === 'pass') submit(g, actor, {});
    else if (action.type === 'pufferfish') submit(g, actor, { choice: 'skip' });
    else if (['hunter', 'sheriff_transfer'].includes(action.type)) choose(g, actor, null);
    else if (action.type === 'sheriff_signup') submit(g, actor, { choice: 'skip' });
    else if (action.type === 'sheriff_direction') submit(g, actor, { choice: 'left' });
    if (g.phase !== phase || g.deadline !== deadline) return;
  }
  advance(g, deadline);
}
function nextNight(g) {
  for (let step = 0; g.phase !== 'night'; step++) {
    assert(step < 150 && g.phase !== 'finished', 'a following night must remain reachable');
    idle(g);
  }
}
function toVote(g) {
  for (let step = 0; g.phase !== 'vote'; step++) {
    assert(step < 100 && !['night', 'finished'].includes(g.phase), 'expected a daytime vote');
    idle(g);
  }
}
function exile(g, target) {
  toVote(g);
  const voter = g.players.find(p => view(g, p).action?.targets.some(q => q.id === target.id));
  assert(voter, 'an eligible voter must be available');
  choose(g, voter, target);
  advance(g, g.deadline);
}
function dead(g, actor) { assert.equal(viewGame(g, null).players.find(p => p.id === actor.id).alive, false); }

test('all fourteen added identities have defaults, valid camps and bounded unique third-party roles', () => {
  const gods = ['bear', 'whiteCat', 'pufferfish', 'mirrorGirl', 'crow', 'pureWhiteGirl'];
  const wolves = ['gargoyle', 'evilKnight', 'wolfShaman', 'mechanicalWolf'];
  for (const role of [...gods, ...wolves, 'cupid', 'lonelyGirl', 'thief', 'cursedFox']) {
    assert(ROLE_INFO[role]?.name);
    assert.equal(STANDARD_CONFIG.roles[role], 0);
    assert.equal(validateConfig({ roles: { wolf: 1, villager: 4, [role]: 1 }, victory: 'all' }).roles[role], 1);
  }
  for (const role of gods) assert.equal(ROLE_INFO[role].team, 'good');
  for (const role of wolves) assert.equal(ROLE_INFO[role].team, 'wolf');
  assert.equal(ROLE_INFO.cursedFox.team, 'third');
  for (const role of ['cupid', 'cursedFox']) assert.throws(() => validateConfig({ roles: { wolf: 1, villager: 4, [role]: 2 }, victory: 'all' }));
});

test('gargoyle investigations are private concrete roles and never grant premature pack access', () => {
  const g = game({ wolf: 1, gargoyle: 1, seer: 1, villager: 4 });
  const gargoyle = member(g, 'gargoyle'), wolf = member(g, 'wolf'), seer = member(g, 'seer'), target = member(g, 'villager');
  assert.equal(view(g, wolf).players.find(p => p.id === gargoyle.id).role, undefined);
  assert.equal(view(g, gargoyle).players.find(p => p.id === wolf.id).role, undefined);
  assert.equal(canReadWolfChat(g, gargoyle.id), false);
  assert.equal(isWolfKnifeParticipant(g, gargoyle.id), false);
  night(g, (p, a) => {
    if (a.type === 'gargoyle') choose(g, p, target);
    if (a.type === 'seer') choose(g, p, gargoyle);
  });
  assert.equal(view(g, gargoyle).privateInfo.results.at(-1).kind, 'role');
  assert.equal(view(g, gargoyle).privateInfo.results.at(-1).role, 'villager');
  assert.equal(view(g, seer).privateInfo.results.at(-1).team, 'wolf');
  assert.equal(view(g, gargoyle).canExplode, false);
  assert.equal(view(g, wolf).privateInfo.results, undefined);
  assert.deepEqual(viewGame(g, null).privateInfo, {});
});

test('evil knight reflects only one source while keeping night immunity after the reflection is spent', () => {
  const g = game({ wolf: 1, evilKnight: 1, seer: 1, witch: 2, villager: 3 });
  const evil = member(g, 'evilKnight'), seer = member(g, 'seer'), [first, second] = members(g, 'witch');
  reach(g, first, 'witch');
  choose(g, first, evil, { choice: 'poison' });
  choose(g, seer, evil);
  night(g);
  dead(g, seer);
  assert(evil.alive && first.alive, 'an earlier poison submission cannot outrank the seer reflection');
  assert.equal(view(g, evil).canExplode, false);
  nextNight(g);
  night(g, (p, a) => { if (p.id === second.id && a.type === 'witch') choose(g, p, evil, { choice: 'poison' }); });
  assert(evil.alive && second.alive);
  assert.equal(view(g, second).privateInfo.potions.poison, false);
});

test('bear scans the nearest surviving circular seats after deaths and stays quiet when the bear dies', () => {
  const g = game({ wolf: 2, villager: 4, bear: 1 }, {}, [1, 7, 2, 3, 5, 6, 4]);
  const bear = member(g, 'bear');
  const atSeat = seat => g.players.find(p => p.seat === seat);
  const latestBearMessage = () => viewGame(g, null).log.filter(entry => /熊/.test(entry.text)).at(-1)?.text;
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, atSeat(3)); });
  assert.match(latestBearMessage(), /没有咆哮|未咆哮|不咆哮|安静/);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, atSeat(2)); });
  assert.match(latestBearMessage(), /咆哮/);
  assert.doesNotMatch(latestBearMessage(), /没有|未|不咆哮/);
  assert.equal(view(g, bear).action?.type === 'bear', false);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, bear); });
  dead(g, bear);
  assert.match(latestBearMessage(), /没有咆哮|未咆哮|不咆哮|安静/);
});

test('white cat survives a night death with voting rights until the following exile finishes', () => {
  const g = game({ wolf: 1, whiteCat: 1, guard: 1, villager: 3 });
  const cat = member(g, 'whiteCat'), victim = member(g, 'villager');
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, cat); });
  assert(cat.alive);
  assert.equal(view(g, cat).privateInfo.roleState.delayedDeath, true);
  assert.equal(view(g, cat).privateInfo.roleState.expiresAfterVoteRound, 1);
  assert.equal(viewGame(g, null).players.find(p => p.id === cat.id).publicRole, 'whiteCat');
  toVote(g);
  assert.equal(view(g, cat).action.type, 'vote');
  for (const p of g.players) assert(!view(g, p).action?.targets.some(q => q.id === cat.id));
  choose(g, cat, victim);
  advance(g, g.deadline);
  dead(g, cat);
  dead(g, victim);
});

test('white cat exiled for the first time survives to the next day and cannot be attacked again', () => {
  const g = game({ wolf: 2, whiteCat: 1, seer: 1, villager: 3 });
  const cat = member(g, 'whiteCat');
  night(g);
  exile(g, cat);
  assert(cat.alive);
  assert.equal(view(g, cat).privateInfo.roleState.expiresAfterVoteRound, 2);
  nextNight(g);
  night(g, (p, a) => { if (a.type === 'wolf') assert(!a.targets.some(q => q.id === cat.id)); });
  assert(cat.alive);
  act(g, member(g, 'wolf').id, { type: 'explode' }, g.deadline - 1);
  assert(cat.alive, 'an explosion skips the vote and cannot expire the delayed cat');
  nextNight(g);
  night(g);
  toVote(g);
  advance(g, g.deadline);
  dead(g, cat);
});

test('pufferfish may retaliate after another player is exiled without eliminating itself', () => {
  const g = game({ wolf: 1, pufferfish: 1, seer: 1, villager: 3 });
  const puffer = member(g, 'pufferfish'), wolf = member(g, 'wolf'), [a, b, c] = members(g, 'villager');
  night(g);
  toVote(g);
  choose(g, wolf, puffer);
  choose(g, a, b);
  choose(g, c, b);
  advance(g, g.deadline);
  assert.equal(view(g, puffer).action.type, 'pufferfish');
  submit(g, puffer, { choice: 'use' });
  if (g.phase === 'pufferfish') advance(g, g.deadline);
  dead(g, wolf);
  dead(g, b);
  assert(puffer.alive);
  assert.equal(g.winner, 'good');
});

test('mirror girl sees the fox exact role without killing it and cannot repeat a completed target', () => {
  const g = game({ wolf: 1, mirrorGirl: 1, cursedFox: 1, villager: 3 });
  const mirror = member(g, 'mirrorGirl'), fox = member(g, 'cursedFox');
  night(g, (p, a) => { if (a.type === 'mirrorGirl') choose(g, p, fox); });
  assert(fox.alive);
  assert.equal(view(g, mirror).privateInfo.results.at(-1).role, 'cursedFox');
  nextNight(g);
  reach(g, mirror, 'mirrorGirl');
  assert(!view(g, mirror).action.targets.some(p => p.id === fox.id || p.id === mirror.id));
  assert.throws(() => choose(g, mirror, fox));
});

test('crow alone contributes an exile vote even when every real voter abstains', () => {
  const g = game({ wolf: 1, crow: 1, villager: 4 });
  const wolf = member(g, 'wolf');
  night(g, (p, a) => { if (a.type === 'crow') choose(g, p, wolf); });
  toVote(g);
  advance(g, g.deadline);
  dead(g, wolf);
  assert.equal(g.winner, 'good');
});

test('pure white girl and wolf shaman may repeat first-night inspections and eliminate each other only from night two', () => {
  const g = game({ wolf: 1, wolfShaman: 1, pureWhiteGirl: 1, witch: 1, villager: 3 });
  const pure = member(g, 'pureWhiteGirl'), shaman = member(g, 'wolfShaman');
  const plan = (p, a) => {
    if (a.type === 'pureWhiteGirl') choose(g, p, shaman);
    if (a.type === 'wolfShaman') choose(g, p, pure);
  };
  night(g, plan);
  assert(pure.alive && shaman.alive);
  assert.equal(view(g, pure).privateInfo.results.at(-1).role, 'wolfShaman');
  assert.equal(view(g, shaman).privateInfo.results.at(-1).role, 'pureWhiteGirl');
  assert.equal(view(g, shaman).canExplode, true);
  nextNight(g);
  night(g, plan);
  dead(g, pure);
  dead(g, shaman);
  assert(member(g, 'wolf').alive);
});

test('mechanical learning grants the documented inventory without changing its real wolf identity', () => {
  for (const [role, kind] of [['villager', 'none'], ['seer', 'seer'], ['mirrorGirl', 'seer'], ['witch', 'poison'], ['guard', 'guard'], ['hunter', 'gun'], ['wolf', 'doubleKnife']]) {
    const roles = { wolf: 1, mechanicalWolf: 1, villager: 4 };
    roles[role] = (roles[role] ?? 0) + 1;
    const g = game(roles);
    const mechanical = member(g, 'mechanicalWolf'), target = member(g, role);
    const wolf = member(g, 'wolf');
    assert.equal(view(g, wolf).players.find(p => p.id === mechanical.id).role, undefined);
    assert.equal(view(g, mechanical).players.find(p => p.id === wolf.id).role, undefined);
    reach(g, mechanical, 'mechanicalWolf');
    choose(g, mechanical, target);
    assert.equal(view(g, mechanical).privateInfo.learnedRole, undefined);
    advance(g, g.deadline);
    const info = view(g, mechanical).privateInfo;
    assert.equal(info.learnedRole, role);
    assert.equal(info.roleState.kind, kind);
    assert.equal(view(g, mechanical).myRole, 'mechanicalWolf');
    assert.equal(canReadWolfChat(g, mechanical.id), false);
    assert.equal(isWolfKnifeParticipant(g, mechanical.id), false);
    night(g, (p, a) => { if (p.id === mechanical.id) assert(!['mechanicalGuard', 'mechanicalSkill'].includes(a.type)); });
    assert.equal(view(g, mechanical).canExplode, false);
  }
});

test('mechanical learning an unsupported role reports the limited result instead of silently copying abilities', () => {
  const g = game({ wolf: 1, mechanicalWolf: 1, crow: 1, villager: 4 });
  const mechanical = member(g, 'mechanicalWolf');
  reach(g, mechanical, 'mechanicalWolf');
  choose(g, mechanical, member(g, 'crow'));
  advance(g, g.deadline);
  const info = view(g, mechanical).privateInfo;
  assert.equal(info.learnedRole, 'crow');
  assert.equal(info.roleState.kind, 'none');
  assert(info.skillMessages?.some(message => /复制|伪装|技能/.test(message.text)), 'the recipient must receive an explicit learning outcome');
});

test('cupid relationships disclose seats and names without revealing hidden roles or victory objectives', () => {
  const g = game({ wolf: 1, cupid: 1, lonelyGirl: 1, seer: 1, villager: 3 });
  const cupid = member(g, 'cupid'), wolf = member(g, 'wolf'), lover = member(g, 'villager');
  const girl = member(g, 'lonelyGirl'), seer = member(g, 'seer');
  assert.throws(() => choose(g, cupid, wolf, { secondTargetId: wolf.id }));
  assert.throws(() => choose(g, girl, girl));
  choose(g, cupid, wolf, { secondTargetId: lover.id });
  choose(g, girl, seer);
  advance(g, g.deadline);
  for (const actor of [cupid, wolf, lover, girl]) {
    assert.equal(view(g, actor).myTeam, null, 'hidden objectives must not become a public or private color oracle');
    const relations = view(g, actor).privateInfo.relationships;
    assert(relations?.length > 0);
    for (const relation of relations) {
      assert.equal(relation.objectiveKnown, false);
      for (const person of relation.players) assert.deepEqual(Object.keys(person).sort(), ['id', 'name', 'seat']);
    }
  }
  assert.equal(view(g, lover).players.find(p => p.id === wolf.id).role, undefined);
  assert.equal(view(g, wolf).players.find(p => p.id === lover.id).role, undefined);
  assert.equal(view(g, seer).privateInfo.relationships?.length ?? 0, 0, 'the idol is not notified');
  assert.deepEqual(viewGame(g, null).privateInfo, {});
});

test('lonely girl follows the idol result without joining the pack or changing her seer result', () => {
  const g = game({ wolf: 1, lonelyGirl: 1, seer: 1, villager: 3 });
  const girl = member(g, 'lonelyGirl'), wolf = member(g, 'wolf'), seer = member(g, 'seer');
  choose(g, girl, wolf);
  night(g, (p, a) => { if (a.type === 'seer') choose(g, p, girl); });
  assert.equal(view(g, seer).privateInfo.results.at(-1).team, 'good');
  assert.equal(isWolfKnifeParticipant(g, girl.id), false);
  assert.equal(canReadWolfChat(g, girl.id), false);
  act(g, wolf.id, { type: 'explode' }, g.deadline - 1);
  assert.equal(g.winner, 'good');
  assert.equal(playerWon(g, girl.id), false);
  assert.equal(playerWon(g, seer.id), true);
});

test('thief uses two extra cards without adding seats and can use a selected first-night role immediately', () => {
  const g = game({ wolf: 1, thief: 1, villager: 4 });
  const thief = member(g, 'thief'), wolf = member(g, 'wolf');
  assert.equal(g.players.length, 6);
  const cards = view(g, thief).action.cards;
  assert.deepEqual(cards.map(card => card.role), ['villager', 'seer']);
  assert.throws(() => submit(g, thief, { cardId: 'missing' }));
  submit(g, thief, { cardId: cards.find(card => card.role === 'seer').id });
  advance(g, g.deadline);
  assert.equal(view(g, thief).myRole, 'seer');
  assert.equal(g.players.length, 6);
  reach(g, thief, 'seer');
  choose(g, thief, wolf);
  night(g);
  assert.equal(view(g, thief).privateInfo.results.at(-1).team, 'wolf');
  assert.equal(viewGame(g, null).players.find(p => p.id === thief.id).role, undefined);
});

test('multiple thieves must take wolf cards and keep their candidate resources independent', () => {
  const g = game({ thief: 2, seer: 1, villager: 4 }, { thiefChoices: ['whiteCat', 'wolfShaman'] });
  const thieves = members(g, 'thief');
  for (const thief of thieves) {
    const cards = view(g, thief).action.cards;
    const cat = cards.find(card => card.role === 'whiteCat'), wolf = cards.find(card => card.role === 'wolfShaman');
    assert.equal(cat.allowed, false);
    assert.throws(() => submit(g, thief, { cardId: cat.id }));
    if (thief === thieves[0]) submit(g, thief, { cardId: wolf.id });
  }
  advance(g, g.deadline);
  for (const thief of thieves) assert.equal(view(g, thief).myRole, 'wolfShaman');
  assert.equal(g.players.length, 7);
  assert.throws(() => validateConfig({ roles: { wolf: 1, thief: 2, villager: 4 }, thiefChoices: ['cupid', 'seer'], victory: 'all' }));
  assert.throws(() => validateConfig({ roles: { wolf: 1, thief: 1, cursedFox: 1, villager: 4 }, thiefChoices: ['cursedFox', 'seer'], victory: 'all' }));
});

test('cursed fox ignores the knife but dies to a seer inspection', () => {
  const g = game({ wolf: 1, cursedFox: 1, seer: 1, villager: 3 });
  const fox = member(g, 'cursedFox');
  night(g, (p, a) => { if (a.type === 'wolf') choose(g, p, fox); });
  assert(fox.alive);
  nextNight(g);
  night(g, (p, a) => {
    if (['wolf', 'seer'].includes(a.type)) choose(g, p, fox);
  });
  dead(g, fox);
  assert(member(g, 'wolf').alive);
});

test('a living independent cursed fox intercepts a normal good victory and owns the winner list', () => {
  const g = game({ wolf: 1, cursedFox: 1, knight: 1, villager: 3 });
  const fox = member(g, 'cursedFox'), knight = member(g, 'knight');
  night(g);
  act(g, knight.id, { type: 'duel', targetId: member(g, 'wolf').id }, g.deadline - 1);
  assert.equal(g.winner, 'third');
  for (const p of g.players) assert.equal(playerWon(g, p.id), p.id === fox.id);
});

test('twenty peaceful nights end in a draw with complete and empty winner metadata', () => {
  const g = game({ wolf: 1, bear: 1, seer: 1, villager: 3 });
  for (let step = 0; g.phase !== 'finished'; step++) {
    assert(step < 400, 'the configured twenty-night limit must end the game');
    if (g.phase === 'night') night(g, (p, a) => choose(g, p, null));
    else idle(g);
  }
  assert.equal(g.round, 20);
  assert.equal(g.winner, 'draw');
  assert.equal(g.factionId, 'draw');
  assert.match(g.winnerLabel, /平局/);
  assert.deepEqual(g.winnerIds, []);
  assert.equal(g.deadline, null);
  assert(g.players.every(p => p.alive));
  for (const p of g.players) assert.equal(playerWon(g, p.id), false);
  const finalView = viewGame(g, null);
  assert.equal(finalView.factionId, 'draw');
  assert.deepEqual(finalView.winnerIds, []);
});
