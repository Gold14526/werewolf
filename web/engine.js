/** Authoritative, dependency-free rules shared by the server and the local demo. */
export const ROLE_INFO = Object.freeze({
  wolf: { name: '狼人', team: 'wolf', description: '每晚与同伴共同选择一名玩家袭击。' },
  wolfKing: { name: '狼王', team: 'wolf', description: '参与夜间袭击。若本人出局后对局仍继续，可在正式出局前开枪。被毒杀、自爆、在骑士决斗中落败或被白狼王带走时不能开枪。' },
  whiteWolfKing: { name: '白狼王', team: 'wolf', description: '参与夜间袭击；白天发言时可自爆并带走一人，被带走者不能发动死亡技能。' },
  villager: { name: '村民', team: 'good', description: '白天通过发言和投票找出狼人。' },
  seer: { name: '预言家', team: 'good', description: '每晚查验一名玩家的阵营。' },
  witch: { name: '女巫', team: 'good', description: '各有一瓶解药与毒药，每晚最多使用一种。自救依房间规则。' },
  hunter: { name: '猎人', team: 'good', description: '被袭击或放逐后，若对局仍继续，可在正式出局前开枪带走一人；被毒杀或白狼王带走时不能开枪。' },
  fool: { name: '愚者', team: 'good', description: '首次被放逐时翻牌免死，之后仍可发言，但失去投票权且不能再被放逐。' },
  knight: { name: '骑士', team: 'good', description: '白天发言阶段可决斗一次：对方是狼人则对方出局并入夜，否则自己出局、发言继续。' },
  guard: { name: '守卫', team: 'good', description: '每晚守护一人，不能连续守护同一人；同守同救仍会死亡。' },
  dreamer: { name: '摄梦人', team: 'good', description: '每晚必须选择另一名玩家梦游，使其免疫当夜伤害；连续两夜梦到同一实际目标，或摄梦人夜间死亡，梦游者死亡且不能发动死亡技能。超时自动选择合法目标。' },
  magician: { name: '魔术师', team: 'good', description: '每晚可交换两个座位当夜后续技能的作用目标，身份不变；每个座位全局最多参与一次交换。恐惧和被动死亡链不受交换影响。' },
  demonHunter: { name: '猎魔人', team: 'good', description: '从第二夜起可狩猎另一名玩家：狼人出局，好人则自己出局。免疫毒药；守护和解药不能抵挡狩猎，梦游保护可以。' },
  gravekeeper: { name: '守墓人', team: 'good', description: '从第二夜起获知上一白天实际被投票放逐者的真实阵营；没有放逐或当夜技能被封锁时不获得新信息。' },
  miracleMerchant: { name: '奇迹商人', team: 'good', description: '全局可赠予另一名玩家一次查验、毒药或守护。好人可当夜或之后使用一次；送给任何狼人则不授予技能，商人夜末反噬死亡。' },
  nightmare: { name: '噩梦之影', team: 'wolf', description: '每晚必须恐惧另一名玩家，封锁其当夜主动技能，不能连续恐惧同一人。恐惧到狼人则整队当夜不能袭击；首夜恐惧后才与狼队互认。' },
  wolfBeauty: { name: '狼美人', team: 'wolf', description: '每晚可魅惑另一名玩家，不能连续魅惑同一人。自己死亡时对方殉情且不能发动死亡技能；骑士决斗不触发殉情。不能自爆或主动自刀。' },
  bloodMoonApostle: { name: '血月使徒', team: 'wolf', description: '自爆进入下一夜，并封印该夜全部好人主动技能。若作为最后一名狼人被投票放逐，公开身份延命至下一夜结束，可留下最后一刀。' },
  hiddenWolf: { name: '隐狼', team: 'wolf', description: '知道其他狼人，其他狼人不知道隐狼。查验显示好人；其他狼人全部出局后才接管狼刀和狼聊，不能自爆。真实阵营始终为狼人。' },
});

export const STANDARD_CONFIG = Object.freeze({
  roles: Object.freeze({ wolf: 4, wolfKing: 0, whiteWolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1, fool: 0, knight: 0, dreamer: 0, magician: 0, demonHunter: 0, gravekeeper: 0, miracleMerchant: 0, nightmare: 0, wolfBeauty: 0, bloodMoonApostle: 0, hiddenWolf: 0 }),
  victory: 'side', nightSeconds: 75, otherNightSeconds: 30, witchSelfSave: 'first', shuffleSeats: false, daySeconds: 90, sheriff: true,
});

const LEGACY_NIGHT_PHASES = ['guard', 'wolf', 'seer', 'witch'];
const NIGHT_PHASES = ['nightmare', 'magician', 'miracleMerchant', 'dreamer', 'guard', 'wolf', 'wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper', 'luckySkill'];
const NIGHT_GROUPS = [
  ['nightmare'], ['magician'], ['miracleMerchant'], ['dreamer', 'guard'], ['wolf'],
  ['wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper'], ['luckySkill'],
];
const VOTE_PHASES = ['vote', 'sheriff_vote'];
const INACTIVITY_MS = 60_000;
const AFK_SPEECH_MS = 2_000;
const SPEECH_PHASES = ['discussion', 'lastwords', 'sheriff_speech'];
export const isWolfRole = role => ROLE_INFO[role]?.team === 'wolf';
export const isPackWolfRole = role => isWolfRole(role) && role !== 'hiddenWolf';
export function isWolfKnifeParticipant(game, id) {
  const actor = player(game, id);
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) &&
    (actor.role !== 'hiddenWolf' || !live(game).some(p => isPackWolfRole(p.role))));
}
function nightmareHidden(game, actor) { return actor?.role === 'nightmare' && game.round === 1 && !actor.nightmareAwakened; }
export function hasWolfKnowledge(game, id) {
  const actor = player(game, id);
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) && !nightmareHidden(game, actor));
}
export function canReadWolfChat(game, id) {
  return Boolean(game && hasWolfKnowledge(game, id) && isWolfKnifeParticipant(game, id));
}
function knowsWolfIdentity(game, viewer, subject) {
  return hasWolfKnowledge(game, viewer?.id) && isWolfRole(subject?.role) && !nightmareHidden(game, subject) &&
    (viewer.role === 'hiddenWolf' || subject.role !== 'hiddenWolf');
}
const LABELS = { night: '夜间', guard: '守卫行动', wolf: '狼人行动', seer: '预言家行动', witch: '女巫行动', nightmare: '噩梦之影行动', magician: '魔术师行动', miracleMerchant: '奇迹商人行动', dreamer: '摄梦人行动', wolfBeauty: '狼美人行动', demonHunter: '猎魔人行动', gravekeeper: '守墓人行动', luckySkill: '幸运儿行动', discussion: '轮流发言', lastwords: '遗言阶段', vote: '放逐投票', hunter: '开枪', sheriff_signup: '上警报名', sheriff_speech: '竞选发言', sheriff_vote: '警长投票', sheriff_transfer: '警徽移交', sheriff_direction: '选择发言方向', finished: '对局结束' };
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function assert(condition, message) { if (!condition) throw new Error(message); }

export function roleLimit(role) {
  if (role === 'wolf') return 6;
  if (role === 'villager') return 12;
  return isWolfRole(role) ? 8 : 18;
}

export function validateConfig(input = STANDARD_CONFIG) {
  assert(input && typeof input === 'object' && !Array.isArray(input), '房间配置不正确');
  const rawRoles = input.roles ?? STANDARD_CONFIG.roles;
  assert(rawRoles && typeof rawRoles === 'object' && !Array.isArray(rawRoles), '身份配置不正确');
  assert(Object.keys(rawRoles).every(key => own(ROLE_INFO, key)), '包含不支持的身份');
  const roles = {};
  for (const role of Object.keys(ROLE_INFO)) {
    const count = rawRoles[role] ?? 0;
    assert(Number.isInteger(count) && count >= 0, '身份人数必须为非负整数');
    assert(count <= roleLimit(role), '该身份人数超出范围');
    roles[role] = count;
  }
  const total = Object.values(roles).reduce((a, b) => a + b, 0);
  assert(total >= 6 && total <= 18, '总人数需要在 6 至 18 人之间');
  const wolves = Object.entries(roles).reduce((n, [role, count]) => n + (isWolfRole(role) ? count : 0), 0);
  assert(wolves >= 1 && wolves < total / 2, '狼人至少 1 人，且必须少于总人数的一半');
  const victory = input.victory ?? 'side';
  assert(victory === 'side' || victory === 'all', '胜利条件不正确');
  assert(victory !== 'side' || roles.villager >= 1, '屠边模式至少需要 1 位村民');
  assert(victory !== 'side' || Object.entries(roles).some(([role, count]) => count > 0 && role !== 'villager' && !isWolfRole(role)), '屠边模式至少需要一个神职');
  const nightSeconds = input.nightSeconds ?? 75;
  const otherNightSeconds = input.otherNightSeconds ?? 30;
  const witchSelfSave = input.witchSelfSave ?? 'first';
  assert([30, 40, 50].includes(otherNightSeconds), '其它行动时间不正确');
  assert(['none', 'first', 'always'].includes(witchSelfSave), '女巫自救规则不正确');
  const daySeconds = input.daySeconds ?? 90;
  assert([30, 45, 60, 75, 90].includes(nightSeconds), '夜间行动时间不正确');
  assert([60, 90, 120].includes(daySeconds), '白天讨论时间不正确');
  const shuffleSeats = input.shuffleSeats ?? false;
  assert(typeof shuffleSeats === 'boolean', '随机排座选项必须为布尔值');
  const sheriff = input.sheriff ?? false;
  assert(typeof sheriff === 'boolean', '上警选项必须为布尔值');
  return { roles, victory, nightSeconds, otherNightSeconds, witchSelfSave, shuffleSeats, daySeconds, sheriff };
}

function shuffled(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const r = random();
    assert(Number.isFinite(r) && r >= 0 && r < 1, '随机数生成器不正确');
    const j = Math.floor(r * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createGame(players, input = STANDARD_CONFIG, { now = Date.now(), random = Math.random } = {}) {
  const config = validateConfig(input);
  const deck = Object.entries(config.roles).flatMap(([role, count]) => Array(count).fill(role));
  assert(Array.isArray(players) && players.length === deck.length, '玩家人数与配置不一致');
  assert(players.every(p => p && typeof p.id === 'string' && p.id && typeof p.name === 'string'), '玩家信息不正确');
  assert(new Set(players.map(p => p.id)).size === players.length, '玩家编号重复');
  const roles = shuffled(deck, random);
  const seated = config.shuffleSeats ? shuffled(players, random) : players;
  const game = {
    config, phase: 'night', round: 1, deadline: 0, winner: null,
    players: seated.map((p, i) => ({ id: p.id, name: p.name, seat: config.shuffleSeats ? i + 1 : (p.seat ?? i + 1), role: roles[i], alive: true,
      ...(roles[i] === 'witch' ? { potions: { save: true, poison: true } } : {}),
      ...(roles[i] === 'guard' ? { previousGuard: null } : {}),
    })),
    log: [], audit: [], actions: Object.create(null), night: {},
    investigations: Object.create(null), pendingHunters: [], hunterUsed: [], resume: null,
    currentSpeakerId: null, speechQueue: [], lastWordsQueue: [], runoff: false, voteTargets: null,
    sheriffId: null, sheriffElectionDone: false, sheriffCandidates: [], sheriffVoters: [], sheriffRunoff: false, pendingBadgeId: null, knightUsed: [],
  };
  addLog(game, '天黑了，请闭眼。', now);
  beginNight(game, now);
  return game;
}

function addLog(game, text, now) {
  game.eventSequence = (game.eventSequence ?? 0) + 1;
  game.log.push({ round: game.round, text, at: now, seq: game.eventSequence });
  if (game.log.length > 200) game.log.splice(0, game.log.length - 200);
}
function addAudit(game, text, now) {
  game.eventSequence = (game.eventSequence ?? 0) + 1;
  const entry = { round: game.round, text: `【复盘】${text}`, at: now, seq: game.eventSequence };
  (game.audit ??= []).push(entry);
  return entry;
}
function targetLabel(game, id) { const target = player(game, id); return target ? `${target.seat} 号` : '无人'; }
export function isPendingDeath(game, id) {
  return id != null && Boolean(game && (game.pendingHunters?.includes(id) || game.pendingBadgeId === id));
}
function isStanding(game, p) { return p?.alive && !isPendingDeath(game, p.id); }
function live(game) { return game.players.filter(p => isStanding(game, p)); }
function player(game, id) { return game.players.find(p => p.id === id); }
function eligible(game) {
  if (game.phase === 'hunter') return game.pendingHunters.length ? [game.pendingHunters[0]] : [];
  if (game.phase === 'sheriff_signup') return live(game).map(p => p.id);
  if (game.phase === 'sheriff_vote') return live(game).filter(p => (game.sheriffVoters ?? []).includes(p.id)).map(p => p.id);
  if (game.phase === 'sheriff_transfer') return game.pendingBadgeId ? [game.pendingBadgeId] : [];
  if (game.phase === 'sheriff_direction') return player(game, game.sheriffId)?.alive ? [game.sheriffId] : [];
  if (game.phase === 'vote') return live(game).filter(p => !p.foolRevealed && (!game.runoff || !game.voteTargets.includes(p.id))).map(p => p.id);
  if (game.phase === 'night') return live(game).filter(p => nightTurn(game, p)).map(p => p.id);
  return [];
}
function setPhase(game, phase, now) {
  game.phase = phase;
  game.actions = Object.create(null);
  game.currentSpeakerId = null;
  game.inactivityDeadline = null;
  game.deadline = now + (SPEECH_PHASES.includes(phase) ? game.config.daySeconds : game.config.otherNightSeconds) * 1000;
}
function beginNight(game, now) {
  game.runoff = false;
  game.voteTargets = null;
  game.speechQueue = [];
  game.pausedSpeeches = [];
  game.inactivityDeadline = null;
  for (const actor of game.players) {
    const previous = actor.guardHistory?.round === game.round - 1 ? actor.guardHistory.targets : actor.role === 'guard' ? [actor.previousGuard].filter(Boolean) : [];
    actor.guardHistory = { round: game.round, previousTargets: [...previous], targets: [] };
    if (actor.role === 'wolfBeauty') actor.charmTargetId = null;
  }
  game.night = { guards: [], victim: null, poisons: [], saved: false, abilityActions: {}, dreams: {}, dreamKills: [], fears: [], swaps: {}, hunts: [], merchantBackfires: [], sealed: game.bloodMoonSealRound === game.round };
  game.actions = Object.create(null);
  game.currentSpeakerId = null;
  scheduleNight(game, now);
}

// Windows store offsets from the next checkpoint. Restart recovery can move the
// single game.deadline and every public and private countdown moves with it.
function configuredNightRole(game, role) {
  if (game.round === 1 && ['demonHunter', 'gravekeeper'].includes(role)) return false;
  if (role === 'luckySkill') return Boolean(game.config.roles.miracleMerchant || game.players.some(p => p.gift));
  return role === 'wolf' || Boolean(game.config.roles[role]);
}
function scheduleNight(game, now, firstRole = 'nightmare', elapsed = 0, legacy = false) {
  const windows = [];
  let end = 0;
  const groups = legacy ? NIGHT_PHASES.slice(NIGHT_PHASES.indexOf(firstRole)).map(role => [role]) : NIGHT_GROUPS;
  for (const group of groups) {
    // Public timing depends on the configured deck, never on hidden deaths,
    // ability use or whether a merchant has actually granted a lucky skill.
    const roles = group.filter(role => configuredNightRole(game, role));
    if (!roles.length) continue;
    const seconds = roles[0] === 'wolf' ? game.config.nightSeconds : game.config.otherNightSeconds;
    end += Math.max(0, seconds * 1000 - (legacy && roles[0] === firstRole ? elapsed : 0));
    windows.push(...roles.map(role => ({ role, end })));
  }
  game.phase = 'night';
  game.night.sequential = true;
  if (legacy) delete game.night.scheduleVersion;
  else game.night.scheduleVersion = 2;
  game.deadline = now + windows[0].end;
  game.night.windows = windows.map(w => ({ role: w.role, offset: w.end - windows[0].end }));
}

export function migrateNightConfig(game, now = Date.now()) {
  const oldTimer = game.config.otherNightSeconds == null;
  // Snapshots written before duplicate good roles used a single potion inventory
  // and last guard target. Attach those to the original actors, alive or dead.
  const oldResources = own(game, 'potions') || own(game, 'previousGuard');
  if (oldResources) {
    for (const actor of game.players) {
      if (actor.role === 'witch' && !actor.potions) actor.potions = { ...potionsFor(game, actor) };
      if (actor.role === 'guard' && !own(actor, 'previousGuard')) actor.previousGuard = game.previousGuard ?? null;
    }
    delete game.potions;
    delete game.previousGuard;
  }
  const changed = oldTimer || oldResources || game.config.witchSelfSave == null || game.config.shuffleSeats == null;
  game.config.otherNightSeconds ??= 30;
  game.config.witchSelfSave ??= 'first';
  game.config.shuffleSeats ??= false;
  if (!NIGHT_PHASES.includes(game.phase)) {
    if (oldTimer && game.phase !== 'night' && game.phase !== 'finished' && !SPEECH_PHASES.includes(game.phase)) {
      const started = game.deadline - game.config.nightSeconds * 1000;
      game.deadline = started + game.config.otherNightSeconds * 1000;
    }
    return changed;
  }
  const phase = game.phase;
  const elapsed = Math.max(0, now - (game.deadline - game.config.nightSeconds * 1000));
  // Old clients submitted an antidote with no explicit target.
  if (phase === 'witch') {
    for (const action of Object.values(game.actions)) {
      if (action.choice === 'save' && !action.targetId) action.targetId = game.night.victim;
    }
  }
  // Keep a legacy night's remaining order and submitted choices intact. The
  // next beginNight will opt into the grouped schedule, just like modern saves.
  scheduleNight(game, now, phase, elapsed, true);
  return true;
}

function nightWindowForRole(game, role) {
  const windows = game.night.windows;
  if (game.night.scheduleVersion === 2) return windows.find(w => w.role === role && w.offset === 0) ?? null;
  if (game.night.sequential) return windows[0].role === role ? windows[0] : null;
  // A saved parallel night retains the windows, ballots and private deadlines it opened with.
  if (role === 'witch' && windows.some(w => w.role === 'wolf')) return null;
  return windows.find(w => w.role === role) ?? null;
}
function nightTurn(game, actor) {
  if (game.phase !== 'night' || !actor?.alive) return null;
  if (isAbilityBlocked(game, actor)) return null;
  const roles = [];
  if (isWolfKnifeParticipant(game, actor.id) && !game.night.wolfBlocked) roles.push('wolf');
  if (!['gravekeeper', 'wolf'].includes(actor.role) && !(actor.role === 'miracleMerchant' && actor.merchantUsed) &&
    !(actor.role === 'demonHunter' && game.round === 1)) roles.push(actor.role);
  if (actor.gift && !actor.gift.used) roles.push('luckySkill');
  for (const role of roles) {
    const window = nightWindowForRole(game, role);
    if (window) return window;
  }
  return null;
}

function isAbilityBlocked(game, actor) {
  return Boolean(game.night?.fears?.includes(actor?.id) || (game.night?.sealed && actor && !isWolfRole(actor.role)));
}
function actionsForNight(game, phase) {
  return LEGACY_NIGHT_PHASES.includes(phase) ? game.actions : game.night.abilityActions?.[phase] ?? {};
}
function actionForNight(game, phase, id) {
  const actions = actionsForNight(game, phase);
  return own(actions, id) ? actions[id] : null;
}
function effectiveTargetId(game, id) {
  return id != null && own(game.night?.swaps ?? {}, id) ? game.night.swaps[id] : id;
}
function privateMessage(game, actor, text) {
  (actor.skillMessages ??= []).push({ round: game.round, text });
  if (actor.skillMessages.length > 30) actor.skillMessages.shift();
}
function guardForbidden(game, actor) {
  return new Set([...(actor.guardHistory?.previousTargets ?? []), ...(actor.guardHistory?.targets ?? []), actor.previousGuard].filter(Boolean));
}
function nightTargets(game, actor, phase) {
  let targets = live(game);
  if (['seer', 'dreamer', 'nightmare', 'demonHunter', 'wolfBeauty', 'miracleMerchant'].includes(phase)) targets = targets.filter(p => p.id !== actor.id);
  if (phase === 'guard' || (phase === 'luckySkill' && actor.gift?.kind === 'guard')) {
    const forbidden = guardForbidden(game, actor);
    targets = targets.filter(p => !forbidden.has(p.id));
  }
  if (phase === 'nightmare') targets = targets.filter(p => p.id !== actor.previousFear && (game.round === 1 || !knowsWolfIdentity(game, actor, p)));
  if (phase === 'wolfBeauty') targets = targets.filter(p => p.id !== actor.previousCharm);
  if (phase === 'magician') targets = targets.filter(p => !(game.magicianUsedTargets ?? []).includes(p.id));
  // Existing gifts are private. Resolve gift collisions at the deadline rather
  // than exposing another recipient through a missing target or a request error.
  if (phase === 'wolf') targets = targets.filter(p => p.role !== 'wolfBeauty');
  if (phase === 'luckySkill' && actor.gift?.kind === 'seer') {
    targets = targets.filter(p => p.id !== actor.id && p.id !== game.night.seerSelections?.[actor.id]);
  }
  if (phase === 'luckySkill' && actor.gift?.kind === 'poison') targets = targets.filter(p => p.id !== game.night.poisonSelections?.[actor.id]);
  return targets;
}
function recordGuard(game, actor, selectedId) {
  actor.guardHistory ??= { round: game.round, previousTargets: [actor.previousGuard].filter(Boolean), targets: [] };
  if (selectedId) actor.guardHistory.targets.push(selectedId);
  const targetId = effectiveTargetId(game, selectedId);
  if (targetId && !game.night.guards.includes(targetId)) game.night.guards.push(targetId);
}
function investigate(game, actor, selected, now, skillName = '预言家') {
  if (!selected) return;
  const subject = player(game, effectiveTargetId(game, selected.id));
  const team = subject.role === 'hiddenWolf' ? 'good' : ROLE_INFO[subject.role].team;
  const result = { round: game.round, id: selected.id, seat: selected.seat, name: selected.name, team };
  const prior = own(game.investigations, actor.id) ? game.investigations[actor.id] : [];
  game.investigations = { ...game.investigations, [actor.id]: [...prior, result] };
  addAudit(game, `${actor.seat} 号${skillName}查验 ${selected.seat} 号，结果为${team === 'wolf' ? '狼人' : '好人'}。`, now);
}

function publicNightStages(game) {
  if (game.phase !== 'night') return [];
  // Read only the configured schedule. Dead roles retain their windows, and
  // legacy parallel nights can have several active roles with distinct deadlines.
  return NIGHT_PHASES.flatMap(role => {
    const window = nightWindowForRole(game, role);
    return window ? [{ type: role, label: LABELS[role], deadline: game.deadline + window.offset }] : [];
  });
}

function potionsFor(game, witch) {
  return witch.potions ?? game.potions ?? { save: true, poison: true };
}

function canSave(game, witch) {
  if (!potionsFor(game, witch).save || !game.night.victim) return false;
  return game.night.victim !== witch.id || game.config.witchSelfSave === 'always' ||
    (game.config.witchSelfSave === 'first' && game.round === 1);
}
function wolfBallots(game) {
  if (game.night.wolfBlocked) return {};
  return Object.fromEntries(Object.entries(game.actions).filter(([id]) => isWolfKnifeParticipant(game, id) && !isAbilityBlocked(game, player(game, id))));
}
// Before structured wolf ballots, this exact server-generated audit line was the
// only persistent record of the pack's votes. Never expose free-form audit text.
function readLegacyWolfAttack(game, text) {
  const match = /^【复盘】狼人投票：(.*)；最终袭击：(无人|\d+ 号)。$/u.exec(text);
  if (!match) return null;
  const playerAt = label => game.players.find(p => p.seat === Number.parseInt(label, 10));
  const targetFrom = label => label === '无人' ? null : playerAt(label)?.id;
  const targetId = targetFrom(match[2]);
  if (targetId === undefined) return null;
  const ballots = [];
  for (const vote of match[1] ? match[1].split('，') : []) {
    const pair = /^(\d+) 号→(无人|\d+ 号)$/u.exec(vote);
    if (!pair) return { targetId, ballots: null };
    const voter = playerAt(pair[1]);
    const choice = targetFrom(pair[2]);
    if (!isWolfRole(voter?.role) || choice === undefined) return { targetId, ballots: null };
    ballots.push({ playerId: voter.id, targetId: choice });
  }
  return { targetId, ballots };
}

function recordedWolfAttack(game, entry) {
  return entry.wolfAttack ?? (entry.text?.startsWith('【复盘】狼人投票：') ? readLegacyWolfAttack(game, entry.text) : null);
}

function snapshotWolfAttack(game) {
  // Initializing a night writes victim:null before anyone has voted.
  if (!game.night || !own(game.night, 'victim') || ['guard', 'wolf'].includes(game.phase)) return null;
  if (game.phase === 'night' && game.night.windows.some(w => w.role === 'wolf')) return null;
  const targetId = game.night.victim;
  return targetId === null || player(game, targetId) ? { targetId, ballots: null } : null;
}

function preserveLegacyWolfAttack(game, now) {
  const attack = snapshotWolfAttack(game);
  if (attack && !(game.audit ?? []).some(entry => entry.round === game.round && recordedWolfAttack(game, entry))) {
    const entry = addAudit(game, `狼人最终袭击：${targetLabel(game, attack.targetId)}（旧记录无逐票信息）。`, now);
    entry.wolfAttack = attack;
  }
}

function wolfHistory(game) {
  const nights = new Map();
  for (const entry of game.audit ?? []) {
    if (!Number.isInteger(entry.round)) continue;
    const attack = recordedWolfAttack(game, entry);
    if (attack && (entry.wolfAttack || !nights.has(entry.round))) {
      const ballots = attack.ballots?.map(({ playerId, targetId }) => ({ playerId, targetId })) ?? null;
      nights.set(entry.round, { round: entry.round, targetId: attack.targetId, ballots });
    }
  }
  if (!nights.has(game.round)) {
    const attack = snapshotWolfAttack(game);
    if (attack) nights.set(game.round, { round: game.round, ...attack });
  }
  return [...nights.values()].sort((a, b) => a.round - b.round);
}

function advanceNight(game, now) {
  while (game.phase === 'night' && now >= game.deadline) {
    const windows = game.night.windows;
    while (windows.length && windows[0].offset === 0) {
      resolveNightRole(game, windows.shift().role, game.deadline);
    }
    if (!windows.length) {
      resolveNight(game, now);
      return;
    }
    const delta = windows[0].offset;
    game.deadline += delta;
    for (const w of windows) w.offset -= delta;
  }
}
function leadingTargets(actions, sheriffId = null) {
  const counts = new Map();
  for (const [id, action] of Object.entries(actions)) {
    if (action.targetId != null) counts.set(action.targetId, (counts.get(action.targetId) ?? 0) + (id === sheriffId ? 1.5 : 1));
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return ranked.length ? ranked.filter(entry => entry[1] === ranked[0][1]).map(entry => entry[0]) : [];
}
function plurality(actions) {
  const targets = leadingTargets(actions);
  return targets.length === 1 ? targets[0] : null;
}

function dawnDeathSeats(game) {
  if (Array.isArray(game.night?.publicDeathSeats)) return game.night.publicDeathSeats;
  // A pre-upgrade room may be in last words or badge transfer. Only recover
  // seats from public announcements. A saved or guarded target is not a death.
  const entries = game.log.filter(entry => entry.round === game.round);
  const dawn = entries.findIndex(entry => entry.text.startsWith('天亮了，昨夜'));
  if (dawn < 0) return null;
  const text = entries[dawn].text;
  if (text !== '天亮了，昨夜是平安夜。') {
    const report = /^天亮了，昨夜 (.+)。$/.exec(text);
    if (!report || !report[1].split('，').every(part => /^\d+(?:、\d+)* 号玩家(?:出局|遇袭|等待出局结算)$/.test(part))) return null;
  }
  const seats = new Set((text.match(/\d+/g) ?? []).map(Number));
  for (const entry of entries.slice(dawn + 1)) {
    const hit = /^(?:\d+ 号(?:猎人|狼王)开枪击中 (\d+) 号 玩家|(?:猎人|狼王)带走了 (\d+) 号玩家)。$/.exec(entry.text);
    if (hit) seats.add(Number(hit[1] ?? hit[2]));
  }
  return [...seats];
}

function speakersAfter(speakers, seat, direction = 'right') {
  const ordered = speakers.sort((a, b) => a.seat - b.seat);
  if (direction === 'left') ordered.reverse();
  const next = seat == null ? 0 : ordered.findIndex(p => direction === 'left' ? p.seat < seat : p.seat > seat);
  return (next > 0 ? [...ordered.slice(next), ...ordered.slice(0, next)] : ordered).map(p => p.id);
}

function beginDiscussion(game, now, ids = null) {
  game.pausedSpeeches = [];
  if (!ids && isStanding(game, player(game, game.sheriffId))) {
    setPhase(game, 'sheriff_direction', now);
    return;
  }
  const deaths = ids ? null : dawnDeathSeats(game);
  const speakers = ids ? live(game).filter(p => ids.includes(p.id)) : live(game);
  startDiscussion(game, now, speakersAfter(speakers, deaths?.length ? Math.min(...deaths) : null));
}
function startSpeech(game, phase, id, now) {
  setPhase(game, phase, now);
  game.currentSpeakerId = id;
  if (player(game, id)?.afk) {
    game.deadline = now + AFK_SPEECH_MS;
  } else {
    game.inactivityDeadline = now + INACTIVITY_MS;
  }
  const paused = phase === 'discussion' && game.pausedSpeeches?.find(turn => turn.id === id);
  if (paused) {
    game.pausedSpeeches = game.pausedSpeeches.filter(turn => turn.id !== id);
    if (paused.afk === Boolean(player(game, id)?.afk)) {
      game.deadline = now + paused.remaining;
      game.inactivityDeadline = paused.idleRemaining == null ? null : now + paused.idleRemaining;
    }
  }
}

function checkSpeechTimer(game, now) {
  if (!SPEECH_PHASES.includes(game.phase)) return false;
  const speaker = player(game, game.currentSpeakerId);
  if (!speaker || speaker.afk) return false;
  // Old saved games have no input clock. Start it when the room resumes.
  game.inactivityDeadline ??= now + INACTIVITY_MS;
  if (now < game.inactivityDeadline || game.deadline < game.inactivityDeadline) return false;
  speaker.afk = true;
  addLog(game, `${speaker.seat} 号玩家连续 60 秒未键入，已判定为挂机。`, now);
  if (live(game).every(p => p.afk)) {
    // The first election takes place before night deaths are announced. Apply
    // that night's results before deciding whether the remaining players draw.
    if (game.phase === 'sheriff_speech' && !game.sheriffElectionDone) {
      finishElection(game, null, now);
      return true;
    }
    if (checkWinner(game, now)) return true;
  }
  finishPhase(game, now);
  return true;
}

function startDiscussion(game, now, ids) {
  game.speechQueue = ids.filter(id => player(game, id)?.alive);
  if (game.speechQueue.length) startSpeech(game, 'discussion', game.speechQueue[0], now);
  else beginVote(game, now);
}
function beginSheriffSpeech(game, now) {
  const candidates = game.sheriffCandidates;
  if (candidates.length < 2) { finishElection(game, candidates[0] ?? null, now); return; }
  game.speechQueue = game.players.filter(p => candidates.includes(p.id) && p.alive).sort((a, b) => a.seat - b.seat).map(p => p.id);
  startSpeech(game, 'sheriff_speech', game.speechQueue[0], now);
}
function beginSheriffVote(game, now) {
  if (game.sheriffCandidates.length < 2) { finishElection(game, game.sheriffCandidates[0] ?? null, now); return; }
  setPhase(game, 'sheriff_vote', now);
  addLog(game, game.sheriffRunoff ? '警长平票复投；仅最初未上警的玩家可以投票。' : '竞选发言结束；仅最初未上警的玩家可以投票，退水玩家不能投票。', now);
  if (!eligible(game).length) finishElection(game, null, now);
}
function finishElection(game, sheriffId, now) {
  game.sheriffId = sheriffId;
  game.sheriffElectionDone = true;
  game.sheriffCandidates = [];
  game.speechQueue = [];
  addLog(game, sheriffId ? `${targetLabel(game, sheriffId)} 当选警长，放逐票计 1.5 票。` : '本局无人当选警长，警徽流失。', now);
  resolveNight(game, now);
}
function beginVote(game, now) {
  addLog(game, game.runoff ? '平票发言结束，进行第二轮投票；平票玩家不参与投票。' : '发言结束，请选择要放逐的玩家。', now);
  setPhase(game, 'vote', now);
  if (!eligible(game).length) finishPhase(game, now);
}
// Compute the entire connected casualty batch before marking anyone dead. In
// particular, a later poison or forced dream death must suppress an earlier gun.
// Targets have already been redirected by the skill that produced the event.
function eliminateBatch(game, events, context = 'day', now = Date.now()) {
  const deaths = new Map(), queue = [], publicCharms = new Map();
  const add = (id, cause) => {
    const target = player(game, id);
    if (!isStanding(game, target)) return;
    if (cause === 'poison' && target.role === 'demonHunter') return;
    const forced = ['dream', 'bloodMoonDoom'].includes(cause);
    if (context === 'night' && !forced && Object.values(game.night.dreams ?? {}).includes(id)) return;
    const causes = deaths.get(id) ?? new Set();
    if (causes.has(cause)) return;
    causes.add(cause); deaths.set(id, causes); queue.push({ id, cause });
  };
  for (const [id, cause] of events) add(id, cause);
  for (let at = 0; at < queue.length; at++) {
    const { id, cause } = queue[at], target = player(game, id);
    if (context === 'night' && target.role === 'dreamer' && own(game.night.dreams ?? {}, id)) add(game.night.dreams[id], 'dream');
    if (target.role === 'wolfBeauty' && cause !== 'duel' && target.charmTargetId) {
      if (context === 'day' && isStanding(game, player(game, target.charmTargetId))) publicCharms.set(target.id, target.charmTargetId);
      add(target.charmTargetId, 'charm');
    }
  }
  for (const [id, causes] of deaths) {
    const target = player(game, id);
    const forbidden = target.role === 'wolfKing' ? ['poison', 'explode', 'duel', 'whiteWolf', 'dream', 'charm'] : ['poison', 'whiteWolf', 'dream', 'charm'];
    const silenced = context === 'night' && isAbilityBlocked(game, target);
    const canShoot = ['hunter', 'wolfKing'].includes(target.role) && !silenced && ![...causes].some(cause => forbidden.includes(cause));
    if (canShoot && !game.hunterUsed.includes(id)) game.pendingHunters.push(id);
    if (game.sheriffId === id) game.pendingBadgeId = id;
    if (!isPendingDeath(game, id)) target.alive = false;
  }
  for (const [from, to] of publicCharms) {
    player(game, from).revealed = true;
    addLog(game, `${targetLabel(game, from)} 狼美人出局，${targetLabel(game, to)} 因魅惑被带走。`, now);
  }
  return [...deaths.keys()];
}
function eliminate(game, id, cause, now) { return eliminateBatch(game, [[id, cause]], 'day', now).includes(id); }

// A single player may have both a shot and a badge. Older snapshots already
// marked the actor dead when queuing either ability; never revive that seat.
function finishElimination(game, id, now) {
  const actor = player(game, id);
  if (actor?.alive && !isPendingDeath(game, id)) {
    actor.alive = false;
    addLog(game, `${actor.seat} 号玩家出局。`, now);
  }
}
function finishOrResume(game, resume, now) {
  // Count a whole night or ability's eliminations together before offering any death actions.
  const hasDeathTurn = game.pendingHunters.length || game.pendingBadgeId || game.lastWordsQueue.length;
  if (checkWinner(game, now, !hasDeathTurn)) return;
  if (game.pendingHunters.length) {
    game.resume = resume;
    setPhase(game, 'hunter', now);
    addLog(game, '正在结算出局前的行动。', now);
    return;
  }
  if (game.pendingBadgeId) {
    game.resume = resume;
    setPhase(game, 'sheriff_transfer', now);
    addLog(game, `${targetLabel(game, game.pendingBadgeId)} 请移交警徽或撕毁警徽。`, now);
    return;
  }
  if (game.lastWordsQueue.length) {
    game.resume = resume;
    startSpeech(game, 'lastwords', game.lastWordsQueue[0], now);
    return;
  }
  if (resume?.type === 'discussion') {
    let queue = resume.queue;
    if (resume.transferBadge && queue.includes(game.sheriffId)) queue = [...queue.filter(id => id !== game.sheriffId), game.sheriffId];
    startDiscussion(game, now, queue);
  } else if (resume === 'discussion') beginDiscussion(game, now);
  else {
    // Preserve any pointer left in a pre-audit snapshot before replacing game.night.
    preserveLegacyWolfAttack(game, now);
    if (game.round >= 20) {
      game.winner = 'draw'; game.phase = 'finished'; game.deadline = null; game.currentSpeakerId = null;
      addLog(game, '已完成 20 个夜晚，双方仍未达成胜利条件，本局平局。', now);
      return;
    }
    game.round++;
    addLog(game, '天黑了，请闭眼。', now);
    beginNight(game, now);
  }
}
function resolveNight(game, now, resume = 'discussion') {
  if (game.round === 1 && game.config.sheriff && !game.sheriffElectionDone) {
    setPhase(game, 'sheriff_signup', now);
    addLog(game, '天亮前进行警长竞选；死讯将在竞选结束后公布。请选择是否上警。', now);
    return;
  }
  const { saved } = game.night;
  const victim = effectiveTargetId(game, game.night.victim);
  // A restored night can already have settled the guard or witch under the old format.
  const guards = game.night.guards ?? (game.night.guard ? [game.night.guard] : []);
  const poisons = game.night.poisons ?? (game.night.poison ? [game.night.poison] : []);
  const deaths = [];
  // Exactly one of guard protection and witch rescue prevents the wolf kill.
  if (victim && (guards.includes(victim) === saved)) deaths.push([victim, 'wolf']);
  for (const id of poisons) deaths.push([id, 'poison']);
  for (const id of game.night.hunts ?? []) deaths.push([id, 'hunt']);
  for (const id of game.night.merchantBackfires ?? []) deaths.push([id, 'merchant']);
  for (const id of game.night.dreamKills ?? []) deaths.push([id, 'dream']);
  const casualtyIds = eliminateBatch(game, deaths, 'night', now);
  // The last blood moon gets its final attack before its delayed departure. A
  // completed wolf victory ends the game; otherwise the delayed wolf now dies.
  const doomed = live(game).filter(p => p.bloodMoonDoomRound === game.round);
  if (doomed.length && !wolfVictoryReached(game)) casualtyIds.push(...eliminateBatch(game, doomed.map(p => [p.id, 'bloodMoonDoom']), 'night', now));
  const casualties = [...new Set(casualtyIds)].map(id => player(game, id));
  if (game.round === 1) game.lastWordsQueue.push(...casualties.map(p => p.id));
  const out = casualties.filter(p => !p.alive).map(p => p.seat).sort((a, b) => a - b);
  const waiting = casualties.filter(p => p.alive).map(p => p.seat).sort((a, b) => a - b);
  const reports = [];
  if (out.length) reports.push(`${out.join('、')} 号玩家出局`);
  if (waiting.length) reports.push(`${waiting.join('、')} 号玩家遇袭`);
  addLog(game, reports.length ? `天亮了，昨夜 ${reports.join('，')}。` : '天亮了，昨夜是平安夜。', now);
  game.night.publicDeathSeats = casualties.map(p => p.seat);
  finishOrResume(game, resume, now);
}
function wolfVictoryReached(game) {
  const living = live(game);
  return game.config.victory === 'all' ? !living.some(p => !isWolfRole(p.role)) :
    !living.some(p => p.role === 'villager') || !living.some(p => !isWolfRole(p.role) && p.role !== 'villager');
}
function checkWinner(game, now, includeAfkDraw = true) {
  const living = live(game);
  let winner = null;
  if (game.beautyExilePriority && wolfVictoryReached(game)) winner = 'wolf';
  else if (!living.some(p => isWolfRole(p.role))) winner = 'good';
  else if (game.config.victory === 'all') {
    if (!living.some(p => !isWolfRole(p.role))) winner = 'wolf';
  } else if (!living.some(p => p.role === 'villager') || !living.some(p => !isWolfRole(p.role) && p.role !== 'villager')) winner = 'wolf';
  if (!winner && includeAfkDraw && living.length && living.every(p => p.afk)) winner = 'draw';
  if (!winner) return false;
  preserveLegacyWolfAttack(game, now);
  const pending = game.players.filter(p => isPendingDeath(game, p.id));
  game.pendingHunters = [];
  game.pendingBadgeId = null;
  for (const p of pending) finishElimination(game, p.id, now);
  if (!player(game, game.sheriffId)?.alive) game.sheriffId = null;
  game.lastWordsQueue = [];
  game.speechQueue = [];
  game.inactivityDeadline = null;
  game.resume = null;
  game.winner = winner;
  game.phase = 'finished';
  game.deadline = null;
  game.currentSpeakerId = null;
  game.actions = Object.create(null);
  const outcomes = { good: '所有狼人已出局，好人阵营获胜。', wolf: '狼人达成胜利条件，狼人阵营获胜。', draw: '所有存活玩家均已挂机，本局平局。' };
  addLog(game, outcomes[winner], now);
  return true;
}

function resolveNightRole(game, phase, now) {
  if (!LEGACY_NIGHT_PHASES.includes(phase)) { resolveExpandedNightRole(game, phase, now); return; }
  if (phase === 'wolf') {
    game.night.victim = plurality(wolfBallots(game));
    const ballots = live(game).filter(p => isWolfKnifeParticipant(game, p.id)).map(p => ({ playerId: p.id, targetId: game.night.wolfBlocked || isAbilityBlocked(game, p) ? null : game.actions[p.id]?.targetId ?? null }));
    const voteText = ballots.map(v => `${targetLabel(game, v.playerId)}→${targetLabel(game, v.targetId)}`).join('，');
    const entry = addAudit(game, `狼人投票：${voteText}；最终袭击：${targetLabel(game, game.night.victim)}。`, now);
    entry.wolfAttack = { targetId: game.night.victim, ballots };
    return;
  }
  const actors = live(game).filter(p => p.role === phase);
  if (!actors.length) addAudit(game, `${ROLE_INFO[phase].name}已全部出局，本夜无行动。`, now);
  if (phase === 'guard') game.night.guards = [];
  if (phase === 'witch') game.night.poisons = [];
  for (const actor of actors) {
    const action = isAbilityBlocked(game, actor) ? null : actionForNight(game, phase, actor.id);
    const target = player(game, action?.targetId);
    if (phase === 'guard') {
      recordGuard(game, actor, target?.id ?? null);
      actor.previousGuard = target?.id ?? null;
      addAudit(game, `${actor.seat} 号守卫守护：${targetLabel(game, actor.previousGuard)}。`, now);
    } else if (phase === 'seer') {
      if (target) {
        game.night.seerSelections = { ...(game.night.seerSelections ?? {}), [actor.id]: target.id };
        investigate(game, actor, target, now);
      } else addAudit(game, `${actor.seat} 号预言家未进行查验。`, now);
    } else if (phase === 'witch') {
      actor.potions ??= { ...potionsFor(game, actor) };
      if (action?.choice === 'save') {
        game.night.saved = true;
        actor.potions.save = false;
      } else if (action?.choice === 'poison') {
        game.night.poisonSelections = { ...(game.night.poisonSelections ?? {}), [actor.id]: target.id };
        const poisoned = effectiveTargetId(game, target.id);
        if (!game.night.poisons.includes(poisoned)) game.night.poisons.push(poisoned);
        actor.potions.poison = false;
      }
      addAudit(game, `${actor.seat} 号女巫${action?.choice === 'save' ? `使用解药救助 ${targetLabel(game, game.night.victim)}` : action?.choice === 'poison' ? `使用毒药毒杀 ${targetLabel(game, action.targetId)}` : '未使用药剂'}。`, now);
    }
  }
}

function resolveExpandedNightRole(game, phase, now) {
  const actors = live(game).filter(p => phase === 'luckySkill' ? p.gift && !p.gift.used : p.role === phase).sort((a, b) => a.seat - b.seat);
  for (const actor of actors) {
    const blocked = phase !== 'nightmare' && isAbilityBlocked(game, actor);
    let action = blocked ? null : actionForNight(game, phase, actor.id);
    if (!blocked && ['nightmare', 'dreamer'].includes(phase) && !action?.targetId) {
      const target = nightTargets(game, actor, phase)[0];
      action = target ? { targetId: target.id } : null;
    }
    const selected = player(game, action?.targetId);
    const target = selected ? player(game, phase === 'nightmare' ? selected.id : effectiveTargetId(game, selected.id)) : null;
    if (phase === 'nightmare') {
      actor.nightmareAwakened = true;
      actor.previousFear = selected?.id ?? null;
      if (selected) {
        game.night.fears ??= [];
        if (!game.night.fears.includes(selected.id)) game.night.fears.push(selected.id);
        if (isWolfRole(selected.role)) game.night.wolfBlocked = true;
      }
      addAudit(game, `${actor.seat} 号噩梦之影恐惧：${targetLabel(game, selected?.id)}。`, now);
    } else if (phase === 'magician') {
      const second = player(game, action?.secondTargetId);
      if (!selected || !second) continue;
      const used = game.magicianUsedTargets ??= [];
      if ([selected.id, second.id].some(id => used.includes(id))) {
        privateMessage(game, actor, '交换目标已被其他魔术师使用，本次交换未生效。'); continue;
      }
      used.push(selected.id, second.id);
      game.night.swaps = { ...(game.night.swaps ?? {}), [selected.id]: second.id, [second.id]: selected.id };
      addAudit(game, `${actor.seat} 号魔术师交换 ${selected.seat} 号与 ${second.seat} 号当夜技能目标。`, now);
    } else if (phase === 'miracleMerchant') {
      if (!target || actor.merchantUsed) continue;
      if (target.gift && !target.gift.used) {
        privateMessage(game, actor, '目标已持有未使用的幸运技能，本次赠予未生效，仍可再次赠予。'); continue;
      }
      actor.merchantUsed = true;
      if (isWolfRole(target.role)) (game.night.merchantBackfires ??= []).push(actor.id);
      else target.gift = { kind: action.choice, used: false, receivedRound: game.round };
      privateMessage(game, actor, '本局赠予机会已使用。');
      addAudit(game, `${actor.seat} 号奇迹商人向 ${selected.seat} 号赠予${{ seer: '查验', poison: '毒药', guard: '守护' }[action.choice]}${isWolfRole(target.role) ? '，因实际目标为狼人而反噬' : ''}。`, now);
    } else if (phase === 'dreamer') {
      if (target) {
        game.night.dreams = { ...(game.night.dreams ?? {}), [actor.id]: target.id };
        if (actor.previousDream === target.id) (game.night.dreamKills ??= []).push(target.id);
      }
      actor.previousDream = target?.id ?? null;
      actor.previousDreamSelection = selected?.id ?? null;
      addAudit(game, `${actor.seat} 号摄梦人摄梦：${targetLabel(game, selected?.id)}。`, now);
    } else if (phase === 'wolfBeauty') {
      actor.previousCharm = selected?.id ?? null;
      actor.charmTargetId = target?.id ?? null;
      addAudit(game, `${actor.seat} 号狼美人魅惑：${targetLabel(game, selected?.id)}。`, now);
    } else if (phase === 'demonHunter') {
      if (target && game.round > 1) {
        (game.night.hunts ??= []).push(isWolfRole(target.role) ? target.id : actor.id);
        addAudit(game, `${actor.seat} 号猎魔人狩猎 ${selected.seat} 号，${isWolfRole(target.role) ? '命中狼人' : '自身反噬'}。`, now);
      }
    } else if (phase === 'gravekeeper') {
      const exile = game.lastExile;
      if (!blocked && exile?.round === game.round - 1) {
        const results = actor.graveResults ??= [];
        if (!results.some(r => r.round === exile.round)) results.push({ ...exile });
        addAudit(game, `${actor.seat} 号守墓人获知上一白天放逐者为${exile.team === 'wolf' ? '狼人' : '好人'}。`, now);
      }
    } else if (phase === 'luckySkill') {
      if (!target || actor.gift.used) continue;
      const kind = actor.gift.kind;
      if (kind === 'seer') investigate(game, actor, selected, now, '幸运查验');
      else if (kind === 'poison') (game.night.poisons ??= []).push(target.id);
      else if (kind === 'guard') recordGuard(game, actor, selected.id);
      else continue;
      actor.gift.used = true;
      addAudit(game, `${actor.seat} 号使用幸运${{ seer: '查验', poison: '毒药', guard: '守护' }[kind]}，目标 ${selected.seat} 号。`, now);
    }
  }
}

function finishPhase(game, now) {
  const phase = game.phase;
  if (phase === 'sheriff_signup') {
    game.sheriffCandidates = live(game).filter(p => game.actions[p.id]?.choice === 'join').map(p => p.id);
    game.sheriffVoters = live(game).filter(p => !game.sheriffCandidates.includes(p.id)).map(p => p.id);
    game.sheriffRunoff = false;
    addLog(game, game.sheriffCandidates.length ? `上警玩家：${game.sheriffCandidates.map(id => targetLabel(game, id)).join('、')}。` : '无人上警。', now);
    beginSheriffSpeech(game, now);
    return;
  } else if (phase === 'sheriff_speech') {
    game.speechQueue.shift();
    if (game.speechQueue.length) startSpeech(game, 'sheriff_speech', game.speechQueue[0], now);
    else beginSheriffVote(game, now);
    return;
  } else if (phase === 'sheriff_vote') {
    const leaders = leadingTargets(game.actions);
    addLog(game, `警长票型：${eligible(game).map(id => `${targetLabel(game, id)}→${targetLabel(game, game.actions[id]?.targetId)}`).join('，')}。`, now);
    if (leaders.length > 1 && !game.sheriffRunoff) {
      game.sheriffRunoff = true; game.sheriffCandidates = leaders;
      addLog(game, '警长竞选平票，平票者再次发言并复投；再次平票则警徽流失。', now);
      beginSheriffSpeech(game, now);
    } else finishElection(game, leaders.length === 1 ? leaders[0] : null, now);
    return;
  } else if (phase === 'sheriff_transfer') {
    const from = game.pendingBadgeId, to = game.actions[from]?.targetId ?? null;
    game.sheriffId = to; game.pendingBadgeId = null;
    addLog(game, to ? `${targetLabel(game, from)} 将警徽移交给 ${targetLabel(game, to)}。` : `${targetLabel(game, from)} 撕毁警徽，本局不再设警长。`, now);
    finishElimination(game, from, now);
    const resume = game.resume; game.resume = null; finishOrResume(game, resume, now); return;
  } else if (phase === 'sheriff_direction') {
    const choice = game.actions[game.sheriffId]?.choice ?? 'right';
    const queue = speakersAfter(live(game), player(game, game.sheriffId)?.seat, choice);
    addLog(game, `警长选择${choice === 'left' ? '逆座位号' : '顺座位号'}方向发言，警长最后发言。`, now);
    startDiscussion(game, now, queue); return;
  } else if (phase === 'discussion') {
    game.speechQueue.shift();
    if (game.speechQueue.length) {
      startSpeech(game, 'discussion', game.speechQueue[0], now);
    } else beginVote(game, now);
    return;
  } else if (phase === 'lastwords') {
    game.lastWordsQueue.shift();
    const resume = game.resume;
    game.resume = null;
    finishOrResume(game, resume, now);
    return;
  } else if (phase === 'vote') {
    const leaders = leadingTargets(game.actions, game.sheriffId);
    const targetId = leaders.length === 1 ? leaders[0] : null;
    const voters = eligible(game);
    const votes = game.players.filter(p => voters.includes(p.id)).map(p => {
      const target = player(game, game.actions[p.id]?.targetId);
      return `${p.seat}${p.id === game.sheriffId ? '（1.5票）' : ''}→${target ? target.seat : '弃票'}`;
    }).join('，');
    addLog(game, `投票结果：${votes}。`, now);
    if (leaders.length > 1 && !game.runoff) {
      game.runoff = true;
      game.voteTargets = leaders;
      addLog(game, `${leaders.map(id => player(game, id).seat).join('、')} 号玩家平票，依次发言后重新投票。`, now);
      beginDiscussion(game, now, leaders);
      return;
    }
    if (targetId && player(game, targetId).role === 'fool' && !player(game, targetId).foolRevealed) {
      const fool = player(game, targetId); fool.foolRevealed = true; fool.revealed = true;
      if (game.sheriffId === targetId) { game.sheriffId = null; addLog(game, '愚者翻牌，警徽随之流失。', now); }
      addLog(game, `${fool.seat} 号愚者翻牌免死，此后不能投票或被放逐。`, now);
    } else if (targetId) {
      const target = player(game, targetId);
      const lastWolf = isWolfRole(target.role) && live(game).filter(p => isWolfRole(p.role)).length === 1;
      if (target.role === 'bloodMoonApostle' && lastWolf && !target.bloodMoonDoomRound) {
        target.revealed = true;
        target.bloodMoonDoomRound = game.round + 1;
        addLog(game, `${target.seat} 号血月使徒作为最后的狼人被放逐，延命至下一夜结束。`, now);
      } else {
        if (target.role === 'wolfBeauty' && lastWolf) game.beautyExilePriority = true;
        eliminate(game, targetId, 'vote', now);
        game.lastExile = { round: game.round, id: target.id, seat: target.seat, name: target.name, team: ROLE_INFO[target.role].team };
        game.lastWordsQueue.push(targetId);
        addLog(game, `${target.seat} 号玩家被放逐。`, now);
      }
    } else addLog(game, '票数相同或全员弃票，本轮无人被放逐。', now);
    finishOrResume(game, 'night', now);
    return;
  } else if (phase === 'hunter') {
    const id = game.pendingHunters.shift();
    const targetId = game.actions[id]?.targetId;
    const shooter = player(game, id);
    const roleName = ROLE_INFO[shooter.role].name;
    game.hunterUsed.push(id);
    if (targetId && targetId !== id && eliminate(game, targetId, 'shot', now)) {
      shooter.revealed = true;
      if (game.resume === 'discussion') {
        const seats = dawnDeathSeats(game);
        if (seats) game.night.publicDeathSeats = [...seats, player(game, targetId).seat];
      }
      if ((game.resume === 'discussion' && game.round === 1) || game.resume === 'night') game.lastWordsQueue.push(targetId);
      addLog(game, `${shooter.seat} 号${roleName}开枪击中 ${targetLabel(game, targetId)} 玩家。`, now);
    } else {
      addAudit(game, `${shooter.seat} 号${roleName}未开枪。`, now);
    }
    finishElimination(game, id, now);
    const resume = game.resume;
    game.resume = null;
    finishOrResume(game, resume, now);
    return;
  } else return;
}

// Older saved games may already be awaiting a gun, badge, or last words after
// a winning elimination. End them before accepting or timing out that action.
function finishWinningDeathTurn(game, now) {
  return ['hunter', 'sheriff_transfer', 'lastwords'].includes(game.phase) && checkWinner(game, now, false);
}

/** Advance due night windows together. Newly opened daytime phases receive their full timer. */
export function advance(game, now = Date.now()) {
  migrateNightConfig(game, now);
  if (finishWinningDeathTurn(game, now)) return game;
  if (game.phase === 'night') { advanceNight(game, now); return game; }
  if (checkSpeechTimer(game, now)) return game;
  if (game.phase !== 'finished' && now >= game.deadline) finishPhase(game, now);
  return game;
}

function canExplode(game, actor) {
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) && !['hiddenWolf', 'wolfBeauty'].includes(actor.role) && (actor.role === 'whiteWolfKing' ? ['discussion', 'sheriff_speech'] : ['discussion', 'vote', 'sheriff_speech']).includes(game.phase));
}
function canDuel(game, actor) { return Boolean(actor?.alive && actor.role === 'knight' && !(game.knightUsed ?? []).includes(actor.id) && game.phase === 'discussion'); }

export function act(game, playerId, action, now = Date.now()) {
  migrateNightConfig(game, now);
  assert(!finishWinningDeathTurn(game, now), '对局已经结束');
  if (game.phase === 'night') {
    advanceNight(game, now);
    assert(game.phase === 'night', '该阶段已结束，请刷新对局状态');
  }
  assert(game.phase !== 'finished', '对局已经结束');
  if (checkSpeechTimer(game, now)) throw new Error('该发言阶段已结束，请刷新对局状态');
  if (now >= game.deadline) {
    advance(game, now);
    throw new Error('该阶段已结束，请刷新对局状态');
  }
  assert(action && typeof action === 'object', '行动格式不正确');
  const actor = player(game, playerId);
  assert(actor, '你不是本局玩家');
  if (action.turnDeadline != null && (VOTE_PHASES.includes(action.type) || ['pass', 'typing'].includes(action.type))) {
    assert(action.turnDeadline === game.deadline, '该阶段已结束，请刷新对局状态');
  }
  if (action.type === 'typing') {
    assert(SPEECH_PHASES.includes(game.phase) && game.currentSpeakerId === playerId, '还没有轮到你发言');
    if (!actor.afk) game.inactivityDeadline = now + INACTIVITY_MS;
    return game;
  }
  if (action.type === 'return') {
    if (actor.afk) {
      actor.afk = false;
      if (SPEECH_PHASES.includes(game.phase) && game.currentSpeakerId === playerId) startSpeech(game, game.phase, playerId, now);
    }
    return game;
  }
  if (action.type === 'pass') {
    assert(SPEECH_PHASES.includes(game.phase) && game.currentSpeakerId === playerId, '还没有轮到你发言');
    finishPhase(game, now);
    return game;
  }
  if (action.type === 'withdraw') {
    assert(actor?.alive && game.phase === 'sheriff_speech' && game.sheriffCandidates.includes(playerId), '当前不能退水');
    game.sheriffCandidates = game.sheriffCandidates.filter(id => id !== playerId);
    game.speechQueue = game.speechQueue.filter(id => id !== playerId);
    addLog(game, `${actor.seat} 号退出警长竞选。`, now);
    if (game.sheriffCandidates.length < 2) finishElection(game, game.sheriffCandidates[0] ?? null, now);
    else if (!game.speechQueue.length) beginSheriffVote(game, now);
    else if (game.currentSpeakerId === playerId) startSpeech(game, 'sheriff_speech', game.speechQueue[0], now);
    return game;
  }
  if (action.type === 'explode') {
    assert(canExplode(game, actor), '当前不能自爆');
    const targetId = action.targetId ?? null;
    assert(targetId === null || (typeof targetId === 'string' && actor.role === 'whiteWolfKing' && targetId !== actor.id && player(game, targetId)?.alive), '白狼王只能带走其他仍在场的玩家');
    const duringElection = game.phase === 'sheriff_speech';
    actor.revealed = true;
    if (actor.role === 'bloodMoonApostle') game.bloodMoonSealRound = game.round + 1;
    eliminate(game, actor.id, 'explode', now);
    if (targetId) eliminate(game, targetId, 'whiteWolf', now);
    addLog(game, `${actor.seat} 号${ROLE_INFO[actor.role].name}自爆${targetId ? `，带走 ${targetLabel(game, targetId)}` : ''}，白天立即结束。`, now);
    game.speechQueue = []; game.lastWordsQueue = [];
    if (duringElection) {
      game.sheriffElectionDone = true; game.sheriffId = null; game.sheriffCandidates = [];
      addLog(game, '警上自爆，警徽流失；公布昨夜死讯后进入下一夜。', now);
      resolveNight(game, now, 'night');
    } else finishOrResume(game, 'night', now);
    return game;
  }
  if (action.type === 'duel') {
    assert(canDuel(game, actor), '当前不能决斗');
    const target = player(game, action.targetId);
    assert(target?.alive && target.id !== actor.id, '请选择其他仍在场的玩家');
    (game.knightUsed ??= []).push(actor.id); actor.revealed = true;
    if (isWolfRole(target.role)) {
      target.revealed = true; eliminate(game, target.id, 'duel', now);
      addLog(game, `${actor.seat} 号骑士决斗 ${target.seat} 号，目标是狼人，结算后入夜。`, now);
      game.speechQueue = []; game.lastWordsQueue = [];
      finishOrResume(game, 'night', now);
    } else {
      let queue = game.speechQueue.filter(id => id !== actor.id);
      if (!game.sheriffId) {
        queue = speakersAfter(live(game).filter(p => queue.includes(p.id)), actor.seat);
      }
      if (queue.includes(game.currentSpeakerId)) {
        const speaker = player(game, game.currentSpeakerId);
        (game.pausedSpeeches ??= []).push({ id: speaker.id, afk: Boolean(speaker.afk), remaining: game.deadline - now,
          idleRemaining: game.inactivityDeadline == null ? null : game.inactivityDeadline - now });
      }
      const resume = { type: 'discussion', queue, transferBadge: game.sheriffId === actor.id };
      eliminate(game, actor.id, 'duel', now);
      addLog(game, `${actor.seat} 号骑士决斗 ${target.seat} 号，目标是好人，骑士按决斗规则退场，结算后继续发言。`, now);
      finishOrResume(game, resume, now);
    }
    return game;
  }
  const turn = nightTurn(game, actor);
  const actionPhase = game.phase === 'night' ? turn?.role : game.phase;
  assert(action.type === actionPhase, '当前不是该行动阶段');
  assert(eligible(game).includes(playerId), '你不能在此阶段行动');
  if (turn) {
    if (action.round != null) assert(action.round === game.round, '本夜已结束，请刷新对局状态');
    if (action.turnDeadline != null) assert(action.turnDeadline === game.deadline + turn.offset, '行动时间已变更，请刷新对局状态');
  }
  assert(turn || VOTE_PHASES.includes(game.phase) || !own(game.actions, playerId), '你已经提交了本轮行动');
  const targetId = action.targetId ?? null;
  assert(targetId === null || typeof targetId === 'string', '目标编号不正确');
  const target = targetId === null ? null : player(game, targetId);
  assert(targetId === null || isStanding(game, target), '请选择仍在场的玩家');
  if (turn && targetId !== null) assert(nightTargets(game, actor, actionPhase).some(p => p.id === targetId), '当前不能选择这名玩家');
  if (turn && ['nightmare', 'dreamer'].includes(actionPhase)) assert(targetId !== null || nightTargets(game, actor, actionPhase).length === 0, '本技能必须选择一名玩家');
  if (actionPhase === 'guard') assert(targetId === null || targetId !== actor.previousGuard, '不能连续两晚守护同一名玩家');
  if (actionPhase === 'seer') assert(targetId !== playerId, '不能查验自己');
  if (game.phase === 'vote') {
    assert(targetId !== playerId, '不能投票给自己');
    assert(!target?.foolRevealed, '不能投票给已翻牌的愚者');
    assert(targetId === null || !game.runoff || game.voteTargets.includes(targetId), '第二轮只能投给平票玩家');
  }
  if (game.phase === 'sheriff_vote') assert(targetId === null || game.sheriffCandidates.includes(targetId), '只能投给正在竞选的玩家');
  if (game.phase === 'sheriff_transfer') assert(!target?.foolRevealed, '不能将警徽交给已翻牌的愚者');
  let choice;
  let secondTargetId;
  if (actionPhase === 'magician') {
    secondTargetId = action.secondTargetId ?? null;
    assert(secondTargetId === null || typeof secondTargetId === 'string', '第二个目标编号不正确');
    assert((targetId === null) === (secondTargetId === null), '交换必须同时选择两名玩家，或同时留空');
    if (targetId !== null) {
      assert(secondTargetId !== targetId, '交换目标不能相同');
      assert(nightTargets(game, actor, actionPhase).some(p => p.id === secondTargetId), '第二名玩家不能参与本次交换');
    }
  }
  if (actionPhase === 'miracleMerchant') {
    choice = action.choice ?? 'skip';
    assert(['skip', 'seer', 'poison', 'guard'].includes(choice), '请选择可赠予的技能');
    assert(choice === 'skip' ? targetId === null : targetId !== null, '赠予技能时必须选择目标，保留时不能选择目标');
    assert(!actor.merchantUsed, '本局已经赠予过技能');
  }
  if (game.phase === 'sheriff_signup' || game.phase === 'sheriff_direction') {
    choice = action.choice ?? (game.phase === 'sheriff_signup' ? 'skip' : 'right');
    assert((game.phase === 'sheriff_signup' ? ['join', 'skip'] : ['left', 'right']).includes(choice) && targetId === null, '阶段选项不正确');
  }
  if (actionPhase === 'witch') {
    choice = action.choice ?? 'skip';
    assert(['skip', 'save', 'poison'].includes(choice), '女巫行动不正确');
    if (choice === 'save') {
      assert(potionsFor(game, actor).save && game.night.victim, '当前不能使用解药');
      assert(canSave(game, actor), '本晚不能自救');
      assert(targetId === game.night.victim, '请选择本夜被刀的玩家使用解药');
    } else if (choice === 'poison') assert(potionsFor(game, actor).poison && target, '请选择毒药目标，且必须保有毒药');
    else assert(targetId === null, '放弃用药时不能选择目标');
  }
  const submittedAction = { targetId, ...(choice ? { choice } : {}), ...(actionPhase === 'magician' ? { secondTargetId } : {}) };
  if (turn && !LEGACY_NIGHT_PHASES.includes(actionPhase)) {
    game.night.abilityActions = { ...(game.night.abilityActions ?? {}), [actionPhase]: { ...actionsForNight(game, actionPhase), [playerId]: submittedAction } };
  } else game.actions = { ...game.actions, [playerId]: submittedAction };
  if (game.phase !== 'night' && !VOTE_PHASES.includes(game.phase) && eligible(game).every(id => own(game.actions, id))) finishPhase(game, now);
  return game;
}

/** The server must apply this predicate before accepting game chat messages. */
export function canChat(game, playerId, channel = 'public') {
  const viewer = player(game, playerId);
  if (!viewer) return false;
  if (channel === 'wolf' || channel === 'wolves') return nightTurn(game, viewer)?.role === 'wolf';
  if (channel !== 'public') return false;
  if (game.phase === 'finished') return true;
  return SPEECH_PHASES.includes(game.phase) && game.currentSpeakerId === playerId;
}

export function viewGame(game, viewerId) {
  // Only a room-authorized spectator is passed as null by the server.
  const viewer = viewerId === null ? { id: null, role: null, alive: false } : player(game, viewerId);
  assert(viewer, '你不在这个房间中');
  const canPass = viewerId !== null && SPEECH_PHASES.includes(game.phase) && game.currentSpeakerId === viewerId;
  const turn = nightTurn(game, viewer);
  const ownAction = turn ? actionForNight(game, turn.role, viewerId) : own(game.actions, viewerId) ? game.actions[viewerId] : null;
  const submitted = viewerId !== null && Boolean(ownAction);
  const actionable = canPass || (eligible(game).includes(viewerId) && (!submitted || Boolean(turn) || VOTE_PHASES.includes(game.phase)));
  const hasWolfView = game.phase !== 'finished' && hasWolfKnowledge(game, viewerId);
  const wolfChatVisible = game.phase !== 'finished' && canReadWolfChat(game, viewerId);
  const publicPlayer = p => {
    const publicRole = game.phase === 'finished' || p.revealed || p.foolRevealed;
    const knowsRole = publicRole || p.id === viewerId || (hasWolfView && knowsWolfIdentity(game, viewer, p));
    return {
      id: p.id, name: p.name, seat: p.seat, alive: p.alive, afk: Boolean(p.afk),
      ...(p.foolRevealed ? { foolRevealed: true } : {}),
      ...(knowsRole ? { role: p.role } : {}),
      ...(publicRole ? { publicRole: p.role } : {}),
    };
  };
  let visiblePhase = game.phase;
  const nightStages = publicNightStages(game);
  let phaseLabel = nightStages.length ? nightStages.map(stage => stage.label).join('·') : LABELS[game.phase];
  if (game.phase === 'hunter') {
    const shooter = player(game, game.pendingHunters[0]);
    if (shooter && (shooter.id === viewerId || shooter.revealed)) {
      phaseLabel = ROLE_INFO[shooter.role].name + '开枪';
    } else {
      visiblePhase = 'resolution';
      phaseLabel = '技能结算';
    }
  }
  let action = null;
  const actionPhase = turn?.role ?? game.phase;
  const privateInfo = {};
  if (viewer.role === 'seer' || own(game.investigations, viewerId)) privateInfo.results = (own(game.investigations, viewerId) ? game.investigations[viewerId] : []).map(r => ({ ...r }));
  if (hasWolfView) {
    privateInfo.wolfTeammates = game.players.filter(p => knowsWolfIdentity(game, viewer, p) && p.id !== viewerId).map(p => ({ id: p.id, name: p.name, seat: p.seat, role: p.role }));
    if (wolfChatVisible) privateInfo.wolfHistory = wolfHistory(game);
    if (turn?.role === 'wolf' && wolfChatVisible) privateInfo.wolfVotes = Object.entries(wolfBallots(game)).map(([playerId, action]) => ({ playerId, targetId: action.targetId }));
  }
  if (viewer.gift) privateInfo.gift = { ...viewer.gift };
  if (viewer.skillMessages?.length) privateInfo.skillMessages = viewer.skillMessages.map(entry => ({ ...entry }));
  if (viewer.role === 'gravekeeper') privateInfo.graveResults = (viewer.graveResults ?? []).map(entry => ({ ...entry }));
  if (viewer.role === 'dreamer') privateInfo.roleState = { previousTargetId: viewer.previousDreamSelection ?? null };
  if (viewer.role === 'nightmare') privateInfo.roleState = { previousTargetId: viewer.previousFear ?? null };
  if (viewer.role === 'wolfBeauty') privateInfo.roleState = { previousTargetId: viewer.previousCharm ?? null };
  if (viewer.role === 'magician') privateInfo.roleState = { usedTargetIds: [...(game.magicianUsedTargets ?? [])] };
  if (viewer.role === 'miracleMerchant') privateInfo.roleState = { used: Boolean(viewer.merchantUsed) };
  if (viewer.role === 'demonHunter') privateInfo.roleState = { availableFromRound: 2 };
  if (viewer.role === 'hiddenWolf') privateInfo.roleState = { inheritedKnife: isWolfKnifeParticipant(game, viewerId) };
  if (viewer.role === 'bloodMoonApostle') privateInfo.roleState = { delayedDeath: Boolean(viewer.bloodMoonDoomRound) };
  if (game.phase === 'night' && isStanding(game, viewer) && !turn) {
    if (game.night.fears?.includes(viewerId)) privateInfo.blockedReason = '你本夜受到恐惧，主动技能和幸运技能已封锁。';
    else if (game.night.sealed && !isWolfRole(viewer.role)) privateInfo.blockedReason = '血月封印了本夜的好人主动技能和幸运技能。';
    else if (game.night.wolfBlocked && nightWindowForRole(game, 'wolf') && isWolfKnifeParticipant(game, viewerId)) privateInfo.blockedReason = '本夜狼刀受到恐惧，狼队不能袭击。';
  }
  if (viewer.role === 'witch') {
    privateInfo.potions = { ...potionsFor(game, viewer) };
    // An empty attack is explicit. After using the antidote, a victim's identity stays hidden.
    if (turn?.role === 'witch' && (privateInfo.potions.save || !game.night.victim)) {
      const victim = player(game, game.night.victim);
      privateInfo.nightVictim = victim ? { id: victim.id, name: victim.name, seat: victim.seat } : null;
    }
  }
  if (actionable) {
    let targets = turn ? nightTargets(game, viewer, actionPhase) : live(game);
    if (actionPhase === 'guard' && !own(viewer, 'previousGuard') && game.previousGuard) targets = targets.filter(p => p.id !== game.previousGuard);
    if (game.phase === 'vote') targets = targets.filter(p => !p.foolRevealed && p.id !== viewerId && (!game.runoff || game.voteTargets.includes(p.id)));
    if (game.phase === 'sheriff_vote') targets = targets.filter(p => game.sheriffCandidates.includes(p.id));
    if (game.phase === 'sheriff_transfer') targets = targets.filter(p => !p.foolRevealed);
    if (game.phase === 'sheriff_signup' || game.phase === 'sheriff_direction') targets = [];
    action = { type: actionPhase, ...(turn ? { deadline: game.deadline + turn.offset } : {}), targets: targets.map(p => ({ id: p.id, name: p.name, seat: p.seat })) };
    if (turn && submitted) action.selected = { ...ownAction };
    if (turn) {
      action.required = ['nightmare', 'dreamer'].includes(actionPhase) && targets.length > 0;
      action.canSkip = !action.required;
      if (actionPhase === 'miracleMerchant') action.choices = ['skip', 'seer', 'poison', 'guard'];
      if (actionPhase === 'luckySkill') action.skill = viewer.gift.kind;
    }
    if (canPass) action = { type: 'pass', targets: [] };
    if (game.phase === 'sheriff_signup') action.choices = ['join', 'skip'];
    if (game.phase === 'sheriff_direction') action.choices = ['left', 'right'];
    if (actionPhase === 'witch') {
      action.choices = ['skip'];
      if (canSave(game, viewer)) action.choices.push('save');
      if (privateInfo.potions.poison) action.choices.push('poison');
    }
  }
  return {
    config: { ...game.config, roles: { ...game.config.roles } }, phase: visiblePhase, phaseLabel, round: game.round,
    nightStages, deadline: game.deadline, winner: game.winner, players: game.players.map(publicPlayer), myRole: viewer.role,
    log: (game.phase === 'finished' ? [...game.log, ...(game.audit ?? [])].sort((a, b) => a.at - b.at || a.seq - b.seq) : game.log).map(({ round, text, at }) => ({ round, text, at })), actionable, submitted, action, privateInfo,
    currentSpeakerId: game.currentSpeakerId, canSpeak: canChat(game, viewerId), canWolfChat: canChat(game, viewerId, 'wolf'),
    canReadWolfChat: wolfChatVisible, canReadWolfHistory: wolfChatVisible,
    myAfk: Boolean(viewer.afk),
    inactivityDeadline: canPass && !viewer.afk && game.inactivityDeadline <= game.deadline ? game.inactivityDeadline ?? null : null,
    myVoteTargetId: submitted && VOTE_PHASES.includes(game.phase) ? game.actions[viewerId].targetId : null,
    canExplode: canExplode(game, viewer),
    explodeTargets: canExplode(game, viewer) && viewer.role === 'whiteWolfKing' ? live(game).filter(p => p.id !== viewerId).map(p => ({ id: p.id, name: p.name, seat: p.seat })) : [],
    canDuel: canDuel(game, viewer),
    duelTargets: canDuel(game, viewer) ? live(game).filter(p => p.id !== viewerId).map(p => ({ id: p.id, name: p.name, seat: p.seat })) : [],
    sheriffId: game.sheriffId ?? null, sheriffElectionDone: Boolean(game.sheriffElectionDone), sheriffRunoff: Boolean(game.sheriffRunoff),
    sheriffCandidates: (game.sheriffCandidates ?? []).map(id => player(game, id)).filter(Boolean).map(p => ({ id: p.id, name: p.name, seat: p.seat })),
    canWithdraw: Boolean(viewer.alive && game.phase === 'sheriff_speech' && (game.sheriffCandidates ?? []).includes(viewerId)),
    runoff: game.runoff, voteTargets: game.voteTargets ? [...game.voteTargets] : null,
  };
}
