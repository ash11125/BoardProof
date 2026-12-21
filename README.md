# BoardProof 板证：嘉立创 EDA 工程改版质量门禁

**#嘉立创EDA AI生态热身赛** · 工具生态赛道 · v0.1.0（立项前原型验证）

**[实机记录与目标验收表](验证与验收.md) · [视频说明](演示视频说明.md)**。另附 4 组原生快照复现命令和 6 项回放检查。原始 4 条提交留在 main，本次验证资料单独保存在 validation/preflight 分支。请在解压目录运行 node --test validation/replay.mjs。

BoardProof 是面向硬件工程师、学生和 AI Agent 的本地只读工具。它直接读取两份嘉立创 EDA 专业版 `.eprj3` 文件夹工程，把底层记录变换为可审计的语义差分，对关键部件锁定、明确允许的改版字段和结构错误实施门禁，并输出可由 CI、MCP 或人类复核的证据。无需模型 API 密钥，也不会上传工程。

## 为什么做这个项目？

AI 帮助修改 PCB 时，最危险的不只是产生 DRC 错误，还包括**看起来正常、实际违反原设计承诺**：锁定器件被移动，封装属性被替换，原来不在需求中的走线被调整。普通文本差分又会被记录顺序、ticket 等噪声淹没。BoardProof 补足的是改版过程的约束验收，而不是代替原生 DRC，更不是新的绘图工具。

## 立即使用

1. 解压项目，双击 `BoardProof.html`。此页面在现代 Chromium 浏览器中可本地运行，不需要服务器、Node.js 或登录。默认加载来自官方历史 blink 工程的故意违规改版。页面是自包含 HTML，所有计算在本地完成。
2. 选取不同的演示案例，查看结果、前/后字段和路径、行号、关联记录；可以导出 JSON 或 Markdown。
3. 实际使用时选择含根 `.eprj3` 文件的**项目文件夹**两份（基线、候选），保持内部相对路径一致。输入你的 JSON 约束（无约束时可用 `{}`），再运行审计。**不是把 `.eprj2` 改后缀**；请从支持该格式的 EDA 客户端得到文件夹工程。

在本地安装 Node.js ≥20（建议 22 或更新），在仓库根目录运行：

```bash
npm run build
npm test
node scripts/real-demo.mjs
```

无第三方 npm 依赖，无需 `npm install`。Windows 也可直接双击 `打开工作台.cmd`。

## 可重复 CLI 案例

所有下列命令都是实际执行，不是预置结果。退出码：0 本门禁通过；2 待复核；3 阻断；1 工具输入错误/诊断无法完成。CI 按需处理非零门禁码。

| 输入（基线 → 候选） | 命令后缀 | 预期结果 |
|---|---|---|
| 模拟记录顺序和 ticket 噪声 | `examples/baseline examples/noise-only --policy examples/policy.json` | PASS；0 语义变更 |
| 模拟已批准的 Value 改版 | `examples/baseline examples/approved-value --policy examples/policy.json` | PASS；1 项明确放行 |
| 模拟锁定器件移动 | `examples/baseline examples/locked-break --policy examples/policy.json` | BLOCK；LOCKED_CHANGED |
| 模拟网络标签/走线修改 | `examples/baseline examples/network-change --policy examples/policy.json` | REVIEW；2 项待复核 |
| 模拟损坏记录 | `examples/baseline examples/malformed --policy examples/policy.json` | BLOCK；含候选文件与行号 |
| 官方历史 blink 工程自比较 | `examples/upstream-blink examples/upstream-blink` | PASS；530 条基线记录，0 变化 |

以上后缀接在 `node cli.mjs compare` 后：

```bash
node cli.mjs compare examples/baseline examples/noise-only --policy examples/policy.json
node cli.mjs compare examples/baseline examples/approved-value --policy examples/policy.json --format markdown
node cli.mjs compare examples/baseline examples/locked-break --policy examples/policy.json
```

### 真实上游工程上的受控改版

官方开源实际工程（blink，包含原理图、PCB、叠层、布线、嵌入式图元文档等）的来源和 MIT 许可见 `examples/upstream-source.md`。先执行：

```bash
node scripts/real-demo.mjs
node cli.mjs compare examples/upstream-blink out/real-locked/candidate --policy out/real-locked/policy.json
node cli.mjs compare examples/upstream-blink out/real-trace/candidate --policy out/real-trace/policy.json
```

第一个真实项目改版将锁定器件的 X 从 300 修改为 350（工程内部坐标单位，非毫米断言），预期 BLOCK；第二个只把同名 `SIG` 走线宽度从 10 改成 12（同样为内部单位），预期 REVIEW，并列出其他同名网络记录。候选是用于测试的有意变更，不是 EDA 界面实际编辑产生的结果，也不是推荐的电路修改。`out/real-*/report.json` 与 `report.md` 是运行时生成的真实审计结果。

## 约束政策

```json
{
  "locked": [
    {"file":"pcb/PCB1.epcb2","document":"PCB:b23a583ed3fbe1b6","type":"COMPONENT","id":"a0ee7cd54d8e3d86"}
  ],
  "allow": [
    {"file":"sch/Main/Power.esch2","type":"ATTR","id":"A1","fields":["/payload/value"]}
  ]
}
```

此示意合并了不同项目的两条例子，不能直接用于提交。实际工程政策中，每条必须在同一基线工程匹配到唯一记录，否则阻断。`document` 是 `docType:uuid`，多嵌入文档 ID 重复时用它精确限定。`fields` 使用精确 JSON Pointer；`allow` 仅放行修改，不能放行删除或结构错误。原生 `locked:true` 与显式锁定优先于允许项；锁定对象的直接子记录也受到保护。没有显式批准的变更保守进入 REVIEW。

### 机制 / 数据流

```text
基线 .eprj3 文件夹       候选 .eprj3 文件夹
           │                      │
           └───── 记录解析 ───────┘
                  │ 文档 uuid / 类型 / id
                  ▼
            规范化 + 语义 diff
                  │ 文件 / 行号 / 前后字段
                  ▼
           锁定条件 / 精确 allow / 一跳关联
                  │
                  ├─ BLOCK / REVIEW / PASS
                  ├─ CLI / CI JSON & Markdown
                  ├─ 离线浏览器工作台
                  └─ 只读 MCP（兼容旧版 stdio 握手）
```

支持实际双 JSON 记录、`|||` 空载荷、嵌入 SYMBOL/DEVICE/PCB 等多个文档以及空 `.evar`。仅去掉外层记录 `ticket`（不会吞掉内层设计字段），对同一文档中有标识记录进行顺序无关比较；匿名记录根据内容和出现次数匹配。对于不能确认的元数据变更保留待复核，不做隐式忽略。支持的工程文件类型见 `src/core.mjs`；未支持的文件列出但不读取内容。

## 接入 AI Agent：MCP

这是工具生态赛道作品，核心为确定性规则，**不调用任何外部模型**。提供一个旧版 MCP JSON-RPC stdio 服务器（协议握手 2025-06-18 等），供具备该兼容层的 Agent 接入。已通过本地协议请求/响应测试；未声称在真实 Codex、Claude 等宿主上完成产品级集成。配置示例（按你的宿主格式调整）：

```json
{"mcpServers":{"boardproof":{"command":"node","args":["/absolute/path/BoardProof/mcp.mjs","/absolute/path/BoardProof"]}}}
```

工具 `boardproof_compare` 接受 `baseline`、`candidate`、可选 `policy`（均为授权根目录内的路径），返回真实报告。只读；不接受执行代码或写入工程；拒绝路径越界。可使用 `node mcp.mjs <workspace>` 通过 stdio 调试，测试命令见 `npm test`。

## 嘉立创原生 CLI 诊断

```bash
node cli.mjs doctor
node cli.mjs doctor --exe "C:/Program Files/lceda-pro/lceda-pro.exe"
```

先验证当前客户端 `--help`，确实发现 `doctor` 后才使用；保留状态和返回证据。若原生 CLI 不响应则明确返回 UNVERIFIED，绝不伪造 DRC 或在线验证。本机 4.1.128 已在独立会话中验证连接、编辑副本、保存、导出网表和运行 PCB DRC。doctor 仅探测 CLI，查看 connected 确认当前连接状态。原生检查存在已记录的问题，见验收表。

## 边界与后续

- PASS 只代表在支持范围内未发现待复核或阻断变化。**不是**电气规则、可制造性、功能正确性、回流/阻抗、功耗或安全认证。
- 一跳关系来自显式 `parentId` 和 `netName` 等字段，不能代替真实网表连通性分析。锁定策略暂不传播到所有跨页、跨文档的间接依赖。
- 不解析 `.eprj2` 旧格式，不完整校验 EDA index 的全部拓扑和引用，不处理图片/字体等外部资产内容；大型工程尚未基准测试。所有未支持文件列于报告。
- 已在离线 Chrome 运行案例、导入目录并验证两种下载报告。修改策略后需要重新运行，详见验收表。
- 已制作原型演示片。立项状态待确认，正式视频发布、GitHub 公开仓库及赛事提交尚未完成。项目公开前确认拟采用的 MIT 开源许可，并由参赛者按规则提交。

## 相关资料

- [嘉立创比赛官网](https://oshwhub.com/activities/ai-hardware-tool-ecosystem)
- [官方 EasyEDA CLI skill](https://github.com/easyeda/easyeda-cli-skill)
- [官方 eprj3 skill](https://github.com/easyeda/easyeda-eprj3-skill)
- [MCP Tools 协议](https://modelcontextprotocol.io/specification/2025-11-25/server/tools)

原项目代码拟用 MIT 许可；官方实例保留其独立 MIT 许可证。开发历史保留真实提交，不回填、不伪造时间。
