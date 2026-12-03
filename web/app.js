import {STANDARD_CONFIG, ROLE_INFO, isWolfRole, roleLimit, validateConfig, createGame, viewGame, act, advance} from './engine.js';
import {PROBLEM_TITLE, PROBLEM_CONTENT_HTML, PROBLEM_SAMPLES} from './problem-content.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const copy = value => structuredClone(value);
const storage = {get(key, fallback=''){try{return localStorage.getItem(`moonwolf:${key}`) ?? fallback;}catch{return fallback;}},set(key,value){try{localStorage.setItem(`moonwolf:${key}`,value);}catch{}}};
const roleKeys = Object.keys(ROLE_INFO);
const size = config => Object.values(config.roles).reduce((a,b)=>a+b,0);
const sessionStore = {get(key){try{return sessionStorage.getItem(`moonwolf:${key}`)||'';}catch{return '';}},set(key,val){try{sessionStorage.setItem(`moonwolf:${key}`,val);}catch{}}};
const defaultApi = (window.MOONWOLF_CONFIG?.apiBase || '').replace(/\/+$/, '');
const state = {
  problemTab:'description', submitTab:'code', codeDraft:storage.get('codeDraft',''), codeLanguage:storage.get('codeLanguage','cpp17'), codeSelection:{start:0,end:0,top:0,left:0},
  sidebar:{tags:false, discussion:false, recommendations:false}, gameAreaOpen:true, identityScope:null, adDismissed:false,
  page:'lobby', name:storage.get('name','玩家'+Math.floor(1000+Math.random()*9000)),
  apiBase:(storage.get('apiBase') || defaultApi).replace(/\/+$/,''),
  token:'', player:null, online:false, checking:true, room:null, memberships:[], rooms:[], history:[], standings:[],
  demo:false, demoGame:null, demoHistory:[], replay:null, target:null, secondTarget:null, actionChoice:null, cardId:null, actionKey:'', draft:'', wolfDraft:'',
  config:copy(STANDARD_CONFIG), modal:null, skill:null, kick:null, busy:false, pollFailures:0,
  pendingInvite: /^\d{6}$/.test(new URL(location.href).searchParams.get('room')||'') ? new URL(location.href).searchParams.get('room') : null,
};
storage.set('name',state.name);
const teamLabels = {good:'好人',wolf:'狼人',third:'第三方'};
const knownTeam = team => Object.hasOwn(teamLabels,team)?team:null;
// Role colors describe the visible identity, independently of a secret victory objective.
const roleTone = role => role==='villager'?'villager':['cupid','lonelyGirl','thief','cursedFox'].includes(role)?'third':isWolfRole(role)?'wolf':ROLE_INFO[role]?'god':'muted';
const badge = role => `<span class="badge ${roleTone(role)}">${escape(ROLE_INFO[role]?.name||role)}</span>`;
const roleTags = config => roleKeys.filter(r=>config.roles[r]).map(r=>`<span class="badge ${roleTone(r)}">${config.roles[r]} ${escape(ROLE_INFO[r].name)}</span>`).join(' ');
const resultTeam = result => typeof result==='string'?result:result?.winner;
const resultTone = result => knownTeam(resultTeam(result))||(resultTeam(result)==='draw'?'villager':'muted');
const resultLabel = result => {
  if(typeof result?.winnerLabel==='string'&&result.winnerLabel)return result.winnerLabel;
  const labels={wolf:'狼人胜利',good:'好人胜利',third:'第三方胜利',draw:'平局'},winner=resultTeam(result);
  return Object.hasOwn(labels,winner)?labels[winner]:'结果待确认';
};
const personalTeam = game => knownTeam(Object.hasOwn(game||{},'myTeam')?game.myTeam:ROLE_INFO[game?.myRole]?.team);
function visiblePlayerTeam(game,person){
  if(game?.phase==='finished')return knownTeam(Object.hasOwn(person,'team')?person.team:ROLE_INFO[person.role]?.team);
  if(Object.hasOwn(person,'publicTeam'))return knownTeam(person.publicTeam);
  // Earlier snapshots expose only the base role; new snapshots explicitly mark unknown allegiances.
  return !Object.hasOwn(game||{},'myTeam')&&person.publicRole?knownTeam(ROLE_INFO[person.publicRole]?.team):null;
}
function winnerSummary(game){
  const winners=game.winnerIds?.length?game.players.filter(p=>game.winnerIds.includes(p.id)):[];
  return winners.length?'获胜玩家：'+winners.map(p=>`${escape(p.seat)} 号 ${escape(p.name)}`).join('、')+'。':'';
}
const formatTime = at => at ? new Date(at).toLocaleString('zh-CN',{hour12:false}) : '—';
let ballotQueue=Promise.resolve(), demoTimeOffset=0;
const demoNow=()=>Date.now()+demoTimeOffset;
let toastTimer, lastRoomJson='', pollLock=false, botTimer=0, nextPollAt=0, lastLobbyRefreshAt=0;
let connectPromise=null, nextReconnectAt=0, retryDelay=5000, networkRevision=0, inviteShown=false;

function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3500);}
function modal(title,body){state.modal=title;$('#modal-root').innerHTML=`<div class="overlay"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><h2 id="modal-title">${title}</h2><button class="close" data-do="close-modal" aria-label="关闭">×</button></div><div class="modal-body">${body}</div></section></div>`;setTimeout(()=>$('.modal input,.modal button,.modal select')?.focus(),0);}
function closeModal(){state.modal=null;state.skill=null;state.kick=null;$('#modal-root').innerHTML='';}
function rules(){return `<ol class="rules-list">
  <li><strong>身份：</strong>默认 12 人标准局，${roleTags(STANDARD_CONFIG)}。自选房可配置 ${roleKeys.length} 种身份；丘比特与咒狐最多各 1 名（含盗贼候选身份），其余身份可重复选择。开局随机分配身份；狼队按角色规则认识同伴，其他玩家只知道自己的身份和私人技能结果。</li>
  <li><strong>天黑：</strong>请在「提交答案 → 提交文件」操作。同一时段共用倒计时，每人独立确认自己的技能，截止前可改选，同一身份有多人时也分别操作。混合房最多有九段夜序：盗贼 → 丘比特·孤独少女 → 噩梦之影 → 魔术师 → 奇迹商人·机械狼学习 → 摄梦人·守卫·机械狼守护 → 狼人 → 狼美人·预言家·女巫·猎魔人·守墓人·石像鬼·魔镜少女·乌鸦·纯白之女·狼巫·机械狼技能 → 幸运儿，最后统一结算。「·」连接的角色同时行动；狼人独占时段，狼前与狼后的角色不会跨段合并。盗贼、丘比特和孤独少女只在首夜行动；猎魔人、守墓人及机械狼的复制技能从第二夜开始出现。未配置且不在盗贼候选中的角色不显示；已配置角色的死亡、技能封锁、商人赠技或机械狼学习结果不会取消其公开时段。可放弃的技能超时视为放弃，必须选择的技能超时自动完成合法选择。</li>
  <li><strong>狼人：</strong>属于狼阵营，夜间可与有狼队交流权限的队友讨论，共同投票选择袭击目标；唯一最高票目标成为刀口，最高票并列或全员弃刀则不袭击。<strong>狼人自爆：</strong>普通狼人、狼王、噩梦之影、血月使徒和狼巫可在白天发言、放逐投票或警长竞选发言阶段自爆，公开身份并立即出局，结束当天；警上自爆会使警徽流失。结算后若对局尚未结束，则进入黑夜。白狼王的自爆限制及特殊狼人的技能效果见对应说明；狼美人、隐狼、石像鬼、恶灵骑士和机械狼不能自爆。</li>
  <li><strong>女巫与守卫：</strong>每名女巫各有一瓶解药和一瓶毒药，每晚最多用一瓶，标准局仅首夜被刀可自救，开房可调整；守卫不能连续守同一人。同守同救仍会死亡。</li>
  <li><strong>天亮：</strong>公布死亡玩家，不公开身份。首夜出局者可发表遗言。白天轮流发言时，只要有警长，无论昨夜有几人出局，都从警长选定一侧的最近存活玩家开始，警长最后发言。无警长时，从今晨出局者中最小的座号往后数，由下一位存活玩家先发言，之后按座号递增，末号后回到 1 号。无警长的平安夜从最小的存活座号开始。只有当前发言者可以发送，也可点击「结束发言」。未轮到时可先写草稿。轮到时连续 60 秒未键入会被判定为挂机，此后每次发言只有 2 秒，点击「回到游戏」可恢复。</li>
  <li><strong>投票：</strong>具有投票权的存活玩家同时投票，点击头像即可投给该玩家，截止前可随时改票或弃权，不能投自己；警长放逐票计 1.5 票。投票结束后公布票型；平票玩家再发言并重新投票，再次平票则无人出局。</li>
  <li><strong>猎人：</strong>被袭击或放逐后可开枪带走一人；被女巫毒杀或白狼王带走不能开枪。</li>
  <li><strong>狼王与白狼王：</strong>开房时均可配置多名，每人独立发动自己的技能。两者都参与夜间袭击和狼人队内交流。狼王出局可开枪，但被毒杀、自爆、骑士决斗或白狼王带走时不能开枪。白狼王仅在白天或警上发言阶段可自爆并带走一名玩家，也可选择只自爆；非自爆出局不能带人。白狼王及其带走的玩家没有遗言，被带走者不能发动死亡技能。</li>
  <li><strong>愚者：</strong>首次被投票放逐时翻牌免死，仍可发言，之后不能投票，也不能再被投票放逐；夜间袭击、毒药和技能仍可使其出局。翻牌时若持有警徽，警徽流失。</li>
  <li><strong>骑士：</strong>白天发言阶段可发动一次决斗。目标的真实底牌是狼人则目标出局并直接进入黑夜；目标是非狼人则目标存活、骑士出局，继续白天流程。</li>
  <li><strong>摄梦人：</strong>每夜选择一名其他存活玩家成为梦游者，使其免受当夜夜间伤害。连续两夜摄梦同一人，或摄梦人当夜死亡，梦游者会梦亡。</li>
  <li><strong>魔术师：</strong>每夜可交换两名不同存活玩家的技能目标，可以包含自己，也可以放弃；每个座位整局只能参与一次交换，所有魔术师共享已交换名单。交换的是技能目标，不是身份或座位。</li>
  <li><strong>猎魔人与守墓人：</strong>猎魔人从第二夜起可狩猎一名其他存活玩家：目标的真实底牌是狼人则登记目标死亡，目标是非狼人则登记自己死亡，之后统一处理保护与免疫；猎魔人免疫毒药。守墓人自动私下得知前一白天真正被放逐者的底牌阵营，没有放逐者时没有新结果。</li>
  <li><strong>奇迹商人：</strong>整局可赠送一次技能，选择一名其他存活玩家，再从查验、毒药、守护中选择一种。赠送给真实狼牌会使商人死亡，狼人不会获得技能。非狼幸运儿（包括咒狐）从获赠当夜起，可独立使用一次赠技，也可留待之后使用；原身份与本职技能不变。每人同时最多持有一份未使用赠技；重复赠送在阶段截止时私下提示失败，不消耗商人的机会，也不公开幸运儿身份。商人放弃赠送不会消耗机会。</li>
  <li><strong>噩梦之影：</strong>首夜先完成盗贼选牌及丘比特、孤独少女的关系选择，再进行恐惧；后续每夜首先恐惧一名其他存活玩家，不能连续恐惧同一人，必须选择。被恐惧者当夜不能发动技能，恐惧到真实狼牌时，整个狼队当夜不能袭击。首夜恐惧完成后才与狼队互认。</li>
  <li><strong>狼美人：</strong>每夜可魅惑一名其他存活玩家，不能连续魅惑同一人，也可以放弃。自己死亡时，当前被魅惑者随之死亡；被骑士决斗击杀时不能发动连带。狼美人不能自刀或自爆。</li>
  <li><strong>血月使徒：</strong>自爆后封印好人底牌下一夜的主动技能，咒狐的第三方技能不受此封印影响。若是场上最后一名狼人且被投票放逐，会公开身份并延命一夜，留下最后一刀；这一夜不封印好人技能，到期强制死亡，保护不能延长。最后一名狼人直接自爆时立即检查胜负，仍需处理第三方情侣的阻挡及独立咒狐截获。</li>
  <li><strong>隐狼：</strong>属于狼阵营，自己认识其他通常狼牌，其他狼人不认识隐狼；不参与通常的狼队袭击和频道，通常参加共同狼刀的狼牌出局后，按后备狼规则接刀。预言家的查验始终显示好人，隐狼不能自爆。</li>
  <li><strong>石像鬼与后备狼：</strong>石像鬼起初与狼队双向不互认，不参加基础狼刀或狼聊，不能自爆；每晚可查验一名其他存活玩家的具体身份，可重复或放弃。查验结果不会自动赋予狼队视野。混合房中，通常参与共同狼刀的狼牌全部出局后，存活的隐狼、石像鬼和机械狼共同接管一把基础狼刀及狼聊；石像鬼仍可另行查验。</li>
  <li><strong>恶灵骑士：</strong>参与狼刀与狼聊，不能自爆，免疫一般夜间致命效果。整局一次反伤预言家式查验或毒药的施术者；同夜先考虑查验，再考虑毒药，同类按座号决定，提交先后不影响结果。魔镜、石像鬼、纯白、狼巫及机械狼的具体身份查验不触发反伤。反伤可被梦游保护抵挡，普通守护与解药无效；被反伤者不能开枪。白天伤害、情侣殉情及强制到期仍可令恶灵出局。</li>
  <li><strong>熊：</strong>天亮处理死亡后，若仍在场且未被封锁技能的熊左右最近存活邻座中有真实狼牌，全场听到熊咆哮，否则宣布没有咆哮。按实际座位环绕并跳过死者；多个熊合并一次结果，不公开位置或数量。能识别隐狼及学习好人身份的机械狼，魔术交换不改变邻座。</li>
  <li><strong>白猫：</strong>第一次受到有效致命效果时翻牌延命，保留发言与投票权。夜间触发时延至接下来白天放逐结束；放逐或票后技能中触发时延至下一次放逐结束。期间再次受伤不提前或延长期限。到期的投票与连锁先判断是否已经分出胜负，仍未结束则白猫强制离场，保护不能延长。狼人自爆跳过投票不计为一次放逐；延命期间尚未真正出局，不提前触发情侣殉情。</li>
  <li><strong>河豚：</strong>放逐投票后可全局一次主动翻牌，带走本轮给自己投票的真实玩家，不要求自己得票最高；被放逐的河豚也可选择。平票复投与第一轮的施票者合并去重，乌鸦额外票不产生反击对象。多名河豚分别确认、统一结算，被河豚带走者不能开枪。狼刀真正杀死河豚时，天亮公开身份并使狼美人在当日白天不能发动魅惑连带，不追溯取消夜间连锁。河豚反击同时清空狼方和某一好人类别时，按本房规判狼人获胜。</li>
  <li><strong>魔镜少女：</strong>每晚可查验一名其他玩家的具体身份，整局不可主动重复选择同一人，可以放弃；选择历史按所点号码记录。查验咒狐不会使其死亡；查验机械狼显示其已经学习的身份，未学习时显示机械狼。</li>
  <li><strong>乌鸦：</strong>每晚可诅咒一人，包括自己，也可放弃，不可连续两夜主动选择同一人。目标次日放逐及平票复投额外得到一票；多名乌鸦的票分别相加，不伪造施票玩家。警长选举不受影响，目标死亡后不转移额外票。</li>
  <li><strong>纯白之女与狼巫：</strong>纯白每夜可查验具体身份，首夜只得信息，第二夜起查到狼人会登记验杀。狼巫参加狼刀与狼聊、可以自爆，狼刀后可查验非已知狼队友，首夜也只得信息，第二夜起查到纯白会登记验杀。两者可重复查验或放弃，同夜互验同时生效，死亡统一夜末结算。夜间结算前只剩一名真实狼人且为狼巫时，若与真实纯白互相验杀成功，并同时达成狼方胜利条件，优先按狼方胜利处理；例如屠边局中互验并刀死其余最后一神时判狼人胜，仍需经过情侣第三方和独立咒狐结算。验杀按查验显示身份判断；机械狼学了好人身份后不会因此被纯白验杀。验杀不被普通守护或解药抵消，但梦游保护、恶灵的夜间免伤仍有效。</li>
  <li><strong>机械狼：</strong>与狼队起初互不知情，不能自爆；整局可在任意一夜学习另一名玩家的真实当前身份，获得该身份的查验伪装。学习预言家或魔镜少女：下一夜起每夜查验具体身份；学习女巫：下一夜起有一瓶毒药、无解药；学习守卫：下一夜起有一次抵挡狼刀和毒药的强盾；学习猎人：当夜起获得开枪，沿用狼王的压枪死因；学习狼牌：下一夜起且接管基础狼刀后，有一次额外一刀。其他角色只提供身份信息和伪装，不复制技能。查验按所学身份显示，骑士、猎魔、熊等仍按真实狼牌判断。两个不同刀口可由女巫选择救一人；两刀同一目标会穿过普通守护和解药，但不能突破咒狐与恶灵的固有免疫。</li>
  <li><strong>丘比特：</strong>仅首夜必须连接两名不同玩家，可以包含自己；超时自动补全。恋人各自只知道对方座位与名字，丘比特也不会获知两人的身份。同为好人时帮助好人胜利，同为狼人时帮助狼人胜利；不同阵营时，丘比特与恋人成为独立第三方，需淘汰该方以外所有玩家。第三方恋人仍存活时阻止原阵营提前结束；恋人全部出局后，幸存丘比特不单独阻止胜负。恋人真正出局引发另一方殉情，不能开枪，仍继续其他被动链接。</li>
  <li><strong>孤独少女：</strong>仅首夜必须选择另一名玩家作为崇拜对象，不知道其身份，对方也不会收到通知。最终胜负与该对象一致，可跟随一个具体第三方；不继承技能、狼刀或狼聊，不因对象死亡殉情，即使自己先出局仍按对象结果记录战绩。查验始终显示好人，屠边计为村民。多名少女的跟随链循环且无法指向其他阵营时按好人目标处理；被连接为恋人也仍跟随崇拜对象，但保留殉情关系。</li>
  <li><strong>盗贼：</strong>首夜先从房主设置的两张额外身份牌中选一张，之后按新身份行动。有狼人候选时必须选狼人，不能放弃保留盗贼身份，超时自动选合法牌。默认备选为村民与预言家；每名盗贼各用相同配置，不额外占座，不抽走其他玩家的牌，候选不能再是盗贼。可能出现的狼人及唯一角色计入配置限制。选择结果只向本人显示，公共排程保留所有可能身份的阶段；原身份与选择过程在结束后复盘公开。</li>
  <li><strong>咒狐与第三方：</strong>咒狐为独立第三方，免疫狼刀；被预言家或幸运查验查到时夜末死亡，魔镜查验不致死。梦游保护可阻挡查验死亡，普通守护与解药无效。好人或狼人满足胜利条件时，仍存活的独立咒狐截获胜利；同批次死亡则不能截获。咒狐加入异阵营恋人后改随情侣方，保留免疫及查验死亡规则，不再独立截获。丘比特、孤独少女、盗贼、咒狐的角色标识统一使用紫色，灰色角色标识只用于村民；角色颜色不直接代表实际胜利目标。已公开的第三方阵营及胜利结果仍使用紫色，不同第三方并非队友；局中不会通过颜色或关系提示公开未知对象阵营。</li>
  <li><strong>混合角色结算：</strong>魔术师交换只影响当夜后续技能的目标；多名魔术师同夜选到重叠座位时，座号较小者先结算，后者私下获知交换失败且不消耗机会。夜间梦游保护可阻挡狼美人的魅惑连带，白天没有梦游保护；丘比特情侣的殉情为强制离场，不能被梦游保护阻挡。梦亡和连带死亡仍会继续结算已建立的摄梦、魅惑及情侣关系。梦亡、魅惑连带、情侣殉情、河豚反击或恶灵反伤，以及当夜受到恐惧、血月封印的持枪角色，均不能发动对应死亡开枪。天亮后的可发动开枪按白天处理，不受前夜摄梦或交换影响。最后一名狼美人先结算魅惑连带，再判断胜负；若连带使好人满足屠边或屠城失败条件，原阵营按狼队胜利处理，仍需经过第三方结算。</li>
  <li><strong>上警：</strong>12 人标准局默认开启上警，自选房可以关闭。首夜结束后先竞选警长，再公布死讯；首夜被袭击的玩家也能参加竞选。报名上警后依次发言，可在投票开始前退水；只有本轮未报名的警下玩家投票，退水玩家不能投票。平票加赛一次，再次平票或全员弃票则本局无警长。警长可选择白天发言方向，并在常规白天最后发言，放逐票计 1.5 票；出局时可移交警徽或撕毁，超时视为撕毁。警上发言期间狼人自爆会中止竞选并使警徽流失，结算首夜死讯后直接进入下一夜。</li>
  <li><strong>胜负：</strong>原阵营通常条件为狼人全部出局时好人胜利；屠边局村民或神职全部出局时狼人胜利，屠城局则须淘汰全部好人。孤独少女计为村民，丘比特与咒狐不计入神职或村民，盗贼按选牌后的身份归类。先处理情侣第三方的阻挡条件，再判断原阵营胜利及独立咒狐截获；相同紫色不代表共享胜利。达到相应胜利条件时立即结算，无须为已经不能改变胜负的开枪继续等待；终局列出准确胜者，孤独少女按其崇拜对象结果记录战绩。未分胜负时，全体存活玩家挂机或超过 20 夜判平局。</li>
  <li><strong>复盘：</strong>结束后公开所有身份，可查看发言、夜间行动和队内聊天。私密房间的记录仅参与者可查看。本版为文字游戏，房间配置与完整进度均由联机服务保存。</li>
</ol>`;}

function uiIcon(name){
  const paths={
    school:'<path d="m2 9 10-5 10 5-10 5zM5 11v6l7 4 7-4v-6M22 9v8"/>',
    training:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zM9 11h6M9 15h4"/>',
    contest:'<path d="M3 20v-2M7 20v-5M11 20v-8M15 20V9M19 20V5"/>',
    record:'<path d="M20.8 15a9 9 0 1 1-11-12v10zM13 2.6c4.5.5 7.8 3.6 8.3 8.4H13z"/>',
    forum:'<path d="M14.5 13c2.1-1.2 3.5-3 3.5-5 0-3.1-3.5-5.5-7.8-5.5S2.5 4.9 2.5 8c0 1.7 1 3.2 2.8 4.3L4 15.5l4.5-2.1c.7.1 1.3.2 2 .2"/><path d="M16.6 10.5c3.1.8 5.1 2.7 5.1 5 0 1.4-.8 2.8-2.4 3.8l.8 2.3-3.8-1.3c-3.8 0-6.8-2.1-6.8-4.8 0-1 .4-2 1.3-2.8"/>',
    article:'<rect x="5" y="3" width="16" height="17" rx="2"/><path d="M2 7v12c0 1.1.9 2 2 2M8 7h4v4H8zM15 7h3M15 10h3M8 14h10M8 17h8"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.7"/><path d="m16 16 5 5"/>',
    adjust:'<path d="M3 6h6m4 0h8M3 12h12m4 0h2M3 18h3m4 0h11"/><circle cx="11" cy="6" r="2"/><circle cx="17" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',problem:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',history:'<path d="M4 5h16v16H4zM8 2v6M16 2v6M4 10h16M8 14h3M8 17h7"/>',rules:'<path d="M12 6c-3-3-7-2-9-1v15c3-2 6-2 9 0 3-2 6-2 9 0V5c-2-1-6-2-9 1zM12 6v14"/>',settings:'<path d="m10 2-.6 2.5-2.1 1.2L4.8 5l-2 3.5 1.9 1.8v2.4l-1.9 1.8 2 3.5 2.5-.7 2.1 1.2.6 2.5h4l.6-2.5 2.1-1.2 2.5.7 2-3.5-1.9-1.8v-2.4l1.9-1.8-2-3.5-2.5.7-2.1-1.2L14 2z"/><circle cx="12" cy="11.5" r="3"/>',submit:'<path d="M5 3h10l4 4v7M14 3v5h5M5 3v18h7M17 14v8M13 18l4-4 4 4"/>',copy:'<rect x="8" y="8" width="12" height="13" rx="1"/><path d="M16 8V3H4v13h4"/>'};
  return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.problem}</svg>`;
}
const ORIGINAL_PROBLEM_URL = 'https://www.luogu.com.cn/problem/P4899';

const railItems = [
  {label: '首页', icon: 'home', page: 'lobby'},
  {label: '题库与我的房间', icon: 'problem', page: 'room'},
  {label: '网校', icon: 'school', href: 'https://class.luogu.com.cn/'},
  {label: '训练题单', icon: 'training', href: 'https://www.luogu.com.cn/training/list'},
  {label: '比赛', icon: 'contest', href: 'https://www.luogu.com.cn/contest/list'},
  {label: '对局记录', icon: 'record', page: 'history'},
  {label: '讨论区', icon: 'forum', href: 'https://www.luogu.com.cn/discuss', divider: true},
  {label: '文章广场', icon: 'article', href: 'https://www.luogu.com.cn/article'},
];

function railControl(item) {
  const contents = `<span class="lg-rail-icon">${uiIcon(item.icon)}</span><small>${item.label}</small>`;
  if (item.href) {
    const label = '前往洛谷' + item.label;
    return `${item.divider ? '<hr class="lg-rail-divider">' : ''}<a href="${item.href}" target="_blank" rel="noopener noreferrer" aria-label="${label}" title="${label}">${contents}</a>`;
  }
  return `<button data-page="${item.page}" class="${state.page === item.page ? 'active' : ''}" aria-label="${item.label}" title="${item.label}">${contents}</button>`;
}

function shell(content) {
  return `<aside class="lg-rail" aria-label="主导航">${railItems.map(railControl).join('')}</aside>
    <header class="lg-topbar">
      <button class="lg-topbar-brand" data-page="lobby" aria-label="题目首页"><img src="./assets/luogu.ico" alt="洛谷" width="36" height="36"></button>
      <div class="lg-breadcrumb"><button class="link-button" data-page="lobby">题目列表</button><span aria-hidden="true">/</span><span>P4899</span></div>
      <div class="lg-topbar-tools">
        <a href="https://www.luogu.com.cn/problem/list" target="_blank" rel="noopener noreferrer" aria-label="在洛谷搜索题目" title="在洛谷搜索题目">${uiIcon('search')}</a>
        <button data-page="rules" aria-label="游戏规则" title="游戏规则">${uiIcon('rules')}</button>
        <button data-do="settings" aria-label="联机设置" title="联机设置">${uiIcon('adjust')}</button>
        <button class="account" data-do="profile" aria-label="玩家昵称：${escape(state.name)}" title="${escape(state.name)}"><span class="lg-profile-avatar">${escape(state.name.slice(0,1))}</span></button>
      </div>
    </header>
    <div class="lg-page">${connectionBanner()}${content}<footer class="footer">P4899 · [IOI 2018] werewolf 狼人 <button class="link-button" data-page="rules">规则说明</button></footer></div>`;
}

function historyTable(list,empty='暂无已结束的对局'){return `<div class="table-wrap"><table class="table"><thead><tr><th>对局</th><th>结果</th><th>天数</th><th>结束时间</th></tr></thead><tbody>${list.length?list.map(g=>`<tr><td><button class="link-button history-link" data-history="${escape(g.code)}">#${escape(g.code)}</button>${g.demo?' <small class="muted">试玩</small>':''}</td><td><span class="badge ${resultTone(g)}">${escape(resultLabel(g))}</span></td><td>${escape(g.round)}</td><td>${formatTime(g.endedAt)}</td></tr>`).join(''):`<tr><td colspan="4" class="empty-row">${empty}</td></tr>`}</tbody></table></div>`;}
const nightLabels={thief:'盗贼行动',cupid:'丘比特行动',lonelyGirl:'孤独少女行动',nightmare:'噩梦之影行动',magician:'魔术师行动',miracleMerchant:'奇迹商人行动',dreamer:'摄梦人行动',guard:'守卫行动',wolf:'狼人行动',wolfBeauty:'狼美人行动',witch:'女巫行动',seer:'预言家行动',demonHunter:'猎魔人行动',gravekeeper:'守墓人行动',luckySkill:'幸运儿行动',gargoyle:'石像鬼行动',mirrorGirl:'魔镜少女行动',crow:'乌鸦行动',pureWhiteGirl:'纯白之女行动',wolfShaman:'狼巫行动',mechanicalWolf:'机械狼学习行动',mechanicalGuard:'机械狼守护行动',mechanicalSkill:'机械狼技能行动'};
const NIGHT_PHASES=['night',...Object.keys(nightLabels)];
const currentNightAction=g=>NIGHT_PHASES.includes(g?.phase)&&Object.hasOwn(nightLabels,g?.action?.type)?g.action:null;
const giftLabels={seer:'查验',poison:'毒药',guard:'守护'};
const giftDescriptions={seer:'选择一名其他存活玩家，私下获知其查验结果。',poison:'选择一名存活玩家使用一次毒药。',guard:'选择一名存活玩家，使其当夜受到守护。'};
const isVoting = g => ['vote','sheriff_vote'].includes(g?.phase);
const selfSaveLabels = {none:'不能自救',first:'仅第一晚被刀可以自救',always:'可以自救'};
const CODE_LANGUAGES=[['cpp14','C++14'],['cpp17','C++17'],['cpp20','C++20'],['c','C'],['python3','Python 3'],['java17','Java 17'],['rust','Rust'],['javascript','JavaScript']];
function syncActionKey(room){
  const g=room?.game,night=currentNightAction(g);
  const key=g?JSON.stringify([state.apiBase,state.player?.id,room.code,room.createdAt,g.round,g.phase,g.myRole,g.action?.type,g.action?.skill,g.action?.canSecondTarget,g.currentSpeakerId,night?.deadline??g.deadline,night?.selected]):'';
  if(state.actionKey!==key){state.actionKey=key;state.target=night?.selected?.targetId??null;state.secondTarget=night?.selected?.secondTargetId??null;state.actionChoice=night?.selected?.choice??null;state.cardId=night?.selected?.cardId??null;if(state.skill){const submitted=state.skill.submitting;closeModal();if(!submitted)toast('阶段已变化，请重新选择技能目标');}}
}
function gameArea(room, awayNotice) {
  const open = state.gameAreaOpen;
  return `<div class="lg-game-fold">
    <button type="button" id="toggle-game-area" class="lg-game-disclosure"
      data-do="toggle-game-area" aria-expanded="${open}" aria-controls="game-area-content">
      <svg class="lg-callout-info-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="8" cy="8" r="8" fill="currentColor"/>
        <g fill="white"><circle cx="8" cy="4.9" r="1.1"/><path d="M6.4 7h2.7v3.8h.9V12H6.3v-1.2h.9V8.2h-.8z"/></g>
      </svg>
      <span>题目背景</span>
      <svg class="lg-callout-caret" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <path fill="currentColor" d="M6 3.5a1 1 0 0 1 1.7-.7l4.5 4.5a1 1 0 0 1 0 1.4l-4.5 4.5a1 1 0 0 1-1.7-.7z"/>
      </svg>
    </button>
    <div id="game-area-content" class="lg-game-content"${open ? '' : ' hidden'}>${open ? awayNotice + (room ? roomBackground(room) : lobbyBackground()) : ''}</div>
  </div>`;
}
function problemPage(room){
  syncActionKey(room);
  const scope = JSON.stringify([state.apiBase, state.player?.id, Boolean(state.replay), room?.code,
    Boolean(room?.isSpectator), Boolean(room?.game), room?.game?.phase === 'finished', personalRole(room), room?.game?.myTeam]);
  if (scope !== state.identityScope) {
    state.sidebar.tags = false;
    state.identityScope = scope;
  }
  const awayNotice = room&&!state.replay&&room.game?.myAfk&&room.game.phase!=='finished'?'<div class="alert warning">你已被判定为挂机。 <button class="btn primary small" data-do="return">回到游戏</button></div>':'';
  return `<header class="lg-problem-header"><h1>${escape(PROBLEM_TITLE)}</h1><div class="lg-problem-stats"><span class="lg-stat"><span>提交</span><strong>5.29k</strong></span><span class="lg-stat"><span>通过</span><strong>2.59k</strong></span><span class="lg-stat"><span>时间限制</span><strong>4.00s</strong></span><span class="lg-stat"><span>内存限制</span><strong>537.00MB</strong></span></div></header>
  ${state.problemTab === 'submit' ? awayNotice : ''}
  <nav class="lg-problem-tabs" aria-label="题目页签"><button class="${state.problemTab==='description'?'active':''}" data-problem-tab="description" aria-pressed="${state.problemTab==='description'}">题目描述</button><button class="${state.problemTab==='submit'?'active':''}" data-problem-tab="submit" aria-pressed="${state.problemTab==='submit'}">提交答案</button><span class="lg-header-tools"><button type="button" data-do="copy-problem">复制题目链接</button><a href="${ORIGINAL_PROBLEM_URL}" target="_blank" rel="noopener noreferrer" title="前往洛谷 P4899 原题">查看原题</a></span></nav>
  <div class="lg-layout"><main class="lg-main">${state.problemTab==='submit'?submissionView(room):`<section class="lg-card lg-background"><h2>题目背景</h2><p class="lg-background-intro">本题为交互题，但在此请提交<strong>完整程序</strong>。</p>${gameArea(room, awayNotice)}</section><article class="lg-card lg-statement lg-statement-connected">${PROBLEM_CONTENT_HTML}</article>`}</main><aside class="lg-sidebar">${problemMeta()}${tagsPanel(room)}${discussionPanel(room)}${recommendationsPanel()}${sidebarAd()}</aside></div>`;
}

function problemMeta() {
  return `<section class="lg-card lg-problem-meta">
    <div class="lg-meta-row"><span>题目编号</span><strong>P4899</strong></div>
    <div class="lg-meta-row"><span>提供者</span><a class="lg-provider" href="https://www.luogu.com.cn/user/50167" target="_blank" rel="noopener noreferrer">Imagine</a></div>
    <div class="lg-meta-row"><span>难度</span><strong class="lg-difficulty">省选/NOI−</strong></div>
    <div class="lg-meta-row"><span>历史分数</span><span>暂无</span></div>
    <div class="lg-reference-links">
      <button class="link-button" data-page="history">${uiIcon('history')}<span>提交记录</span></button>
      <a href="https://www.luogu.com.cn/problem/solution/P4899" target="_blank" rel="noopener noreferrer">${uiIcon('rules')}<span>查看题解</span></a>
      <a href="https://www.luogu.com.cn/ticket?type=problem.general&amp;related=P4899" target="_blank" rel="noopener noreferrer">${uiIcon('problem')}<span>题目反馈</span></a>
    </div></section>`;
}

function sideSection(key, cssClass, title, show, hide, body, preview = '') {
  const open = state.sidebar[key];
  const controls = `data-sidebar-toggle="${key}" aria-expanded="${open}" aria-controls="sidebar-${key}"`;
  return `<section class="lg-card lg-side-section ${cssClass}">
    <div class="lg-side-heading"><h3><button type="button" class="lg-side-title" id="heading-${key}" ${controls}>${title}</button></h3></div>
    ${preview}
    <div class="lg-side-content" id="sidebar-${key}"${open ? '' : ' hidden'}>${open ? body() : ''}</div>
    <button type="button" class="lg-disclosure" id="toggle-${key}" ${controls}><span class="lg-disclosure-arrow" aria-hidden="true"></span>${open ? hide : show}</button>
  </section>`;
}

function personalRole(room) {
  const game = room?.game;
  if (!game || state.replay || room.isSpectator || game.phase === 'finished' || !Object.hasOwn(ROLE_INFO, game.myRole)) return null;
  return game.players.some(p => p.id === state.player?.id && p.alive !== false) ? game.myRole : null;
}

function identityPanel(room) {
  const role = personalRole(room);
  if (!role) return '';
  const game = room.game,team=personalTeam(game),tone=roleTone(role);
  const skills = [
    game.canDuel ? '<button class="btn danger small" data-do="duel">骑士决斗</button>' : '',
    game.canExplode ? `<button class="btn danger small" data-do="explode">${game.myRole === 'whiteWolfKing' ? '白狼王自爆带人' : game.myRole === 'bloodMoonApostle' ? '血月使徒自爆' : '狼人自爆'}</button>` : '',
  ].join('');
  return `<div class="lg-personal-role"><div class="lg-tags"><span class="lg-identity-tag ${tone==='god'?'good':tone}">你的身份：${escape(ROLE_INFO[role].name)}</span>${team?`<span class="badge ${team}">${teamLabels[team]}阵营</span>`:''}</div>
    <p class="small">${escape(ROLE_INFO[role].description)}</p>${privateInfo(game,hasWolfView(room))}
    ${skills ? `<div class="controls">${skills}</div>` : ''}</div>`;
}

function roomRuleTags(room) {
  const config = room.game?.config ?? room.config;
  const rules = [config.victory === 'all' ? '屠城' : '屠边', config.sheriff ? '开启上警' : '关闭上警',
    config.shuffleSeats ? '随机座位' : '固定座位', '女巫' + selfSaveLabels[config.witchSelfSave ?? 'first']];
  if (room.visibility) rules.push(room.visibility === 'private' ? '私密房间' : '公开房间');
  if(config.roles.thief)rules.push('盗贼备选：'+(config.thiefChoices||['villager','seer']).map(role=>ROLE_INFO[role]?.name||role).join('、')+'（不占座）');
  const timers = [`狼队行动 ${config.nightSeconds} 秒`, `其它行动 ${config.otherNightSeconds ?? 30} 秒`, `每人发言 ${config.daySeconds} 秒`];
  return `<div class="lg-tags lg-room-tags" role="group" aria-label="房间配置"><span class="lg-count-tag">${escape(size(config))} 人</span>${roleTags(config)}
    ${rules.map(label => `<span class="lg-rule-tag">${escape(label)}</span>`).join('')}
    ${timers.map(label => `<span class="lg-time-tag">${escape(label)}</span>`).join('')}</div>`;
}

function tagsPanel(room) {
  const chips = '<div class="lg-tags"><span class="lg-tag-source">IOI</span><span class="lg-tag-year">2018</span><span class="lg-tag-feature">O2 优化</span></div>';
  if (!room) return `<section class="lg-card lg-side-section lg-problem-tags"><div class="lg-side-heading"><h3>标签</h3></div>${chips}</section>`;
  return sideSection('tags', 'lg-problem-tags', '标签', '显示房间标签', '收起房间标签', () => roomRuleTags(room) + identityPanel(room), chips);
}

function discussionPanel(room) {
  return sideSection('discussion', 'lg-discussion', '相关讨论', '查看讨论', '收起讨论', () => room
    ? chatPanel(room, 'public')
    : '<p class="muted small">加入房间后可在此发言。</p><button class="btn primary small" data-do="join-modal">输入房号加入</button>');
}

const recommendedProblems = [
  ['P3684', '[CERC2016] 机棚障碍 Hangar Hurdles'],
  ['P3302', '[SDOI2013] 森林'],
  ['P4768', '[NOI2018] 归程'],
  ['P4898', '[IOI 2018] seats 排座位'],
  ['P5055', '【模板】可持久化文艺平衡树'],
];
function recommendationsPanel() {
  return sideSection('recommendations', 'lg-recommendations', '推荐题目', '查看推荐', '收起推荐', () =>
    `<ul class="lg-rec-list">${recommendedProblems.map(([id, title]) =>
      `<li><a href="https://www.luogu.com.cn/problem/${id}" target="_blank" rel="noopener noreferrer">${id} ${title}</a></li>`).join('')}</ul>`);
}

function sidebarAd() {
  if (state.adDismissed) return '';
  return `<div class="lg-side-ad"><a href="https://help.luogu.com.cn/manual/luogu/commercial-contest" target="_blank" rel="noopener noreferrer"><img src="./assets/luogu-recommended.png" width="400" height="200" alt="洛谷推荐：商业比赛"></a><div class="lg-ad-caption"><span>洛谷推荐</span><button type="button" data-do="dismiss-ad" aria-label="关闭广告">×</button></div></div>`;
}

function membershipMenu(){
  if(state.replay||state.demo||!state.memberships.length||(state.memberships.length===1&&state.memberships[0].code===state.room?.code))return '';
  return `<label>切换房间 <select class="input" id="switch-room">${!state.room?'<option value="" selected disabled>选择房间</option>':''}${state.memberships.map(r=>`<option value="${escape(r.code)}" ${r.code===state.room?.code?'selected':''}>${escape(r.name)} #${escape(r.code)}</option>`).join('')}</select></label>`;
}
function lobby(){return problemPage(null);}
function lobbyBackground(){return `<div class="seats">${Array.from({length:12},(_,i)=>`<div class="seat empty"><span class="seat-number">${i+1}</span><div class="avatar">＋</div><div class="seat-name muted">等待加入</div></div>`).join('')}</div><div class="lg-game-toolbar">${membershipMenu()}<span class="small muted">12 人标准局 · 默认上警 · 6 位随机房号</span><button class="link-button" data-page="rules">玩法说明</button></div><div class="controls">${state.room?'<button class="btn primary" data-page="room">回到我的房间</button>':''}${!state.room||state.room.isSpectator?'<button class="btn primary" data-do="match">开始匹配</button>':''}<button class="btn secondary" data-do="create">自选配置开房</button><button class="btn secondary" data-do="join-modal">输入房号加入</button><button class="btn secondary" data-do="demo">本地试玩</button></div><p class="small muted">匹配满 12 人自动开局，自建房由房主在全员准备后开始。</p><details class="lg-public-rooms"><summary>公开房间 · ${state.rooms.length} 个</summary><div class="lg-game-toolbar"><button class="link-button" data-do="refresh">刷新房间</button></div><div class="table-wrap"><table class="table"><thead><tr><th>房号</th><th>房间名</th><th>人数</th><th></th></tr></thead><tbody>${state.rooms.length?state.rooms.map(r=>`<tr><td>${escape(r.code)}</td><td>${escape(r.name)}</td><td>${r.playerCount} / ${r.capacity}</td><td><button class="btn primary small" data-join="${escape(r.code)}">加入</button></td></tr>`).join(''):'<tr><td colspan="4" class="empty-row">暂无等待中的公开房间</td></tr>'}</tbody></table></div></details><details class="lg-public-rooms"><summary>胜场榜</summary><div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>玩家</th><th>胜 / 局</th><th>胜率</th></tr></thead><tbody>${state.standings.length?state.standings.slice(0,20).map((p,i)=>`<tr><td>${i+1}</td><td>${escape(p.name)}</td><td>${p.wins} / ${p.games}</td><td>${(p.games?p.wins/p.games*100:0).toFixed(1)}%</td></tr>`).join(''):'<tr><td colspan="4" class="empty-row">完成第一局后生成战绩</td></tr>'}</tbody></table></div></details>`;}
function roomView(){return problemPage(state.replay||state.room);}
function availableTarget(g,id){
  if(state.replay||state.room?.isSpectator||!g?.actionable||(currentNightAction(g)&&g.privateInfo?.blockedReason)||(g.submitted&&!isVoting(g)&&!currentNightAction(g))||!g.action?.targets?.some(p=>p.id===id))return false;
  if(isVoting(g)){
    const p=g.players.find(p=>p.id===id);
    return Boolean(p&&p.id!==state.player?.id&&p.alive!==false&&!p.foolRevealed&&!p.whiteCatRevealed);
  }
  return true;
}
const hasPairedTargets = action => ['magician','cupid'].includes(action?.type);
function selectableCards(action){
  const cards=action?.cards||[],wolfRequired=cards.some(card=>isWolfRole(card.role));
  return cards.filter(card=>card.allowed!==false&&(!wolfRequired||isWolfRole(card.role)));
}
function availableCard(g,id){
  if(state.replay||state.room?.isSpectator||!g?.actionable||g.privateInfo?.blockedReason||currentNightAction(g)?.type!=='thief')return false;
  return selectableCards(g.action).some(card=>card.id===id);
}
function selectTarget(id){
  const g=state.room?.game;if(!availableTarget(g,id))return false;syncActionKey(state.room);
  if(hasPairedTargets(currentNightAction(g))){
    if(state.target===id){state.target=state.secondTarget;state.secondTarget=null;}
    else if(state.secondTarget===id)state.secondTarget=null;
    else if(!state.target)state.target=id;
    else if(!state.secondTarget)state.secondTarget=id;
    else{toast('已选择两名玩家，请先取消一个目标');return false;}
  }else state.target=id;
  render();return true;
}
function validActionSelection(g){
  if(g.action?.type==='thief')return availableCard(g,state.cardId);
  if(!availableTarget(g,state.target))return false;
  if(hasPairedTargets(g.action))return state.secondTarget!==state.target&&availableTarget(g,state.secondTarget);
  if(g.action.canSecondTarget&&state.secondTarget!==null)return availableTarget(g,state.secondTarget);
  if(g.action.type==='miracleMerchant')return Object.hasOwn(giftLabels,state.actionChoice)&&g.action.choices?.includes(state.actionChoice);
  return true;
}
function playerStatus(p,game,ready){
  if(!game)return ready?'<span class="badge good">已准备</span>':'未准备';
  const labels=[];
  if(p.alive===false)labels.push('<span class="badge villager">出局</span>');
  if(p.afk)labels.push('<span class="badge afk">挂机</span>');
  if(p.alive!==false&&p.whiteCatRevealed)labels.push('<span class="badge villager">延命中</span>');
  if(p.alive!==false&&p.id===game.currentSpeakerId)labels.push('<span class="badge good">正在发言</span>');
  if(game.phase==='finished'&&game.winnerIds?.includes(p.id))labels.push(`<span class="badge ${resultTone(game)}">胜者</span>`);
  if(game.phase==='finished'&&p.originalRole&&p.originalRole!==p.role)labels.push(`<span class="small">原身份：${escape(ROLE_INFO[p.originalRole]?.name||p.originalRole)}</span>`);
  if(game.phase==='finished'&&p.learnedRole)labels.push(`<span class="small">已学身份：${escape(ROLE_INFO[p.learnedRole]?.name||p.learnedRole)}</span>`);
  return labels.join(' ')||'存活';
}
function phaseClock(g){
  if(!g?.deadline)return '';
  const timer=at=>`<strong class="timer" data-deadline="${at}"></strong>`;
  if(g.phase==='night'&&g.nightStages?.length>1){
    const groups=new Map();
    for(const stage of g.nightStages){
      if(!groups.has(stage.deadline))groups.set(stage.deadline,[]);
      groups.get(stage.deadline).push(stage.label);
    }
    return `<div class="controls" aria-label="各阶段剩余时间">${[...groups].map(([deadline,labels])=>`<span>${escape(labels.join('·'))} ${timer(deadline)}</span>`).join('')}</div>`;
  }
  return timer(g.deadline);
}
function hasWolfView(room){
  const g=room?.game,info=g?.privateInfo;
  return !state.replay&&!room?.isSpectator&&g?.phase!=='finished'&&isWolfRole(g?.myRole)&&
    (Array.isArray(info?.wolfHistory)||Array.isArray(info?.wolfTeammates))&&
    g.players.some(p=>p.id===state.player?.id&&p.alive!==false);
}
function canReadWolfChannel(room){
  if(!hasWolfView(room))return false;
  const g=room.game;
  return g.canReadWolfChat??(g.myRole!=='hiddenWolf');
}
function canReadWolfHistory(room){
  if(!hasWolfView(room))return false;
  const g=room.game;
  return g.canReadWolfHistory??(g.myRole!=='hiddenWolf');
}
function runoffPlayerIds(game) {
  if (game?.runoff && ['discussion', 'vote'].includes(game.phase)) return game.voteTargets ?? [];
  if (game?.sheriffRunoff && ['sheriff_speech', 'sheriff_vote'].includes(game.phase)) {
    return (game.sheriffCandidates ?? []).map(candidate => candidate.id);
  }
  return [];
}
function canManageWaitingRoom(room){
  return Boolean(room?.canKick === true && !state.demo && !state.replay && !room.game && !room.isSpectator && state.player?.id && room.hostId === state.player.id);
}
function kickScope(room=state.room){return JSON.stringify([state.apiBase,state.player?.id,room?.code,room?.createdAt]);}
function kickTarget(pending=state.kick){
  const room=state.room;
  if(!pending||state.page!=='room'||pending.scope!==kickScope(room)||!canManageWaitingRoom(room)||pending.targetId===state.player.id)return null;
  return [...room.players,...(room.spectators||[])].find(player=>player.id===pending.targetId)||null;
}
function kickButton(room,player){
  if(!canManageWaitingRoom(room)||player.id===state.player.id)return '';
  return `<button type="button" class="link-button small kick-member" data-kick="${escape(player.id)}" data-kick-room="${escape(room.code)}" aria-label="踢出 ${escape(player.name)}">踢出</button>`;
}
function spectatorControls(room){
  const spectators=room.spectators||[];
  if(!canManageWaitingRoom(room)||!spectators.length)return '';
  return `<div class="waiting-spectators"><strong>观众（${spectators.length}）</strong><ul>${spectators.map(player=>`<li><span>${escape(player.name)}</span>${kickButton(room,player)}</li>`).join('')}</ul></div>`;
}
function kickModal(targetId,code){
  const pending={targetId,code,scope:kickScope(),submitting:false},target=kickTarget(pending);
  if(code!==state.room?.code||!target)throw new Error('房间状态已变化，请重新选择要移出的成员');
  closeModal();state.kick=pending;
  modal('踢出成员',`<p>确定将 <strong>${escape(target.name)}</strong> 移出当前房间吗？</p><p class="small muted">对方可以重新加入。</p><div class="controls"><button type="button" class="btn secondary" data-do="close-modal">取消</button><button type="button" class="btn primary" data-do="confirm-kick">确认踢出</button></div>`);
}
async function confirmKick(){
  const pending=state.kick,target=kickTarget(pending);
  if(!target){if(state.kick===pending)closeModal();throw new Error('房间状态已变化，请重新选择要移出的成员');}
  if(pending.submitting)return;
  pending.submitting=true;
  try{
    await mutation('/api/kick',{targetId:pending.targetId});
    if(state.kick===pending)closeModal();
    if(state.page==='room'&&kickScope()===pending.scope)toast(`已将 ${target.name} 移出房间`);
  }catch(error){if(state.kick===pending)pending.submitting=false;throw error;}
}
function roomBackground(room){
  const game=room.game,myId=state.player?.id,me=room.players.find(p=>p.id===myId),host=room.hostId===myId;
  const players=game?.players||room.players,capacity=size(room.config),current=game?.players.find(p=>p.id===game.currentSpeakerId),voting=isVoting(game),wolfView=hasWolfView(room);
  const tiedIds = runoffPlayerIds(game);
  return `<div class="lg-game-toolbar"><strong>${state.replay?'对局回放':'房间'} #${escape(room.code)}</strong>${membershipMenu()}<div><button class="link-button" data-page="lobby">大厅</button> · <button class="link-button" data-page="history">对局历史</button></div></div>${state.demo&&!state.replay?'<div class="alert warning">本地试玩 · 其余座位为随机行动的电脑玩家。</div>':''}
  <div class="room-status"><div><strong class="status-title${game?.phase==='finished'?' result-'+resultTone(game):''}">${game?game.phase==='finished'?escape(resultLabel(game)):`第 ${game.round} ${NIGHT_PHASES.includes(game.phase)?'夜':'天'} · ${escape(game.phaseLabel)}`:room.matchmaking?'匹配中，等待玩家加入':'等待玩家准备'}</strong><p class="status-detail">${game?game.phase==='finished'?'游戏结束，所有身份与记录已公开。'+winnerSummary(game):current?`当前由 ${current.seat} 号 ${escape(current.name)} ${game.phase==='lastwords'?'发表遗言':'发言'}。`:voting?(game.actionable?'点击头像投票，截止前可以改投或弃权。':'等待本轮投票截止。'):NIGHT_PHASES.includes(game.phase)?'夜间行动请打开「提交答案 → 提交文件」。':'可展开「标签」查看身份和技能。':`${escape(room.name)} · ${room.players.length} / ${capacity} 人 · ${room.visibility==='private'?'私密房间':'公开房间'}`}</p></div>${game?.deadline?phaseClock(game):!game?`<div class="controls"><button class="btn secondary small" data-do="copy-room">复制房号</button><button class="btn primary small" data-do="copy-invite">复制邀请链接</button></div>`:''}</div>
  ${typeof game?.bearResult?.roared==='boolean'?`<div class="alert info">第 ${escape(game.bearResult.round)} 天熊讯：${game.bearResult.roared?'熊咆哮了。':'熊没有咆哮。'}</div>`:''}
  <div class="seats">${Array.from({length:capacity},(_,i)=>{
    const p=players.find(x=>x.seat===i+1);if(!p)return `<div class="seat empty"><span class="seat-number">${i+1}</span>${!game&&!state.replay?`<button type="button" class="avatar lg-seat-button" data-seat="${i+1}" aria-label="${me?'换到':'加入'} ${i+1} 号座位">＋</button>`:'<div class="avatar">＋</div>'}<div class="seat-name muted">等待加入</div></div>`;
    const ready=room.players.find(x=>x.id===p.id)?.ready,selectable=voting&&availableTarget(game,p.id),selected=selectable&&game.submitted&&game.myVoteTargetId===p.id;
    const tied = p.alive !== false && tiedIds.includes(p.id);
    const publicRole=game&&(p.publicRole||(game.phase==='finished'?p.role:null));
    const teamRole=!publicRole&&wolfView&&p.id!==myId&&isWolfRole(p.role)?p.role:null;
    const publicTeam=visiblePlayerTeam(game,p);
    const visibleRole=publicRole||(p.id===myId&&state.sidebar.tags?personalRole(room):null);
    const visibleTone=visibleRole?roleTone(visibleRole):null;
    const avatarTeam=publicTeam||(visibleTone==='god'?'good':visibleTone);
    const roleBadge=publicRole?`<span class="seat-role" aria-label="公开身份：${escape(ROLE_INFO[publicRole]?.name||publicRole)}">${badge(publicRole)}</span>`:
      teamRole?`<span class="seat-role team-role" role="img" aria-label="仅狼队可见：${escape(ROLE_INFO[teamRole].name)}" title="仅狼队可见">${badge(teamRole)}</span>`:'';

    return `<div class="seat ${p.id===myId?'me':''} ${p.alive===false?'dead':''} ${p.id===game?.currentSpeakerId?'speaking':''} ${selected?'selected':''}${tied?' tied':''}"><span class="seat-number">${p.seat}</span>${roleBadge}<button type="button" class="avatar lg-seat-button ${selected?'selected':''}${avatarTeam?' team-'+avatarTeam:''}" style="--avatar-hue:${(p.seat*47)%360}" ${selectable?`data-target="${escape(p.id)}"`:'disabled'} aria-label="${selectable?'选择投票目标：':''}${p.seat} 号 ${escape(p.name)}" aria-pressed="${selected}">${escape(p.name.slice(0,1))}</button><div class="seat-name">${escape(p.name)}${p.id===myId?'（你）':''}</div><div class="seat-status">${playerStatus(p,game,ready)}${tied?' <span class="badge tie-badge">平票 PK</span>':''}${p.id===game?.sheriffId?' <span class="badge sheriff">警长</span>':''}${p.foolRevealed?' <span class="badge villager">已翻牌 · 无投票权</span>':''}${p.id===room.hostId&&!game?' · 房主':''}</div>${kickButton(room,p)}</div>`;
  }).join('')}</div>${spectatorControls(room)}${game?sheriffPanel(game):''}
  ${game?'':'<button type="button" class="link-button small" data-do="view-room-tags" aria-controls="sidebar-tags">查看本房规则</button>'}
  ${!game?`<div class="controls">${room.isSpectator?'':room.matchmaking?'<span class="queue-count">满员后自动开始</span>':`<button class="btn ${me?.ready?'secondary':'primary'}" data-do="ready">${me?.ready?'取消准备':'准备'}</button>${host?`<button class="btn primary" data-do="start" ${room.players.length<capacity||room.players.some(p=>!p.ready)?'disabled':''}>开始游戏</button>`:''}`}${room.isSpectator?'':'<button class="btn secondary" data-do="observe">加入观战席</button>'}<button class="btn secondary" data-do="leave">${room.matchmaking&&!room.isSpectator?'取消匹配':'离开房间'}</button></div>`:state.replay?'<div class="controls"><button class="btn secondary" data-do="night-actions">查看夜间记录</button></div>':game.phase==='finished'?`<div class="controls"><button class="btn primary" data-do="leave">返回大厅</button><button class="btn secondary" data-do="night-actions">查看夜间记录</button></div>`:`${NIGHT_PHASES.includes(game.phase)?'<div class="action-panel"><button class="btn primary" data-do="night-actions">提交答案 → 提交文件</button><p class="small muted">展开「标签」可查看你的身份。</p></div>':actionPanel(game)}<div class="controls">${room.isSpectator?'<button class="btn secondary small" data-do="leave">离开房间</button>':''}${game.canWithdraw?'<button class="btn secondary small" data-do="withdraw">退出竞选（退水）</button>':''}${state.demo?'<button class="btn secondary small" data-do="demo-next">跳到本阶段结算</button><button class="btn secondary small" data-do="leave">退出试玩</button>':''}</div>`}`;
}
function submissionView(room){return `<section class="lg-card lg-submission"><nav class="lg-submit-tabs" aria-label="提交方式"><button class="${state.submitTab==='code'?'active':''}" data-submit-tab="code" aria-pressed="${state.submitTab==='code'}">提交代码</button><button class="${state.submitTab==='file'?'active':''}" data-submit-tab="file" aria-pressed="${state.submitTab==='file'}">提交文件</button></nav>${state.submitTab==='file'?nightActions(room):codeEditor()}</section>`;}
function codeLineNumbers(code){return Array.from({length:code.split('\n').length},(_,i)=>i+1).join('\n');}
function syncCodeGutter(editor){
  if(!editor)return;
  const gutter=document.getElementById('code-line-numbers');
  if(gutter){gutter.textContent=codeLineNumbers(editor.value);gutter.scrollTop=editor.scrollTop||0;}
  const currentLine=editor.value.slice(0,editor.selectionStart||0).split('\n').length;
  editor.style?.setProperty?.('--editor-current-line',String(currentLine));
  editor.style?.setProperty?.('--editor-scroll-top',`${editor.scrollTop||0}px`);
}
function codeEditor(){return `<div class="lg-code-editor"><div class="lg-code-toolbar"><label for="code-language">语言 <select class="input" id="code-language">${CODE_LANGUAGES.map(([id,name])=>`<option value="${id}" ${state.codeLanguage===id?'selected':''}>${name}</option>`).join('')}</select></label><button class="btn secondary small" data-do="copy-code">${uiIcon('copy')}复制代码</button></div><div class="lg-editor-surface lg-editor-frame"><pre id="code-line-numbers" class="lg-code-gutter lg-line-numbers" aria-hidden="true">${codeLineNumbers(state.codeDraft)}</pre><textarea id="code-editor" class="input" aria-label="代码编辑器" rows="20" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" placeholder="在此输入代码…">${escape(state.codeDraft)}</textarea></div><div class="lg-editor-status"><span>代码已保存在此浏览器</span><span id="code-count">${state.codeDraft.length} 字符</span></div><div class="controls"><button type="button" class="btn primary" data-do="code-submit">提交评测</button></div></div>`;}

function wolfHistoryPanel(g){
  const history=g.privateInfo?.wolfHistory;
  if(!Array.isArray(history))return '';
  const playerName=id=>{
    const p=g.players.find(player=>player.id===id);
    return p?`${escape(p.seat)} 号 ${escape(p.name)}`:'座位未知';
  };
  const target=id=>id==null?'空刀':playerName(id);
  const nights=history.map(night=>{
    const ballots=Array.isArray(night.ballots)?night.ballots.map(v=>`<li>${playerName(v.playerId)} → ${target(v.targetId)}</li>`).join(''):null;
    const extra=night.extraAttacks?.length?`<p>额外一刀：${night.extraAttacks.map(attack=>`${playerName(attack.playerId)} → ${target(attack.targetId)}`).join('；')}</p>`:'';
    return `<li><strong>第 ${escape(night.round)} 夜</strong> · 最终刀口：${target(night.targetId)}
      ${ballots===null?'<p class="small muted">本夜未保存逐人记录。</p>':ballots?`<ul>${ballots}</ul>`:''}${extra}</li>`;
  }).join('');
  return `<section class="card wolf-history"><div class="card-header"><strong>狼队行动记录</strong></div>
    <div class="card-body">${nights?`<ol>${nights}</ol>`:'<p class="muted small">暂无已结算的夜间行动。</p>'}</div></section>`;
}
function nightActions(room){
  const g=room?.game;
  if(!room)return `<div class="action-panel"><p>加入房间后，可在这里进行夜间行动。</p><button class="btn primary" data-do="join-modal">输入房号加入</button></div>`;
  const night=NIGHT_PHASES.includes(g?.phase),finished=g?.phase==='finished',wolfView=hasWolfView(room);
  const showWolfChat=canReadWolfChannel(room)||(finished&&!room.isSpectator);
  return `<div class="lg-night-actions"><div class="lg-game-toolbar"><strong>房间 #${escape(room.code)} · ${g?escape(g.phaseLabel):'等待开始'}</strong>${phaseClock(g)}</div>
    ${personalRole(room)?privateInfo(g,wolfView):''}
    ${night&&!state.replay?actionPanel(g):`<div class="action-panel"><p>${finished?'对局已结束，夜间行动记录与队内发言已公开。':g?'当前为白天阶段，请返回题目背景操作。':'游戏开始后，夜间行动会显示在这里。'}</p></div>`}
    ${showWolfChat?chatPanel(room,'wolf'):''}${canReadWolfHistory(room)&&(!night||g.privateInfo?.wolfHistory?.length)?wolfHistoryPanel(g):''}
    <div class="controls"><button class="btn secondary" data-problem-tab="description">返回题目背景</button>${night&&state.demo&&!state.replay?'<button class="btn secondary small" data-do="demo-next">跳到本阶段结算</button>':''}</div></div>`;
}

function captureCodeEditor(){
  const editor=document.getElementById('code-editor');if(!editor)return;
  state.codeDraft=editor.value;storage.set('codeDraft',state.codeDraft);
  state.codeSelection={start:editor.selectionStart??0,end:editor.selectionEnd??0,top:editor.scrollTop||0,left:editor.scrollLeft||0};
}
const sampleCopyTimers = new Map();
function setSampleCopyStatus(button, id, copied) {
  clearTimeout(sampleCopyTimers.get(id));
  sampleCopyTimers.delete(id);
  const label = copied ? '复制成功' : '复制';
  button.textContent = label;
  const current = document.getElementById(id);
  if (current && current !== button) current.textContent = label;
  if (!copied) return;
  const timer = setTimeout(() => {
    if (sampleCopyTimers.get(id) !== timer) return;
    sampleCopyTimers.delete(id);
    const visible = document.getElementById(id) || button;
    visible.textContent = '复制';
  }, 1000);
  sampleCopyTimers.set(id, timer);
}

async function copySample(button) {
  const number = Number(button.dataset.sampleNumber);
  const part = button.dataset.samplePart;
  const sample = PROBLEM_SAMPLES[number - 1];
  if (!Number.isInteger(number) || !sample || !['input', 'output'].includes(part)) return;
  const text = sample[part];
  const id = `copy-sample-${part}-${number}`;
  const label = `${part === 'input' ? '输入' : '输出'}样例 #${number}`;
  try {
    await navigator.clipboard.writeText(text);
    setSampleCopyStatus(button, id, true);
    return;
  } catch {
    // A browser can allow a selection copy even when the Clipboard API is denied.
  }

  try {
    const code = button.closest('.problem-sample-block')?.querySelector('code');
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(code);
    selection.removeAllRanges();
    selection.addRange(range);
    if (selection.toString() === text && document.execCommand('copy')) {
      setSampleCopyStatus(button, id, true);
      return;
    }
  } catch {
    // The readonly field below also works when programmatic copying is unavailable.
  }

  setSampleCopyStatus(button, id, false);
  modal(`复制${label}`, `<label class="field"><span>请按 Ctrl+C、⌘C 或使用系统复制菜单</span><textarea id="sample-copy-text" class="input" rows="8" aria-label="${label}" readonly></textarea></label>`);
  const field = document.getElementById('sample-copy-text');
  if (field) {
    field.value = text;
    // Run after the modal's initial focus so keyboard users can copy immediately.
    setTimeout(() => { if (field.isConnected) { field.focus(); field.select(); } }, 0);
  }
}

async function copyCode(){
  captureCodeEditor();
  try{await navigator.clipboard.writeText(state.codeDraft);toast('代码已复制');}
  catch{const editor=document.getElementById('code-editor');if(!editor)return;editor.focus();editor.select();let copied=false;try{copied=Boolean(document.execCommand?.('copy'));}catch{}if(copied){editor.setSelectionRange(state.codeSelection.start,state.codeSelection.end);toast('代码已复制');}else toast('代码已选中，请按 Ctrl+C 或 ⌘C 复制');}
}

function personLabel(g,id){
  const p=g.players.find(player=>player.id===id);
  return p?`${escape(p.seat)} 号 ${escape(p.name)}`:'未选择';
}
function resultTeamLabel(team){return teamLabels[knownTeam(team)]||(team==null?'暂无结果':'未知阵营');}
function witchVictims(info){return Array.isArray(info?.nightVictims)?info.nightVictims:info?.nightVictim?[info.nightVictim]:[];}
function witchSaveTargets(g){
  if(g?.action?.type!=='witch'||!g.action.choices?.includes('save')||g.privateInfo?.potions?.save===false)return [];
  return Array.isArray(g.action.saveTargets)?g.action.saveTargets:witchVictims(g.privateInfo);
}
function investigationLabel(result){
  if(result.kind==='role')return '身份：'+badge(result.role||'未知');
  return result.team==='third'?'<span class="badge third">第三方</span>':resultTeamLabel(result.team);
}
function relationshipsPanel(info){
  const labels={lover:'你的恋人',cupid:'你连接的恋人',admiration:'你的崇拜对象'};
  return (info.relationships||[]).filter(relation=>Object.hasOwn(labels,relation.kind)).map(relation=>`<section class="lg-relationship-card"><strong>${labels[relation.kind]}</strong><p>${(relation.players||[]).map(p=>`${escape(p.seat)} 号 ${escape(p.name)}`).join('、')||'尚未确认'}</p>${relation.objectiveKnown===false?'<p class="small muted">关系不会公开对方的身份或阵营。</p>':''}</section>`).join('');
}
function learnedSkillDescription(role){
  if(isWolfRole(role))return '学习后的下一夜起，接管基础狼刀后可额外袭击一名目标，整局一次。';
  return {seer:'学习后的下一夜起，每夜可查验一名玩家的具体身份。',mirrorGirl:'学习后的下一夜起，每夜可查验一名玩家的具体身份。',witch:'学习后的下一夜起，可使用全局一瓶毒药，不获得解药。',guard:'学习后的下一夜起，可使用全局一次强盾，抵挡狼刀和毒药。',hunter:'学习当夜起获得出局开枪能力，不能开枪的死因与狼王相同。'}[role]||'只取得该身份伪装，不复制其主动或被动技能。';
}
function learnedSkillPanel(g){
  if(g.myRole!=='mechanicalWolf')return '';
  const learned=g.privateInfo?.learnedRole;
  return `<section class="lg-learned-skill"><strong>${learned?'学习对象身份：'+escape(ROLE_INFO[learned]?.name||learned):'机械狼学习规则'}</strong><p class="small">${learned?learnedSkillDescription(learned):'预言家或魔镜少女提供身份查验，女巫提供毒药，守卫提供一次强盾，猎人提供出局开枪，狼牌提供接刀后的一次额外袭击。其他角色只提供身份信息和伪装，不复制技能。'}</p><p class="small">${learned?'查验会显示所学身份，你的真实底牌仍是机械狼。':'学习机会整局一次；除猎人开枪外，获得的技能从下一夜起生效。'}</p></section>`;
}
function giftPanel(g){
  const gift=g.privateInfo?.gift;
  if(!gift||!Object.hasOwn(giftLabels,gift.kind))return '';
  return `<section class="lg-gift-card" aria-label="幸运儿技能"><strong>幸运儿技能 · ${giftLabels[gift.kind]}</strong>
    <span class="badge ${gift.used?'villager':'good'}">${gift.used?'已使用':'可用一次'}</span>
    <p class="small">${giftDescriptions[gift.kind]}${gift.used?'本局已使用。':'在「幸运儿行动」时段单独使用，也可留待之后使用。原身份与本职技能不变。'}</p></section>`;
}
function privateInfo(g,wolfView){
  const info=g.privateInfo||{},role=info.roleState||{};
  const reminders=[];
  if(role.previousTargetId)reminders.push(`上一夜目标：${personLabel(g,role.previousTargetId)}`);
  if(role.usedTargetIds?.length)reminders.push(`${g.myRole==='mirrorGirl'?'本局已查验':'本局已交换'}：${role.usedTargetIds.map(id=>personLabel(g,id)).join('、')}`);
  if(g.myRole==='miracleMerchant')reminders.push(`赠送机会：${role.used?'已使用':'尚未使用'}`);
  if(role.availableFromRound>g.round)reminders.push(`第 ${escape(role.availableFromRound)} 夜起可以发动技能`);
  if(['pureWhiteGirl','wolfShaman'].includes(g.myRole))reminders.push(g.round===1?'首夜查验只获得身份信息，不会验杀。':'从第二夜起可验杀，死亡在夜末统一结算；请按夜次查看查验记录，查到身份不代表目标已经出局。');
  if(g.myRole==='hiddenWolf')reminders.push(role.inheritedKnife?'已接刀，可以参与狼人袭击。':'尚未接刀；认识同伴，但不能读取狼队频道和刀口。');
  if(role.delayedDeath)reminders.push(g.myRole==='whiteCat'?`白猫延命已触发，将在${role.expiresAfterVoteRound!=null?'第 '+escape(role.expiresAfterVoteRound)+' 天起首次完成的':'下一次'}放逐投票结束后结算离场；若投票及连锁已分出胜负，则先结算胜负。`:'血月延命已触发，将在下一天结算死亡。');
  if(g.myRole==='mechanicalWolf'&&role.kind)reminders.push(`已学能力：${{seer:'身份查验',poison:'一次毒药',guard:'一次强盾',gun:'出局开枪',doubleKnife:'额外一刀',none:'身份伪装'}[role.kind]||'身份伪装'}${role.used?' · 一次性能力已使用':''}`);
  if(['gargoyle','mechanicalWolf'].includes(g.myRole)&&role.inheritedKnife)reminders.push('已接刀，可以参与狼人袭击和狼队交流。');
  if(g.myRole==='pufferfish'&&role.used)reminders.push('河豚技能已使用。');
  return `<div class="private-info">
    ${info.results?.length?`<div class="alert info">查验结果：${info.results.map(r=>`${r.round!=null?'第 '+escape(r.round)+' 夜 · ':''}${escape(r.seat)} 号 ${escape(r.name)} · ${investigationLabel(r)}`).join('；')}</div>`:''}
    ${info.graveResults?.length?`<div class="alert info">守墓结果：${info.graveResults.map(r=>`第 ${escape(r.round)} 天 · ${escape(r.seat)} 号 ${escape(r.name)} · ${resultTeamLabel(r.team)}`).join('；')}</div>`:g.myRole==='gravekeeper'?'<p class="small muted">暂无已放逐玩家的守墓结果。</p>':''}
    ${wolfView&&info.wolfTeammates?.length?`<p class="small muted">狼人同伴：${info.wolfTeammates.map(p=>`${escape(p.seat)} 号 ${escape(p.name)}`).join('、')}</p>`:''}
    ${wolfView&&(g.canReadWolfHistory??g.myRole!=='hiddenWolf')&&info.wolfVotes?.length?`<p class="small muted">队内选择：${info.wolfVotes.map(v=>`${personLabel(g,v.playerId)} → ${v.targetId?personLabel(g,v.targetId):'空刀'}${v.secondTargetId?'（额外一刀：'+personLabel(g,v.secondTargetId)+'）':''}`).join('；')}</p>`:''}
    ${info.potions?`<p class="small muted">解药：${info.potions.save?'可用':'已用'} · 毒药：${info.potions.poison?'可用':'已用'}${!info.blockedReason&&info.potions.save?(witchVictims(info).length?` · 今夜被袭击：${witchVictims(info).map(p=>`${escape(p.seat)} 号 ${escape(p.name)}`).join('、')}`:Array.isArray(info.nightVictims)||info.nightVictim===null?' · 今夜无人被刀':''):''}</p>`:''}
    ${reminders.map(text=>`<p class="small muted">${text}</p>`).join('')}
    ${info.skillMessages?.length?`<ul class="lg-skill-messages">${info.skillMessages.map(m=>`<li>第 ${escape(m.round)} 夜 · ${escape(m.text)}</li>`).join('')}</ul>`:''}
    ${learnedSkillPanel(g)}
    ${relationshipsPanel(info)}
    ${giftPanel(g)}</div>`;
}
function sheriffPanel(g){
  if(!g.config.sheriff)return '';
  const holder=g.players.find(p=>p.id===g.sheriffId),candidates=g.sheriffCandidates||[];
  const election=['sheriff_signup','sheriff_speech','sheriff_vote'].includes(g.phase),transfer=g.phase==='sheriff_transfer',pending=!g.sheriffElectionDone&&g.round===1&&NIGHT_PHASES.includes(g.phase);
  const title=transfer?'警徽移交中':holder?`警长：${holder.seat} 号 ${escape(holder.name)}`:election?'警长竞选'+(g.sheriffRunoff?' · 平票加赛':''):pending?'已开启上警':'当前无警长';
  const help=transfer?'原警长可将警徽交给一名有投票权的存活玩家，或选择撕毁；超时视为撕毁。':election?'竞选结束后公布首夜死讯。上警玩家发言，未报名的警下玩家投票；超时未操作视为放弃。':holder?'警长选择发言方向，放逐票计 1.5 票，常规白天最后发言。':pending?'首夜行动结束后开始竞选，竞选后公布首夜死讯。':'警徽流失后不再重新竞选。';
  return `<div class="sheriff-panel"><strong>${title}</strong><p class="small">${help}${candidates.length&&election?`<br>候选人：${candidates.map(p=>`${p.seat} 号 ${escape(p.name)}`).join('、')}`:''}</p></div>`;
}
function confirmedNightChoice(g){
  const action=currentNightAction(g),selected=action?.selected;
  if(!selected)return '<p>先完成选择，再确认行动。截止前可以修改。</p>';
  let description='放弃行动';
  if(action.type==='thief'&&selected.cardId!=null){
    const card=action.cards?.find(c=>c.id===selected.cardId);
    description='选择身份牌：'+escape(ROLE_INFO[card?.role]?.name||card?.label||'已选身份');
  }else if(selected.targetId){
    const target=personLabel(g,selected.targetId);
    if(action.type==='magician')description=`交换 ${target} 与 ${personLabel(g,selected.secondTargetId)}`;
    else if(action.type==='cupid')description=`连接 ${target} 与 ${personLabel(g,selected.secondTargetId)}`;
    else if(action.type==='miracleMerchant')description=`向 ${target} 赠送${giftLabels[selected.choice]||'技能'}`;
    else if(action.type==='luckySkill')description=`对 ${target} 使用幸运儿${giftLabels[action.skill]||'技能'}`;
    else if(['mechanicalGuard','mechanicalSkill'].includes(action.type))description=`对 ${target} 使用已学${giftLabels[action.skill]||'技能'}`;
    else if(action.type==='witch')description=`对 ${target} ${selected.choice==='save'?'使用解药':'使用毒药'}`;
    else description=`${{wolf:'袭击',guard:'守护',seer:'查验',dreamer:'摄梦',demonHunter:'狩猎',nightmare:'恐惧',wolfBeauty:'魅惑',gargoyle:'查验身份',mirrorGirl:'查验身份',crow:'诅咒',pureWhiteGirl:'查验',wolfShaman:'查验',lonelyGirl:'暗恋',mechanicalWolf:'学习'}[action.type]||'选择'} ${target}`;
    if(action.canSecondTarget)description+=selected.secondTargetId?`；额外袭击 ${personLabel(g,selected.secondTargetId)}`:'；保留额外一刀';
  }
  return `<p>已确认：${description}。截止前可以修改。</p>`;
}
function actionPanel(g){
  if(state.replay||state.room?.isSpectator)return '<div class="action-panel"><p>当前仅可查看公开进度。</p></div>';
  const speech=['discussion','lastwords','sheriff_speech'].includes(g.phase);
  if(NIGHT_PHASES.includes(g.phase)&&g.privateInfo?.blockedReason)return `<div class="action-panel"><strong>今夜技能受限</strong><p>${escape(g.privateInfo.blockedReason)}</p></div>`;
  if(!g.actionable)return `<div class="action-panel"><p>${g.submitted?(NIGHT_PHASES.includes(g.phase)?'已提交，等待本阶段倒计时结束。':'已提交，等待其他玩家完成行动。'):speech?'请等待轮到你发言。可以先在右侧输入草稿。':g.phase==='sheriff_vote'?'等待警下玩家投票。报名上警者即使退水也不能投票。':g.phase==='sheriff_transfer'?'等待原警长移交或撕毁警徽。':g.phase==='sheriff_direction'?'等待警长选择发言方向。':'等待本阶段结束，请留意倒计时。'}</p></div>`;
  if(speech)return `<div class="action-panel"><strong>轮到你${g.phase==='lastwords'?'发表遗言':g.phase==='sheriff_speech'?'竞选发言':'发言'}了</strong><p>展开「相关讨论」输入内容，发言完成后点击「结束发言」。</p></div>`;
  if(g.phase==='sheriff_signup')return `<div class="action-panel"><strong>是否上警竞选警长？</strong><p>上警后将依次发表竞选发言。不上警可为候选人投票；报名超时视为不上警。</p><div class="controls"><button class="btn primary" data-action="join">我要上警</button><button class="btn secondary" data-action="skip">不上警</button></div></div>`;
  if(g.phase==='sheriff_direction')return `<div class="action-panel"><strong>选择本轮发言方向</strong><p>从警长相邻座位开始依次发言，最后由警长发言。左侧按座位号递减，右侧按座位号递增；超时默认从右侧开始。</p><div class="controls"><button class="btn primary" data-action="left">从左侧开始</button><button class="btn primary" data-action="right">从右侧开始</button></div></div>`;
  const action=g.action,targets=action?.targets||[],transfer=g.phase==='sheriff_transfer';
  if(action?.type==='pufferfish')return `<div class="action-panel"><strong>${escape(g.phaseLabel)}</strong><p>${escape(ROLE_INFO.pufferfish.description)}</p><div class="controls">${action.choices?.includes('use')?'<button class="btn danger" data-action="use">发动河豚技能</button>':''}${action.choices?.includes('skip')?'<button class="btn secondary" data-action="skip">放弃技能</button>':''}</div></div>`;
  if(isVoting(g)){
    const voted=g.players.find(p=>p.id===g.myVoteTargetId);
    const summary=g.submitted?(voted?`当前投给 ${voted.seat} 号 ${escape(voted.name)}。`:'当前已弃权。'):'你尚未投票。';
    return `<div class="action-panel"><strong>${escape(g.phaseLabel)}</strong><p>${summary} 点击头像即可投票或换票，截止前也可以改为弃权。</p><button class="btn secondary" data-action="abstain" aria-pressed="${Boolean(g.submitted&&!g.myVoteTargetId)}">弃权</button></div>`;
  }
  const night=currentNightAction(g),witch=night?.type==='witch',magician=night?.type==='magician',cupid=night?.type==='cupid',pair=hasPairedTargets(night),thief=night?.type==='thief',merchant=night?.type==='miracleMerchant',lucky=night?.type==='luckySkill',learned=['mechanicalGuard','mechanicalSkill'].includes(night?.type),victims=witchVictims(g.privateInfo),saveTargets=witchSaveTargets(g);
  const choices=action?.choices||[],canSkip=!thief&&(action?.canSkip??!action?.required);
  const hasAntidote=witch&&saveTargets.length>0,saving=saveTargets.find(p=>p.id===state.target);
  const canPoison=witch&&choices.includes('poison');
  const visibleTargets=witch&&!canPoison?targets.filter(p=>saveTargets.some(v=>v.id===p.id)):targets;
  const buttons=visibleTargets.map(p=>{
    const selected=state.target===p.id||(pair&&state.secondTarget===p.id);
    return `<button type="button" class="target ${selected?'selected':''}" data-target="${escape(p.id)}" aria-pressed="${selected}">${escape(p.seat)} 号 ${escape(p.name)}</button>`;
  }).join('');
  const header=transfer?'移交或撕毁警徽':night?nightLabels[night.type]+(lucky||learned?' · '+(giftLabels[action.skill]||'技能'):'')+(thief?' · 选择身份牌':' · 选择目标'):'选择目标';
  return `<div class="action-panel"><strong>${night?header:`${escape(g.phaseLabel)} · ${header}`}</strong>
    ${night?confirmedNightChoice(g):''}
    ${['pureWhiteGirl','wolfShaman'].includes(night?.type)?`<p>${g.round===1?'首夜只查验身份，不会验杀。':`本夜验到${night.type==='wolfShaman'?'纯白之女':'狼人'}会登记验杀。`}查验结果在本阶段结束后给出，死亡统一在夜末结算；普通守护与解药不能抵消验杀，混合房规中的梦游保护仍有效。</p>`:''}
    ${transfer?'<p>选择一位存活玩家接任警长，或撕毁警徽。</p>':''}
    ${magician?`<p>选择两名不同玩家交换技能目标，点击已选玩家可以取消。每个座位整局只能参与一次交换，所有魔术师共享已交换名单。</p><p class="lg-target-summary" aria-live="polite">已选择 ${Number(Boolean(state.target))+Number(Boolean(state.secondTarget))} / 2 人：${personLabel(g,state.target)} ↔ ${personLabel(g,state.secondTarget)}</p>`:''}
    ${cupid?`<p>选择两名不同的玩家成为恋人，点击已选玩家可以取消。</p><p class="lg-target-summary" aria-live="polite">已选择 ${Number(Boolean(state.target))+Number(Boolean(state.secondTarget))} / 2 人：${personLabel(g,state.target)} ♥ ${personLabel(g,state.secondTarget)}</p>`:''}
    ${thief?`<p>选择一张身份牌，之后按该身份行动；候选中有狼阵营身份时必须选择狼人。</p><div class="targets lg-card-choices" role="group" aria-label="选择盗贼身份牌">${(action.cards||[]).map(card=>`<button type="button" class="target ${state.cardId===card.id?'selected':''}" data-card-id="${escape(card.id)}" aria-pressed="${state.cardId===card.id}" ${availableCard(g,card.id)?'':'disabled'}>${badge(card.role)}${card.label?`<span>${escape(card.label)}</span>`:''}</button>`).join('')}</div>`:''}
    ${merchant?'<p>先选择幸运儿，再选择赠送的技能。整局只能赠送一次；放弃不会消耗机会。</p>':''}
    ${lucky?`<p>${giftDescriptions[action.skill]||'选择目标，使用这次赠技。'}确认后在本夜结算时消耗，放弃可留待之后使用。</p>`:''}
    ${action?.required&&targets.length?'<p class="small muted">本技能必须选择目标；超时会自动选择合法目标。</p>':''}
    ${witch&&g.privateInfo?.potions?.save!==false&&(Array.isArray(g.privateInfo?.nightVictims)||g.privateInfo?.nightVictim!==undefined)?`<p>${victims.length?'今夜被刀：'+victims.map(p=>`${escape(p.seat)} 号 ${escape(p.name)}`).join('、'):'今夜无人被刀'}</p>`:''}
    ${buttons?`<div class="targets"${pair?` role="group" aria-label="${cupid?'选择两名恋人':'选择两名交换目标'}"`:''}>${buttons}</div>`:''}
    ${action.canSecondTarget?`<fieldset class="lg-ability-choices"><legend>额外一刀 · 整局一次</legend><p class="small">可以与主袭击选择同一目标；不选额外目标即可保留这次机会。</p><div class="targets"><button type="button" class="target ${state.secondTarget===null?'selected':''}" data-second-choice="none" aria-pressed="${state.secondTarget===null}">保留额外一刀</button>${targets.map(p=>`<button type="button" class="target ${state.secondTarget===p.id?'selected':''}" data-second-target="${escape(p.id)}" aria-pressed="${state.secondTarget===p.id}">${escape(p.seat)} 号 ${escape(p.name)}</button>`).join('')}</div></fieldset>`:''}
    ${merchant?`<fieldset class="lg-ability-choices"><legend>赠送技能</legend><div class="targets">${choices.filter(choice=>Object.hasOwn(giftLabels,choice)).map(choice=>`<button type="button" class="target ${state.actionChoice===choice?'selected':''}" data-action-choice="${choice}" aria-pressed="${state.actionChoice===choice}">${giftLabels[choice]}</button>`).join('')}</div></fieldset>`:''}
    <div class="controls">${witch?
      `${hasAntidote?`<button class="btn primary" data-action="save" ${saving?'':'disabled'}>${saving?'对 '+personLabel(g,saving.id)+' 使用解药':saveTargets.length===1?'对 '+personLabel(g,saveTargets[0].id)+' 使用解药':'选择被袭击玩家后使用解药'}</button>`:''}
       ${canPoison?`<button class="btn danger" data-action="poison" ${!availableTarget(g,state.target)?'disabled':''}>对所选玩家用毒</button>`:''}`:
      `<button class="btn primary" data-action="confirm" ${!validActionSelection(g)?'disabled':''}>${transfer?'移交给所选玩家':magician?'确认交换':cupid?'确认连接':thief?'确认身份牌':merchant?'确认赠送':lucky?'确认使用赠技':'确认选择'}</button>`}
      ${canSkip?`<button class="btn secondary" data-action="skip">${transfer?'撕毁警徽':merchant?'暂不赠送':lucky?'保留技能':'放弃行动'}</button>`:''}</div></div>`;
}
function skillModal(type){
  const g=state.room?.game;
  if(!g||(type==='duel'?!g.canDuel:!g.canExplode))throw new Error('当前不能发动该技能');
  state.skill={type,targetId:type==='explode'&&g.myRole!=='whiteWolfKing'?null:undefined,key:state.actionKey,code:state.room.code};
  renderSkillModal();
}
function renderSkillModal(){
  const skill=state.skill,g=state.room?.game;if(!skill||!g)return;
  const duel=skill.type==='duel',white=g.myRole==='whiteWolfKing',bloodMoon=g.myRole==='bloodMoonApostle',targets=duel?g.duelTargets||[]:white?g.explodeTargets||[]:[];
  const title=duel?'确认骑士决斗':white?'白狼王自爆带人':bloodMoon?'确认血月使徒自爆':'确认狼人自爆';
  const description=duel?'技能整局只能使用一次。目标的真实底牌是狼人：目标出局，直接进入黑夜。目标是非狼人：目标存活，你出局并继续白天。':white?'自爆会公开你的身份，你立即出局并结束白天。可以带走一名玩家，也可以只自爆。':bloodMoon?'自爆会公开你的血月使徒身份，你立即出局并结束当天。若游戏继续，好人阵营下一夜的技能被封印。':'自爆会公开你的狼人身份，你将立即出局并结束当天发言与投票。狼王自爆不能再开枪。';
  modal(title,`<p>${description}</p>${targets.length?`<div class="targets">${targets.map(p=>`<button type="button" class="target ${skill.targetId===p.id?'selected':''}" data-skill-target="${escape(p.id)}">${p.seat} 号 ${escape(p.name)}</button>`).join('')}</div>`:''}${white&&!duel?`<button type="button" class="target ${skill.targetId===null?'selected':''}" data-skill-choice="none">仅自爆，不带人</button>`:''}<div class="controls"><button class="btn danger" data-do="confirm-skill" ${skill.targetId===undefined?'disabled':''}>${duel?'确认决斗':'确认自爆'}</button><button class="btn secondary" data-do="close-modal">取消</button></div>`);
}
async function confirmSkill(){
  const skill=state.skill,g=state.room?.game;
  if(!skill||!g||skill.code!==state.room.code||skill.key!==state.actionKey)throw new Error('阶段已变化，请重新选择技能');
  if(skill.type==='duel'?!g.canDuel:!g.canExplode)throw new Error('当前不能发动该技能');
  const targets=skill.type==='duel'?g.duelTargets||[]:g.explodeTargets||[];
  if(skill.targetId===undefined||(skill.targetId!==null&&!targets.some(p=>p.id===skill.targetId)))throw new Error('请重新选择有效目标');
  skill.submitting=true;try{await submitAction({type:skill.type,targetId:skill.targetId});closeModal();}catch(error){if(state.skill)state.skill.submitting=false;throw error;}
}
function canSendChat(room,channel){
  if(!room||state.replay)return false;
  const game=room.game;
  if(channel==='wolf')return NIGHT_PHASES.includes(game?.phase)&&canReadWolfChannel(room)&&Boolean(game.canWolfChat);
  return channel==='public'&&Boolean(game?.canSpeak||(!room.isSpectator&&(!game||game.phase==='finished')));
}
function chatPanel(room,channel){
  const g=room.game,isWolf=channel==='wolf',allowed=canSendChat(room,channel);
  const canDraft=!state.replay&&(!room.isSpectator||allowed)&&(!isWolf||NIGHT_PHASES.includes(g?.phase));
  let entries=(room.messages||[]).filter(m=>(m.channel||'public')===channel).map(m=>{
    const at=m.at||m.createdAt||0;
    const entry = escape("m:" + (m.id || [at, m.playerId || m.name, m.text].join(":")));
    if(m.system)return {at,html:`<div class="system-message" data-entry="${entry}">${escape(m.text)}</div>`};
    const seat=m.seat;
    return {at,html:`<div class="chat-message ${isWolf?'wolf-message':''}" data-entry="${entry}"><strong>${seat?`${escape(seat)} 号 `:''}${escape(m.name||m.playerName||'玩家')}</strong> ${escape(m.text)}</div>`};
  });
  if(!isWolf)entries=entries.concat((g?.log||[]).map(l=>({at:l.at,html:`<div class="system-message" data-entry="g:${escape(l.seq ?? [l.at, l.text].join(':'))}">${escape(l.text)}</div>`}))).sort((a,b)=>a.at-b.at);
  const body = `<div class="chat-feed" id="feed-${channel}">${entries.length?entries.map(e=>e.html).join(''):'<p class="muted small">暂无发言记录。</p>'}</div>${canDraft?`<form class="chat-form" data-chat="${channel}"><textarea class="input chat-input" id="draft-${channel}" aria-label="${isWolf?'狼人队内消息':'发言内容'}" maxlength="500" rows="3" placeholder="${allowed?'输入你的发言…':'可以先写草稿，轮到你时再发送…'}">${escape(isWolf?state.wolfDraft:state.draft)}</textarea>${!isWolf&&g?.inactivityDeadline?`<small id="afk-warning" class="form-error" data-inactivity="${g.inactivityDeadline}" hidden></small>`:''}<div class="chat-actions"><small class="muted">${allowed?'Ctrl+Enter 发送':'当前不能发送'} · 最多 500 字</small><button class="btn primary small" type="submit" ${allowed?'':'disabled'}>发送</button></div>${!isWolf&&g?.canSpeak&&g?.actionable?'<button type="button" class="btn secondary small lg-end-speech" data-do="pass">结束发言</button>':''}</form>`:''}`;
  if (!isWolf) return body;
  return `<section class="card chat-card"><div class="card-header"><strong>狼人队内频道</strong><small class="muted">${g?.phase === 'finished' ? '对局已结束 · 记录公开' : NIGHT_PHASES.includes(g?.phase)?'仅狼队可见':'白天只读'}</small></div>${body}</section>`;
}
// Polls patch the mounted page. A chat feed, its messages and its form retain
// their native scroll, focus and composition state as new messages arrive.
function childKey(node) {
  if (node.nodeType !== 1) return node.nodeName;
  const key = node.id || node.getAttribute('data-entry') || node.getAttribute('data-do') ||
    node.getAttribute('class')?.split(/\s+/)[0] || '';
  return node.nodeName + ':' + key;
}

function syncChildren(parent, incoming) {
  const old = new Map();
  for (const child of parent.childNodes) {
    const key = childKey(child);
    if (!old.has(key)) old.set(key, []);
    old.get(key).push(child);
  }
  const pairs = Array.from(incoming.childNodes, fresh => [old.get(childKey(fresh))?.shift(), fresh]);
  for (const unused of old.values()) for (const node of unused) node.remove();
  let cursor = parent.firstChild;
  for (const [live, fresh] of pairs) {
    if (!live) { parent.insertBefore(fresh, cursor); continue; }
    if (live !== cursor) parent.insertBefore(live, cursor);
    if (!live.isEqualNode(fresh)) syncNode(live, fresh);
    cursor = live.nextSibling;
  }
}

function syncNode(live, fresh) {
  if (live.nodeType !== 1) { live.nodeValue = fresh.nodeValue; return; }
  for (const name of live.getAttributeNames()) {
    // A resized textarea and the code editor's gutter use native inline styles.
    if (!fresh.hasAttribute(name) && !(live.nodeName === 'TEXTAREA' && name === 'style')) live.removeAttribute(name);
  }
  for (const {name, value} of fresh.attributes) {
    if (live.getAttribute(name) !== value) live.setAttribute(name, value);
  }
  // Drafts are edited natively. Rewriting a textarea's contents during a poll
  // can discard an IME candidate or reset its cursor even if the node survives.
  if (live.nodeName === 'TEXTAREA' || live.hasAttribute('data-deadline')) return;
  syncChildren(live, fresh);
}

function firstVisibleMessage(feed) {
  const top = feed.getBoundingClientRect().top;
  for (const row of feed.children) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom > top) return {row, offset:rect.top - top};
  }
  return null;
}

const roomDrafts = new Map();
let draftScope = null, renderedView = null, renderedMarkup = '';
function render(){
  const room = state.room;
  if(state.kick&&!kickTarget()){const submitting=state.kick.submitting;closeModal();if(!submitting)toast('房间状态已变化，请重新选择要移出的成员');}
  const scope = room && JSON.stringify([state.apiBase, state.player?.id, state.demo, room.code, room.createdAt]);
  if (scope !== draftScope) {
    if (draftScope && (state.draft || state.wolfDraft)) roomDrafts.set(draftScope, {draft:state.draft, wolfDraft:state.wolfDraft});
    const saved = roomDrafts.get(scope);
    state.draft = saved?.draft || '';
    state.wolfDraft = saved?.wolfDraft || '';
    roomDrafts.delete(scope);
    draftScope = scope;
  }
  const view = JSON.stringify([state.page, scope, state.page === 'room' && (state.replay || room)?.code,
    !!state.replay, state.problemTab, state.problemTab === 'submit' && state.submitTab]);
  const sameView = view === renderedView;
  captureCodeEditor();
  const body=state.page==='room'?roomView():state.page==='rules'?`<div class="section-heading"><h1>游戏规则</h1><button class="link-button" data-page="room">返回题目</button></div><section class="card"><div class="card-body">${rules()}</div></section>`:state.page==='history'?`<div class="section-heading"><h1>对局历史</h1><div><button class="link-button" data-page="room">返回题目</button> · <button class="link-button" data-do="refresh">刷新</button></div></div><section class="card">${historyTable([...state.demoHistory,...state.history])}</section>`:lobby();
  const html = shell(body);
  if (sameView && html === renderedMarkup) {
    updateClock();
    return;
  }
  const root = $('#app');
  const focused = sameView ? document.activeElement : null;
  const previousEditor = document.getElementById('code-editor');
  const feeds = new Map();
  if (sameView) document.querySelectorAll('.chat-feed').forEach(feed => {
    const pinned = feed.scrollHeight - feed.clientHeight - feed.scrollTop <= 2;
    feeds.set(feed, {pinned, first:feed.firstElementChild, last:feed.lastElementChild,
      anchor:!pinned && feed.firstElementChild ? firstVisibleMessage(feed) : null});
  });
  if (sameView && root.firstChild) {
    const template = document.createElement('template');
    template.innerHTML = html;
    syncChildren(root, template.content);
  } else {
    root.innerHTML = html;
  }
  for (const id of sampleCopyTimers.keys()) {
    const button = document.getElementById(id);
    if (button) button.textContent = '复制成功';
  }
  updateClock();
  const field = focused?.id && document.getElementById(focused.id);
  if (field && field !== focused) {
    if (focused.value !== undefined) field.value = focused.value;
    field.focus({preventScroll:true});
    if (focused.selectionStart != null && field.setSelectionRange) {
      field.setSelectionRange(focused.selectionStart, focused.selectionEnd, focused.selectionDirection);
      field.scrollTop = focused.scrollTop;
      field.scrollLeft = focused.scrollLeft;
    }
  }
  const editor = document.getElementById('code-editor');
  if (editor && editor !== previousEditor) {
    const position = state.codeSelection;
    editor.setSelectionRange(position.start, position.end);
    editor.scrollTop = position.top;
    editor.scrollLeft = position.left;
    syncCodeGutter(editor);
  }
  document.querySelectorAll('.chat-feed').forEach(feed => {
    const old = feeds.get(feed);
    if (!old || (old.pinned && old.last !== feed.lastElementChild)) {
      const bottom = feed.scrollHeight - feed.clientHeight;
      if (bottom - feed.scrollTop > 1) feed.scrollTop = bottom;
    } else if (old.first !== feed.firstElementChild && old.anchor?.row.parentNode === feed) {
      // The server trimmed old history. Keep the same line in view even in
      // browsers without scroll anchoring; never take a reader back to the end.
      const delta = old.anchor.row.getBoundingClientRect().top - feed.getBoundingClientRect().top - old.anchor.offset;
      if (Math.abs(delta) > 1) feed.scrollTop += delta;
    }
  });
  if (!sameView && renderedView !== null) window.scrollTo?.(0, 0);
  renderedView = view;
  renderedMarkup = html;
}

function updateClock(){
  const now=Date.now();
  document.querySelectorAll('[data-deadline]').forEach(x=>{
    const sec=Math.max(0,Math.ceil((+x.dataset.deadline-now)/1000));
    x.textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
    x.classList.toggle('urgent',sec<=15);
  });
  const warning=$('#afk-warning');
  if(warning){
    const seconds=Math.max(0,Math.ceil((+warning.dataset.inactivity-now)/1000));
    warning.hidden=seconds===0||seconds>15;
    if(!warning.hidden)warning.textContent=`若再 ${seconds} 秒不发言，将被判定为挂机`;
  }
}

function healthLink() {
  try {
    const url = new URL((state.apiBase || new URL(location.href).origin) + '/api/health');
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}
function connectionBanner() {
  if (state.checking) return '<div class="lg-connection">正在连接游戏服务…</div>';
  if (state.online || state.demo) return '';
  const link = healthLink();
  return `<div class="lg-connection alert warning" role="status"><strong>联机未连接</strong> · ${escape(state.connectError || '正在恢复连接')} <button class="link-button" data-do="reconnect">立即重连</button> · <button class="link-button" data-do="settings">联机设置</button>${link ? ` · <a href="${escape(link)}" target="_blank" rel="noopener noreferrer">检查服务器</a>` : ''}</div>`;
}
function failureDetail(error, path) {
  const stage = ({'/api/health':'检查服务器','/api/session':'建立玩家会话','/api/room':'同步房间'})[path] || '请求服务器';
  const prefix = error.status ? `HTTP ${error.status} · ` : '';
  return stage + '：' + prefix + error.message;
}
async function request(path, data, options = {}) {
  const method = data === undefined ? 'GET' : 'POST';
  const timeoutMs = ['/api/health', '/api/session'].includes(path) ? 30000 : 20000;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  const timer = controller && setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetch(state.apiBase + path, {
      method,
      headers: {
        ...(method === 'POST' ? {'Content-Type':'application/json'} : {}),
        ...(state.token && path !== '/api/health' ? {Authorization:'Bearer ' + state.token} : {}),
      },
      body: method === 'POST' ? JSON.stringify(data) : undefined,
      cache: 'no-store',
      signal: controller?.signal,
      ...options,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) throw Object.assign(new Error(body?.error || '服务器未能完成请求'), {status:response.status});
    if (!body || typeof body !== 'object') throw new Error('此地址没有返回游戏接口数据，请检查服务器地址');
    return body;
  } catch (error) {
    let cause = error;
    if (timedOut) cause = new Error(`等待服务器超过 ${timeoutMs / 1000} 秒`);
    else if (error instanceof TypeError || error.name === 'TypeError') {
      cause = new Error('浏览器未收到可读取的响应，请打开“检查服务器”测试当前网络');
    }
    cause.path = path;
    throw cause;
  } finally {
    if (controller) clearTimeout(timer);
  }
}
async function restorePlayerSession() {
  const key = 'token:' + state.apiBase;
  const migrated = 'shared-identity:' + state.apiBase;
  async function resume(token) {
    state.token = token;
    try { return await request('/api/session', {}); }
    catch (error) { if (error.status !== 401) throw error; return null; }
  }
  async function seatPriority(session) {
    if (!session) return 0;
    state.token = session.token;
    const {room, memberships = []} = await request('/api/room');
    if (room && !room.isSpectator && room.game?.phase !== 'finished') {
      if (!room.game) return 1;
      if (room.game.players.some(p => p.id === session.player.id && p.alive)) return 2;
    }
    return memberships.some(m => !m.isSpectator && m.code !== room?.code) ? 1 : 0;
  }
  async function restore() {
    const shared = storage.get(key), legacy = sessionStore.get(key);
    let session = shared ? await resume(shared) : null;
    if (legacy && legacy !== shared && (!session || !sessionStore.get(migrated))) {
      const oldSession = await resume(legacy);
      // If a fresh tab upgraded first, preserve the older player's live game.
      if (!session || (oldSession && await seatPriority(oldSession) > await seatPriority(session))) session = oldSession;
    }
    if (!session) {
      state.token = '';
      session = await request('/api/session', {name:state.name});
    }
    state.token = session.token;
    storage.set(key, session.token);
    sessionStore.set(key, session.token);
    sessionStore.set(migrated, '1');
    return session;
  }
  // Two fresh tabs may connect before either has received its first token.
  return navigator.locks?.request ? navigator.locks.request('moonwolf:' + key, restore) : restore();
}
async function connect({quiet=false}={}){
  if(connectPromise)return connectPromise;
  connectPromise=(async()=>{
    if(!quiet)state.checking=true;
    state.online=false;networkRevision++;render();
    try{
      const health=await request('/api/health');if(health.ok!==true||health.service!=='moonwolf')throw Object.assign(new Error('此地址未返回狼人杀联机服务'), {path:'/api/health'});
      const s=await restorePlayerSession();
      state.token=s.token;state.player=s.player;state.name=s.player.name;storage.set('name',state.name);state.online=true;state.pollFailures=0;state.connectError='';retryDelay=5000;
      // Reconcile the authoritative room after reconnect, even if its contents equal
      // the old JSON snapshot; local replay/demo state must not replace it.
      lastRoomJson='';await refreshData(true);
      if(state.pendingInvite&&!inviteShown&&!state.modal&&state.online){inviteShown=true;if(state.room?.code===state.pendingInvite){state.page='room';clearInvite();}else joinModal(state.pendingInvite);}
    }catch(e){state.online=false;state.connectError=failureDetail(e,e.path);nextReconnectAt=Date.now()+retryDelay;retryDelay=Math.min(retryDelay*2,30000);}
    finally{state.checking=false;render();}
  })();
  try{return await connectPromise;}finally{connectPromise=null;}
}
// Keep one polling stream: room requests also refresh the session heartbeat.
// Background tabs still check in well before the server's two-minute idle limit.
function pollDelay(){return document.visibilityState==='hidden'?(state.room?15000:45000):(state.room?3000:10000);}
async function refreshData(force=false){
  if(!state.online||state.demo||pollLock)return;pollLock=true;
  const revision=networkRevision;
  try{
    const pin=state.room?.code||sessionStore.get('room:'+state.apiBase);
    let r,kicked=false;
    try{r=await request(roomPath('/api/room',pin));}
    catch(error){
      if(!pin||![403,404].includes(error.status))throw error;
      kicked=error.status===403&&error.message==='你已被房主移出这个房间';
      r=await request('/api/room');
    }
    if(revision!==networkRevision||state.demo)return;
    let changed=false;const lostActiveRoom=kicked&&state.room?.code===pin,json=JSON.stringify(r.room);
    if(r.memberships&&JSON.stringify(r.memberships)!==JSON.stringify(state.memberships)){state.memberships=r.memberships;changed=true;}
    sessionStore.set('room:'+state.apiBase,r.room?.code||'');
    if(json!==lastRoomJson){state.room=r.room;lastRoomJson=json;changed=true;}
    if(kicked){
      if(lostActiveRoom&&!state.replay){closeModal();if(state.page==='room')state.page='lobby';}
      toast('你已被房主移出这个房间');changed=true;
    }
    if(force && !kicked && !state.replay && state.room && !state.pendingInvite && state.page==='lobby' && state.checking)state.page='room';
    const lobbyVisible=document.visibilityState!=='hidden'&&['lobby','history'].includes(state.page);
    if(lobbyVisible&&(force||Date.now()-lastLobbyRefreshAt>=30000)){
      lastLobbyRefreshAt=Date.now();
      const results=await Promise.allSettled([request('/api/rooms'),request('/api/history'),request('/api/stats')]);
      if(revision!==networkRevision||state.demo)return;
      if(results[0].status==='fulfilled')state.rooms=results[0].value.rooms||[];
      if(results[1].status==='fulfilled')state.history=results[1].value.history||results[1].value.games||[];
      if(results[2].status==='fulfilled')state.standings=results[2].value.standings||[];
      changed=true;
    }
    if(state.pollFailures){state.pollFailures=0;state.connectError='';changed=true;}
    if(changed)render();
  }catch(e){if(revision!==networkRevision)return;state.connectError=failureDetail(e,e.path);state.pollFailures++;if(e.status===401||state.pollFailures>=3){state.online=false;nextReconnectAt=Date.now()+1000;toast('连接中断，正在恢复会话');render();}}finally{pollLock=false;nextPollAt=Date.now()+pollDelay();}
}
function ensureOnline(){if(state.demo)throw new Error('请先退出本地试玩，再使用联机功能');if(!state.online)throw new Error('正在恢复联机连接，请稍后重试，或点击「立即重连」');}
function roomPath(path,code=state.room?.code){return code?`${path}?code=${encodeURIComponent(code)}`:path;}
async function mutation(path,data={}){
  ensureOnline();
  const roomCode=state.room?.code;
  const scoped=['/api/ready','/api/start','/api/seat','/api/kick','/api/action','/api/chat','/api/leave'].includes(path);
  networkRevision++;
  try{
    const result=await request(scoped?roomPath(path,roomCode):path,data);
    networkRevision++;
    // A vote in flight in the old room must not switch this tab back to it.
    if(scoped&&state.room?.code!==roomCode)return result;
    if(result.memberships)state.memberships=result.memberships;
    if('room' in result){
      sessionStore.set('room:'+state.apiBase,result.room?.code||'');
      state.room=result.room;
      lastRoomJson=JSON.stringify(result.room);
    }
    nextPollAt=Date.now()+pollDelay();
    render();
    return result;
  }catch(error){
    if(error.status===401){state.online=false;nextReconnectAt=Date.now()+1000;render();}
    throw error;
  }
}
function settingsModal(){modal('联机设置',`<p class="muted">填写游戏服务器的完整地址。所有玩家使用同一服务器，即可共享匹配队列与房间。</p><form id="settings-form"><label class="field"><span>服务器地址</span><input id="api-base" class="input" type="url" value="${escape(state.apiBase)}" placeholder="https://your-server.example.com"><small class="muted">留空使用网站的默认服务器。</small></label><p class="form-error" id="settings-error"></p><button class="btn primary" type="submit">保存并连接</button></form>`);}
function profileModal(){modal('设置玩家昵称',`<form id="profile-form"><label class="field"><span>昵称（1–16 字）</span><input class="input" id="player-name" value="${escape(state.name)}" maxlength="16" required></label><p class="small muted">同一浏览器标签页会保留你的座位；游戏进行中不能修改昵称。</p><p class="form-error" id="profile-error"></p><button class="btn primary" type="submit">保存昵称</button></form>`);}
function joinModal(code=state.pendingInvite||''){modal(code?'加入好友房间':'输入房号加入',`<form id="join-form"><label class="field"><span>6 位随机房号</span><input class="input room-code-input" id="join-code" name="code" value="${escape(code)}" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="请输入 6 位数字" required></label><p class="small muted">你将以「${escape(state.name)}」加入。可在页面右上角修改昵称。</p><p class="form-error" id="join-error"></p><button class="btn primary full" type="submit">加入房间</button></form>`);}
function createModal(){state.config=copy(STANDARD_CONFIG);modal('自选配置开房',`<form id="create-form"><label class="field"><span>房间名称</span><input id="room-name" class="input" value="${escape(state.name)}的房间" maxlength="30" required></label><div class="config-total"><strong>角色配置 · 共 <span id="total-count">12</span> 人</strong><button type="button" class="link-button" data-do="reset-config">恢复标准局</button></div><div class="role-counters">${roleKeys.map(r=>`<div class="counter-item"><span title="${escape(ROLE_INFO[r].description)}">${badge(r)}</span><button type="button" data-count="${r}" data-delta="-1" aria-label="减少${ROLE_INFO[r].name}">−</button><output id="count-${r}">${state.config.roles[r]??0}</output><button type="button" data-count="${r}" data-delta="1" aria-label="增加${ROLE_INFO[r].name}">＋</button></div>`).join('')}</div><details class="role-help"><summary>查看角色技能</summary><dl>${roleKeys.map(r=>`<dt>${badge(r)}</dt><dd>${escape(ROLE_INFO[r].description)}</dd>`).join('')}</dl></details>${thiefChoiceFields(state.config)}<label class="check-row"><input type="checkbox" id="shuffle-seats"><span>开局随机重排座位</span></label><label class="check-row sheriff-option"><input type="checkbox" id="sheriff-enabled"${state.config.sheriff?' checked':''}><span><strong>开启上警</strong><small>首日竞选警长，可选择发言方向并最后发言、放逐票计 1.5 票，可移交警徽。</small></span></label><div class="form-row"><label class="field"><span>房间类型</span><select id="visibility" class="input"><option value="private">私密房间 · 凭房号加入</option><option value="public">公开房间 · 展示在大厅</option></select></label><label class="field"><span>胜利条件</span><select id="victory" class="input"><option value="side">屠边（标准）</option><option value="all">屠城</option></select></label></div><div class="form-row"><label class="field"><span>狼队行动时间</span><select id="night-seconds" class="input"><option value="60">60 秒</option><option value="75" selected>75 秒</option><option value="90">90 秒</option></select></label><label class="field"><span>其它行动时间</span><select id="other-night-seconds" class="input"><option value="30" selected>30 秒</option><option value="40">40 秒</option><option value="50">50 秒</option></select></label></div><div class="form-row"><label class="field"><span>女巫自救</span><select id="witch-self-save" class="input">${Object.entries(selfSaveLabels).map(([value,label])=>`<option value="${value}" ${value==='first'?'selected':''}>${label}</option>`).join('')}</select></label><label class="field"><span>每人发言时限</span><select id="day-seconds" class="input"><option value="60">60 秒</option><option value="90" selected>90 秒</option><option value="120">120 秒</option></select></label></div><p class="small muted">6–18 人；丘比特与咒狐最多各 1 名（含盗贼候选身份），其余角色可重复选择，各自独立使用技能。狼阵营至少 1 人且少于半数；屠边局至少有 1 名村民类别角色（含孤独少女）和 1 名神职，屠城局可以没有村民。创建后自动生成不重复的 6 位房号。</p><p class="form-error" id="create-error"></p><button class="btn primary full" type="submit">创建房间</button></form>`);}
function thiefChoiceFields(config){
  const choices=config.thiefChoices||['villager','seer'];
  return `<fieldset id="thief-choices" class="lg-thief-choices"${config.roles.thief?'':' hidden'}><legend>盗贼的两张备选身份</legend><p class="small muted">每名盗贼使用这两张额外备选牌，不占房间座位，也不会拿走其他玩家的身份。候选中有狼阵营身份时必须选择狼人。</p><div class="form-row">${choices.map((selected,index)=>`<label class="field"><span>备选身份 ${index+1}</span><select class="input" id="thief-choice-${index}">${roleKeys.filter(role=>role!=='thief').map(role=>`<option value="${role}"${role===selected?' selected':''}>${escape(ROLE_INFO[role].name)}</option>`).join('')}</select></label>`).join('')}</div></fieldset>`;
}
function updateCounts(){
  roleKeys.forEach(r=>{const el=$('#count-'+r);if(el)el.textContent=state.config.roles[r]??0;});
  if($('#total-count'))$('#total-count').textContent=size(state.config);
  if($('#thief-choices'))$('#thief-choices').hidden=!state.config.roles.thief;
  (state.config.thiefChoices||['villager','seer']).forEach((role,index)=>{const field=$('#thief-choice-'+index);if(field)field.value=role;});
}

function startDemo(){
  if(state.room&&!state.demo){toast('你已在联机房间中，请先离开房间');return;}
  networkRevision++;demoTimeOffset=0;
  state.demo=true;state.replay=null;state.player={id:'local-player',name:state.name};
  const names=['青木','晚风','小橘','长夜','白露','星河','南山','知秋','浮云','阿月','听雨'];
  const players=[{id:'local-player',name:state.name,seat:1,ready:true},...names.map((name,i)=>({id:'bot-'+i,name:'电脑·'+name,seat:i+2,ready:true}))];
  state.demoGame=createGame(players,STANDARD_CONFIG);state.room={code:String(Math.floor(100000+Math.random()*900000)),name:'本地试玩',hostId:'local-player',config:copy(STANDARD_CONFIG),visibility:'private',players,messages:[],game:viewGame(state.demoGame,'local-player')};state.page='room';state.draft='';state.wolfDraft='';closeModal();render();
}
function syncDemo(){
  const game=viewGame(state.demoGame,'local-player');
  for(const [obj,key] of [[game,'deadline'],[game,'inactivityDeadline'],[game.action,'deadline']]){
    if(obj?.[key])obj[key]-=demoTimeOffset;
  }
  for(const stage of game.nightStages||[])stage.deadline-=demoTimeOffset;
  state.room.game=game;
  if(state.demoGame.phase==='finished'&&!state.demoHistory.some(x=>x.code===state.room.code)){state.demoHistory.unshift({code:state.room.code,name:state.room.name,winner:state.demoGame.winner,winnerLabel:state.demoGame.winnerLabel,winnerIds:state.demoGame.winnerIds,round:state.demoGame.round,endedAt:Date.now(),demo:true,room:copy(state.room)});}render();}
function demoTick(){
  if(!state.demo||!state.demoGame||state.demoGame.phase==='finished')return;
  const g=state.demoGame, before=JSON.stringify(g);advance(g,demoNow());
  if(Date.now()-botTimer>1800){botTimer=Date.now();
    for(const p of g.players.filter(p=>p.id!=='local-player')){
      const v=viewGame(g,p.id);if(!v.actionable||v.submitted)continue;
      try{if(v.action?.type==='pass'){
        state.room.messages.push({name:p.name,seat:p.seat,at:demoNow(),channel:'public',text:v.phase==='lastwords'?'我的遗言结束。请继续推理。':'这是随机行动的试玩电脑。我发言结束。'});act(g,p.id,{type:'pass'},demoNow());break;
      }else act(g,p.id,demoAction(v),demoNow());}
      catch(e){console.warn('Demo action:',e.message);}
    }

  }
  if(JSON.stringify(g)!==before)syncDemo();
}
function demoAction(view){
  const action=view.action,type=action.type,targets=action.targets||[];
  const pick=items=>items.length?items[Math.floor(Math.random()*items.length)]:null;
  let targetId=pick(targets)?.id??null;
  const payload={type,targetId};
  if(type==='sheriff_signup')payload.choice=Math.random()<0.25?'join':'skip';
  if(type==='sheriff_direction')payload.choice='right';
  if(type==='witch'){payload.targetId=null;payload.choice='skip';}
  if(type==='pufferfish')payload.choice=pick(action.choices||['skip']);
  if(hasPairedTargets(action)){
    const second=pick(targets.filter(p=>p.id!==targetId));
    if(!second)payload.targetId=null;
    payload.secondTargetId=second?.id??null;
  }
  if(type==='miracleMerchant'){
    payload.choice=targetId?pick((action.choices||[]).filter(choice=>Object.hasOwn(giftLabels,choice))):null;
    if(!payload.choice){payload.targetId=null;payload.choice='skip';}
  }
  if(type==='thief'){payload.targetId=null;payload.cardId=pick(selectableCards(action))?.id??null;}
  if(action.canSecondTarget)payload.secondTargetId=Math.random()<0.5?pick(targets)?.id??null:null;
  if(currentNightAction(view)){payload.round=view.round;payload.turnDeadline=action.deadline??view.deadline;}
  else if(type==='pufferfish')payload.turnDeadline=view.deadline;
  return payload;
}
async function submitAction(payload){if(state.demo){if(payload.turnDeadline!=null)payload.turnDeadline+=demoTimeOffset;act(state.demoGame,'local-player',payload,demoNow());if(!Object.hasOwn(nightLabels,payload.type)){state.target=null;state.secondTarget=null;state.actionChoice=null;}syncDemo();}else{await mutation('/api/action',payload);if(!Object.hasOwn(nightLabels,payload.type)){state.target=null;state.secondTarget=null;state.actionChoice=null;}}}
function clearInvite(){state.pendingInvite=null;const url=new URL(location.href);if(url.searchParams.has('room')){url.searchParams.delete('room');history.replaceState(null,'',url);}}
function invitationUrl(code){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',code);return url.href;}
async function joinRoom(code){if(!/^[0-9]{6}$/.test(code))throw new Error('请输入 6 位数字房号');await mutation('/api/join',{code});clearInvite();closeModal();state.page='room';state.replay=null;render();}
async function navigate(page){state.replay=null;state.page=page;render();if(page==='history'||page==='lobby')await refreshData(true);}

document.addEventListener('click',async event=>{
  if(event.target.id==='code-editor')syncCodeGutter(event.target);
  const b=event.target.closest('button,a[data-page]');if(!b)return;
  // This decorative evaluation button must never submit code or a game action.
  if(b.dataset.do==='code-submit'){event.preventDefault();return;}
  if(b.disabled)return;
  if (b.dataset.do === 'view-room-tags') {
    state.sidebar.tags = true;
    render();
    document.getElementById('heading-tags')?.focus();
    return;
  }
  if (b.dataset.do === 'toggle-game-area') {
    state.gameAreaOpen = !state.gameAreaOpen;
    render();
    document.getElementById('toggle-game-area')?.focus({preventScroll:true});
    return;
  }
  if (Object.prototype.hasOwnProperty.call(state.sidebar, b.dataset.sidebarToggle)) {
    const key = b.dataset.sidebarToggle;
    state.sidebar[key] = !state.sidebar[key];
    render();
    document.getElementById(b.id)?.focus({preventScroll:true});
    return;
  }
  if (b.dataset.do === 'dismiss-ad') {
    state.adDismissed = true;
    render();
    document.getElementById('toggle-recommendations')?.focus({preventScroll:true});
    return;
  }
  if(b.dataset.problemTab&&['description','submit'].includes(b.dataset.problemTab)){captureCodeEditor();state.problemTab=b.dataset.problemTab;render();return;}
  if(b.dataset.submitTab&&['code','file'].includes(b.dataset.submitTab)){captureCodeEditor();state.problemTab='submit';state.submitTab=b.dataset.submitTab;render();return;}
  if(b.dataset.do==='night-actions'){captureCodeEditor();state.problemTab='submit';state.submitTab='file';render();return;}
  if (b.dataset.do === 'copy-problem') {
    try {
      await navigator.clipboard.writeText(ORIGINAL_PROBLEM_URL);
      toast('题目链接已复制');
    } catch {
      modal('复制题目链接', `<label class="field"><span>洛谷原题</span><input class="input" value="${ORIGINAL_PROBLEM_URL}" readonly></label>`);
    }
    return;
  }
  if (b.dataset.do === 'copy-sample') { await copySample(b); return; }
  if(b.dataset.do==='copy-code'){await copyCode();return;}
  if(b.dataset.page){event.preventDefault();await navigate(b.dataset.page);return;}
  if(b.dataset.count){const r=b.dataset.count;state.config.roles[r]=Math.max(0,Math.min(roleLimit(r),(state.config.roles[r]??0)+Number(b.dataset.delta)));updateCounts();return;}
  if(isVoting(state.room?.game)&&(b.dataset.target||b.dataset.action==='abstain')){
    const g=state.room.game,target=b.dataset.target||null,roomCode=state.room.code,phase=g.phase,turnDeadline=g.deadline;
    if(state.replay||state.room.isSpectator||!g.actionable||target&&!availableTarget(g,target))return;
    ballotQueue=ballotQueue.then(async()=>{
      const now=state.room?.game;
      if(state.replay||state.room?.code!==roomCode||now?.phase!==phase||now.deadline!==turnDeadline||!now.actionable||target&&!availableTarget(now,target))return;
      await submitAction({type:phase,targetId:target,turnDeadline});
    }).catch(e=>toast(e.message));
    await ballotQueue;return;
  }
  if(state.busy)return;
  if(b.dataset.target){selectTarget(b.dataset.target);return;}
  if(b.dataset.secondTarget||b.dataset.secondChoice==='none'){
    const g=state.room?.game,id=b.dataset.secondTarget??null;
    if(currentNightAction(g)&&g.action?.canSecondTarget&&g.actionable&&!g.privateInfo?.blockedReason&&!state.replay&&!state.room?.isSpectator&&(id===null||availableTarget(g,id))){syncActionKey(state.room);state.secondTarget=id;render();}
    return;
  }
  if(b.dataset.cardId!==undefined){
    if(availableCard(state.room?.game,b.dataset.cardId)){syncActionKey(state.room);state.cardId=b.dataset.cardId;render();}
    return;
  }
  if(b.dataset.actionChoice){
    const g=state.room?.game;
    if(!state.replay&&!state.room?.isSpectator&&g?.actionable&&!g.privateInfo?.blockedReason&&currentNightAction(g)?.type==='miracleMerchant'&&g.action.choices?.includes(b.dataset.actionChoice)&&Object.hasOwn(giftLabels,b.dataset.actionChoice)){
      syncActionKey(state.room);state.actionChoice=b.dataset.actionChoice;render();
    }
    return;
  }
  if(b.dataset.skillTarget||b.dataset.skillChoice){if(state.skill){state.skill.targetId=b.dataset.skillTarget||null;renderSkillModal();}return;}
  state.busy=true;b.dataset.pending='';b.disabled=true;
  try{
    if(b.dataset.kick){kickModal(b.dataset.kick,b.dataset.kickRoom);}
    else if(b.dataset.seat){
      if(!state.room||state.replay||state.room.game)throw new Error('开局前才能选择座位');
      await mutation('/api/seat',{seat:Number(b.dataset.seat)});
    }else if(b.dataset.join)await joinRoom(b.dataset.join);
    else if(b.dataset.history){const local=state.demoHistory.find(g=>g.code===b.dataset.history);state.replay=local?local.room:(await request('/api/history/'+encodeURIComponent(b.dataset.history))).room;state.page='room';render();}
    else if(b.dataset.action){
      const a=b.dataset.action,g=state.room?.game,type=g?.action?.type;
      const night=currentNightAction(g);
      if(state.replay||state.room?.isSpectator||!g?.actionable||(night&&g.privateInfo?.blockedReason)||(g.submitted&&!night)||isVoting(g)||!type)throw new Error('当前不能进行此行动');
      if(a==='confirm'&&!validActionSelection(g))throw new Error(hasPairedTargets(g.action)?'请选择两名不同的有效目标':type==='thief'?'请选择有效的身份牌':type==='miracleMerchant'?'请选择幸运儿和赠送的技能':'请选择有效目标');
      if(['poison','save'].includes(a)&&(!availableTarget(g,state.target)||type!=='witch'||!g.action.choices?.includes(a)))throw new Error('当前不能使用该药剂');
      if(a==='save'&&!witchSaveTargets(g).some(p=>p.id===state.target))throw new Error('当前不能使用解药');
      if(type==='pufferfish'&&!g.action.choices?.includes(a))throw new Error('当前不能发动该技能');
      if(a==='skip'&&(type==='thief'||(type!=='pufferfish'&&!(g.action.canSkip??!g.action.required))))throw new Error('本技能必须完成选择');
      const targetId=['confirm','save','poison'].includes(a)?state.target:null;
      await submitAction({type,targetId,choice:type==='miracleMerchant'?(a==='confirm'?state.actionChoice:'skip'):['witch','pufferfish','sheriff_signup','sheriff_direction'].includes(type)?a:undefined,
        ...(hasPairedTargets(g.action)||g.action.canSecondTarget?{secondTargetId:a==='confirm'?state.secondTarget:null}:{}),
        ...(type==='thief'?{cardId:state.cardId}:{}),
        ...(night?{round:g.round,turnDeadline:night.deadline??g.deadline}:type==='pufferfish'?{turnDeadline:g.deadline}:{})});
    }
    else switch(b.dataset.do){
      case'close-modal':closeModal();break;
      case'confirm-kick':await confirmKick();break;
      case'profile':profileModal();break;
      case'settings':settingsModal();break;
      case'reconnect':await connect();toast(state.online?'联机连接已恢复':'暂时无法连接，将继续自动重试');break;
      case'join-modal':joinModal();break;
      case'create':createModal();break;
      case'reset-config':state.config=copy(STANDARD_CONFIG);updateCounts();$('#other-night-seconds').value=STANDARD_CONFIG.otherNightSeconds;$('#witch-self-save').value=STANDARD_CONFIG.witchSelfSave;$('#shuffle-seats').checked=false;if($('#sheriff-enabled'))$('#sheriff-enabled').checked=STANDARD_CONFIG.sheriff;if($('#victory'))$('#victory').value=STANDARD_CONFIG.victory;if($('#night-seconds'))$('#night-seconds').value=STANDARD_CONFIG.nightSeconds;if($('#day-seconds'))$('#day-seconds').value=STANDARD_CONFIG.daySeconds;break;
      case'refresh':await refreshData(true);toast('已刷新');break;
      case'match':await mutation('/api/match');state.page='room';state.replay=null;render();break;
      case'ready':await mutation('/api/ready',{ready:!state.room.players.find(p=>p.id===state.player.id)?.ready});break;
      case'start':await mutation('/api/start');break;
      case'leave':if(state.demo){state.demo=false;state.demoGame=null;state.room=null;state.page='lobby';await connect();}else{await mutation('/api/leave');state.page='lobby';render();await refreshData(true);}break;
      case'copy-room':try{await navigator.clipboard.writeText(state.room.code);toast('房号已复制：'+state.room.code);}catch{toast('房号：'+state.room.code);}break;
      case'copy-invite':{const link=invitationUrl(state.room.code);try{await navigator.clipboard.writeText(link);toast('邀请链接已复制，发给朋友即可加入');}catch{modal('邀请好友',`<p class="muted">将下面的链接发给朋友，或分享房号 ${escape(state.room.code)}。</p><label class="field"><span>邀请链接</span><input class="input" value="${escape(link)}" readonly aria-label="邀请链接"></label>`);}break;}
      case'pass':await submitAction({type:'pass',turnDeadline:state.room.game.deadline});break;
      case'return':await submitAction({type:'return'});break;
      case'observe':await mutation('/api/seat',{seat:null});break;
      case'withdraw':await submitAction({type:'withdraw'});break;
      case'duel':skillModal('duel');break;
      case'explode':skillModal('explode');break;
      case'confirm-skill':await confirmSkill();break;
      case'demo':startDemo();break;
      case'demo-next':demoTimeOffset=Math.max(demoTimeOffset,state.demoGame.deadline-Date.now());advance(state.demoGame,demoNow());syncDemo();break;
    }
  }catch(e){toast(e.message);}finally{state.busy=false;if(b.isConnected && b.dataset.pending!==undefined){delete b.dataset.pending;b.disabled=false;}}
});

let typingTimer, lastTypingSent=0, lastTypingTurn='';
function recordSpeechInput(){
  const room=state.room,g=room?.game;
  if(state.replay||!g?.canSpeak||g.currentSpeakerId!==state.player?.id||g.myAfk||!g.inactivityDeadline)return;
  const turn=`${room.code}:${g.deadline}`;
  const send=async()=>{
    const current=state.room?.game;
    if(state.replay||state.room?.code!==room.code||current?.deadline!==g.deadline||!current.canSpeak||current.myAfk)return;
    lastTypingTurn=turn;lastTypingSent=Date.now();
    try{
      const payload={type:'typing',turnDeadline:g.deadline};
      if(state.demo){await submitAction(payload);return;}
      const result=await request(roomPath('/api/action',room.code),payload);
      const live=state.room?.game,updated=result.room?.game;
      if(state.room?.code===room.code&&live?.deadline===g.deadline&&updated?.deadline===g.deadline&&live.currentSpeakerId===state.player.id&&!live.myAfk&&updated.inactivityDeadline!==undefined){
        live.inactivityDeadline=updated.inactivityDeadline;
        const warning=$('#afk-warning');
        if(warning){warning.dataset.inactivity=updated.inactivityDeadline||0;updateClock();}
      }
    }catch{nextPollAt=Date.now();}
  };
  clearTimeout(typingTimer);
  const wait=lastTypingTurn===turn?1000-(Date.now()-lastTypingSent):0;
  if(wait<=0)void send();
  else typingTimer=setTimeout(send,wait);
}

function saveCodeLanguage(value){if(CODE_LANGUAGES.some(([id])=>id===value)){state.codeLanguage=value;storage.set('codeLanguage',value);}}
document.addEventListener('input',event=>{
  const field=event.target;
  if(field.id==='draft-public'){state.draft=field.value;recordSpeechInput();}
  if(field.id==='draft-wolf')state.wolfDraft=field.value;
  if(field.id==='code-editor'){state.codeDraft=field.value;storage.set('codeDraft',field.value);state.codeSelection={start:field.selectionStart??0,end:field.selectionEnd??0,top:field.scrollTop||0,left:field.scrollLeft||0};const count=$('#code-count');if(count)count.textContent=`${field.value.length} 字符`;syncCodeGutter(field);}
  if(field.id==='code-language')saveCodeLanguage(field.value);
});
document.addEventListener('change',async event=>{if(/^thief-choice-[01]$/.test(event.target.id)){const index=Number(event.target.id.at(-1));if(roleKeys.includes(event.target.value)&&event.target.value!=='thief'){state.config.thiefChoices=[...(state.config.thiefChoices||['villager','seer'])];state.config.thiefChoices[index]=event.target.value;}return;}if(event.target.id==='switch-room'){try{await joinRoom(event.target.value);}catch(e){toast(e.message);render();}return;}if(event.target.id==='code-language')saveCodeLanguage(event.target.value);});
document.addEventListener('scroll',event=>{if(event.target.id==='code-editor')syncCodeGutter(event.target);},true);
document.addEventListener('keyup',event=>{if(event.target.id==='code-editor')syncCodeGutter(event.target);});
document.addEventListener('selectionchange',()=>{if(document.activeElement?.id==='code-editor')syncCodeGutter(document.activeElement);});
document.addEventListener('submit',async event=>{
  event.preventDefault();const f=event.target;if(state.busy)return;state.busy=true;const submit=f.querySelector('[type="submit"]');if(submit){submit.dataset.pending='';submit.disabled=true;}
  try{
    if(f.id==='settings-form'){
      let url=$('#api-base').value.trim().replace(/\/$/,'') || defaultApi;if(url){const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw new Error('请填写不含路径、账户或参数的 HTTP(S) 地址');if(u.pathname!=='/')throw new Error('只需填写服务器域名，不需要 /api 路径');if(location.protocol==='https:'&&u.protocol!=='https:')throw new Error('当前网站使用 HTTPS，服务器也需要 HTTPS');}
      if(connectPromise)throw new Error('正在连接，请稍候再保存');
      if(state.room&&!state.demo&&url!==state.apiBase)throw new Error('请先离开当前房间，再更换服务器');const sameServer=url===state.apiBase;state.apiBase=url;storage.set('apiBase',url===defaultApi?'':url);state.demo=false;if(!sameServer){state.room=null;state.rooms=[];state.history=[];state.standings=[];state.page='lobby';}closeModal();await connect();toast(state.online?'连接成功':'连接失败，页面顶部显示了出错的步骤');
    }else if(f.id==='profile-form'){
      const name=$('#player-name').value.trim();if(!name||name.length>16)throw new Error('昵称需要 1–16 字');if(state.room?.game&&state.room.game.phase!=='finished')throw new Error('对局中不能修改昵称');if(state.online&&!state.demo){const s=await request('/api/session',{name});state.player=s.player;state.token=s.token;sessionStore.set('token:'+state.apiBase,s.token);}state.name=name;storage.set('name',name);closeModal();render();
    }else if(f.id==='create-form'){
      const thiefChoices=state.config.roles.thief?[0,1].map(index=>$('#thief-choice-'+index)?.value||(state.config.thiefChoices||['villager','seer'])[index]):state.config.thiefChoices;const config=validateConfig({...state.config,thiefChoices,sheriff:$('#sheriff-enabled').checked,victory:$('#victory').value,nightSeconds:+$('#night-seconds').value,otherNightSeconds:+$('#other-night-seconds').value,witchSelfSave:$('#witch-self-save').value,shuffleSeats:$('#shuffle-seats').checked,daySeconds:+$('#day-seconds').value});await mutation('/api/rooms',{name:$('#room-name').value.trim(),config,visibility:$('#visibility').value});closeModal();state.replay=null;state.page='room';render();
    }else if(f.id==='join-form'||f.id==='quick-join'){await joinRoom(new FormData(f).get('code').trim());}
    else if(f.dataset.chat){
      const channel=f.dataset.chat, draftKey=channel==='wolf'?'wolfDraft':'draft', sentDraft=state[draftKey], sentScope=draftScope, text=sentDraft.trim();if(!text)throw new Error('请输入发言内容');
      if(!canSendChat(state.room,channel))throw new Error('当前不能发送消息');
      if(state.demo){const g=state.room.game;state.room.messages.push({name:state.name,seat:g.players.find(p=>p.id===state.player.id)?.seat,text,channel,at:demoNow()});}
      else await mutation('/api/chat',{text,channel});
      if(sentScope===draftScope && state[draftKey]===sentDraft){
        state[draftKey]='';
        const field=$('#draft-'+channel);
        if(field && field.value===sentDraft)field.value='';
      }else if(roomDrafts.get(sentScope)?.[draftKey]===sentDraft){
        roomDrafts.get(sentScope)[draftKey]='';
      }
      render();
    }
  }catch(e){const error=f.querySelector('.form-error');if(error)error.textContent=e.message;else toast(e.message);}finally{state.busy=false;if(submit?.isConnected && submit.dataset.pending!==undefined){delete submit.dataset.pending;submit.disabled=false;}}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
    const field=e.target,form=field?.form,channel=form?.dataset.chat;
    if((channel==='public'||channel==='wolf')&&field.id==='draft-'+channel){
      e.preventDefault();
      const send=form.querySelector('[type="submit"]');
      if(!e.repeat&&!state.busy&&send&&!send.disabled&&field.value.trim()&&canSendChat(state.room,channel))form.requestSubmit(send);
      return;
    }
  }
  if(e.key==='Escape')closeModal();
  if(e.key==='Tab'&&state.modal){const list=[...document.querySelectorAll('.modal button,.modal input,.modal select,.modal textarea')].filter(x=>!x.disabled);if(!list.length)return;const first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
});
setInterval(()=>{
  updateClock();demoTick();
  if(state.demo||state.busy||pollLock)return;
  if(state.online){if(Date.now()>=nextPollAt)refreshData();}
  else if(!state.checking&&!connectPromise&&Date.now()>=nextReconnectAt)connect({quiet:true});
},500);
window.addEventListener('storage', async event => {
  if (event.key !== 'moonwolf:token:' + state.apiBase || event.newValue === state.token || !event.newValue || state.demo) return;
  if (connectPromise) await connectPromise;
  if (!state.demo && storage.get('token:' + state.apiBase) !== state.token) await connect({quiet:true});
});
window.addEventListener('online',()=>{if(!state.demo&&!state.online)connect({quiet:true});});
document.addEventListener('visibilitychange',()=>{nextPollAt=Date.now()+pollDelay();if(document.visibilityState==='visible'&&!state.demo){if(state.online)refreshData();else connect({quiet:true});}});
render();connect();
