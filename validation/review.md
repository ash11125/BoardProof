# BoardProof 改版审计
门禁结论：**REVIEW**
阻断 0 · 待复核 3 · 明确放行 0

Static semantic comparison only. Does not run native ERC/DRC, prove electrical continuity, or authorize manufacturing.

## 解析与政策问题
无

## 记录变化
| 等级 | 路径 | 类型 / ID | 操作 | 前 / 后行号 | 规则 |
|---|---|---|---|---|---|
| REVIEW | blink.eprj3 | JSON / @file | MODIFIED | 1 / 1 | ENGINEERING_CHANGE |
| REVIEW | pcb/PCB1.epcb2 | DOCHEAD / — | MODIFIED | 95 / 95 | UNCLASSIFIED_CHANGE |
| REVIEW | pcb/PCB1.epcb2 | LINE / 5d3cbdb8d4b54f4b | MODIFIED | 265 / 265 | ENGINEERING_CHANGE |

### blink.eprj3 · JSON / @file
涉及器件、网络、几何或设置，需核对影响与原生检查。
- /profile/pcbs/b23a583ed3fbe1b6/updateTime: 1797863173931 → 1797863192290
- /profile/pcbs/b23a583ed3fbe1b6/version: "1797863173931" → "1797863192290"

### pcb/PCB1.epcb2 · DOCHEAD / —
未知或普通图元发生变化；保守地要求人工复核。
- /payload/updateTime: 1797863173931 → 1797863192290
- /payload/version: "1797863173931" → "1797863192290"

### pcb/PCB1.epcb2 · LINE / 5d3cbdb8d4b54f4b
涉及器件、网络、几何或设置，需核对影响与原生检查。
- /payload/width: 10 → 12
- One-hop related records: 2 (up to 20 shown; not connectivity proof)
  - SAME_NET_LABEL · LINE / 6eee05f586178df7 (candidate line 266)
  - SAME_NET_LABEL · LINE / aa8f8ca5d52f582f (candidate line 267)

## 未纳入范围的文件
基线：无
候选：无
