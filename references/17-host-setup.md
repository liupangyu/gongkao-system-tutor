# 17 安装、首次使用与无脚本模式

本 skill 设计给“能装技能包”的 AI 客户端用，比如豆包电脑版、WorkBuddy。手机版豆包目前没有技能入口，只能在电脑上用。

---

## 1. 安装

### 豆包电脑版
1. 打开豆包电脑版，左侧边栏找「插件·技能·伙伴」（不同版本名字可能略有差别）→「技能」。
2. 右上角「+ 添加」→「上传技能」。
3. 选择 `gongkao-system-tutor.zip`（不用解压）。
4. 上传成功后在技能列表里能看到“gongkao-system-tutor”。

### WorkBuddy
1. 左侧「专家·技能·连接器」→「技能」→「添加技能」→「上传技能」。
2. 拖入 zip。WorkBuddy 要求 zip 第一层就是 SKILL.md——本包已满足。

### 其他支持 SKILL.md 的工具
把解压后的整个文件夹放进该工具的 skills 目录即可。

> 界面位置以你客户端的实际版本为准；找不到入口就在客户端里搜索“技能”。

## 2. 运行环境

- 讲题、建体系本身**不需要任何环境**，宿主 AI 读 SKILL.md 和 references 就能工作。
- 脚本 `scripts/gk.mjs` 需要 Node.js 18 或更高版本（零依赖，不用 npm install）。
- 检查：命令行输入 `node -v`。
- 没有 Node：去 Node.js 官网下载 LTS 版安装；或者不装，用下面的“无脚本模式”。
- 宿主能不能执行命令取决于客户端：WorkBuddy 一般可以；豆包电脑版在“任务/工作”模式下可能可以，以实际为准。

自测（有 Node 时）：

```
node tests/selftest.mjs
```

看到“全部通过”就说明脚本在你电脑上能用。

## 3. 首次使用：建议的第一段对话

用户可以这样开始：

```
用公考体系讲题助手。我考四川省考，行测和申论都要。
我先发判断推理讲义第 38–45 页，你帮我建体系。项目文件夹放在 D:\公考体系。
```

宿主应该：
1. `init D:\公考体系 --exam 省考`
2. `source` 登记讲义
3. 读这 8 页，抽条目，`add`
4. 分批给用户过目，确认后 `confirm`
5. `tree` 展示覆盖图

之后日常使用：

```
这道错了，帮我按老师的讲：（截图）我选 A，答案 C
```

```
看看我这周错哪最多
```

```
按我老师的框架看看我这篇对策题（附题目、材料段落、我的答案）
```

## 4. 无脚本模式（宿主不能执行命令时）

宿主无法运行 Node 时，照样能用，只是校验靠宿主自觉：

1. **体系库放在对话里维护**：建库时宿主按 `assets/template/entry-template.json` 的格式输出条目 JSON，让用户保存成 `system.json`（或保存到文档）。每次新对话，用户把 system.json（或导出的手册 md）发给宿主。
2. **lookup 变成人工检索**：宿主在用户提供的体系库内容里查找对应题型条目，引用编号和出处。
3. **确认状态**：在条目里用 `"status": "confirmed"` 标记；只用 confirmed 的讲题。
4. **错题本**：宿主每讲完一题，在回答末尾附一行错题 JSON，或者维护一张表格（模板 `assets/template/session-log-template.md`），用户自己存。
5. **统计**：用户把累积的错题表发给宿主，宿主手工统计（按 14-wrongbook.md 的口径）。

6. **自审**：没有 verify 脚本，每份讲解稿发出前按 18-self-review.md 第 3、6 节手工自审（编号逐个对照体系库、删掉一切发散用语）。

无脚本模式下更要严格遵守 16-pitfalls.md 和 18-self-review.md，因为没有 check/verify 帮你抓错。

## 5. 文件夹结构（init 之后）

```
D:\公考体系\
system.json 体系库（核心，记得备份）
wrongbook.json 错题本
materials\ 讲义、文字稿原件放这里（只在自己电脑）
（导出的 手册.md、错题本.md 也可以放这里）
```

## 6. 常见问题

**Q：可以给多个老师建体系吗？**
可以。同一个库里用不同出处区分；冲突时用户定主老师。也可以每个老师单独一个项目文件夹。

**Q：换了一个 AI 客户端，体系还在吗？**
体系在 system.json 文件里，不在 AI 的记忆里。新客户端装上本 skill，把文件夹路径告诉它就行。

**Q：讲义是图片，AI 识别不清？**
先让宿主识别并把文字给你核对，看不清的地方标，你补上再入库。

**Q：录音太长？**
先用剪映「识别字幕」、飞书妙记或讯飞听见转成带时间戳的文字，再分段发给宿主。见 04-transcript-handling.md。

**Q：AI 讲的和老师不一样怎么办？**
直接说“这不是老师的方法，老师是这么讲的：……”，宿主会按 16-pitfalls.md 第 5 节纠正，必要时改体系库。

**Q：能分享给同学吗？**
skill 本身是 MIT 许可，可以分享。你建的体系库里是你老师课程的要点，分享前自己判断是否合适。

## 7. 示例数据

`assets/examples/` 里有一套自编的示例：
- `sample-entries.json`：12 条示例条目（覆盖六个模块）
- `sample-system.json`：入库并确认后的示例体系库
- `sample-handbook.md`：用 export 导出的示例手册
- `sample-wrong.json`、`sample-wrongbook.json`、`sample-wrongbook.md`：示例错题与统计导出

可以先拿示例跑一遍命令熟悉流程：

```
node scripts/gk.mjs tree assets/examples/sample-system.json
node scripts/gk.mjs lookup assets/examples/sample-system.json 如果 推出
node scripts/gk.mjs wrong stats assets/examples/sample-wrongbook.json --lib assets/examples/sample-system.json
```

示例内容是为演示自编的，**不是任何培训机构的真实讲义**，正式使用请换成你自己老师的材料。
