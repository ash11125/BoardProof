# BoardProof 板证 · 嘉立创 EDA 工程改版质量门禁

**#嘉立创EDA AI生态热身赛** · 工具生态赛道 · v0.2.0

[验证与验收](验证与验收.md) · [实机复现](validation/原生测试.md) · [视频章节](演示视频说明.md) · [锁定报告](validation/locked.md)

**两次导出的 PCB 网表完全相同，能证明走线没有被改动吗？** 在嘉立创 EDA 专业版保存的两份 blink 工程里，BoardProof 找到了一处 SIG 线宽从 10 到 12 的改动。锁定这条走线，改动就会被阻断。只批准这两个值之间的修改，线宽一项放行，另外两项保存信息仍留给人复核。

板证帮助工程师检查自己、同事或 AI 改过的工程。工具在本地只读比较两份 `.eprj3` 文件夹工程，用文件、文档、记录、行号和字段值说明改了什么、哪些改动越过了约定。默认运行无需服务器、模型密钥或联网。

![实机快照审计工作台，默认待复核三项，左右显示同一条 SIG 走线](validation/workbench.png)

## 一分钟试用

1. 下载并打开仓库根目录的 `BoardProof.html`，推荐 Chrome 或 Edge。这个文件包含运行代码和公开样例。Windows 也可双击 `打开工作台.cmd`。
2. 保持默认实机快照，搜索 `width`。在 `pcb/PCB1.epcb2` 第 265 行查看同一段走线的前后值。图中灰线用于对照，数值沿用工程内部单位。
3. 单击「锁定走线」，检查一项阻断。再单击「批准 10 → 12」，检查一项放行、两项待复核。展开「原生检查记录」可以看到该样例保存时的独立检查结果。
4. 试用自己的工程时，分别选择含根 `.eprj3` 的两份文件夹，保持内部路径一致。用 `{}` 做第一次审计，再填入适用的规则。改规则后单击「运行审计」。保存规则，或下载完整 JSON / Markdown 报告。搜索和筛选只影响显示。

## 可复现用例

在解压后的根目录运行，使用 Node.js 20 或以上版本。静态比较、构建和回归测试无需安装 npm 依赖。下面每条命令均可独立执行。

| 输入与规则 | 完整命令 | 预期结果及退出码 |
|---|---|---|
| 同一份实机基线 | `node cli.mjs compare validation/before validation/before` | PASS · 0，无变化 |
| 实机改版，无约束 | `node cli.mjs compare validation/before validation/after` | REVIEW · 2，3 项待复核 |
| 锁定指定 SIG 线段 | `node cli.mjs compare validation/before validation/after --policy validation/lock.json` | BLOCK · 3，1 项阻断、2 项待复核 |
| 仅批准线宽 10 → 12 | `node cli.mjs compare validation/before validation/after --policy validation/allow-width.json` | REVIEW · 2，1 项放行、2 项待复核 |
| 模拟记录重排和流水号变化 | `node cli.mjs compare examples/baseline examples/noise-only --policy examples/policy.json` | PASS · 0，0 项语义变更 |
| 模拟已批准的阻值修改 | `node cli.mjs compare examples/baseline examples/approved-value --policy examples/policy.json` | PASS · 0，1 项放行 |
| 模拟记录损坏 | `node cli.mjs compare examples/baseline examples/malformed --policy examples/policy.json` | BLOCK · 3，报告出错文件与行号 |

退出码 1 表示工具调用、输入读取或诊断失败。2 和 3 表示已完成审计，CI 可以据此暂停合并。默认输出 JSON，追加 `--format markdown` 便于阅读。`--out report.md` 仅新建文件，拒绝覆盖已有证据。

```sh
npm run build
npm test
npm run replay
node validation/boundaries.mjs
node scripts/real-demo.mjs
```

`npm test` 执行 31 项回归测试。`npm run replay` 执行 8 项回放，核对 CLI 退出码、报告和已存证据。最后一条命令使用未经重新保存的历史 blink 工程，生成移动器件和加宽走线两个受控案例，预期分别为 BLOCK 和 REVIEW。结果写入 `out/real-*/`。

## 规则怎样生效

工程文件按相对路径对应。引擎读取双 JSON 记录和项目配置，以文档、记录类型和 ID 匹配对象，对匿名记录按内容和数量比较。外层 `ticket` 和可识别的记录重排不计为改版。版本与更新时间单独标为 `SAVE_METADATA`，保留前后值。

下面的规则可以在实机快照上直接使用，见 [allow-width.json](validation/allow-width.json)。

```json
{
  "allow": [{
    "file": "pcb/PCB1.epcb2",
    "document": "PCB:b23a583ed3fbe1b6",
    "type": "LINE",
    "id": "5d3cbdb8d4b54f4b",
    "fields": ["/payload/width"],
    "exact": {"/payload/width": {"from": 10, "to": 12}}
  }]
}
```

- 每条规则必须唯一命中基线对象。`document` 采用 `docType:uuid`，用于消除多个嵌入文档之间的歧义。对象未找到或不唯一会阻断。
- `fields` 使用 JSON Pointer。只写字段时可放行该字段已有值的替换。`exact` 同时限定前后值和类型。把上例的 `to` 改成 13 后重新运行，实际 10 → 12 将标为 `VALUE_MISMATCH`。
- 原生锁定、[显式锁定](validation/lock.json)和受锁定保护的直接子记录优先于允许规则。删除记录、清空载荷和解析错误均不能通过字段白名单放行。
- 结论按 BLOCK、REVIEW、PASS 的优先顺序汇总。未明确批准的工程改动默认待复核。

## 原生验证与 Agent 接入

```sh
node cli.mjs doctor
npm run native
```

`doctor` 仅探测本机 CLI 和桥接状态。可选的 `native` 实验需要安装支持相应命令的嘉立创 EDA 专业版。它在 `out/eda-*/` 新建公开样例副本，启动独立无界面会话，保存两份快照、导出 PCB 网表并运行 DRC 和严格格式检查。实验成功的判据是检测到预设的锁定违规。详见[原生实验](validation/原生测试.md)。

MCP 采用 stdio。把以下两个绝对路径分别换成脚本路径和允许读取的工作目录。

```json
{"mcpServers":{"boardproof":{"command":"node","args":["/absolute/path/BoardProof/mcp.mjs","/absolute/path/BoardProof"]}}}
```

`boardproof_compare` 接受 `baseline`、`candidate` 和可选的 `policy`，路径限定在配置目录内。MCP Inspector 已验证工具发现和调用，返回的锁定结果与 CLI 一致。未以任一大模型厂商的宿主实测申报兼容性。

## 目标验收

| 目标 | 实测结果 | 证据 |
|---|---|---|
| 对真实工程定位改版 | 两份快照各 466 条记录，定位第 265 行和 4 条关联记录 | [差异](validation/review.md) |
| 按授权范围判断 | 锁定阻断，精确批准仅放行指定改动 | [阻断](validation/locked.md) · [批准](validation/approved.md) |
| 拦截损坏输入和锁定绕过 | 损坏记录、父级锁及焊盘关联均有回归用例 | [测试记录](validation/tests.txt) |
| 浏览器、CLI、MCP 结果可核对 | 两种浏览器下载检查通过，Inspector 返回一致 | [回放](validation/replay.txt) |
| 原生检查与改版结论分开记录 | 两次网表相同，两侧各有 2 项 DRC 问题和 5 项格式错误 | [汇总](validation/summary.json) |

## 适用边界与来源

- PASS 仅覆盖支持的改版规则。连通性、ERC、DRC、仿真、制造及功能验证仍需独立完成。关联记录来自同文档的直接关系或同名网络，不能证明电气连通。
- 读取 `.esch2`、`.epcb2`、`.epan2` 及支持的 JSON 配置。不支持旧版 `.eprj2`、全部跨页依赖或外部资产内容。忽略项见报告。每份输入上限为 3,000 个文件，单个支持文件 15 MB，支持文本总量 100 MB。
- 工具采用 [MIT 许可](LICENSE)。嘉立创公开历史工程及其派生快照作为测试输入使用，保留[上游来源](examples/upstream-source.md)和[上游许可](examples/UPSTREAM_LICENSE.txt)。其余合成用例仅用于检查程序行为。
- [赛事主页](https://oshwhub.com/activities/ai-hardware-tool-ecosystem) · [EasyEDA CLI](https://github.com/easyeda/easyeda-cli-skill) · [eprj3 格式资料](https://github.com/easyeda/easyeda-eprj3-skill)
