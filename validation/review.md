# BoardProof 改版审计
门禁结论：**REVIEW**
阻断 0 · 待复核 3 · 明确放行 0

引擎 v0.2.0 · 基线 466 条 · 候选 466 条

Static semantic comparison only. Does not run native ERC/DRC, prove electrical continuity, or authorize manufacturing.

## 解析与政策问题
无

## 记录变化
| 等级 | 路径 | 类型 / ID | 操作 | 前 / 后行号 | 规则 |
|---|---|---|---|---|---|
| REVIEW | pcb/PCB1.epcb2 | LINE / 5d3cbdb8d4b54f4b | MODIFIED | 265 / 265 | ENGINEERING_CHANGE |
| REVIEW | blink.eprj3 | JSON / @file | MODIFIED | 1 / 1 | SAVE_METADATA |
| REVIEW | pcb/PCB1.epcb2 | DOCHEAD / — | MODIFIED | 95 / 95 | SAVE_METADATA |

### pcb/PCB1.epcb2 · LINE / 5d3cbdb8d4b54f4b
涉及器件、网络、几何或设置，需核对影响与原生检查。
- 文档 · PCB:b23a583ed3fbe1b6
- 相关网络 · SIG
- /payload/width: 10 → 12
- One-hop related records: 4 (up to 20 shown; not connectivity proof)
  - SAME_NET_LABEL · PAD_NET / ["PAD_NET","a0ee7cd54d8e3d86","2","e3"] (candidate line 254)
  - SAME_NET_LABEL · PAD_NET / ["PAD_NET","322d59024be831f6","1","e2"] (candidate line 259)
  - SAME_NET_LABEL · LINE / 6eee05f586178df7 (candidate line 266)
  - SAME_NET_LABEL · LINE / aa8f8ca5d52f582f (candidate line 267)

### blink.eprj3 · JSON / @file
仅版本或更新时间发生变化，保留原值供复核。
- /profile/pcbs/b23a583ed3fbe1b6/updateTime: 1798271516992 → 1798271525198
- /profile/pcbs/b23a583ed3fbe1b6/version: "1798271516992" → "1798271525198"

### pcb/PCB1.epcb2 · DOCHEAD / —
仅版本或更新时间发生变化，保留原值供复核。
- 文档 · PCB:b23a583ed3fbe1b6
- /payload/updateTime: 1798271516992 → 1798271525198
- /payload/version: "1798271516992" → "1798271525198"

## 未纳入范围的文件
基线：无
候选：无
