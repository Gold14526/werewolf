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
  demonHunter: { name: '猎魔人', team: 'good', description: '从第二夜起可狩猎另一名玩家：狼人出局，非狼人则自己出局。免疫毒药；守护和解药不能抵挡狩猎，梦游保护可以。' },
  gravekeeper: { name: '守墓人', team: 'good', description: '从第二夜起获知上一白天实际被投票放逐者的真实阵营；没有放逐或当夜技能被封锁时不获得新信息。' },
  miracleMerchant: { name: '奇迹商人', team: 'good', description: '全局可赠予另一名玩家一次查验、毒药或守护。非狼玩家（含咒狐）可当夜或之后使用一次；送给任何狼人则不授予技能，商人夜末反噬死亡。' },
  nightmare: { name: '噩梦之影', team: 'wolf', description: '每晚必须恐惧另一名玩家，封锁其当夜主动技能，不能连续恐惧同一人。恐惧到狼人则整队当夜不能袭击；首夜恐惧后才与狼队互认。' },
  wolfBeauty: { name: '狼美人', team: 'wolf', description: '每晚可魅惑另一名玩家，不能连续魅惑同一人。自己死亡时对方殉情且不能发动死亡技能；骑士决斗不触发殉情。不能自爆或主动自刀。' },
  bloodMoonApostle: { name: '血月使徒', team: 'wolf', description: '自爆进入下一夜，并封印该夜全部好人主动技能。若作为最后一名狼人被投票放逐，公开身份延命至下一夜结束，可留下最后一刀。' },
  hiddenWolf: { name: '隐狼', team: 'wolf', description: '知道其他狼人，普通狼队不知道隐狼。查验显示好人；通常参加狼刀的狼人全部出局后，与其他后备狼共同接管狼刀和狼聊，不能自爆。底牌始终为狼人。' },
  gargoyle: { name: '石像鬼', team: 'wolf', description: '每夜查验一名玩家的具体身份，与狼队互不知情；普通刀狼全部出局后接管狼刀，不能自爆。' },
  evilKnight: { name: '恶灵骑士', team: 'wolf', description: '参与狼队袭击，不能自爆。一般夜间伤害无效；全局可反伤一次，从当夜预言家式查验或毒药的施术者中按查验优先、同类座位顺序确定。' },
  bear: { name: '熊', team: 'good', description: '天亮时若仍存活，公开相邻的左右存活玩家中是否存在狼人；跳过出局座位，按座位环绕。' },
  whiteCat: { name: '白猫', team: 'good', description: '首次受到死亡时翻牌延命，保留发言和投票，到约定的放逐投票结束后正式离场。' },
  pufferfish: { name: '河豚', team: 'good', description: '放逐投票结束后可全局一次翻牌，带走本轮投给自己的玩家；被狼刀杀死后，使狼美人当日的魅惑失效。' },
  mirrorGirl: { name: '魔镜少女', team: 'good', description: '每晚查验一名玩家的具体身份，整局不能重复选择同一人；查验咒狐不会使其死亡。' },
  crow: { name: '乌鸦', team: 'good', description: '每夜可诅咒一人，使其翌日放逐投票及平票复投额外增加一票；不可连续两夜选择同一人。' },
  pureWhiteGirl: { name: '纯白之女', team: 'good', description: '每夜查验具体身份，从第二夜起查验到狼人可使其在夜末死亡。' },
  wolfShaman: { name: '狼巫', team: 'wolf', description: '参与狼队袭击；狼刀后查验一名非已知狼队友的具体身份，从第二夜起查验到纯白之女可使其在夜末死亡。' },
  mechanicalWolf: { name: '机械狼', team: 'wolf', description: '与狼队互不知情，全局一次学习另一名玩家，获得身份伪装及规定范围内的技能；普通刀狼全部出局后接管狼刀，不能自爆。' },
  cupid: { name: '丘比特', team: 'good', description: '首夜连接两名不同玩家成为情侣，任一方出局则另一方殉情。两人同阵营时跟随该阵营，异阵营时与情侣组成独立第三方。' },
  lonelyGirl: { name: '孤独少女', team: 'good', description: '首夜选择另一名玩家作为榜样，跟随其获胜目标；不知道对方身份，查验始终为好人，屠边时计为村民。' },
  thief: { name: '盗贼', team: 'good', description: '首夜先从两张额外候选身份中选择一张，候选牌中有狼人时必须选择狼人；之后按所选身份行动。' },
  cursedFox: { name: '咒狐', team: 'third', description: '独立第三方，免疫狼刀；被预言家式查验时死亡，魔镜少女查验不致死。好人或狼人达成胜利条件时，若仍存活则截获胜利。' },
});

export const STANDARD_CONFIG = Object.freeze({
  roles: Object.freeze({ wolf: 4, wolfKing: 0, whiteWolfKing: 0, villager: 4, seer: 1, witch: 1, hunter: 1, guard: 1, fool: 0, knight: 0, dreamer: 0, magician: 0, demonHunter: 0, gravekeeper: 0, miracleMerchant: 0, nightmare: 0, wolfBeauty: 0, bloodMoonApostle: 0, hiddenWolf: 0, gargoyle: 0, evilKnight: 0, bear: 0, whiteCat: 0, pufferfish: 0, mirrorGirl: 0, crow: 0, pureWhiteGirl: 0, wolfShaman: 0, mechanicalWolf: 0, cupid: 0, lonelyGirl: 0, thief: 0, cursedFox: 0 }),
  victory: 'side', nightSeconds: 75, otherNightSeconds: 30, witchSelfSave: 'first', shuffleSeats: false, daySeconds: 90, sheriff: true,
});

const LEGACY_NIGHT_PHASES = ['guard', 'wolf', 'seer', 'witch'];
const THIRD_EXPANSION_ROLES = ['gargoyle', 'evilKnight', 'bear', 'whiteCat', 'pufferfish', 'mirrorGirl', 'crow', 'pureWhiteGirl', 'wolfShaman', 'mechanicalWolf', 'cupid', 'lonelyGirl', 'thief', 'cursedFox'];
const NIGHT_PHASES = ['thief', 'cupid', 'lonelyGirl', 'nightmare', 'magician', 'miracleMerchant', 'mechanicalWolf', 'dreamer', 'guard', 'mechanicalGuard', 'wolf', 'wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper', 'gargoyle', 'mirrorGirl', 'crow', 'pureWhiteGirl', 'wolfShaman', 'mechanicalSkill', 'luckySkill'];
const NIGHT_GROUPS = [
  ['nightmare'], ['magician'], ['miracleMerchant'], ['dreamer', 'guard'], ['wolf'],
  ['wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper'], ['luckySkill'],
];
const EXPANDED_NIGHT_GROUPS = [
  ['thief'], ['cupid', 'lonelyGirl'], ['nightmare'], ['magician'], ['miracleMerchant', 'mechanicalWolf'],
  ['dreamer', 'guard', 'mechanicalGuard'], ['wolf'],
  ['wolfBeauty', 'seer', 'witch', 'demonHunter', 'gravekeeper', 'gargoyle', 'mirrorGirl', 'crow', 'pureWhiteGirl', 'wolfShaman', 'mechanicalSkill'], ['luckySkill'],
];
const VOTE_PHASES = ['vote', 'sheriff_vote'];
const INACTIVITY_MS = 60_000;
const AFK_SPEECH_MS = 2_000;
const SPEECH_PHASES = ['discussion', 'lastwords', 'sheriff_speech'];
export const isWolfRole = role => ROLE_INFO[role]?.team === 'wolf';
export const isPackWolfRole = role => isWolfRole(role) && !['hiddenWolf', 'gargoyle', 'mechanicalWolf'].includes(role);
export function playerObjective(game, id, visited = new Set()) {
  const actor = player(game, id);
  if (!actor || visited.has(id)) return { team: 'good', factionId: 'good' };
  if (actor.role === 'lonelyGirl' && actor.admirationTargetId) {
    return playerObjective(game, actor.admirationTargetId, new Set([...visited, id]));
  }
  const lovers = game.lovers;
  if (lovers && (lovers.cupidId === id || lovers.ids.includes(id))) {
    return { team: lovers.team, factionId: lovers.team === 'third' ? `lovers:${lovers.cupidId}` : lovers.team };
  }
  if (actor.role === 'cursedFox') return { team: 'third', factionId: `fox:${id}` };
  const team = isWolfRole(actor.role) ? 'wolf' : 'good';
  return { team, factionId: team };
}
export function playerTeam(game, id) { return playerObjective(game, id).team; }
export function playerWon(game, id) {
  if (!game?.winner || game.winner === 'draw') return false;
  if (Array.isArray(game.winnerIds)) return game.winnerIds.includes(id);
  const objective = playerObjective(game, id);
  return objective.team === game.winner && (game.winner !== 'third' || objective.factionId === game.factionId);
}
function sideCategory(role) {
  if (isWolfRole(role)) return 'wolf';
  if (['villager', 'lonelyGirl'].includes(role)) return 'villager';
  return ['cupid', 'cursedFox', 'thief'].includes(role) ? null : 'god';
}
function privateTeam(game, actor) {
  if (!actor?.role) return null;
  if (game.phase === 'finished') return playerTeam(game, actor.id);
  if (['cupid', 'lonelyGirl', 'thief'].includes(actor.role) || game.lovers?.ids.includes(actor.id)) return null;
  return isWolfRole(actor.role) ? 'wolf' : actor.role === 'cursedFox' ? 'third' : 'good';
}
export function isWolfKnifeParticipant(game, id) {
  const actor = player(game, id);
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) &&
    (isPackWolfRole(actor.role) || !live(game).some(p => isPackWolfRole(p.role))));
}
function nightmareHidden(game, actor) { return actor?.role === 'nightmare' && game.round === 1 && !actor.nightmareAwakened; }
export function hasWolfKnowledge(game, id) {
  const actor = player(game, id);
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) && !nightmareHidden(game, actor) &&
    (!['gargoyle', 'mechanicalWolf'].includes(actor.role) || isWolfKnifeParticipant(game, id)));
}
export function canReadWolfChat(game, id) {
  return Boolean(game && hasWolfKnowledge(game, id) && isWolfKnifeParticipant(game, id));
}
function knowsWolfIdentity(game, viewer, subject) {
  return hasWolfKnowledge(game, viewer?.id) && isWolfRole(subject?.role) && !nightmareHidden(game, subject) &&
    (viewer.role === 'hiddenWolf' || isPackWolfRole(subject.role) || isWolfKnifeParticipant(game, subject.id));
}
const LABELS = { night: '夜间', guard: '守卫行动', wolf: '狼人行动', seer: '预言家行动', witch: '女巫行动', nightmare: '噩梦之影行动', magician: '魔术师行动', miracleMerchant: '奇迹商人行动', dreamer: '摄梦人行动', wolfBeauty: '狼美人行动', demonHunter: '猎魔人行动', gravekeeper: '守墓人行动', luckySkill: '幸运儿行动', thief: '盗贼行动', cupid: '丘比特行动', lonelyGirl: '孤独少女行动', mechanicalWolf: '机械狼学习行动', mechanicalGuard: '机械狼守护行动', mechanicalSkill: '机械狼技能行动', gargoyle: '石像鬼行动', mirrorGirl: '魔镜少女行动', crow: '乌鸦行动', pureWhiteGirl: '纯白之女行动', wolfShaman: '狼巫行动', pufferfish: '河豚行动', discussion: '轮流发言', lastwords: '遗言阶段', vote: '放逐投票', hunter: '开枪', sheriff_signup: '上警报名', sheriff_speech: '竞选发言', sheriff_vote: '警长投票', sheriff_transfer: '警徽移交', sheriff_direction: '选择发言方向', finished: '对局结束' };
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function assert(condition, message) { if (!condition) throw new Error(message); }

export function roleLimit(role) {
  if (['cupid', 'cursedFox'].includes(role)) return 1;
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
  let thiefChoices;
  if (roles.thief) {
    thiefChoices = input.thiefChoices ?? ['villager', 'seer'];
    assert(Array.isArray(thiefChoices) && thiefChoices.length === 2 && thiefChoices.every(role => typeof role === 'string' && own(ROLE_INFO, role) && role !== 'thief'), '盗贼必须配置两张有效候选身份，且不能再选择盗贼');
    thiefChoices = [...thiefChoices];
    const allowedChoices = thiefChoices.some(isWolfRole) ? thiefChoices.filter(isWolfRole) : thiefChoices;
    for (const unique of ['cupid', 'cursedFox']) assert(roles[unique] + (allowedChoices.includes(unique) ? roles.thief : 0) <= 1, '丘比特和咒狐各最多一名，包含盗贼可能选择的身份');
  }
  const wolves = Object.entries(roles).reduce((n, [role, count]) => n + (isWolfRole(role) ? count : 0), 0) + (thiefChoices?.some(isWolfRole) ? roles.thief : 0);
  assert(wolves >= 1 && wolves < total / 2, '狼人至少 1 人，且必须少于总人数的一半');
  const victory = input.victory ?? 'side';
  assert(victory === 'side' || victory === 'all', '胜利条件不正确');
  const legalThiefRoles = thiefChoices?.some(isWolfRole) ? thiefChoices.filter(isWolfRole) : thiefChoices ?? [];
  const guaranteesCategory = category => Object.entries(roles).some(([role, count]) => count > 0 && sideCategory(role) === category) || (roles.thief > 0 && legalThiefRoles.every(role => sideCategory(role) === category));
  assert(victory !== 'side' || guaranteesCategory('villager'), '屠边模式至少需要 1 位村民');
  assert(victory !== 'side' || guaranteesCategory('god'), '屠边模式至少需要一个神职');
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
  return { roles, victory, nightSeconds, otherNightSeconds, witchSelfSave, shuffleSeats, daySeconds, sheriff, ...(thiefChoices ? { thiefChoices } : {}) };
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
    ...(THIRD_EXPANSION_ROLES.some(role => config.roles[role]) ? { rulesVersion: 3 } : {}),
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
  return id != null && Boolean(game && (game.pendingHunters?.includes(id) || game.pendingBadgeId === id || game.pendingPufferfishDeaths?.includes(id)));
}
function isStanding(game, p) { return p?.alive && !isPendingDeath(game, p.id); }
function live(game) { return game.players.filter(p => isStanding(game, p)); }
function player(game, id) { return game.players.find(p => p.id === id); }
function eligible(game) {
  if (game.phase === 'hunter') return game.pendingHunters.length ? [game.pendingHunters[0]] : [];
  if (game.phase === 'pufferfish') return game.pendingPufferfish ?? [];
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
  game.pufferfishVoters = {};
  game.pendingPufferfish = [];
  game.pendingPufferfishDeaths = [];
  game.dayCurses = [];
  for (const actor of game.players) {
    const previous = actor.guardHistory?.round === game.round - 1 ? actor.guardHistory.targets : actor.role === 'guard' ? [actor.previousGuard].filter(Boolean) : [];
    actor.guardHistory = { round: game.round, previousTargets: [...previous], targets: [] };
    if (actor.role === 'wolfBeauty') actor.charmTargetId = null;
  }
  game.night = { guards: [], victim: null, poisons: [], saved: false, abilityActions: {}, dreams: {}, dreamKills: [], fears: [], swaps: {}, hunts: [], merchantBackfires: [], damageEvents: [], strongGuards: [], extraWolfAttacks: [], sealed: game.bloodMoonSealRound === game.round };
  game.actions = Object.create(null);
  game.currentSpeakerId = null;
  scheduleNight(game, now);
}

// Windows store offsets from the next checkpoint. Restart recovery can move the
// single game.deadline and every public and private countdown moves with it.
function configuredRole(game, role) { return Boolean(game.config.roles[role] || (game.config.roles.thief && game.config.thiefChoices?.includes(role))); }
function configuredNightRole(game, role) {
  if (['thief', 'cupid', 'lonelyGirl'].includes(role) && game.round !== 1) return false;
  if (['mechanicalGuard', 'mechanicalSkill'].includes(role)) return game.round > 1 && configuredRole(game, 'mechanicalWolf');
  if (game.round === 1 && ['demonHunter', 'gravekeeper'].includes(role)) return false;
  if (role === 'luckySkill') return Boolean(configuredRole(game, 'miracleMerchant') || game.players.some(p => p.gift));
  return role === 'wolf' || configuredRole(game, role);
}
function scheduleNight(game, now, firstRole = 'nightmare', elapsed = 0, legacy = false) {
  const windows = [];
  let end = 0;
  const groups = legacy ? NIGHT_PHASES.slice(NIGHT_PHASES.indexOf(firstRole)).map(role => [role]) : game.rulesVersion === 3 ? EXPANDED_NIGHT_GROUPS : NIGHT_GROUPS;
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
  else game.night.scheduleVersion = game.rulesVersion === 3 ? 3 : 2;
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
  if (game.night.scheduleVersion >= 2) return windows.find(w => w.role === role && w.offset === 0) ?? null;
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
  if (!['gravekeeper', 'wolf'].includes(actor.role) && !(actor.role === 'miracleMerchant' && actor.merchantUsed) && !(actor.role === 'mechanicalWolf' && actor.mechanical) &&
    !(actor.role === 'demonHunter' && game.round === 1)) roles.push(actor.role);
  if (actor.role === 'mechanicalWolf' && actor.mechanical && game.round > actor.mechanical.learnedRound && !actor.mechanical.used) {
    if (actor.mechanical.kind === 'guard') roles.push('mechanicalGuard');
    if (['seer', 'poison'].includes(actor.mechanical.kind)) roles.push('mechanicalSkill');
  }
  if (actor.gift && !actor.gift.used) roles.push('luckySkill');
  for (const role of roles) {
    const window = nightWindowForRole(game, role);
    if (window) return window;
  }
  return null;
}

function isAbilityBlocked(game, actor) {
  return Boolean(game.night?.fears?.includes(actor?.id) || (game.night?.sealed && actor && ROLE_INFO[actor.role]?.team === 'good'));
}
function actionsForNight(game, phase) {
  return LEGACY_NIGHT_PHASES.includes(phase) && game.night.scheduleVersion !== 3 ? game.actions : game.night.abilityActions?.[phase] ?? {};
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
  if (phase === 'thief') return [];
  if (['seer', 'dreamer', 'nightmare', 'demonHunter', 'wolfBeauty', 'miracleMerchant', 'gargoyle', 'mirrorGirl', 'pureWhiteGirl', 'wolfShaman', 'mechanicalWolf', 'lonelyGirl'].includes(phase) || (phase === 'mechanicalSkill' && actor.mechanical?.kind === 'seer')) targets = targets.filter(p => p.id !== actor.id);
  if (phase === 'guard' || (phase === 'luckySkill' && actor.gift?.kind === 'guard')) {
    const forbidden = guardForbidden(game, actor);
    targets = targets.filter(p => !forbidden.has(p.id));
  }
  if (phase === 'nightmare') targets = targets.filter(p => p.id !== actor.previousFear && (game.round === 1 || !knowsWolfIdentity(game, actor, p)));
  if (phase === 'wolfBeauty') targets = targets.filter(p => p.id !== actor.previousCharm);
  if (phase === 'magician') targets = targets.filter(p => !(game.magicianUsedTargets ?? []).includes(p.id));
  if (phase === 'mirrorGirl') targets = targets.filter(p => !(actor.mirrorTargets ?? []).includes(p.id));
  if (phase === 'crow') targets = targets.filter(p => p.id !== actor.previousCurse);
  if (phase === 'wolfShaman') targets = targets.filter(p => !knowsWolfIdentity(game, actor, p));
  // Existing gifts are private. Resolve gift collisions at the deadline rather
  // than exposing another recipient through a missing target or a request error.
  if (phase === 'wolf') targets = targets.filter(p => p.role !== 'wolfBeauty');
  if (['wolf', 'wolfBeauty'].includes(phase)) targets = targets.filter(p => !p.whiteCatRevealed);
  if (phase === 'luckySkill' && actor.gift?.kind === 'seer') {
    targets = targets.filter(p => p.id !== actor.id && p.id !== game.night.seerSelections?.[actor.id]);
  }
  if (phase === 'luckySkill' && actor.gift?.kind === 'poison') targets = targets.filter(p => p.id !== game.night.poisonSelections?.[actor.id]);
  return targets;
}
function thiefCards(game) {
  const roles = game.config.thiefChoices ?? ['villager', 'seer'], forcedWolf = roles.some(isWolfRole);
  return roles.map((role, index) => ({ id: String(index), role, label: ROLE_INFO[role].name, allowed: !forcedWolf || isWolfRole(role) }));
}
function queueNightDamage(game, targetId, cause, sourceId = null, skill = null) {
  if (targetId) (game.night.damageEvents ??= []).push({ targetId, cause, sourceId, skill });
}
function inspectionRole(subject) { return subject.role === 'mechanicalWolf' && subject.mechanical ? subject.mechanical.learnedRole : subject.role; }
function recordReflection(game, subject, actor, kind) {
  if (subject?.role === 'evilKnight' && !subject.reflectionUsed) (game.night.reflectionCandidates ??= []).push({ targetId: subject.id, sourceId: actor.id, kind });
}
function poisonTarget(game, actor, targetId, skill) {
  queueNightDamage(game, targetId, 'poison', actor.id, skill);
  recordReflection(game, player(game, targetId), actor, 'poison');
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
  const displayedRole = inspectionRole(subject);
  const team = displayedRole === 'hiddenWolf' || displayedRole === 'lonelyGirl' ? 'good' : isWolfRole(displayedRole) ? 'wolf' : 'good';
  const result = { round: game.round, id: selected.id, seat: selected.seat, name: selected.name, team };
  const prior = own(game.investigations, actor.id) ? game.investigations[actor.id] : [];
  game.investigations = { ...game.investigations, [actor.id]: [...prior, result] };
  if (subject.role === 'cursedFox') queueNightDamage(game, subject.id, 'foxCheck', actor.id, skillName);
  recordReflection(game, subject, actor, 'seer');
  addAudit(game, `${actor.seat} 号${skillName}查验 ${selected.seat} 号，结果为${team === 'wolf' ? '狼人' : '好人'}。`, now);
}
function investigateRole(game, actor, selected, now, skillName = ROLE_INFO[actor.role].name, actual = false) {
  if (!selected) return null;
  const subject = player(game, effectiveTargetId(game, selected.id));
  const role = actual ? subject.role : inspectionRole(subject);
  const result = { round: game.round, id: selected.id, seat: selected.seat, name: selected.name, kind: 'role', role };
  const prior = own(game.investigations, actor.id) ? game.investigations[actor.id] : [];
  game.investigations = { ...game.investigations, [actor.id]: [...prior, result] };
  addAudit(game, `${actor.seat} 号${skillName}查看 ${selected.seat} 号，身份为${ROLE_INFO[role].name}。`, now);
  return { subject, role };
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

function wolfVictimIds(game) {
  return [...new Set([game.night.victim, ...(game.night.extraWolfAttacks ?? []).map(attack => attack.targetId)].filter(Boolean))];
}
function saveTargets(game, witch) {
  if (!potionsFor(game, witch).save) return [];
  return wolfVictimIds(game).filter(id => id !== witch.id || game.config.witchSelfSave === 'always' || (game.config.witchSelfSave === 'first' && game.round === 1));
}
function canSave(game, witch) {
  return saveTargets(game, witch).length > 0;
}
function wolfBallots(game) {
  if (game.night.wolfBlocked) return {};
  return Object.fromEntries(Object.entries(actionsForNight(game, 'wolf')).filter(([id]) => isWolfKnifeParticipant(game, id) && !isAbilityBlocked(game, player(game, id))));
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
  return targetId === null || player(game, targetId) ? { targetId, ballots: null, ...(game.night.extraWolfAttacks?.length ? { extraAttacks: game.night.extraWolfAttacks.map(attack => ({ playerId: attack.sourceId, targetId: attack.targetId })) } : {}) } : null;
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
      nights.set(entry.round, { round: entry.round, targetId: attack.targetId, ballots, ...(attack.extraAttacks?.length ? { extraAttacks: attack.extraAttacks.map(({ playerId, targetId }) => ({ playerId, targetId })) } : {}) });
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
function leadingTargets(actions, sheriffId = null, extraVotes = {}) {
  const counts = new Map();
  for (const [id, action] of Object.entries(actions)) {
    if (action.targetId != null) counts.set(action.targetId, (counts.get(action.targetId) ?? 0) + (id === sheriffId ? 1.5 : 1));
  }
  for (const [id, count] of Object.entries(extraVotes)) counts.set(id, (counts.get(id) ?? 0) + count);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return ranked.length ? ranked.filter(entry => entry[1] === ranked[0][1]).map(entry => entry[0]) : [];
}
function exileExtraVotes(game) {
  const counts = Object.create(null);
  for (const { targetId } of game.dayCurses ?? []) {
    const target = player(game, targetId);
    if (!isStanding(game, target) || target.foolRevealed || target.whiteCatRevealed || (game.runoff && !game.voteTargets.includes(targetId))) continue;
    counts[targetId] = (counts[targetId] ?? 0) + 1;
  }
  return counts;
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
function eliminateBatch(game, events, context = 'day', now = Date.now(), resolvedEvents = null) {
  const deaths = new Map(), queue = [], publicCharms = new Map();
  const add = (id, cause, sourceId = null) => {
    const target = player(game, id);
    if (!isStanding(game, target)) return false;
    const forcedExit = ['lovers', 'bloodMoonDoom', 'whiteCatDoom'].includes(cause);
    if (cause === 'poison' && target.role === 'demonHunter') return false;
    if (cause === 'wolf' && target.role === 'cursedFox') return false;
    if (context === 'night' && target.role === 'evilKnight' && !forcedExit) return false;
    if (context === 'night' && ['wolf', 'poison'].includes(cause) && game.night.strongGuards?.includes(id)) return false;
    const forced = forcedExit || cause === 'dream';
    if (context === 'night' && !forced && Object.values(game.night.dreams ?? {}).includes(id)) return false;
    if (target.role === 'whiteCat' && cause !== 'whiteCatDoom') {
      if (!target.whiteCatRevealed) {
        target.whiteCatRevealed = true;
        target.revealed = true;
        target.whiteCatDoomVoteRound = game.round + (game.phase === 'vote' || game.voteCompletedRound === game.round ? 1 : 0);
        addLog(game, `${target.seat} 号白猫翻牌延命，等待后续放逐投票结算。`, now);
      }
      return false;
    }
    const causes = deaths.get(id) ?? new Set();
    if (causes.has(cause)) return true;
    causes.add(cause); deaths.set(id, causes); queue.push({ id, cause, sourceId });
    return true;
  };
  for (const event of events) {
    const resolved = Array.isArray(event) ? { targetId: event[0], cause: event[1] } : event;
    if (add(resolved.targetId, resolved.cause, resolved.sourceId) && resolvedEvents) resolvedEvents.push({ ...resolved });
  }
  for (let at = 0; at < queue.length; at++) {
    const { id, cause } = queue[at], target = player(game, id);
    if (context === 'night' && target.role === 'dreamer' && own(game.night.dreams ?? {}, id)) add(game.night.dreams[id], 'dream');
    if (game.lovers?.ids.includes(id)) for (const partner of game.lovers.ids) if (partner !== id) add(partner, 'lovers', id);
    if (target.role === 'wolfBeauty' && cause !== 'duel' && target.charmTargetId && !(context === 'day' && game.wolfBeautyDisabledRound === game.round)) {
      if (add(target.charmTargetId, 'charm', id) && context === 'day') publicCharms.set(target.id, target.charmTargetId);
    }
  }
  for (const [id, causes] of deaths) {
    const target = player(game, id);
    const copiedGun = target.role === 'mechanicalWolf' && target.mechanical?.kind === 'gun';
    const forbidden = target.role === 'wolfKing' || copiedGun ? ['poison', 'explode', 'duel', 'whiteWolf', 'dream', 'charm', 'lovers', 'pufferfish', 'reflection'] : ['poison', 'whiteWolf', 'dream', 'charm', 'lovers', 'pufferfish', 'reflection'];
    const silenced = context === 'night' && isAbilityBlocked(game, target);
    const canShoot = (['hunter', 'wolfKing'].includes(target.role) || copiedGun) && !silenced && ![...causes].some(cause => forbidden.includes(cause));
    if (canShoot && !game.hunterUsed.includes(id)) game.pendingHunters.push(id);
    if (target.role === 'pufferfish' && !target.pufferfishUsed && causes.has('vote') && ![...causes].some(cause => forbidden.includes(cause))) (game.pendingPufferfishDeaths ??= []).push(id);
    if (target.role === 'pufferfish' && context === 'night' && causes.has('wolf')) {
      target.revealed = true;
      game.wolfBeautyDisabledRound = game.round;
      addLog(game, `${target.seat} 号河豚遭到狼刀，本日狼美人的魅惑不能连带他人。`, now);
    }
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
function finishOrResume(game, resume, now, nightWolfPriority = false) {
  if (game.pendingPufferfish?.length) {
    game.resume = resume;
    setPhase(game, 'pufferfish', now);
    addLog(game, '正在结算放逐后的技能选择。', now);
    return;
  }
  // Count a whole night or ability's eliminations together before offering any death actions.
  const hasDeathTurn = game.pendingHunters.length || game.pendingBadgeId || game.lastWordsQueue.length || game.pendingVoteExpiry;
  if (checkWinner(game, now, !hasDeathTurn, nightWolfPriority)) return;
  delete game.pufferfishVictoryPriority;
  if (game.pendingVoteExpiry) {
    delete game.pendingVoteExpiry;
    const expired = live(game).filter(p => p.role === 'whiteCat' && p.whiteCatRevealed && p.whiteCatDoomVoteRound <= game.voteCompletedRound);
    const departed = eliminateBatch(game, expired.map(p => [p.id, 'whiteCatDoom']), 'day', now);
    if (departed.length) addLog(game, `${departed.map(id => targetLabel(game, id)).join('、')} 的白猫延命及相关连锁结算完成。`, now);
    if (checkWinner(game, now, !game.pendingHunters.length && !game.pendingBadgeId && !game.lastWordsQueue.length)) return;
  }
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
      game.winnerLabel = '平局'; game.winnerIds = []; game.factionId = 'draw';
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
  // A restored night can already have settled the guard or witch under the old format.
  const guards = game.night.guards ?? (game.night.guard ? [game.night.guard] : []);
  const poisons = game.night.poisons ?? (game.night.poison ? [game.night.poison] : []);
  const deaths = [...(game.night.damageEvents ?? [])];
  const attackCounts = new Map();
  for (const raw of [game.night.victim, ...(game.night.extraWolfAttacks ?? []).map(attack => attack.targetId)].filter(Boolean)) {
    const id = effectiveTargetId(game, raw);
    attackCounts.set(id, (attackCounts.get(id) ?? 0) + 1);
  }
  const savedTargets = new Set((game.night.savedTargets ?? (game.night.saved ? [game.night.victim] : [])).map(id => effectiveTargetId(game, id)));
  // Two attacks on one actual seat bypass ordinary guarding and antidotes.
  // Intrinsic immunity, a strong shield and dreaming are still checked below.
  for (const [id, count] of attackCounts) if (count > 1 || guards.includes(id) === savedTargets.has(id)) deaths.push([id, 'wolf']);
  for (const id of poisons) deaths.push([id, 'poison']);
  for (const id of game.night.hunts ?? []) deaths.push([id, 'hunt']);
  for (const id of game.night.merchantBackfires ?? []) deaths.push([id, 'merchant']);
  for (const id of game.night.dreamKills ?? []) deaths.push([id, 'dream']);
  for (const knight of live(game).filter(p => p.role === 'evilKnight' && !p.reflectionUsed)) {
    const candidates = (game.night.reflectionCandidates ?? []).filter(event => event.targetId === knight.id);
    candidates.sort((a, b) => (a.kind === 'seer' ? 0 : 1) - (b.kind === 'seer' ? 0 : 1) || player(game, a.sourceId).seat - player(game, b.sourceId).seat);
    if (candidates.length) {
      knight.reflectionUsed = true;
      deaths.push({ targetId: candidates[0].sourceId, cause: 'reflection', sourceId: knight.id, skill: candidates[0].kind });
      addAudit(game, `${knight.seat} 号恶灵骑士反伤 ${targetLabel(game, candidates[0].sourceId)}。`, now);
    }
  }
  const wolvesBefore = live(game).filter(p => isWolfRole(p.role));
  const resolvedEvents = [];
  const casualtyIds = eliminateBatch(game, deaths, 'night', now, resolvedEvents);
  // Only accepted lethal events count: a queued inspection may have been
  // absorbed by dreaming, intrinsic immunity or a delayed-death ability.
  const inspectionKills = resolvedEvents.filter(event => event.cause === 'inspection' && ['pureWhiteGirl', 'wolfShaman'].includes(event.skill));
  for (const { sourceId, targetId, skill } of inspectionKills) {
    const entry = addAudit(game, `${targetLabel(game, sourceId)}${ROLE_INFO[skill].name}的验杀实际生效，${targetLabel(game, targetId)} 因验杀出局。`, now);
    entry.inspectionKill = { sourceId, targetId, skill };
  }
  const lastShaman = wolvesBefore.length === 1 && wolvesBefore[0].role === 'wolfShaman' ? wolvesBefore[0] : null;
  const mutualInspection = Boolean(lastShaman && inspectionKills.some(event =>
    event.skill === 'wolfShaman' && event.sourceId === lastShaman.id && player(game, event.targetId)?.role === 'pureWhiteGirl' &&
    inspectionKills.some(other => other.skill === 'pureWhiteGirl' && other.sourceId === event.targetId && other.targetId === lastShaman.id)));
  // The last blood moon gets its final attack before its delayed departure. A
  // completed wolf victory ends the game; otherwise the delayed wolf now dies.
  const doomed = live(game).filter(p => p.bloodMoonDoomRound === game.round);
  if (doomed.length && (!wolfVictoryReached(game) || activeThirdLovers(game))) casualtyIds.push(...eliminateBatch(game, doomed.map(p => [p.id, 'bloodMoonDoom']), 'night', now));
  const casualties = [...new Set(casualtyIds)].map(id => player(game, id));
  if (game.round === 1) game.lastWordsQueue.push(...casualties.map(p => p.id));
  const out = casualties.filter(p => !p.alive).map(p => p.seat).sort((a, b) => a - b);
  const waiting = casualties.filter(p => p.alive).map(p => p.seat).sort((a, b) => a - b);
  const reports = [];
  if (out.length) reports.push(`${out.join('、')} 号玩家出局`);
  if (waiting.length) reports.push(`${waiting.join('、')} 号玩家遇袭`);
  addLog(game, reports.length ? `天亮了，昨夜 ${reports.join('，')}。` : '天亮了，昨夜是平安夜。', now);
  game.night.publicDeathSeats = casualties.map(p => p.seat);
  game.dayCurses = (game.night.curses ?? []).map(entry => ({ ...entry }));
  if (game.dayCurses.length) addLog(game, `乌鸦诅咒：${[...new Set(game.dayCurses.map(entry => entry.targetId))].map(id => targetLabel(game, id)).join('、')}，本日放逐计入额外票。`, now);
  if (configuredRole(game, 'bear')) {
    const survivors = live(game).sort((a, b) => a.seat - b.seat);
    const roared = survivors.some((p, index) => p.role === 'bear' && !isAbilityBlocked(game, p) && survivors.length > 1 && [survivors[(index + survivors.length - 1) % survivors.length], survivors[(index + 1) % survivors.length]].some(neighbor => isWolfRole(neighbor.role)));
    game.bearResult = { round: game.round, roared };
    addLog(game, roared ? '熊咆哮了。' : '熊没有咆哮。', now);
  }
  // The official pure-white/shaman tie is local to this resolved night. Never
  // persist a priority flag that could outlive a surviving third-party faction.
  finishOrResume(game, resume, now, mutualInspection);
}
function activeThirdLovers(game) { return game.lovers?.team === 'third' && game.lovers.ids.some(id => isStanding(game, player(game, id))); }
function wolfVictoryReached(game) {
  const living = live(game);
  return game.config.victory === 'all' ? !living.some(p => !isWolfRole(p.role) && p.role !== 'cursedFox' && (p.role !== 'cupid' || playerTeam(game, p.id) === 'good')) :
    !living.some(p => sideCategory(p.role) === 'villager') || !living.some(p => sideCategory(p.role) === 'god');
}
function checkWinner(game, now, includeAfkDraw = true, nightWolfPriority = false) {
  if (game.pendingPufferfish?.length || game.players.some(p => p.role === 'thief')) return false;
  const living = live(game);
  let winner = null, factionId = null, winnerLabel = null;
  if (activeThirdLovers(game)) {
    const loversFaction = `lovers:${game.lovers.cupidId}`;
    const coreMembers = new Set([game.lovers.cupidId, ...game.lovers.ids]);
    if (living.every(p => coreMembers.has(p.id) || playerObjective(game, p.id).factionId === loversFaction)) {
      winner = 'third'; factionId = loversFaction; winnerLabel = '情侣第三方胜利';
    }
  } else {
    if ((nightWolfPriority || game.beautyExilePriority || game.pufferfishVictoryPriority) && wolfVictoryReached(game)) winner = 'wolf';
    else if (!living.some(p => isWolfRole(p.role))) winner = 'good';
    else if (wolfVictoryReached(game)) winner = 'wolf';
    if (winner) {
      const fox = living.find(p => p.role === 'cursedFox' && playerObjective(game, p.id).factionId === `fox:${p.id}`);
      if (fox) { winner = 'third'; factionId = `fox:${fox.id}`; winnerLabel = '咒狐胜利'; }
    }
  }
  if (!winner && includeAfkDraw && living.length && living.every(p => p.afk)) winner = 'draw';
  if (!winner) return false;
  preserveLegacyWolfAttack(game, now);
  const pending = game.players.filter(p => isPendingDeath(game, p.id));
  game.pendingHunters = [];
  game.pendingBadgeId = null;
  game.pendingPufferfish = [];
  game.pendingPufferfishDeaths = [];
  for (const p of pending) finishElimination(game, p.id, now);
  if (!player(game, game.sheriffId)?.alive) game.sheriffId = null;
  game.lastWordsQueue = [];
  game.speechQueue = [];
  game.inactivityDeadline = null;
  game.resume = null;
  game.winner = winner;
  game.factionId = factionId ?? winner;
  game.winnerLabel = winnerLabel ?? { good: '好人胜利', wolf: '狼人胜利', draw: '平局' }[winner];
  game.winnerIds = winner === 'draw' ? [] : game.players.filter(p => playerObjective(game, p.id).factionId === game.factionId).map(p => p.id);
  game.phase = 'finished';
  game.deadline = null;
  game.currentSpeakerId = null;
  game.actions = Object.create(null);
  const outcomes = { good: '所有狼人已出局，好人阵营获胜。', wolf: '狼人达成胜利条件，狼人阵营获胜。', draw: '所有存活玩家均已挂机，本局平局。' };
  addLog(game, outcomes[winner] ?? `${game.winnerLabel}。`, now);
  return true;
}

function resolveNightRole(game, phase, now) {
  if (!LEGACY_NIGHT_PHASES.includes(phase)) { resolveExpandedNightRole(game, phase, now); return; }
  if (phase === 'wolf') {
    game.night.victim = plurality(wolfBallots(game));
    const ballots = live(game).filter(p => isWolfKnifeParticipant(game, p.id)).map(p => ({ playerId: p.id, targetId: game.night.wolfBlocked || isAbilityBlocked(game, p) ? null : actionForNight(game, phase, p.id)?.targetId ?? null }));
    const voteText = ballots.map(v => `${targetLabel(game, v.playerId)}→${targetLabel(game, v.targetId)}`).join('，');
    const entry = addAudit(game, `狼人投票：${voteText}；最终袭击：${targetLabel(game, game.night.victim)}。`, now);
    entry.wolfAttack = { targetId: game.night.victim, ballots };
    for (const actor of live(game)) {
      const action = actionForNight(game, phase, actor.id);
      if (canDoubleKnife(game, actor) && !game.night.wolfBlocked && !isAbilityBlocked(game, actor) && action?.secondTargetId) {
        (game.night.extraWolfAttacks ??= []).push({ targetId: action.secondTargetId, sourceId: actor.id });
        actor.mechanical.used = true;
        addAudit(game, `${actor.seat} 号机械狼发动额外袭击：${targetLabel(game, action.secondTargetId)}。`, now);
      }
    }
    if (game.night.extraWolfAttacks?.length) entry.wolfAttack.extraAttacks = game.night.extraWolfAttacks.map(attack => ({ playerId: attack.sourceId, targetId: attack.targetId }));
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
        (game.night.savedTargets ??= []).push(action.targetId ?? game.night.victim);
        actor.potions.save = false;
      } else if (action?.choice === 'poison') {
        game.night.poisonSelections = { ...(game.night.poisonSelections ?? {}), [actor.id]: target.id };
        const poisoned = effectiveTargetId(game, target.id);
        poisonTarget(game, actor, poisoned, 'witch');
        actor.potions.poison = false;
      }
      addAudit(game, `${actor.seat} 号女巫${action?.choice === 'save' ? `使用解药救助 ${targetLabel(game, action.targetId ?? game.night.victim)}` : action?.choice === 'poison' ? `使用毒药毒杀 ${targetLabel(game, action.targetId)}` : '未使用药剂'}。`, now);
    }
  }
}

function resolveExpandedNightRole(game, phase, now) {
  const actors = live(game).filter(p => phase === 'luckySkill' ? p.gift && !p.gift.used : ['mechanicalGuard', 'mechanicalSkill'].includes(phase) ? p.role === 'mechanicalWolf' && p.mechanical && !p.mechanical.used && game.round > p.mechanical.learnedRound && (phase === 'mechanicalGuard' ? p.mechanical.kind === 'guard' : ['seer', 'poison'].includes(p.mechanical.kind)) : p.role === phase).sort((a, b) => a.seat - b.seat);
  for (const actor of actors) {
    const blocked = phase !== 'nightmare' && isAbilityBlocked(game, actor);
    let action = blocked ? null : actionForNight(game, phase, actor.id);
    if (!blocked && ['nightmare', 'dreamer', 'cupid', 'lonelyGirl'].includes(phase) && !action?.targetId) {
      const target = nightTargets(game, actor, phase)[0];
      action = target ? { targetId: target.id } : null;
      if (phase === 'cupid' && action) action.secondTargetId = nightTargets(game, actor, phase).find(p => p.id !== action.targetId)?.id ?? null;
    }
    const selected = player(game, action?.targetId);
    const target = selected ? player(game, phase === 'nightmare' ? selected.id : effectiveTargetId(game, selected.id)) : null;
    if (phase === 'thief') {
      const cards = thiefCards(game), card = cards.find(c => c.id === action?.cardId && c.allowed) ?? cards.find(c => c.allowed);
      actor.originalRole ??= 'thief';
      actor.role = card.role;
      if (card.role === 'witch') actor.potions = { save: true, poison: true };
      if (card.role === 'guard') actor.previousGuard = null;
      privateMessage(game, actor, `你选择了${ROLE_INFO[card.role].name}，接下来按该身份行动。`);
      addAudit(game, `${actor.seat} 号盗贼选择${ROLE_INFO[card.role].name}。`, now);
    } else if (phase === 'cupid') {
      const second = player(game, action?.secondTargetId);
      if (selected && second && selected.id !== second.id) {
        const teamOf = p => isWolfRole(p.role) ? 'wolf' : p.role === 'cursedFox' ? 'third' : 'good';
        const team = teamOf(selected) === teamOf(second) ? teamOf(selected) : 'third';
        game.lovers = { cupidId: actor.id, ids: [selected.id, second.id], team };
        addAudit(game, `${actor.seat} 号丘比特连接 ${selected.seat} 号和 ${second.seat} 号，胜利目标为${team === 'third' ? '情侣第三方' : team === 'wolf' ? '狼人' : '好人'}。`, now);
      }
    } else if (phase === 'lonelyGirl') {
      actor.admirationTargetId = selected?.id ?? null;
      addAudit(game, `${actor.seat} 号孤独少女选择崇拜 ${targetLabel(game, selected?.id)}。`, now);
    } else if (phase === 'nightmare') {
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
      if (isWolfRole(target.role)) queueNightDamage(game, actor.id, 'merchant', actor.id, phase);
      else target.gift = { kind: action.choice, used: false, receivedRound: game.round };
      privateMessage(game, actor, '本局赠予机会已使用。');
      addAudit(game, `${actor.seat} 号奇迹商人向 ${selected.seat} 号赠予${{ seer: '查验', poison: '毒药', guard: '守护' }[action.choice]}${isWolfRole(target.role) ? '，因实际目标为狼人而反噬' : ''}。`, now);
    } else if (phase === 'dreamer') {
      if (target) {
        game.night.dreams = { ...(game.night.dreams ?? {}), [actor.id]: target.id };
        if (actor.previousDream === target.id) queueNightDamage(game, target.id, 'dream', actor.id, phase);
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
        queueNightDamage(game, isWolfRole(target.role) ? target.id : actor.id, 'hunt', actor.id, phase);
        addAudit(game, `${actor.seat} 号猎魔人狩猎 ${selected.seat} 号，${isWolfRole(target.role) ? '命中狼人' : '自身反噬'}。`, now);
      }
    } else if (phase === 'mechanicalWolf') {
      if (!target || actor.mechanical) continue;
      const learnedRole = target.role;
      const kind = ['seer', 'mirrorGirl'].includes(learnedRole) ? 'seer' : learnedRole === 'witch' ? 'poison' : learnedRole === 'guard' ? 'guard' : learnedRole === 'hunter' ? 'gun' : isWolfRole(learnedRole) ? 'doubleKnife' : 'none';
      actor.mechanical = { learnedRole, kind, learnedRound: game.round, used: false };
      investigateRole(game, actor, selected, now, '机械狼学习', true);
      privateMessage(game, actor, kind === 'none' ? `你学习了${ROLE_INFO[learnedRole].name}；该角色不在复制技能范围内，只获得身份信息和查验伪装。` : `你学习了${ROLE_INFO[learnedRole].name}，获得${{ seer: '具体身份查验', poison: '一次毒药', guard: '一次强盾', gun: '死亡开枪', doubleKnife: '接刀后的一次额外袭击' }[kind]}${kind === 'gun' ? '，当夜生效。' : '，从下一夜起可用。'}`);
    } else if (phase === 'mechanicalGuard') {
      if (target) {
        (game.night.strongGuards ??= []).push(target.id);
        actor.mechanical.used = true;
        addAudit(game, `${actor.seat} 号机械狼使用强盾，目标 ${targetLabel(game, selected.id)}。`, now);
      }
    } else if (phase === 'mechanicalSkill') {
      if (target && actor.mechanical.kind === 'seer') investigateRole(game, actor, selected, now, '机械狼查验');
      else if (target && actor.mechanical.kind === 'poison') {
        poisonTarget(game, actor, target.id, phase); actor.mechanical.used = true;
        addAudit(game, `${actor.seat} 号机械狼使用毒药，目标 ${targetLabel(game, selected.id)}。`, now);
      }
    } else if (['gargoyle', 'mirrorGirl', 'pureWhiteGirl', 'wolfShaman'].includes(phase)) {
      if (!target) continue;
      const result = investigateRole(game, actor, selected, now);
      if (phase === 'mirrorGirl') (actor.mirrorTargets ??= []).push(selected.id);
      if (game.round > 1 && ((phase === 'pureWhiteGirl' && isWolfRole(result.role)) || (phase === 'wolfShaman' && result.role === 'pureWhiteGirl'))) queueNightDamage(game, target.id, 'inspection', actor.id, phase);
    } else if (phase === 'crow') {
      actor.previousCurse = selected?.id ?? null;
      if (target) (game.night.curses ??= []).push({ targetId: target.id, sourceId: actor.id });
      addAudit(game, `${actor.seat} 号乌鸦诅咒：${targetLabel(game, selected?.id)}。`, now);
    } else if (phase === 'gravekeeper') {
      const exile = game.lastExile;
      if (!blocked && exile?.round === game.round - 1) {
        const results = actor.graveResults ??= [];
        if (!results.some(r => r.round === exile.round)) results.push({ ...exile });
        addAudit(game, `${actor.seat} 号守墓人获知上一白天放逐者为${exile.team === 'wolf' ? '狼人' : exile.team === 'third' ? '第三方' : '好人'}。`, now);
      }
    } else if (phase === 'luckySkill') {
      if (!target || actor.gift.used) continue;
      const kind = actor.gift.kind;
      if (kind === 'seer') investigate(game, actor, selected, now, '幸运查验');
      else if (kind === 'poison') poisonTarget(game, actor, target.id, phase);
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
    const extraVotes = exileExtraVotes(game);
    const leaders = leadingTargets(game.actions, game.sheriffId, extraVotes);
    const targetId = leaders.length === 1 ? leaders[0] : null;
    const voters = eligible(game);
    const votes = game.players.filter(p => voters.includes(p.id)).map(p => {
      const target = player(game, game.actions[p.id]?.targetId);
      return `${p.seat}${p.id === game.sheriffId ? '（1.5票）' : ''}→${target ? target.seat : '弃票'}`;
    }).join('，');
    addLog(game, `投票结果：${votes}。`, now);
    for (const target of game.players.filter(p => p.role === 'pufferfish')) {
      const prior = game.pufferfishVoters?.[target.id] ?? [];
      const current = voters.filter(id => game.actions[id]?.targetId === target.id);
      game.pufferfishVoters = { ...(game.pufferfishVoters ?? {}), [target.id]: [...new Set([...prior, ...current])] };
    }
    if (Object.keys(extraVotes).length) addLog(game, `乌鸦额外票：${Object.entries(extraVotes).map(([id, count]) => `${targetLabel(game, id)} +${count}`).join('，')}。`, now);
    if (leaders.length > 1 && !game.runoff) {
      game.runoff = true;
      game.voteTargets = leaders;
      addLog(game, `${leaders.map(id => player(game, id).seat).join('、')} 号玩家平票，依次发言后重新投票。`, now);
      beginDiscussion(game, now, leaders);
      return;
    }
    game.voteCompletedRound = game.round;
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
        if (eliminate(game, targetId, 'vote', now)) {
          game.lastExile = { round: game.round, id: target.id, seat: target.seat, name: target.name, team: isWolfRole(target.role) ? 'wolf' : target.role === 'cursedFox' ? 'third' : 'good' };
          game.lastWordsQueue.push(targetId);
          addLog(game, `${target.seat} 号玩家被放逐。`, now);
        }
      }
    } else addLog(game, '票数相同或全员弃票，本轮无人被放逐。', now);
    game.pendingPufferfish = game.players.filter(p => p.role === 'pufferfish' && !p.pufferfishUsed && (isStanding(game, p) || game.pendingPufferfishDeaths?.includes(p.id))).map(p => p.id);
    if (game.rulesVersion === 3) game.pendingVoteExpiry = true;
    finishOrResume(game, 'night', now);
    return;
  } else if (phase === 'pufferfish') {
    const participants = [...(game.pendingPufferfish ?? [])], pendingDeaths = [...(game.pendingPufferfishDeaths ?? [])];
    const events = [];
    for (const id of participants) {
      const actor = player(game, id);
      if (game.actions[id]?.choice === 'use') {
        actor.pufferfishUsed = true; actor.revealed = true;
        for (const targetId of game.pufferfishVoters?.[id] ?? []) events.push({ targetId, cause: 'pufferfish', sourceId: id });
        addLog(game, `${actor.seat} 号河豚翻牌，反击本轮投给自己的玩家。`, now);
      } else addAudit(game, `${actor.seat} 号河豚保留技能。`, now);
    }
    game.pendingPufferfish = [];
    const casualties = eliminateBatch(game, events, 'day', now);
    if (casualties.length) {
      game.pufferfishVictoryPriority = true;
      addLog(game, `河豚反击及相关连锁：${casualties.map(id => targetLabel(game, id)).join('、')} 出局。`, now);
    }
    game.pendingPufferfishDeaths = [];
    for (const id of pendingDeaths) finishElimination(game, id, now);
    const resume = game.resume;
    game.resume = null;
    finishOrResume(game, resume, now);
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
  return Boolean(isStanding(game, actor) && isWolfRole(actor.role) && !['hiddenWolf', 'wolfBeauty', 'gargoyle', 'evilKnight', 'mechanicalWolf'].includes(actor.role) && (actor.role === 'whiteWolfKing' ? ['discussion', 'sheriff_speech'] : ['discussion', 'vote', 'sheriff_speech']).includes(game.phase));
}
function canDoubleKnife(game, actor) {
  return Boolean(actor?.role === 'mechanicalWolf' && actor.mechanical?.kind === 'doubleKnife' && !actor.mechanical.used && game.round > actor.mechanical.learnedRound && isWolfKnifeParticipant(game, actor.id));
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
  if (action.turnDeadline != null && (VOTE_PHASES.includes(action.type) || ['pass', 'typing', 'pufferfish'].includes(action.type))) {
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
  if (actionPhase === 'thief') {
    const card = thiefCards(game).find(c => c.id === action.cardId);
    assert(card?.allowed, '请选择合法的盗贼候选身份，有狼人时必须选择狼人');
    game.night.abilityActions = { ...(game.night.abilityActions ?? {}), thief: { ...actionsForNight(game, 'thief'), [playerId]: { cardId: card.id } } };
    return game;
  }
  const targetId = action.targetId ?? null;
  assert(targetId === null || typeof targetId === 'string', '目标编号不正确');
  const target = targetId === null ? null : player(game, targetId);
  assert(targetId === null || isStanding(game, target), '请选择仍在场的玩家');
  if (turn && targetId !== null) assert(nightTargets(game, actor, actionPhase).some(p => p.id === targetId), '当前不能选择这名玩家');
  if (turn && ['nightmare', 'dreamer', 'cupid', 'lonelyGirl'].includes(actionPhase)) assert(targetId !== null || nightTargets(game, actor, actionPhase).length === 0, '本技能必须选择一名玩家');
  if (actionPhase === 'guard') assert(targetId === null || targetId !== actor.previousGuard, '不能连续两晚守护同一名玩家');
  if (actionPhase === 'seer') assert(targetId !== playerId, '不能查验自己');
  if (game.phase === 'vote') {
    assert(targetId !== playerId, '不能投票给自己');
    assert(!target?.foolRevealed, '不能投票给已翻牌的愚者');
    assert(!target?.whiteCatRevealed, '不能投票给已翻牌延命的白猫');
    assert(targetId === null || !game.runoff || game.voteTargets.includes(targetId), '第二轮只能投给平票玩家');
  }
  if (game.phase === 'sheriff_vote') assert(targetId === null || game.sheriffCandidates.includes(targetId), '只能投给正在竞选的玩家');
  if (game.phase === 'sheriff_transfer') assert(!target?.foolRevealed, '不能将警徽交给已翻牌的愚者');
  let choice;
  let secondTargetId;
  if (['magician', 'cupid'].includes(actionPhase)) {
    secondTargetId = action.secondTargetId ?? null;
    assert(secondTargetId === null || typeof secondTargetId === 'string', '第二个目标编号不正确');
    assert((targetId === null) === (secondTargetId === null), '必须同时选择两名玩家');
    if (actionPhase === 'cupid') assert(targetId !== null && secondTargetId !== null, '丘比特必须选择两名不同玩家');
    if (targetId !== null) {
      assert(secondTargetId !== targetId, '交换目标不能相同');
      assert(nightTargets(game, actor, actionPhase).some(p => p.id === secondTargetId), '第二名玩家不能参与本次交换');
    }
  }
  if (actionPhase === 'wolf') {
    secondTargetId = action.secondTargetId ?? null;
    assert(secondTargetId === null || (typeof secondTargetId === 'string' && canDoubleKnife(game, actor) && targetId !== null && nightTargets(game, actor, 'wolf').some(p => p.id === secondTargetId)), '当前不能使用这次额外袭击');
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
      assert(potionsFor(game, actor).save && wolfVictimIds(game).length, '当前不能使用解药');
      assert(targetId !== actor.id || saveTargets(game, actor).includes(targetId), '本晚不能自救');
      assert(saveTargets(game, actor).includes(targetId), '请选择本夜被刀且允许救助的玩家使用解药');
    } else if (choice === 'poison') assert(potionsFor(game, actor).poison && target, '请选择毒药目标，且必须保有毒药');
    else assert(targetId === null, '放弃用药时不能选择目标');
  }
  if (actionPhase === 'pufferfish') {
    choice = action.choice ?? 'skip';
    assert(['skip', 'use'].includes(choice) && targetId === null, '请选择发动河豚技能或保留');
  }
  const submittedAction = { targetId, ...(choice ? { choice } : {}), ...(['magician', 'cupid'].includes(actionPhase) || (actionPhase === 'wolf' && secondTargetId) ? { secondTargetId } : {}) };
  if (turn && (game.night.scheduleVersion === 3 || !LEGACY_NIGHT_PHASES.includes(actionPhase))) {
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
      ...(p.whiteCatRevealed ? { whiteCatRevealed: true } : {}),
      ...(knowsRole ? { role: p.role } : {}),
      ...(publicRole ? { publicRole: p.role } : {}),
      ...(publicRole && privateTeam(game, p) != null ? { publicTeam: privateTeam(game, p) } : {}),
      ...(game.phase === 'finished' ? { team: playerTeam(game, p.id), ...(p.originalRole ? { originalRole: p.originalRole } : {}), ...(p.mechanical ? { learnedRole: p.mechanical.learnedRole } : {}) } : {}),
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
  if (game.phase === 'pufferfish' && !game.pendingPufferfish?.includes(viewerId)) {
    visiblePhase = 'resolution'; phaseLabel = '技能结算';
  }
  let action = null;
  const actionPhase = turn?.role ?? game.phase;
  const privateInfo = {};
  if (['seer', 'gargoyle', 'mirrorGirl', 'pureWhiteGirl', 'wolfShaman', 'mechanicalWolf'].includes(viewer.role) || own(game.investigations, viewerId)) privateInfo.results = (own(game.investigations, viewerId) ? game.investigations[viewerId] : []).map(r => ({ ...r }));
  if (hasWolfView) {
    privateInfo.wolfTeammates = game.players.filter(p => knowsWolfIdentity(game, viewer, p) && p.id !== viewerId).map(p => ({ id: p.id, name: p.name, seat: p.seat, role: p.role }));
    if (wolfChatVisible) privateInfo.wolfHistory = wolfHistory(game);
    if (turn?.role === 'wolf' && wolfChatVisible) privateInfo.wolfVotes = Object.entries(wolfBallots(game)).map(([playerId, action]) => ({ playerId, targetId: action.targetId, ...(action.secondTargetId ? { secondTargetId: action.secondTargetId } : {}) }));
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
  if (viewer.role === 'gargoyle') privateInfo.roleState = { inheritedKnife: isWolfKnifeParticipant(game, viewerId) };
  if (viewer.role === 'mirrorGirl') privateInfo.roleState = { usedTargetIds: [...(viewer.mirrorTargets ?? [])] };
  if (viewer.role === 'crow') privateInfo.roleState = { previousTargetId: viewer.previousCurse ?? null };
  if (viewer.role === 'whiteCat') privateInfo.roleState = { delayedDeath: Boolean(viewer.whiteCatRevealed), expiresAfterVoteRound: viewer.whiteCatDoomVoteRound ?? null };
  if (viewer.role === 'pufferfish') privateInfo.roleState = { used: Boolean(viewer.pufferfishUsed) };
  if (viewer.role === 'mechanicalWolf') {
    privateInfo.roleState = { kind: viewer.mechanical?.kind ?? null, used: Boolean(viewer.mechanical?.used), availableFromRound: viewer.mechanical ? viewer.mechanical.learnedRound + (viewer.mechanical.kind === 'gun' ? 0 : 1) : null, inheritedKnife: isWolfKnifeParticipant(game, viewerId) };
    if (viewer.mechanical) privateInfo.learnedRole = viewer.mechanical.learnedRole;
  }
  const relationships = [];
  const relationPlayer = id => { const p = player(game, id); return { id: p.id, seat: p.seat, name: p.name }; };
  if (game.lovers?.cupidId === viewerId) relationships.push({ kind: 'cupid', players: game.lovers.ids.map(relationPlayer), objectiveKnown: false });
  if (game.lovers?.ids.includes(viewerId)) relationships.push({ kind: 'lover', players: game.lovers.ids.filter(id => id !== viewerId).map(relationPlayer), objectiveKnown: false });
  if (viewer.admirationTargetId) relationships.push({ kind: 'admiration', players: [relationPlayer(viewer.admirationTargetId)], objectiveKnown: false });
  if (relationships.length) privateInfo.relationships = relationships;
  if (game.phase === 'night' && isStanding(game, viewer) && !turn) {
    if (game.night.fears?.includes(viewerId)) privateInfo.blockedReason = '你本夜受到恐惧，主动技能和幸运技能已封锁。';
    else if (game.night.sealed && ROLE_INFO[viewer.role]?.team === 'good') privateInfo.blockedReason = '血月封印了本夜的好人主动技能和幸运技能。';
    else if (game.night.wolfBlocked && nightWindowForRole(game, 'wolf') && isWolfKnifeParticipant(game, viewerId)) privateInfo.blockedReason = '本夜狼刀受到恐惧，狼队不能袭击。';
  }
  if (viewer.role === 'witch') {
    privateInfo.potions = { ...potionsFor(game, viewer) };
    // An empty attack is explicit. After using the antidote, a victim's identity stays hidden.
    if (turn?.role === 'witch' && (privateInfo.potions.save || !wolfVictimIds(game).length)) {
      const victims = wolfVictimIds(game).map(id => player(game, id));
      const victim = victims[0];
      privateInfo.nightVictim = victim ? { id: victim.id, name: victim.name, seat: victim.seat } : null;
      if (game.night.scheduleVersion === 3) privateInfo.nightVictims = victims.map(p => ({ id: p.id, name: p.name, seat: p.seat }));
    }
  }
  if (actionable) {
    let targets = turn ? nightTargets(game, viewer, actionPhase) : live(game);
    if (actionPhase === 'guard' && !own(viewer, 'previousGuard') && game.previousGuard) targets = targets.filter(p => p.id !== game.previousGuard);
    if (game.phase === 'vote') targets = targets.filter(p => !p.foolRevealed && !p.whiteCatRevealed && p.id !== viewerId && (!game.runoff || game.voteTargets.includes(p.id)));
    if (game.phase === 'sheriff_vote') targets = targets.filter(p => game.sheriffCandidates.includes(p.id));
    if (game.phase === 'sheriff_transfer') targets = targets.filter(p => !p.foolRevealed);
    if (['sheriff_signup', 'sheriff_direction', 'pufferfish'].includes(game.phase)) targets = [];
    action = { type: actionPhase, ...(turn ? { deadline: game.deadline + turn.offset } : {}), targets: targets.map(p => ({ id: p.id, name: p.name, seat: p.seat })) };
    if (turn && submitted) action.selected = { ...ownAction };
    if (turn) {
      action.required = actionPhase === 'thief' || (['nightmare', 'dreamer', 'cupid', 'lonelyGirl'].includes(actionPhase) && targets.length > 0);
      action.canSkip = !action.required;
      if (actionPhase === 'thief') action.cards = thiefCards(game);
      if (actionPhase === 'miracleMerchant') action.choices = ['skip', 'seer', 'poison', 'guard'];
      if (actionPhase === 'luckySkill') action.skill = viewer.gift.kind;
      if (['mechanicalGuard', 'mechanicalSkill'].includes(actionPhase)) action.skill = viewer.mechanical.kind;
      if (actionPhase === 'wolf' && canDoubleKnife(game, viewer)) { action.canSecondTarget = true; action.secondTargetOptional = true; }
    }
    if (canPass) action = { type: 'pass', targets: [] };
    if (game.phase === 'sheriff_signup') action.choices = ['join', 'skip'];
    if (game.phase === 'sheriff_direction') action.choices = ['left', 'right'];
    if (game.phase === 'pufferfish') action.choices = ['skip', 'use'];
    if (actionPhase === 'witch') {
      action.choices = ['skip'];
      if (canSave(game, viewer)) action.choices.push('save');
      if (privateInfo.potions.poison) action.choices.push('poison');
      if (game.night.scheduleVersion === 3) action.saveTargets = saveTargets(game, viewer).map(id => relationPlayer(id));
    }
  }
  return {
    config: { ...game.config, roles: { ...game.config.roles }, ...(game.config.thiefChoices ? { thiefChoices: [...game.config.thiefChoices] } : {}) }, phase: visiblePhase, phaseLabel, round: game.round,
    nightStages, deadline: game.deadline, winner: game.winner, players: game.players.map(publicPlayer), myRole: viewer.role, myTeam: privateTeam(game, viewer),
    ...(game.phase === 'finished' ? { winnerLabel: game.winnerLabel ?? { good: '好人胜利', wolf: '狼人胜利', draw: '平局', third: '第三方胜利' }[game.winner], winnerIds: game.winnerIds ? [...game.winnerIds] : game.players.filter(p => playerWon(game, p.id)).map(p => p.id), factionId: game.factionId ?? game.winner } : {}),
    ...(game.bearResult ? { bearResult: { ...game.bearResult } } : {}),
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
