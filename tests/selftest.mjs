#!/usr/bin/env node
// selftest.mjs — gk.mjs 自测（Node 18+，零依赖）。用法：node tests/selftest.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const GK = path.join(ROOT, 'scripts', 'gk.mjs');
const EX = path.join(ROOT, 'assets', 'examples');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'gk-test-'));
const LIB = path.join(T, 'system.json');
const WB = path.join(T, 'wrongbook.json');

let pass = 0, fail = 0;
const fails = [];
function run(...args) {
  const r = spawnSync(process.execPath, [GK, ...args], { encoding: 'utf8' });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('通过 ' + name); }
  else { fail++; fails.push(name); console.log('失败 ' + name + (detail ? '\n    ' + String(detail).slice(0, 400) : '')); }
}
function w(name, obj) { const f = path.join(T, name); fs.writeFileSync(f, JSON.stringify(obj, null, 2)); return f; }
const lib = () => JSON.parse(fs.readFileSync(LIB, 'utf8'));

// 1 help
let r = run('help'); ok('help 能输出命令列表', r.code === 0 && r.out.includes('wrong add'));
// 2 init
r = run('init', T, '--name', '测试库', '--exam', '省考');
ok('init 建库', r.code === 0 && fs.existsSync(LIB) && fs.existsSync(WB) && fs.existsSync(path.join(T, 'materials')), r.out);
// 3 init 不覆盖
r = run('init', T); ok('init 已存在时拒绝覆盖', r.code !== 0 && r.out.includes('已存在'));
// 4-6 source
r = run('source', LIB, '--title', '行测方法示例讲义（自编）', '--type', 'handout');
ok('source 登记 S1', r.out.includes('S1'), r.out);
run('source', LIB, '--title', '示例老师讲题文字稿（自编）', '--type', 'transcript');
run('source', LIB, '--title', '申论框架示例讲义（自编）', '--type', 'handout');
r = run('source', LIB, '--title', '行测方法示例讲义（自编）', '--type', 'handout');
ok('source 同名不重复登记', r.out.includes('已登记过') && lib().sources.length === 3);
r = run('source', LIB, '--title', 'x', '--type', 'pdf');
ok('source 类型不合法被拒', r.code !== 0);
// 7 add 示例
r = run('add', LIB, path.join(EX, 'sample-entries.json'));
ok('add 示例 12 条全部入库', r.code === 0 && lib().entries.length === 12 && r.out.includes('新增 12 条'), r.out);
// 8 自动编号
const ids = lib().entries.map((e) => e.id);
ok('自动编号按模块', ids.includes('YY-001') && ids.includes('PD-003') && ids.includes('SH-002') && ids.includes('CS-001'), ids.join(','));
// 9 模块规范化
ok('模块名规范成全称', lib().entries.every((e) => ['言语理解与表达', '数量关系', '判断推理', '资料分析', '常识判断', '申论'].includes(e.module)));
// 10 全是草稿
ok('入库默认草稿', lib().entries.every((e) => e.status === 'draft'));
// 11 缺出处拒收
let f = w('bad1.json', { module: '判断', type: '图形推理', kind: 'method', title: '无出处', content: 'x' });
r = run('add', LIB, f); ok('缺出处被拒收', r.code === 1 && r.out.includes('缺 source'), r.out);
// 12 出处未登记
f = w('bad2.json', { module: '判断', type: '图形推理', kind: 'method', title: 't', content: 'x', source: { sid: 'S9', loc: 'P1' } });
r = run('add', LIB, f); ok('出处未登记被拒收', r.code === 1 && r.out.includes('没登记过'));
// 13 缺页码
f = w('bad3.json', { module: '判断', type: '图形推理', kind: 'method', title: 't', content: 'x', source: { sid: 'S1', loc: '' } });
r = run('add', LIB, f); ok('缺页码/时间点被拒收', r.code === 1 && r.out.includes('source.loc'));
// 14 模块不认识
f = w('bad4.json', { module: '行测', type: 't', kind: 'method', title: 't', content: 'x', source: { sid: 'S1', loc: 'P1' } });
r = run('add', LIB, f); ok('模块“行测”不认识被拒', r.code === 1 && r.out.includes('不认识'));
// 15 口诀条目缺口诀
f = w('bad5.json', { module: '判断', type: 't', kind: 'mnemonic', title: 't', content: 'x', source: { sid: 'S1', loc: 'P1' } });
r = run('add', LIB, f); ok('口诀条目缺口诀原文被拒', r.code === 1 && r.out.includes('mnemonic'));
// 16 check 草稿 WARN
r = run('check', LIB); ok('check 对草稿只报 WARN 不报 ERROR', r.code === 0 && r.out.includes('WARN') && r.out.includes('ERROR 0'), r.out);
// 17 lookup 默认查不到草稿
r = run('lookup', LIB, '如果', '推出'); ok('lookup 默认不用草稿（返回码2）', r.code === 2 && r.out.includes('老师体系里没讲'));
// 18 lookup --all
r = run('lookup', LIB, '如果', '推出', '--all'); ok('lookup --all 能查到草稿', r.code === 0 && r.out.includes('PD-001'));
// 19 confirm
r = run('confirm', LIB, '--all-draft'); ok('confirm --all-draft 全部确认', lib().entries.every((e) => e.status === 'confirmed' && e.lock), r.out);
// 20 check 干净
r = run('check', LIB); ok('确认后 check 无 ERROR 无 WARN', r.code === 0 && r.out.includes('ERROR 0，WARN 0'), r.out);
// 21 lookup 排序
r = run('lookup', LIB, '如果', '那么', '推出', '--module', '判断', '--json');
let js = []; try { js = JSON.parse(r.out); } catch {}
ok('lookup 翻译推理排第一', js[0] && js[0].id === 'PD-001' && js[0]._source.includes('P40'), r.out.slice(0, 200));
// 22 lookup --type
r = run('lookup', LIB, '--type', '工程'); ok('lookup --type 按题型列出', r.code === 0 && r.out.includes('SL-001') && !r.out.includes('PD-001'));
// 23 手改口诀被抓
const L = lib(); L.entries.find((e) => e.id === 'PD-002').mnemonic = '肯定前件就肯定后件';
fs.writeFileSync(LIB, JSON.stringify(L, null, 2));
r = run('check', LIB); ok('手改已确认口诀 → check 报 ERROR', r.code === 1 && r.out.includes('PD-002') && r.out.includes('口诀'), r.out);
// 24 edit 改口诀退回草稿
r = run('edit', LIB, 'PD-002', '--field', 'mnemonic', '--value', '肯前必肯后，否后必否前；只有才，才后是前');
ok('edit 改口诀 → 自动退回草稿', lib().entries.find((e) => e.id === 'PD-002').status === 'draft' && r.out.includes('退回草稿'), r.out);
run('confirm', LIB, 'PD-002');
r = run('check', LIB); ok('重新确认后 check 恢复干净', r.code === 0 && r.out.includes('ERROR 0'), r.out);
// 26 edit 改出处不退草稿
r = run('edit', LIB, 'SL-001', '--field', 'source.loc', '--value', 'P28');
ok('edit 改页码不影响确认状态', lib().entries.find((e) => e.id === 'SL-001').status === 'confirmed' && lib().entries.find((e) => e.id === 'SL-001').source.loc === 'P28');
// 27 冲突检测
f = w('conf.json', { module: '判断', type: '逻辑判断-翻译推理', kind: 'mnemonic', title: '翻译推理口诀', content: '另一位老师的口诀', mnemonic: '前推后，后不推前', source: { sid: 'S2', loc: '30:00' } });
r = run('add', LIB, f); const ce = lib().entries.find((e) => e.mnemonic === '前推后，后不推前');
ok('同题型口诀不同 → 标冲突', ce && ce.flags && ce.flags.includes('conflict'), r.out);
// 28 冲突不能直接确认
r = run('confirm', LIB, ce.id); ok('有冲突的条目拒绝确认', r.code === 1 && lib().entries.find((e) => e.id === ce.id).status === 'draft', r.out);
// 29 重复检测
f = w('dup.json', { module: '数量', type: '工程问题', kind: 'method', title: '给完工时间：赋值总量', content: '题目只给各自单独完成的时间时，把工作总量赋值为这些时间的最小公倍数，求出各自效率，再列式。', steps: ['a'], source: { sid: 'S1', loc: 'P99' } });
r = run('add', LIB, f); ok('内容几乎相同 → 标疑似重复', r.out.includes('重复'), r.out);
// 30 tree
r = run('tree', LIB); ok('tree 输出覆盖图', r.code === 0 && r.out.includes('逻辑填空') && r.out.includes('（体系空白）'));
// 31 rubric 申论
r = run('rubric', LIB, '--type', '提出对策'); ok('rubric 输出对策题得分点', r.code === 0 && r.out.includes('主体明确') && r.out.includes('SH-002'));
// 32 rubric 无框架
r = run('rubric', LIB, '--type', '大作文'); ok('rubric 无框架时拒绝自创（返回码2）', r.code === 2 && r.out.includes('不能自创'));
// 33 export
const MD = path.join(T, 'handbook.md');
r = run('export', LIB, '--out', MD); const md = fs.existsSync(MD) ? fs.readFileSync(MD, 'utf8') : '';
ok('export 导出手册含出处、不含草稿', md.includes('## 判断推理') && md.includes('出处：') && !md.includes('前推后，后不推前'), r.out);
// 34 wrong add
r = run('wrong', 'add', WB, '--lib', LIB, path.join(EX, 'sample-wrong.json'));
const wb = JSON.parse(fs.readFileSync(WB, 'utf8'));
ok('wrong add 记 4 道示例错题', wb.items.length === 4 && wb.items[0].id === 'W0001', r.out);
// 35 错题挂草稿条目被拒
f = w('w-bad.json', { module: '判断', type: 'x', stem: 's', cause: '方法用错', entries: [ce.id] });
r = run('wrong', 'add', WB, '--lib', LIB, f); ok('错题关联草稿条目被拒', r.code === 1 && r.out.includes('草稿'));
// 36 错因不合法
f = w('w-bad2.json', { module: '判断', type: 'x', stem: 's', cause: '粗心', entries: ['PD-001'] });
r = run('wrong', 'add', WB, '--lib', LIB, f); ok('错因不在列表被拒', r.code === 1 && r.out.includes('cause'));
// 37 无关联也不标体系外
f = w('w-bad3.json', { module: '判断', type: 'x', stem: 's', cause: '蒙的' });
r = run('wrong', 'add', WB, '--lib', LIB, f); ok('既无关联又未标体系外被拒', r.code === 1 && r.out.includes('outOfSystem'));
// 38 stats
r = run('wrong', 'stats', WB, '--lib', LIB, '--json'); let st = {}; try { st = JSON.parse(r.out); } catch {}
ok('wrong stats 统计正确', st.total === 4 && st.outOfSystem === 1 && st.review && st.review.length > 0 && st.review[0].source.includes('《'), r.out.slice(0, 300));
// 39 stats 文本
r = run('wrong', 'stats', WB, '--lib', LIB); ok('wrong stats 给回看建议', r.out.includes('建议回看') && r.out.includes('最大错因'));
// 40 wrong export
const WMD = path.join(T, 'wb.md');
r = run('wrong', 'export', WB, '--lib', LIB, '--out', WMD); const wmd = fs.existsSync(WMD) ? fs.readFileSync(WMD, 'utf8') : '';
ok('wrong export 含体系依据和体系外标注', wmd.includes('体系依据：PD-001') && wmd.includes('老师体系里没讲这类'));
// 41 merge
const OTHER = path.join(T, 'other.json');
fs.writeFileSync(OTHER, JSON.stringify({ meta: {}, sources: [{ id: 'S1', title: '冲刺讲义（自编）', type: 'handout' }], entries: [{ module: '资料', type: '比重计算', kind: 'method', title: '比重=部分÷整体', content: '比重等于部分除以整体。', steps: ['找部分', '找整体', '相除'], source: { sid: 'S1', loc: 'P8' }, status: 'confirmed' }] }));
r = run('merge', LIB, OTHER); const me = lib().entries.find((e) => e.title === '比重=部分÷整体');
ok('merge 合并后改号、来源重编、一律草稿', me && me.status === 'draft' && me.source.sid === 'S4' && /^ZL-\d{3}$/.test(me.id), r.out);
// 42 lookup 无结果
r = run('lookup', LIB, '排列', '组合'); ok('体系没有的题型 lookup 返回码2', r.code === 2);
// 43 示例库本身干净
r = run('check', path.join(EX, 'sample-system.json')); ok('assets 示例体系库 check 干净', r.code === 0 && r.out.includes('ERROR 0'), r.out);
// 44 BOM 兼容（Windows 记事本保存）
const BOMF = path.join(T, 'bom.json');
fs.writeFileSync(BOMF, '\uFEFF' + JSON.stringify({ module: '常识', type: '法律常识', kind: 'knowledge', title: 'BOM测试', content: '记事本保存带BOM', source: { sid: 'S1', loc: 'P81' } }));
r = run('add', LIB, BOMF); ok('带 BOM 的 JSON 能读（Windows 记事本）', r.code === 0 && r.out.includes('BOM测试'), r.out);
// 45 dry-run 不写入
const before = lib().entries.length;
f = w('dry.json', { module: '常识', type: '法律常识', kind: 'knowledge', title: '试运行', content: 'x', source: { sid: 'S1', loc: 'P82' } });
r = run('add', LIB, f, '--dry-run'); ok('add --dry-run 不写入', lib().entries.length === before && r.out.includes('试运行'));

// ---------- verify：讲解稿防发散 ----------
const GOOD = `【题型】判断推理 → 逻辑判断-翻译推理（依据 PD-001、PD-002）
【你错在哪】把肯定后件当成能推出前件。
【按老师的方法拆】
第1步：翻译成 下雨→延期（PD-001 步骤1，《行测方法示例讲义（自编）》P40）
第2步：已知“延期了”= 肯定后件（PD-001 步骤2）
第3步：口诀“肯前必肯后，否后必否前”，肯后推不出（PD-002）
第4步：对照选项，C 是“无法推出”（读材料）
【结论】C
【记住】先默念口诀第二句（PD-002）
【错因】方法用错`;
const vd = (name, text) => { const p = path.join(T, name); fs.writeFileSync(p, text); return p; };
r = run('verify', LIB, vd('d-good.md', GOOD));
ok('verify 合格讲解稿通过', r.code === 0 && r.out.includes('ERROR 0'), r.out);
r = run('verify', LIB, vd('d-noid.md', GOOD.replace('PD-001 步骤2', 'PD-099 步骤2')));
ok('verify 引用不存在的条目 → ERROR', r.code === 1 && r.out.includes('PD-099') && r.out.includes('不存在'), r.out);
r = run('verify', LIB, vd('d-draft.md', GOOD.replace('（PD-001 步骤2）', `（${ce.id}）`)));
ok('verify 引用草稿条目 → ERROR', r.code === 1 && r.out.includes('草稿'), r.out);
r = run('verify', LIB, vd('d-div.md', GOOD + '\n另外，换个思路也可以：用真值表秒杀。'));
ok('verify 抓“换个思路/秒杀”发散用语', r.code === 1 && r.out.includes('换个思路') && r.out.includes('秒杀'), r.out);
r = run('verify', LIB, vd('d-step.md', GOOD.replace('（PD-001 步骤2）', '')));
ok('verify 某步没标依据 → ERROR', r.code === 1 && r.out.includes('没有标依据'), r.out);
r = run('verify', LIB, vd('d-mn.md', GOOD.replace('口诀“肯前必肯后，否后必否前”', '口诀“肯定前件就肯定后件”')));
ok('verify 口诀被改写 → ERROR', r.code === 1 && r.out.includes('原文不一致'), r.out);
const OUTB = GOOD + '\n━━━━━━ 体系外参考（不是你老师的方法，仅供参考）━━━━━━\n可以画真值表，另一种思路……\n━━━━━━ 体系外参考结束 ━━━━━━';
r = run('verify', LIB, vd('d-out.md', OUTB));
ok('verify 体系外参考默认禁止 → ERROR', r.code === 1 && r.out.includes('默认关闭'), r.out);
r = run('verify', LIB, vd('d-out2.md', OUTB), '--allow-outside');
ok('verify 用户明说要体系外（--allow-outside）且已隔离 → 通过', r.code === 0, r.out);
r = run('verify', LIB, vd('d-out3.md', GOOD + '\n━━━━━━ 体系外参考 ━━━━━━\n……'), '--allow-outside');
ok('verify 体系外块没收尾分隔线 → ERROR', r.code === 1 && r.out.includes('结束分隔线'), r.out);
r = run('verify', LIB, vd('d-free.md', '这题用代入法：把选项代进去试一下就出来了，选 B。'));
ok('verify 完全脱离体系的讲解 → ERROR', r.code === 1 && r.out.includes('没有引用任何体系条目'), r.out);
r = run('verify', LIB, vd('d-nocover.md', '这道题属于「数量关系/排列组合」，你老师的体系里目前没有这类题的讲法——老师体系里没讲这类。要的话把讲义发我。'));
ok('verify 体系外说明（老师体系里没讲）可通过', r.code === 0, r.out);
r = run('check', LIB, '--draft', vd('d-noid2.md', GOOD.replace('先默念口诀第二句（PD-002）', '先默念口诀第二句（PD-777）')));
ok('check --draft 同样拦截不存在的编号', r.code === 1 && r.out.includes('PD-777'), r.out);
r = run('lookup', LIB, '--id', 'PD-001,SL-001');
ok('lookup --id 按编号取已确认条目', r.code === 0 && r.out.includes('[PD-001]') && r.out.includes('[SL-001]'), r.out);
r = run('lookup', LIB, '--id', 'PD-001,XX-123');
ok('lookup --id 编号不存在 → ERROR 返回码2', r.code === 2 && r.out.includes('XX-123'), r.out);
r = run('lookup', LIB, '--id', ce.id);
ok('lookup --id 草稿条目不能引用 → 返回码2', r.code === 2 && r.out.includes('草稿'), r.out);

console.log(`\n${fail ? '有失败' : '全部通过'}：通过 ${pass} 项，失败 ${fail} 项。临时目录：${T}`);
if (fail) { console.log('失败项：' + fails.join('；')); process.exit(1); }
