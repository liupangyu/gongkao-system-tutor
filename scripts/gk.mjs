#!/usr/bin/env node
// gk.mjs — 公考体系库 / 错题本 工具（Node 18+，零依赖）
// 用法见：node scripts/gk.mjs help
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MODULES = {
YY: '言语理解与表达',
SL: '数量关系',
PD: '判断推理',
ZL: '资料分析',
CS: '常识判断',
SH: '申论',
QT: '其他',
};
const MODULE_ALIASES = {
言语: 'YY', 言语理解: 'YY', 言语理解与表达: 'YY',
数量: 'SL', 数量关系: 'SL', 数学运算: 'SL',
判断: 'PD', 判断推理: 'PD',
资料: 'ZL', 资料分析: 'ZL',
常识: 'CS', 常识判断: 'CS',
申论: 'SH',
其他: 'QT',
};
const KINDS = ['method', 'step', 'mnemonic', 'pitfall', 'example', 'framework', 'knowledge', 'principle'];
const KIND_CN = { method: '方法', step: '步骤', mnemonic: '口诀', pitfall: '易错点', example: '例题', framework: '答题框架', knowledge: '知识点', principle: '总原则'};
const SOURCE_TYPES = ['handout', 'transcript', 'note', 'video', 'book'];
const CAUSES = ['方法没想到', '方法用错', '步骤错', '计算错', '审题错', '知识点缺', '时间不够', '蒙的'];

// ---------- 工具函数 ----------
function die(msg, code = 1) { console.error('错误：' + msg); process.exit(code);}
function readJSON(f) {
if (!fs.existsSync(f)) die(`找不到文件 ${f}`);
const raw = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
try { return JSON.parse(raw);} catch (e) { die(`${f} 不是合法 JSON：${e.message}`);}
}
function writeJSON(f, obj) { fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true}); fs.writeFileSync(f, JSON.stringify(obj, null, 2) + '\n', 'utf8');}
function now() { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;}
function hash(s) { return crypto.createHash('sha256').update(String(s || ''), 'utf8').digest('hex').slice(0, 16);}
function norm(s) { return String(s || '').replace(/[\s，。、；：！？,.;:!?“”"'‘’（）()\[\]《》<>—\-]/g, '').toLowerCase();}
function moduleCode(m) {
if (!m) return null;
const s = String(m).trim();
if (MODULES[s.toUpperCase()]) return s.toUpperCase();
if (MODULE_ALIASES[s]) return MODULE_ALIASES[s];
for (const [k, v] of Object.entries(MODULE_ALIASES)) if (s.startsWith(k)) return v;
return null;
}
const BOOL_FLAGS = new Set(['all', 'all-draft', 'dry-run', 'json', 'force', 'allow-outside']);
function parseArgs(argv) {
const pos = []; const opt = {};
for (let i = 0; i < argv.length; i++) {
const a = argv[i];
if (a.startsWith('--')) {
const k = a.slice(2);
const nx = argv[i + 1];
if (BOOL_FLAGS.has(k) || nx === undefined || nx.startsWith('--')) opt[k] = true; else { opt[k] = nx; i++;}
} else pos.push(a);
}
return { pos, opt};
}
function bigrams(s) { const t = norm(s); const set = new Set(); for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2)); if (t.length === 1) set.add(t); return set;}
function similarity(a, b) { const A = bigrams(a), B = bigrams(b); if (!A.size ||!B.size) return 0; let inter = 0; for (const x of A) if (B.has(x)) inter++; return (2 * inter) / (A.size + B.size);}
function srcText(lib, src) {
if (!src) return '（无出处）';
const s = (lib.sources || []).find((x) => x.id === src.sid);
return `${s? '《' + s.title + '》': src.sid}${src.loc? ' ' + src.loc: ''}`;
}
function loadLib(f) {
const lib = readJSON(f);
if (!lib.meta ||!Array.isArray(lib.entries) ||!Array.isArray(lib.sources)) die(`${f} 不是体系库（缺 meta / sources / entries）`);
return lib;
}
function nextEntryId(lib, mcode) {
let max = 0;
for (const e of lib.entries) { const m = /^([A-Z]{2})-(\d+)$/.exec(e.id || ''); if (m && m[1] === mcode) max = Math.max(max, +m[2]);}
return `${mcode}-${String(max + 1).padStart(3, '0')}`;
}
function nextSourceId(lib) { let max = 0; for (const s of lib.sources) { const m = /^S(\d+)$/.exec(s.id || ''); if (m) max = Math.max(max, +m[1]);} return 'S' + (max + 1);}

// ---------- 条目校验 ----------
function validateEntry(lib, e) {
const errs = [];
const warns = [];
if (!moduleCode(e.module)) errs.push(`module「${e.module}」不认识（可用：${Object.values(MODULES).join('/')}）`);
if (!e.type ||!String(e.type).trim()) errs.push('缺 type（题型，如 逻辑填空 / 图形推理 / 归纳概括）');
if (!e.kind ||!KINDS.includes(e.kind)) errs.push(`kind 必须是 ${KINDS.join('/')} 之一`);
if (!e.title ||!String(e.title).trim()) errs.push('缺 title（条目标题）');
if (!e.content ||!String(e.content).trim()) errs.push('缺 content（老师原意内容）');
if (!e.source || typeof e.source!== 'object') errs.push('缺 source（出处必填：{sid, loc}）');
else {
if (!e.source.sid) errs.push('source.sid 缺失（先用 source 命令登记讲义/文字稿）');
else if (!lib.sources.find((s) => s.id === e.source.sid)) errs.push(`source.sid「${e.source.sid}」没登记过`);
if (!e.source.loc ||!String(e.source.loc).trim()) errs.push('source.loc 缺失（页码 P12 / 时间 12:30 / 段落 §3）');
}
if (e.kind === 'mnemonic' &&!e.mnemonic) errs.push('kind=mnemonic 但没有 mnemonic 字段（口诀原文）');
if (e.kind === 'method' && (!Array.isArray(e.steps) || e.steps.length === 0)) warns.push('方法类条目建议写 steps（步骤数组）');
if (e.kind === 'framework' && (!Array.isArray(e.points) || e.points.length === 0)) warns.push('答题框架建议写 points（得分点/结构要素数组）');
return { errs, warns};
}

// ---------- 命令 ----------
const cmds = {};

cmds.help = () => {
console.log(`gk.mjs — 公考体系库与错题本工具（Node 18+，零依赖）

体系库：
init <目录> [--name 名称] [--exam 国考|省考|事业单位|选调] 新建体系库 system.json + 错题本 wrongbook.json
source <库> --title 名称 --type handout|transcript|note|video|book [--file 路径] [--note 说明]
登记一份讲义/文字稿，返回出处编号 S1、S2…
sources <库> 列出已登记出处
add <库> <条目.json> 追加条目（单个对象或数组），出处必填，自动编号，状态=draft
confirm <库> <ID...> | --all-draft 用户确认后把条目设为 confirmed，并锁定口诀指纹
edit <库> <ID> --field 字段 --value 值 改单个字段（改口诀会解锁回 draft，需重新确认）
check <库> 体检：缺出处/未登记出处/重号/口诀被改/重复/冲突/未确认
lookup <库> <关键词...> [--module 言语] [--type 题型] [--all] [--json]
查条目（默认只查已确认的；--all 含草稿）
tree <库> 模块→题型覆盖图（条目数、确认数）
rubric <库> --type 题型 申论/主观题：打印该题型答题框架与得分点清单
merge <库> <另一个库或条目.json> 合并，自动改号，疑似冲突标 conflict
export <库> [--out 文件.md] [--all] 导出体系手册 Markdown
verify <库> <讲解稿.md|-> [--allow-outside] [--json]
  讲解稿防发散校验：引用的条目必须存在且已确认、每步有依据、口诀原文、无“另一种思路/秒杀/小技巧”、体系外参考默认禁止
check <库> --draft <讲解稿.md> 等同 verify
lookup <库> --id PD-001,SL-001 按编号取条目（不存在或未确认 → 返回码 2）

错题本：
wrong add <错题本> --lib <库> <错题.json> 记一道错题（关联条目必须是已确认条目）
wrong list <错题本> [--type 题型]
wrong stats <错题本> [--lib <库>] [--json] 高频错题型/错因统计 + 回看讲义建议
wrong export <错题本> [--lib <库>] [--out 文件.md]

其他：
causes 列出可用错因
help`);
};

cmds.causes = () => { console.log(CAUSES.join('\n'));};

cmds.init = ({ pos, opt}) => {
const dir = pos[0] || die('用法：init <目录>');
fs.mkdirSync(dir, { recursive: true});
const libF = path.join(dir, 'system.json');
const wbF = path.join(dir, 'wrongbook.json');
if (fs.existsSync(libF) &&!opt.force) die(`${libF} 已存在（要覆盖加 --force）`);
const lib = {
meta: { name: opt.name || '我的公考体系库', exam: opt.exam || '未指定', version: 1, created: now(), updated: now(), schema: 'gk-system-1'},
sources: [],
entries: [],
};
writeJSON(libF, lib);
if (!fs.existsSync(wbF) || opt.force) writeJSON(wbF, { meta: { created: now(), schema: 'gk-wrongbook-1'}, items: []});
fs.mkdirSync(path.join(dir, 'materials'), { recursive: true});
console.log(`已建好：${libF}\n ${wbF}\n ${path.join(dir, 'materials')}（讲义/文字稿放这里）`);
};

cmds.source = ({ pos, opt}) => {
const f = pos[0] || die('用法：source <库> --title 名称 --type handout');
const lib = loadLib(f);
if (!opt.title || opt.title === true) die('缺 --title');
const type = opt.type || 'handout';
if (!SOURCE_TYPES.includes(type)) die(`--type 必须是 ${SOURCE_TYPES.join('/')}`);
const dup = lib.sources.find((s) => norm(s.title) === norm(opt.title));
if (dup) { console.log(`已登记过：${dup.id}《${dup.title}》，不重复登记`); return;}
const s = { id: nextSourceId(lib), title: String(opt.title), type, file: opt.file && opt.file!== true? String(opt.file): '', note: opt.note && opt.note!== true? String(opt.note): '', added: now()};
lib.sources.push(s); lib.meta.updated = now();
writeJSON(f, lib);
console.log(`已登记出处 ${s.id}《${s.title}》（${type}）`);
};

cmds.sources = ({ pos}) => {
const lib = loadLib(pos[0] || die('用法：sources <库>'));
if (!lib.sources.length) { console.log('还没登记任何出处'); return;}
for (const s of lib.sources) {
const n = lib.entries.filter((e) => e.source && e.source.sid === s.id).length;
console.log(`${s.id}\t${s.type}\t《${s.title}》\t条目 ${n}${s.file? '\t' + s.file: ''}`);
}
};

function findDupConflict(lib, e) {
const out = { dup: [], conflict: []};
const mc = moduleCode(e.module);
for (const x of lib.entries) {
if (x.id === e.id) continue;
if (moduleCode(x.module)!== mc || norm(x.type)!== norm(e.type)) continue;
const st = similarity(x.title, e.title);
const sc = similarity(x.content, e.content);
if (st >= 0.85 && sc >= 0.6) { out.dup.push(x.id); continue;}
if (x.kind === e.kind && st >= 0.6) {
if (e.kind === 'mnemonic' && x.mnemonic && e.mnemonic && norm(x.mnemonic)!== norm(e.mnemonic)) out.conflict.push(x.id);
else if (sc < 0.35 && (x.source?.sid!== e.source?.sid)) out.conflict.push(x.id);
}
}
return out;
}

cmds.add = ({ pos, opt}) => {
const f = pos[0]; const jf = pos[1];
if (!f ||!jf) die('用法：add <库> <条目.json>');
const lib = loadLib(f);
let data = readJSON(jf);
if (!Array.isArray(data)) data = data.entries && Array.isArray(data.entries)? data.entries: [data];
let ok = 0, bad = 0;
const report = [];
const staged = [];
for (const raw of data) {
const e = {...raw};
const { errs, warns} = validateEntry(lib, e);
if (errs.length) { bad++; report.push(`✗ 「${e.title || '无标题'}」被拒：${errs.join('；')}`); continue;}
const mc = moduleCode(e.module);
e.module = MODULES[mc];
e.id = nextEntryId({ entries: [...lib.entries,...staged]}, mc);
e.status = 'draft';
e.added = now();
delete e.lock;
const dc = findDupConflict({ entries: [...lib.entries,...staged]}, e);
if (dc.dup.length) { e.flags = [...(e.flags || []), 'duplicate']; e.dupOf = dc.dup; warns.push(`疑似和 ${dc.dup.join(',')} 重复`);}
if (dc.conflict.length) { e.flags = [...(e.flags || []), 'conflict']; e.conflictWith = dc.conflict; warns.push(`疑似和 ${dc.conflict.join(',')} 冲突，需用户裁定`);}
staged.push(e); ok++;
report.push(`✓ ${e.id} ${KIND_CN[e.kind]}「${e.title}」← ${srcText(lib, e.source)}${warns.length? ' ⚠ ' + warns.join('；'): ''}`);
}
lib.entries.push(...staged);
lib.meta.updated = now();
if (ok) lib.meta.version = (lib.meta.version || 1) + 1;
if (!opt['dry-run']) writeJSON(f, lib);
console.log(report.join('\n'));
console.log(`\n新增 ${ok} 条（全部为草稿，等用户确认），拒收 ${bad} 条${opt['dry-run']? '（试运行，未写入）': ''}`);
if (bad) process.exitCode = 1;
};

cmds.confirm = ({ pos, opt}) => {
const f = pos[0] || die('用法：confirm <库> <ID...> | --all-draft');
const lib = loadLib(f);
let ids = pos.slice(1);
if (opt['all-draft']) ids = lib.entries.filter((e) => e.status === 'draft').map((e) => e.id);
if (!ids.length) die('没指定要确认的条目');
let n = 0;
for (const id of ids) {
const e = lib.entries.find((x) => x.id === id);
if (!e) { console.log(`✗ 没有条目 ${id}`); process.exitCode = 1; continue;}
if (e.flags && e.flags.includes('conflict') &&!opt.force) { console.log(`✗ ${id} 有未裁定冲突（和 ${(e.conflictWith || []).join(',')}），先让用户裁定，或加 --force`); process.exitCode = 1; continue;}
e.status = 'confirmed';
e.confirmed = now();
e.lock = { mnemonic: hash(e.mnemonic || ''), content: hash(e.content)};
if (e.flags) { e.flags = e.flags.filter((x) => x!== 'conflict'); if (!e.flags.length) delete e.flags;}
n++;
}
lib.meta.updated = now();
writeJSON(f, lib);
console.log(`已确认 ${n} 条`);
};

cmds.edit = ({ pos, opt}) => {
const [f, id] = pos;
if (!f ||!id ||!opt.field || opt.value === undefined) die('用法：edit <库> <ID> --field 字段 --value 值');
const lib = loadLib(f);
const e = lib.entries.find((x) => x.id === id) || die(`没有条目 ${id}`);
const field = String(opt.field);
if (['id', 'status', 'lock'].includes(field)) die(`${field} 不能直接改`);
let v = opt.value === true? '': String(opt.value);
if (['steps', 'pitfalls', 'points', 'keywords'].includes(field)) v = v.split(/[|｜]/).map((x) => x.trim()).filter(Boolean);
if (field.startsWith('source.')) { e.source = e.source || {}; e.source[field.slice(7)] = v;} else e[field] = v;
const { errs} = validateEntry(lib, e);
if (errs.length) die('改完不合格：' + errs.join('；'));
if (['mnemonic', 'content'].includes(field) && e.status === 'confirmed') { e.status = 'draft'; delete e.lock; console.log(`注意：${id} 的${field === 'mnemonic'? '口诀': '内容'}改了，已退回草稿，要用户重新确认`);}
lib.meta.updated = now();
writeJSON(f, lib);
console.log(`已改 ${id}.${field}`);
};

function runCheck(lib) {
const errors = []; const warnings = []; const seen = new Map();
for (const s of lib.sources) if (!SOURCE_TYPES.includes(s.type)) warnings.push(`出处 ${s.id} 类型「${s.type}」不标准`);
for (const e of lib.entries) {
if (seen.has(e.id)) errors.push(`编号重复：${e.id}`); seen.set(e.id, true);
const { errs, warns} = validateEntry(lib, e);
for (const x of errs) errors.push(`${e.id}：${x}`);
for (const x of warns) warnings.push(`${e.id}：${x}`);
if (e.status === 'confirmed') {
if (!e.lock) errors.push(`${e.id}：已确认但没有锁定指纹（可能被手改过 JSON）`);
else {
if (e.lock.mnemonic!== hash(e.mnemonic || '')) errors.push(`${e.id}：口诀和确认时不一致（老师口诀不许改写，要改走 edit 并重新确认）`);
if (e.lock.content!== hash(e.content)) errors.push(`${e.id}：内容和确认时不一致（要改走 edit 并重新确认）`);
}
} else if (e.status === 'draft') warnings.push(`${e.id}：还是草稿，讲题时不能当依据`);
else errors.push(`${e.id}：status「${e.status}」不认识`);
if (e.flags?.includes('conflict')) warnings.push(`${e.id}：和 ${(e.conflictWith || []).join(',')} 有冲突待裁定`);
}
// 两两重复（不同来源加进来的）
for (let i = 0; i < lib.entries.length; i++) for (let j = i + 1; j < lib.entries.length; j++) {
const a = lib.entries[i], b = lib.entries[j];
if (moduleCode(a.module)!== moduleCode(b.module) || norm(a.type)!== norm(b.type)) continue;
if (similarity(a.title, b.title) >= 0.85 && similarity(a.content, b.content) >= 0.6) warnings.push(`${a.id} 和 ${b.id} 疑似重复`);
}
// 覆盖：每个题型至少要有方法类条目
const types = {};
for (const e of lib.entries) { const k = `${e.module}/${e.type}`; (types[k] = types[k] || new Set()).add(e.kind);}
for (const [k, set] of Object.entries(types)) {
if (k.startsWith('申论') &&!set.has('framework')) warnings.push(`题型「${k}」没有答题框架（framework）条目`);
else if (!k.startsWith('申论') && !k.startsWith('常识') &&!set.has('method') &&!set.has('step')) warnings.push(`题型「${k}」没有方法/步骤条目，讲题时只能说“体系没覆盖方法”`);
}
return { errors, warnings};
}

cmds.check = ({ pos, opt}) => {
if (opt.draft) return cmds.verify({ pos: [pos[0], opt.draft], opt });
const f = pos[0] || die('用法：check <库>');
const lib = loadLib(f);
const { errors, warnings} = runCheck(lib);
const c = lib.entries.filter((e) => e.status === 'confirmed').length;
if (opt.json) { console.log(JSON.stringify({ errors, warnings, entries: lib.entries.length, confirmed: c}, null, 2));}
else {
for (const x of errors) console.log('ERROR ' + x);
for (const x of warnings) console.log('WARN ' + x);
console.log(`\n条目 ${lib.entries.length}（已确认 ${c}），出处 ${lib.sources.length}；ERROR ${errors.length}，WARN ${warnings.length}`);
}
if (errors.length) process.exitCode = 1;
};

function scoreEntry(e, words) {
let s = 0;
const fields = [[e.type, 6], [e.title, 5], [(e.keywords || []).join(' '), 5], [e.mnemonic, 4], [e.content, 2], [(e.steps || []).join(' '), 2], [(e.pitfalls || []).join(' '), 1], [(e.points || []).join(' '), 2]];
for (const w of words) {
const nw = norm(w); if (!nw) continue;
for (const [txt, wt] of fields) { if (txt && norm(txt).includes(nw)) s += wt;}
}
return s;
}

cmds.lookup = ({ pos, opt}) => {
const f = pos[0] || die('用法：lookup <库> <关键词...>');
const lib = loadLib(f);
const words = pos.slice(1);
if (opt.id) {
const want = String(opt.id).split(/[,，\s]+/).filter(Boolean);
const got = []; let bad = 0;
for (const id of want) {
const e = lib.entries.find((x) => x.id === id);
if (!e) { console.log(`ERROR ${id}：体系库里没有这个条目，讲题不能引用`); bad++; continue;}
if (e.status !== 'confirmed' && !opt.all) { console.log(`ERROR ${id}：还是草稿，未经确认不能引用`); bad++; continue;}
got.push(e);
}
if (opt.json) console.log(JSON.stringify(got.map((e) => ({ ...e, _source: srcText(lib, e.source)})), null, 2));
else for (const e of got) console.log(`[${e.id}] ${e.module} / ${e.type} / ${KIND_CN[e.kind]}：${e.title}\n 内容：${e.content}${e.mnemonic ? '\n 口诀（原文，不许改）：' + e.mnemonic : ''}\n 出处：${srcText(lib, e.source)}`);
if (bad) process.exitCode = 2;
return;
}
let list = lib.entries.filter((e) => opt.all || e.status === 'confirmed');
if (opt.module) { const mc = moduleCode(opt.module) || die(`--module「${opt.module}」不认识`); list = list.filter((e) => moduleCode(e.module) === mc);}
if (opt.type) list = list.filter((e) => norm(e.type).includes(norm(opt.type)));
let scored = list.map((e) => ({ e, s: words.length? scoreEntry(e, words): 1})).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
const limit = opt.limit? +opt.limit: 8;
scored = scored.slice(0, limit);
if (opt.json) { console.log(JSON.stringify(scored.map((x) => ({...x.e, _score: x.s, _source: srcText(lib, x.e.source)})), null, 2)); return;}
if (!scored.length) { console.log('体系库里没查到相关的已确认条目 → 按铁律：讲题时要说“老师体系里没讲这类”'); process.exitCode = 2; return;}
for (const { e, s} of scored) {
console.log(`[${e.id}] ${e.module} / ${e.type} / ${KIND_CN[e.kind]}：${e.title} （匹配分 ${s}${e.status!== 'confirmed'? '，草稿': ''}）`);
console.log(` 内容：${e.content}`);
if (e.mnemonic) console.log(` 口诀（原文，不许改）：${e.mnemonic}`);
if (e.steps?.length) e.steps.forEach((x, i) => console.log(` 步骤${i + 1}：${x}`));
if (e.points?.length) e.points.forEach((x, i) => console.log(` 要点${i + 1}：${x}`));
if (e.pitfalls?.length) console.log(` 易错：${e.pitfalls.join('；')}`);
console.log(` 出处：${srcText(lib, e.source)}`);
}
};

cmds.tree = ({ pos}) => {
const lib = loadLib(pos[0] || die('用法：tree <库>'));
const t = {};
for (const e of lib.entries) {
const m = e.module; const ty = e.type;
t[m] = t[m] || {}; t[m][ty] = t[m][ty] || { n: 0, c: 0, kinds: new Set()};
t[m][ty].n++; if (e.status === 'confirmed') t[m][ty].c++; t[m][ty].kinds.add(KIND_CN[e.kind]);
}
for (const code of Object.keys(MODULES)) {
const m = MODULES[code];
if (!t[m]) { console.log(`${m}：（体系空白）`); continue;}
console.log(`${m}`);
for (const [ty, v] of Object.entries(t[m])) console.log(` └ ${ty}：${v.n} 条（已确认 ${v.c}）[${[...v.kinds].join('、')}]`);
}
};

cmds.rubric = ({ pos, opt}) => {
const f = pos[0] || die('用法：rubric <库> --type 题型');
const lib = loadLib(f);
if (!opt.type || opt.type === true) die('缺 --type（如 归纳概括 / 提出对策 / 综合分析 / 公文写作 / 大作文）');
const list = lib.entries.filter((e) => e.status === 'confirmed' && norm(e.type).includes(norm(opt.type)) && ['framework', 'method', 'step', 'pitfall', 'mnemonic', 'principle'].includes(e.kind));
if (!list.length) { console.log(`体系库里没有「${opt.type}」的已确认答题框架 → 不能自创框架打分，只能告诉用户“老师体系里没讲这类”`); process.exitCode = 2; return;}
console.log(`「${opt.type}」评分清单（只来自老师体系）`);
let k = 1;
for (const e of list) {
console.log(`\n[${e.id}] ${KIND_CN[e.kind]}：${e.title} ← ${srcText(lib, e.source)}`);
if (e.points?.length) for (const p of e.points) console.log(` □ ${k++}. ${p}`);
if (e.steps?.length) for (const p of e.steps) console.log(` □ ${k++}. ${p}`);
if (e.mnemonic) console.log(` 口诀：${e.mnemonic}`);
if (e.pitfalls?.length) for (const p of e.pitfalls) console.log(` ✗ 扣分：${p}`);
}
};

cmds.merge = ({ pos, opt}) => {
const [f, g] = pos; if (!f ||!g) die('用法：merge <库> <另一个库.json>');
const lib = loadLib(f);
const other = readJSON(g);
const srcMap = {};
for (const s of other.sources || []) {
const ex = lib.sources.find((x) => norm(x.title) === norm(s.title));
if (ex) srcMap[s.id] = ex.id;
else { const ns = {...s, id: nextSourceId(lib)}; lib.sources.push(ns); srcMap[s.id] = ns.id;}
}
const items = Array.isArray(other)? other: other.entries || [];
let ok = 0, bad = 0, dup = 0, conf = 0;
for (const raw of items) {
const e = JSON.parse(JSON.stringify(raw));
if (e.source?.sid && srcMap[e.source.sid]) e.source.sid = srcMap[e.source.sid];
const { errs} = validateEntry(lib, e);
if (errs.length) { bad++; console.log(`✗ 「${e.title}」拒收：${errs.join('；')}`); continue;}
const mc = moduleCode(e.module); e.module = MODULES[mc];
const exact = lib.entries.find((x) => norm(x.title) === norm(e.title) && norm(x.content) === norm(e.content) && norm(x.type) === norm(e.type));
if (exact) { dup++; continue;}
e.id = nextEntryId(lib, mc); e.status = 'draft'; delete e.lock; e.added = now();
const dc = findDupConflict(lib, e);
if (dc.dup.length) { e.flags = ['duplicate']; e.dupOf = dc.dup;}
if (dc.conflict.length) { e.flags = [...(e.flags || []), 'conflict']; e.conflictWith = dc.conflict; conf++;}
lib.entries.push(e); ok++;
}
lib.meta.updated = now(); lib.meta.version = (lib.meta.version || 1) + 1;
writeJSON(f, lib);
console.log(`合并完成：新增 ${ok}（草稿），完全相同跳过 ${dup}，冲突待裁定 ${conf}，拒收 ${bad}`);
};

function renderEntryMd(lib, e) {
const L = [];
L.push(`#### ${e.id} ${KIND_CN[e.kind]}：${e.title}${e.status!== 'confirmed'? '（草稿）': ''}`);
L.push('');
L.push(e.content);
if (e.mnemonic) L.push('', `> 口诀：${e.mnemonic}`);
if (e.steps?.length) { L.push(''); e.steps.forEach((x, i) => L.push(`${i + 1}. ${x}`));}
if (e.points?.length) { L.push(''); e.points.forEach((x) => L.push(`- ${x}`));}
if (e.pitfalls?.length) { L.push('', '易错：'); e.pitfalls.forEach((x) => L.push(`- ${x}`));}
if (e.examples?.length) { L.push('', '例题：'); e.examples.forEach((x) => L.push(`- ${typeof x === 'string'? x: JSON.stringify(x)}`));}
L.push('', `出处：${srcText(lib, e.source)}`, '');
return L.join('\n');
}

cmds.export = ({ pos, opt}) => {
const f = pos[0] || die('用法：export <库> [--out 文件.md]');
const lib = loadLib(f);
const list = lib.entries.filter((e) => opt.all || e.status === 'confirmed');
const L = [`# ${lib.meta.name}`, '', `考试：${lib.meta.exam}　版本：v${lib.meta.version}　更新：${lib.meta.updated}　条目：${list.length}`, '', '## 出处', ''];
for (const s of lib.sources) L.push(`- ${s.id}《${s.title}》（${s.type}）`);
L.push('');
for (const code of Object.keys(MODULES)) {
const m = MODULES[code]; const es = list.filter((e) => e.module === m);
if (!es.length) continue;
L.push(`## ${m}`, '');
const types = [...new Set(es.map((e) => e.type))];
for (const ty of types) {
L.push(`### ${ty}`, '');
const order = ['principle', 'method', 'step', 'mnemonic', 'framework', 'knowledge', 'pitfall', 'example'];
for (const k of order) for (const e of es.filter((x) => x.type === ty && x.kind === k)) L.push(renderEntryMd(lib, e));
}
}
const out = L.join('\n');
if (opt.out && opt.out!== true) { fs.writeFileSync(opt.out, out, 'utf8'); console.log(`已导出 ${list.length} 条到 ${opt.out}`);} else console.log(out);
};

// ---------- 错题本 ----------
function loadWb(f) { const wb = readJSON(f); if (!Array.isArray(wb.items)) die(`${f} 不是错题本（缺 items）`); return wb;}

const wrong = {};
wrong.add = ({ pos, opt}) => {
const [f, jf] = pos; if (!f ||!jf) die('用法：wrong add <错题本> --lib <库> <错题.json>');
if (!opt.lib || opt.lib === true) die('缺 --lib <体系库>（错题必须挂到体系条目上）');
const wb = loadWb(f); const lib = loadLib(opt.lib);
let data = readJSON(jf); if (!Array.isArray(data)) data = [data];
let ok = 0;
for (const raw of data) {
const q = {...raw}; const errs = [];
if (!q.stem ||!String(q.stem).trim()) errs.push('缺 stem（题干摘要）');
if (!moduleCode(q.module)) errs.push(`module「${q.module}」不认识`);
if (!q.type) errs.push('缺 type（题型）');
if (!q.cause ||!CAUSES.includes(q.cause)) errs.push(`cause 必须是：${CAUSES.join('/')}`);
q.entries = Array.isArray(q.entries)? q.entries: (q.entries? [q.entries]: []);
q.outOfSystem =!!q.outOfSystem;
if (!q.entries.length &&!q.outOfSystem) errs.push('没关联体系条目：要么填 entries，要么标 outOfSystem:true（体系没覆盖）');
for (const id of q.entries) {
const e = lib.entries.find((x) => x.id === id);
if (!e) errs.push(`关联条目 ${id} 不存在`);
else if (e.status!== 'confirmed') errs.push(`关联条目 ${id} 还是草稿，不能当讲题依据`);
}
if (errs.length) { console.log(`✗ 「${String(q.stem || '').slice(0, 20)}」没记上：${errs.join('；')}`); process.exitCode = 1; continue;}
q.module = MODULES[moduleCode(q.module)];
q.id = 'W' + String(wb.items.length + 1).padStart(4, '0');
q.date = q.date || now().slice(0, 10);
q.redo = q.redo || [];
wb.items.push(q); ok++;
console.log(`✓ ${q.id} ${q.module}/${q.type} 错因：${q.cause} 关联：${q.entries.join(',') || '体系外'}`);
}
writeJSON(f, wb);
console.log(`记了 ${ok} 道错题，错题本共 ${wb.items.length} 道`);
};

wrong.list = ({ pos, opt}) => {
const wb = loadWb(pos[0] || die('用法：wrong list <错题本>'));
let it = wb.items;
if (opt.type) it = it.filter((q) => norm(q.type).includes(norm(opt.type)));
for (const q of it) console.log(`${q.id}\t${q.date}\t${q.module}/${q.type}\t${q.cause}\t${(q.entries || []).join(',') || '体系外'}\t${String(q.stem).slice(0, 30)}`);
console.log(`共 ${it.length} 道`);
};

function stats(wb, lib) {
const byType = {}, byCause = {}, byEntry = {};
for (const q of wb.items) {
const k = `${q.module}/${q.type}`; byType[k] = (byType[k] || 0) + 1;
byCause[q.cause] = (byCause[q.cause] || 0) + 1;
for (const id of q.entries || []) byEntry[id] = (byEntry[id] || 0) + 1;
}
const sort = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
const review = [];
if (lib) for (const [id, n] of sort(byEntry).slice(0, 5)) {
const e = lib.entries.find((x) => x.id === id);
if (e) review.push({ id, n, title: e.title, source: srcText(lib, e.source)});
}
const outCount = wb.items.filter((q) => q.outOfSystem).length;
return { total: wb.items.length, byType: sort(byType), byCause: sort(byCause), byEntry: sort(byEntry), review, outOfSystem: outCount};
}

wrong.stats = ({ pos, opt}) => {
const wb = loadWb(pos[0] || die('用法：wrong stats <错题本> [--lib 库]'));
const lib = opt.lib && opt.lib!== true? loadLib(opt.lib): null;
const s = stats(wb, lib);
if (opt.json) { console.log(JSON.stringify(s, null, 2)); return;}
console.log(`错题共 ${s.total} 道（体系外 ${s.outOfSystem} 道）\n\n高频错题型：`);
s.byType.slice(0, 5).forEach(([k, n], i) => console.log(` ${i + 1}. ${k}：${n} 道`));
console.log('\n错因分布：');
s.byCause.forEach(([k, n]) => console.log(` ${k}：${n}（${Math.round((n / Math.max(1, s.total)) * 100)}%）`));
if (s.review.length) { console.log('\n建议回看（按错题关联次数）：'); s.review.forEach((r) => console.log(` ${r.id}「${r.title}」错 ${r.n} 次 → ${r.source}`));}
const top = s.byCause[0];
if (top) {
const tip = { 方法没想到: '回看对应条目的“识别信号”，做题前先默念题型判定', 方法用错: '对比易错点，把相近方法的区分条件抄一遍', 步骤错: '按条目步骤逐步写，不跳步', 计算错: '只练计算，不换方法', 审题错: '读题圈关键词再动手', 知识点缺: '按出处补讲义原文', 时间不够: '限时练同题型', 蒙的: '把蒙的题当没做，按体系重讲一次'}[top[0]];
console.log(`\n最大错因「${top[0]}」：${tip}`);
}
};

wrong.export = ({ pos, opt}) => {
const wb = loadWb(pos[0] || die('用法：wrong export <错题本> [--lib 库] [--out 文件.md]'));
const lib = opt.lib && opt.lib!== true? loadLib(opt.lib): null;
const s = stats(wb, lib);
const L = ['# 错题本', '', `共 ${s.total} 道，体系外 ${s.outOfSystem} 道`, '', '## 高频错题型', ''];
s.byType.forEach(([k, n]) => L.push(`- ${k}：${n}`));
L.push('', '## 错因', ''); s.byCause.forEach(([k, n]) => L.push(`- ${k}：${n}`));
if (s.review.length) { L.push('', '## 建议回看', ''); s.review.forEach((r) => L.push(`- ${r.id}「${r.title}」错 ${r.n} 次 → ${r.source}`));}
L.push('', '## 明细', '');
for (const q of wb.items) {
L.push(`### ${q.id} ${q.module} / ${q.type}（${q.date}）`, '', `题干：${q.stem}`);
if (q.myAnswer || q.answer) L.push(`我的答案：${q.myAnswer || '-'}　正确答案：${q.answer || '-'}`);
L.push(`错因：${q.cause}`);
if (q.entries?.length) L.push(`体系依据：${q.entries.map((id) => { const e = lib?.entries.find((x) => x.id === id); return e? `${id}「${e.title}」(${srcText(lib, e.source)})`: id;}).join('；')}`);
else L.push('体系依据：老师体系里没讲这类（体系外）');
if (q.note) L.push(`备注：${q.note}`);
L.push('');
}
const out = L.join('\n');
if (opt.out && opt.out!== true) { fs.writeFileSync(opt.out, out, 'utf8'); console.log(`已导出到 ${opt.out}`);} else console.log(out);
};

// ---------- verify：讲解稿防发散校验 ----------
const DIVERGE = ['另一种思路', '另一种方法', '另一种解法', '换个思路', '换种思路', '其实还可以', '还可以这样', '更快的方法', '更快的办法', '更快的解法', '更简单的方法', '更简单的办法', '秒杀', '小技巧', '拓展一下', '延伸一下', '补充一个', '顺便说', '通用方法', '很多老师', '大部分老师', '一般老师', '我的建议是用', '技巧：'];
const OUT_START = /体系外参考(?!结束)/;
const OUT_END = /体系外参考结束/;
const STEP_OK = /（(计算|读材料|审题|转写)[^）]*）|\((计算|读材料|审题|转写)[^)]*\)/;
function verifyDraft(lib, text, opt = {}) {
  const errors = [], warns = [];
  const byId = new Map(lib.entries.map((e) => [e.id, e]));
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/);
  let inOut = false, outBlocks = 0, cited = new Set();
  const noCover = /老师体系里(没|没有)讲/.test(text);
  lines.forEach((l, i) => {
    const n = i + 1;
    if (OUT_END.test(l)) { if (!inOut) errors.push(`第${n}行：有“体系外参考结束”但前面没有开头分隔线`); inOut = false; return; }
    if (OUT_START.test(l) && /━|─|-{3,}|【/.test(l)) {
      outBlocks++; inOut = true;
      if (!opt.allowOutside) errors.push(`第${n}行：出现“体系外参考”块，但用户没有明说要体系外的（默认关闭；用户明说后用 --allow-outside）`);
      return;
    }
    if (inOut) return;
    for (const w of DIVERGE) if (l.includes(w)) errors.push(`第${n}行：出现发散用语“${w}”——讲题只用体系库已确认条目，不给另一种思路/体系外技巧`);
    const ids = l.match(/\b[A-Z]{2}-\d{3}\b/g) || [];
    for (const id of ids) {
      cited.add(id);
      const e = byId.get(id);
      if (!e) errors.push(`第${n}行：引用的条目 ${id} 在体系库里不存在`);
      else if (e.status !== 'confirmed') errors.push(`第${n}行：引用的条目 ${id} 还是草稿，未经用户确认不能当依据`);
    }
    if (/^\s*(【按老师的方法拆】)?\s*第\s*\d+\s*步/.test(l) && !ids.length && !STEP_OK.test(l))
      errors.push(`第${n}行：这一步没有标依据条目编号（纯计算/读材料请标“（计算）”“（读材料）”）`);
    const q = l.match(/口诀[“"「]([^”"」]+)[”"」]/);
    if (q) {
      const ms = ids.map((id) => byId.get(id)).filter((e) => e && e.mnemonic);
      if (!ms.length) errors.push(`第${n}行：引用了口诀“${q[1]}”，但这一行没有标口诀所在的条目编号`);
      else if (!ms.some((e) => norm(e.mnemonic).includes(norm(q[1])))) errors.push(`第${n}行：口诀“${q[1]}”和 ${ms.map((e) => e.id).join('/')} 的原文不一致（不许改写老师口诀）`);
    }
  });
  if (inOut) errors.push('体系外参考块没有结束分隔线“体系外参考结束”');
  if (!cited.size && !noCover) errors.push('讲解稿没有引用任何体系条目，也没有说明“老师体系里没讲这类”——不允许脱离体系讲题');
  if (!/【题型】/.test(text) && cited.size) warns.push('没有【题型】行（固定格式见 references/06-tutor-rules.md）');
  return { errors, warns, cited: [...cited], outsideBlocks: outBlocks };
}
cmds.verify = ({ pos, opt }) => {
  const lib = loadLib(pos[0] || die('用法：verify <库> <讲解稿.md|-> [--allow-outside] [--json]'));
  const src = pos[1] || die('用法：verify <库> <讲解稿.md|->');
  const text = src === '-' ? fs.readFileSync(0, 'utf8') : (fs.existsSync(src) ? fs.readFileSync(src, 'utf8') : die(`找不到文件 ${src}`));
  const r = verifyDraft(lib, text, { allowOutside: !!opt['allow-outside'] });
  if (opt.json) console.log(JSON.stringify(r, null, 2));
  else {
    r.errors.forEach((x) => console.log('ERROR ' + x));
    r.warns.forEach((x) => console.log('WARN  ' + x));
    console.log(`讲解稿校验：引用条目 ${r.cited.join('、') || '无'}；ERROR ${r.errors.length}，WARN ${r.warns.length}${r.errors.length ? ' → 不合格，按体系重写后再发给用户' : ' → 合格'}`);
  }
  if (r.errors.length) process.exitCode = 1;
};

cmds.wrong = ({ pos, opt}) => {
const sub = pos[0];
if (!wrong[sub]) die('用法：wrong add|list|stats|export...');
wrong[sub]({ pos: pos.slice(1), opt});
};

// ---------- 入口 ----------
const [cmd,...rest] = process.argv.slice(2);
if (!cmd ||!cmds[cmd]) { cmds.help(); process.exit(cmd? 1: 0);}
cmds[cmd](parseArgs(rest));
