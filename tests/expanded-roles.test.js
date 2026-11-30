import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLE_INFO, STANDARD_CONFIG, act, advance, canReadWolfChat, createGame, hasWolfKnowledge, isWolfKnifeParticipant, isWolfRole, validateConfig, viewGame } from '../web/engine.js';

function game(roles, extra = {}) {
  const count = Object.values(roles).reduce((a, b) => a + b, 0);
  return createGame(Array.from({ length: count }, (_, i) => ({ id: `new${i}`, name: `新角色${i}`, seat: i + 1 })),
    { roles, victory: 'all', sheriff: false, nightSeconds: 30, daySeconds: 60, ...extra }, { now: 1000, random: () => 0.999 });
}
const players = (g, role) => g.players.filter(p => p.role === role);
const player = (g, role) => players(g, role)[0];
const view = (g, p) => viewGame(g, p.id);
function submit(g, p, body) {
  const v = view(g, p);
  return act(g, p.id, { round: g.round, turnDeadline: v.action?.deadline ?? g.deadline, ...body }, g.deadline - 1);
}
function stage(g, type) {
  for (let step = 0; step < 20 && g.phase === 'night'; step++) {
    if (viewGame(g, null).nightStages.some(s => s.type === type)) return;
    advance(g, g.deadline);
  }
  assert.fail(`没有进入 ${type} 阶段，当前 ${g.phase}`);
}
function dawn(g) { while (g.phase === 'night') advance(g, g.deadline); }
function nextNight(g) {
  for (let step = 0; step < 80 && !['night', 'finished'].includes(g.phase); step++) {
    if (g.currentSpeakerId) act(g, g.currentSpeakerId, { type: 'pass' }, g.deadline - 1);
    else advance(g, g.deadline);
  }
  assert.equal(g.phase, 'night');
}

test('all nine roles have correct camp metadata and each new god independently satisfies a side deck', () => {
  const gods = ['dreamer', 'magician', 'demonHunter', 'gravekeeper', 'miracleMerchant'];
  const wolves = ['nightmare', 'wolfBeauty', 'bloodMoonApostle', 'hiddenWolf'];
  for (const role of gods) {
    assert.equal(ROLE_INFO[role].team, 'good');
    assert.equal(STANDARD_CONFIG.roles[role], 0);
    assert.equal(validateConfig({ roles: { wolf: 1, villager: 4, [role]: 1 }, victory: 'side' }).roles[role], 1);
  }
  for (const role of wolves) {
    assert.equal(isWolfRole(role), true);
    assert.equal(STANDARD_CONFIG.roles[role], 0);
    assert.equal(validateConfig({ roles: { [role]: 1, villager: 4, gravekeeper: 1 }, victory: 'side' }).roles[role], 1);
  }
  assert.throws(() => validateConfig({ roles: { hiddenWolf: 3, villager: 2, magician: 1 } }), /少于/);
});

test('a special wolf does not reuse its pack ballot as its later personal action', () => {
  const g = game({ wolfBeauty: 1, villager: 4, seer: 1 });
  const beauty = player(g, 'wolfBeauty'), victim = player(g, 'villager');
  stage(g, 'wolf');
  submit(g, beauty, { type: 'wolf', targetId: victim.id });
  advance(g, g.deadline);
  assert.equal(view(g, beauty).action.type, 'wolfBeauty');
  assert.equal(view(g, beauty).submitted, false);
  assert.equal(view(g, beauty).action.selected, undefined);
  dawn(g);
  assert.equal(victim.alive, false);
  assert.equal(beauty.charmTargetId, null);
});

test('nightmare first-night knowledge is hidden both ways, including from the hidden wolf', () => {
  const g = game({ wolf: 1, nightmare: 1, hiddenWolf: 1, villager: 5 });
  const nightmare = player(g, 'nightmare'), wolf = player(g, 'wolf'), hidden = player(g, 'hiddenWolf'), victim = player(g, 'villager');
  assert.equal(hasWolfKnowledge(g, nightmare.id), false);
  assert.equal(view(g, nightmare).privateInfo.wolfTeammates, undefined);
  for (const observer of [wolf, hidden]) {
    assert.equal(view(g, observer).players.find(p => p.id === nightmare.id).role, undefined);
    assert(!view(g, observer).privateInfo.wolfTeammates.some(p => p.id === nightmare.id));
  }
  assert.equal(canReadWolfChat(g, hidden.id), false);
  assert.equal(isWolfKnifeParticipant(g, hidden.id), false);
  assert.throws(() => submit(g, nightmare, { type: 'nightmare', targetId: null }), /必须/);
  assert.throws(() => submit(g, nightmare, { type: 'nightmare', targetId: nightmare.id }));
  submit(g, nightmare, { type: 'nightmare', targetId: victim.id });
  advance(g, g.deadline);
  assert.equal(hasWolfKnowledge(g, nightmare.id), true);
  assert.equal(view(g, wolf).players.find(p => p.id === nightmare.id).role, 'nightmare');
  assert.equal(view(g, nightmare).players.find(p => p.id === hidden.id).role, undefined);
  assert.equal(view(g, hidden).players.find(p => p.id === nightmare.id).role, 'nightmare');
});

test('required dream and nightmare timeouts select legal targets and do not leave a night stuck', () => {
  for (const role of ['dreamer', 'nightmare']) {
    const g = game(role === 'dreamer' ? { wolf: 1, dreamer: 1, villager: 4 } : { nightmare: 1, villager: 5 });
    const actor = player(g, role), before = view(g, actor);
    assert.equal(before.action.type, role);
    assert.equal(before.action.required, true);
    assert.equal(before.action.canSkip, false);
    advance(g, g.deadline);
    const selected = view(g, actor).privateInfo.roleState.previousTargetId;
    assert(before.action.targets.some(p => p.id === selected));
    assert.notEqual(selected, actor.id);
    dawn(g);
    assert.equal(g.phase, 'discussion');
  }
});

test('invalid magician pairs and stale submissions never consume shared swap eligibility', () => {
  const g = game({ wolf: 1, magician: 2, villager: 4 });
  const [first, second] = players(g, 'magician'), [a, b, c] = players(g, 'villager');
  for (const body of [
    { targetId: a.id }, { targetId: a.id, secondTargetId: a.id },
    { targetId: null, secondTargetId: b.id }, { targetId: a.id, secondTargetId: 'missing' },
  ]) assert.throws(() => submit(g, first, { type: 'magician', ...body }));
  assert.throws(() => submit(g, first, { type: 'magician', targetId: a.id, secondTargetId: b.id, round: 2 }), /本夜/);
  assert.deepEqual(view(g, first).privateInfo.roleState.usedTargetIds, []);
  submit(g, first, { type: 'magician', targetId: a.id, secondTargetId: b.id });
  submit(g, second, { type: 'magician', targetId: b.id, secondTargetId: c.id });
  assert.deepEqual(view(g, first).action.selected, { targetId: a.id, secondTargetId: b.id });
  advance(g, g.deadline);
  assert.deepEqual(view(g, first).privateInfo.roleState.usedTargetIds, [a.id, b.id]);
  assert.match(view(g, second).privateInfo.skillMessages.at(-1).text, /未生效/);
  assert.equal(viewGame(g, null).privateInfo.skillMessages, undefined);
});

test('a merchant may revise or retain a gift before its deadline without exposing the giver to the recipient', () => {
  let g = game({ wolf: 1, miracleMerchant: 1, seer: 1, villager: 3 });
  const merchant = player(g, 'miracleMerchant'), recipient = player(g, 'seer');
  submit(g, merchant, { type: 'miracleMerchant', targetId: recipient.id, choice: 'poison' });
  submit(g, merchant, { type: 'miracleMerchant', targetId: null, choice: 'skip' });
  assert.equal(view(g, merchant).privateInfo.roleState.used, false);
  assert.equal(view(g, recipient).privateInfo.gift, undefined);
  submit(g, merchant, { type: 'miracleMerchant', targetId: recipient.id, choice: 'guard' });
  g = JSON.parse(JSON.stringify(g));
  assert.deepEqual(view(g, merchant).action.selected, { targetId: recipient.id, choice: 'guard' });
  advance(g, g.deadline);
  assert.deepEqual(view(g, recipient).privateInfo.gift, { kind: 'guard', used: false, receivedRound: 1 });
  assert.equal(view(g, merchant).privateInfo.roleState.used, true);
  assert.equal(viewGame(g, null).privateInfo.gift, undefined);
  assert.equal(view(g, recipient).myRole, 'seer');
});

test('dream continuity uses the effective target without revealing that target through the private history', () => {
  const g = game({ wolf: 1, magician: 1, dreamer: 1, villager: 4 });
  const magician = player(g, 'magician'), dreamer = player(g, 'dreamer'), [a, b] = players(g, 'villager');
  submit(g, magician, { type: 'magician', targetId: a.id, secondTargetId: b.id });
  stage(g, 'dreamer');
  submit(g, dreamer, { type: 'dreamer', targetId: a.id });
  dawn(g);
  assert.equal(view(g, dreamer).privateInfo.roleState.previousTargetId, a.id);
  assert.equal(b.alive, true);
  nextNight(g);
  stage(g, 'dreamer');
  submit(g, dreamer, { type: 'dreamer', targetId: b.id });
  dawn(g);
  assert.equal(a.alive, true);
  assert.equal(b.alive, false, 'the same actual dream target is forced out on the second night');
});

test('native and lucky selections stay independent across JSON recovery and retain private deadlines', () => {
  let g = game({ wolf: 1, miracleMerchant: 1, seer: 1, villager: 3 });
  const merchant = player(g, 'miracleMerchant'), seer = player(g, 'seer'), wolf = player(g, 'wolf'), recipient = player(g, 'villager');
  submit(g, merchant, { type: 'miracleMerchant', targetId: seer.id, choice: 'guard' });
  stage(g, 'seer');
  submit(g, seer, { type: 'seer', targetId: wolf.id });
  stage(g, 'luckySkill');
  assert.equal(view(g, seer).submitted, false);
  assert.equal(view(g, seer).action.skill, 'guard');
  submit(g, seer, { type: 'luckySkill', targetId: recipient.id });
  const deadline = g.deadline;
  g = JSON.parse(JSON.stringify(g));
  assert.deepEqual(view(g, seer).action.selected, { targetId: recipient.id });
  assert.deepEqual(view(g, seer).privateInfo.results.map(r => [r.id, r.team]), [[wolf.id, 'wolf']]);
  assert.throws(() => submit(g, seer, { type: 'luckySkill', targetId: wolf.id, turnDeadline: deadline - 1 }), /时间/);
  dawn(g);
  assert.equal(view(g, seer).privateInfo.gift.used, true);
});

test('new private projections are copies and contain no internal linked targets or actor resources', () => {
  const g = game({ wolf: 1, magician: 1, miracleMerchant: 1, gravekeeper: 1, villager: 3 });
  const magician = player(g, 'magician'), merchant = player(g, 'miracleMerchant'), gravekeeper = player(g, 'gravekeeper'), [a, b] = players(g, 'villager');
  submit(g, magician, { type: 'magician', targetId: a.id, secondTargetId: b.id });
  advance(g, g.deadline);
  submit(g, merchant, { type: 'miracleMerchant', targetId: gravekeeper.id, choice: 'poison' });
  advance(g, g.deadline);
  const privateView = view(g, gravekeeper), magicianView = view(g, magician);
  privateView.privateInfo.gift.kind = 'guard';
  privateView.privateInfo.graveResults.push({ team: 'wolf' });
  magicianView.privateInfo.roleState.usedTargetIds.length = 0;
  assert.equal(view(g, gravekeeper).privateInfo.gift.kind, 'poison');
  assert.deepEqual(view(g, gravekeeper).privateInfo.graveResults, []);
  assert.deepEqual(view(g, magician).privateInfo.roleState.usedTargetIds, [a.id, b.id]);
  const publicView = viewGame(g, null);
  assert.deepEqual(publicView.privateInfo, {});
  assert.equal(publicView.night, undefined);
  assert(publicView.players.every(p => !('gift' in p) && !('charmTargetId' in p) && !('previousDream' in p)));
});

test('configured expanded-role windows remain public even after that role has died', () => {
  const g = game({ wolf: 1, magician: 1, miracleMerchant: 1, dreamer: 1, guard: 1, seer: 1, witch: 1, villager: 3 });
  const magician = player(g, 'magician'), merchant = player(g, 'miracleMerchant');
  const guard = player(g, 'guard'), seer = player(g, 'seer');
  magician.alive = merchant.alive = guard.alive = seer.alive = false;
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['magician']);
  assert.equal(view(g, magician).action, null);
  advance(g, g.deadline);
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['miracleMerchant']);
  assert.equal(view(g, merchant).action, null);
  stage(g, 'guard');
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['dreamer', 'guard']);
  assert.equal(view(g, guard).action, null);
  assert.equal(view(g, player(g, 'dreamer')).action.type, 'dreamer');
  stage(g, 'seer');
  assert.deepEqual(viewGame(g, null).nightStages.map(s => s.type), ['seer', 'witch']);
  assert.equal(view(g, seer).action, null);
  assert.equal(view(g, player(g, 'witch')).action.type, 'witch');
  stage(g, 'luckySkill');
  assert.equal(viewGame(g, null).action, null);
  dawn(g);
  assert.equal(g.phase, 'discussion');
});

test('a living hidden wolf prevents a voted blood moon from claiming last-wolf delay', () => {
  const g = game({ bloodMoonApostle: 1, hiddenWolf: 1, villager: 4 });
  const blood = player(g, 'bloodMoonApostle'), voter = player(g, 'villager');
  dawn(g);
  while (g.phase === 'discussion') act(g, g.currentSpeakerId, { type: 'pass' }, g.deadline - 1);
  submit(g, voter, { type: 'vote', targetId: blood.id });
  advance(g, g.deadline);
  assert.equal(blood.alive, false);
  assert.equal(blood.bloodMoonDoomRound, undefined);
  assert.equal(g.winner, null);
  assert.equal(isWolfKnifeParticipant(g, player(g, 'hiddenWolf').id), true);
});

test('blood moon seals exactly the following night, then a preserved merchant gift becomes usable', () => {
  const g = game({ wolf: 1, bloodMoonApostle: 1, miracleMerchant: 1, seer: 1, villager: 3 });
  const blood = player(g, 'bloodMoonApostle'), merchant = player(g, 'miracleMerchant'), seer = player(g, 'seer');
  dawn(g);
  submit(g, blood, { type: 'explode' });
  assert.equal(g.round, 2);
  stage(g, 'miracleMerchant');
  assert.equal(view(g, merchant).action, null);
  assert.match(view(g, merchant).privateInfo.blockedReason, /血月/);
  dawn(g);
  assert.equal(view(g, merchant).privateInfo.roleState.used, false);
  nextNight(g);
  assert.equal(g.round, 3);
  stage(g, 'miracleMerchant');
  assert.equal(view(g, merchant).privateInfo.blockedReason, undefined);
  submit(g, merchant, { type: 'miracleMerchant', targetId: seer.id, choice: 'guard' });
  stage(g, 'luckySkill');
  assert.equal(view(g, seer).action.type, 'luckySkill');
  assert.equal(view(g, seer).action.skill, 'guard');
});
