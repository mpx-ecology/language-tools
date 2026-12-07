# 性能与内存基准规范

本规范定义了 Mpx Language Tools 在关键 PR 中的性能、内存与生命周期回归测量维度、自动化脚本入口、判定红线以及标准 PR 对比格式，用于评估改动是性能/内存优化还是劣化。

## 适用范围

涉及以下改动的关键 PR，应在本地运行 A/B 基准测试，并将对比结果附入 PR 的 `## 效果对比`（同步将运行命令与结果记入 `## 验证结果`）：

- `packages/language-core`：SFC 解析、虚拟代码生成（`codegen`）、映射能力、全局类型（`globalTypes`）、`MpxVirtualCode` 生命周期与缓存策略；
- `packages/typescript-plugin`：模块解析、符号链接规范化、`getExternalFiles`、宿主装饰与请求代理；
- `packages/language-service` / `packages/language-server`：诊断、补全、悬停、跳转等语言服务核心路径；
- TypeScript、Volar 或编译器上游依赖升级。

仅涉及文案、注释、测试补充或局部边界修复且不改变核心解析/构图/缓存路径的 PR，如无需基准验证，可在 `## 效果对比` 说明不适用原因。

## 执行方法与公平对照约束

### 1. 标准运行脚本

仓库提供零外部依赖、单进程隔离且内存安全隔离的基准脚本 [scripts/perf-benchmark.js](../../scripts/perf-benchmark.js)（命令别名 `pnpm perf:bench`）：

```sh
# 1. 在基线分支（如 main）编译产物并采集 baseline.json
git checkout main
pnpm build
pnpm perf:bench -- \
  --project <project-root> \
  --target src/pages/sample.mpx \
  --symbol sampleFlag \
  --warm-symbols sampleStyle,sampleState,sampleReady,sampleHandler \
  --entry src/app.ts \
  --label baseline \
  --out /tmp/mpx-perf-baseline.json

# 2. 切回候选分支编译产物并紧邻采集 candidate.json
git checkout <candidate-branch>
pnpm build
pnpm perf:bench -- \
  --project <project-root> \
  --target src/pages/sample.mpx \
  --symbol sampleFlag \
  --warm-symbols sampleStyle,sampleState,sampleReady,sampleHandler \
  --entry src/app.ts \
  --label candidate \
  --out /tmp/mpx-perf-candidate.json

# 3. 生成可直接粘贴进 PR 的脱敏 Markdown 对比报告
pnpm perf:bench -- --compare /tmp/mpx-perf-baseline.json /tmp/mpx-perf-candidate.json
```

也支持通过环境变量固定本地测试项目参数（避免把本地路径写进脚本或文档）：

- `MPX_PERF_PROJECT`：目标 Mpx TypeScript 工程目录
- `MPX_PERF_TARGET`：冷启动及首跳目标 `.mpx` 相对路径
- `MPX_PERF_SYMBOL`：冷启动首次跳转与 `quickinfo` 目标符号（支持 `--symbol-occurrence <n>` 指定第 `n` 次出现）
- `MPX_PERF_WARM_SYMBOLS`：热态跳转逗号分隔符号列表（支持 `name@occurrence` 写法，例如 `flagA,flagB@2`）
- `MPX_PERF_ENTRY`：`lifecycle` 套件入口文件相对路径（省略时从 `tsconfig.json` 自动探测首个非 `.d.ts` 的 TS 文件）
- `MPX_PERF_TS`：显式指定 `typescript` 模块路径（默认优先使用目标项目的 `node_modules/typescript`）

如需在独立公开仓库内做基础冒烟验证，可直接对仓库内置的 `inspect-extension` 运行（注意该目录规模较小，仅用于验证工具链与生命周期回收是否工作）：

```sh
pnpm perf:bench -- \
  --project inspect-extension \
  --target components/options/mixin-index-signature/ref-parent.mpx \
  --symbol focusInput \
  --symbol-occurrence 2 \
  --warm-symbols focusedId,invalidFocus \
  --entry components/options/mixin-index-signature/store.ts \
  --label smoke
```

### 2. 公平对照约束

- **固定堆上限**：大型项目基准统一在 `--expose-gc --max-old-space-size=3072` 下运行（对齐 VS Code `tsserver` 默认内存上限）。
- **独立子进程隔离**：`cold-jump` 与 `lifecycle` 两个套件分别在全新子进程中运行，防止上一个会话的 V8 堆缓存或全局状态污染下一个套件。
- **内存隔离 `.mpx-global-types`**：脚本通过拦截 `ts.sys` 将 `.mpx-global-types/*.d.ts` 读写保留在进程内存中，绝不改动目标项目磁盘文件，也不会干扰正在运行的 IDE `tsserver`。
- **同机紧邻串行 A/B**：基线与候选分支必须在同一台机器、相近内存压力下紧邻串行跑完；禁止拿不同时间、不同机器负载的墙钟耗时直接判定优化或劣化。
- **排查 Swap 干扰**：报告同时输出 `heapUsed` 与 `rssMiB`。当出现 `rssMiB < heapMiB * 0.85`（且堆 ≥ 256 MiB）时，脚本会自动发出 Swap/内存压缩警告；此时冷启动墙钟耗时易受系统换页放大，应优先参考 **CPU 耗时** 与 **GC 后稳态堆内存**，并在释放后台内存后重跑。
- **默认脱敏输出**：脚本默认启用 `--anonymize`，隐藏目标工程绝对路径、真实相对文件名与真实业务变量名（改为 `warm-1`、`largest-1.mpx`、`same-file:<line>`、`<symbol>` 等脱敏标识）。向公开 Issue / PR 粘贴报告前，必须确认不含任何内部仓库名、路径或业务符号名。

## 四大核心指标维度

| 维度                            | 核心指标                                                                                                                                              | 测量含义与用户感知                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| **1. 冷启动与首次可跳转**       | `openMs` / `openCpuMs`、`firstDef.ms` / `cpuMs`、**`totalJumpMs`**（`open` + 首次跳转）、`quickInfo.ms`、`diag.ms`                                    | 用户打开页面到首次成功 Cmd/Ctrl + 点击跳转到定义、查看悬停类型和获得首次语义诊断的等待时间                 |
| **2. 热态变量定义跳转**         | `warmJumps[]`（含同文件 / 跨 `.ts` / 跨 `.mpx` 符号）、`warmJumpMedianMs`、`warmJumpMaxMs`                                                            | 工程构图就绪后，日常连续跳转变量/属性/组件定义的交互响应速度                                               |
| **3. 内存占用与对象驻留**       | `memOpen`、`memDiag`、**`memPostGc`**（`heapUsed` + `rssMiB`）、`totalSF`、`mpxSF`、`dupMpxGroups`、`hydratedNonApp`、`vcObjects`、`globalTypesBytes` | `tsserver` 峰值与稳态内存压力、是否存在符号链接重复加载、非活跃关闭文件是否正确脱水释放 AST/SourceMap      |
| **4. 多文件压力诊断与关闭回收** | `entryOpenMs`、`largestDiagTotalMs`、**`memSteady`**、**`memPostClose`**、**`liveVcAfterClose`**                                                      | 打开并诊断多个最大 `.mpx` 文件后的稳态内存余量，以及关闭项目后 `MpxVirtualCode` 等对象是否 100% 释放无泄漏 |

## 验收红线与劣化预警阈值

### 硬性红线（任一不通过即阻断合入）

1. **语义 100% 无损**：`firstDef` 目标与数量、`quickinfo` 签名哈希、`semanticDiagnosticsSync` 诊断数量与诊断码哈希、全部 `warmJumps` 及最大 `N` 个文件诊断哈希必须与基线完全一致。
2. **零重复 `.mpx` 加载**：`dupMpxGroups === 0`（同一物理 `.mpx` 文件不得因符号链接在 `Program` 中出现多份 `SourceFile`）。
3. **非活跃文件惰性脱水**：单文件冷启动仅打开目标文件后，`hydratedNonApp <= (targetIsAppMpx ? 0 : 1) + 32`（受默认 `maxHydratedClosedFiles = 32` 的关闭文件 LRU 上限约束；无跨文件 `.mpx` 映射时通常为 `1`，且相比基线不应出现非预期增长）。
4. **关闭项目零泄漏**：`project.close()` 并执行完整 GC 后，`liveVcAfterClose === 0`。

### 性能与内存波动预警线（仅作为同机 A/B 对照判据）

- **稳态堆内存**（`memPostGc.heapMiB`、`memSteady.heapMiB`）：相对基线增长 **`> +3%` 且 `> +50 MiB`** 时触发 **劣化预警**（需排查新增常驻缓存或引用泄漏）；下降 **`> 3%` 且 `> 30 MiB`** 记为显著优化。
- **冷启动可跳转总耗时 / CPU 耗时**（`totalJumpMs`、`openCpuMs`）：相对基线变慢 **`> +8%`** 时触发 **劣化预警**（排除 Swap 干扰后需定位新增解析/构图/类型检查瓶颈）；变快 **`> 8%`** 记为显著优化。
- **热态变量跳转中位数**（`warmJumpMedianMs`）：相对基线变慢 **`> +50%` 且候选 `> 30 ms`** 时触发 **劣化预警**。

## 标准 PR 对比模板

使用 `pnpm perf:bench -- --compare <baseline.json> <candidate.json>` 会自动生成以下结构的 Markdown（可直接粘贴到 PR 的 `## 效果对比`）：

```markdown
### Mpx 语言服务性能与内存对比（`<baseline>` vs `<candidate>`）

- **测试环境**：Node `v24.x` | TS `<version>` | `--max-old-space-size=3072` | `<os> (<arch>) <ram> GiB RAM`
- **目标项目规模**：`<totalSF>` 个 TS 源文件 / `<mpxSF>` 个 .mpx 文件
- **对比基线 / 候选**：`<baseline>`（`<sha>`） → `<candidate>`（`<sha>`）

#### 1. 冷启动、首次可跳转与内存驻留（Cold Start & Memory）

| 指标                                                    |             <baseline> |                <candidate> |    变化 |
| ------------------------------------------------------- | ---------------------: | -------------------------: | ------: |
| 冷启动 `open`（墙钟 / CPU）                             |   ... ms（CPU ... ms） |       ... ms（CPU ... ms） |     ... |
| 首次变量定义跳转 `definitionAndBoundSpan`（墙钟 / CPU） |   ... ms（CPU ... ms） |       ... ms（CPU ... ms） |     ... |
| **首次变量可跳转总耗时（`open` + 首次跳转）**           |   ... ms（CPU ... ms） |   **... ms**（CPU ... ms） | **...** |
| 首次悬停 `quickinfo`                                    |        ... ms（`...`） |            ... ms（`...`） |     ... |
| 首次语义诊断 `semanticDiagnosticsSync`                  |     ... ms（`...` 条） |         ... ms（`...` 条） |     ... |
| 打开后堆内存 `heapUsed`（RSS）                          | ... MiB（RSS ... MiB） |     ... MiB（RSS ... MiB） |     ... |
| 诊断后堆内存 `heapUsed`（RSS）                          | ... MiB（RSS ... MiB） |     ... MiB（RSS ... MiB） |     ... |
| **GC 后稳态堆内存 `heapUsed`（RSS）**                   | ... MiB（RSS ... MiB） | **... MiB（RSS ... MiB）** | **...** |
| TS 源文件 / `.mpx` 源文件 / 重复 `.mpx` 组数            |          ... / ... / 0 |              ... / ... / 0 |  无重复 |
| 常驻 hydrate 非 `app.mpx` / 总 VC / `vcObjects`         |          1 / ... / ... |              1 / ... / ... |    一致 |
| 全局类型文件大小（`mpx_*.d.ts`）                        |                  ... B |                      ... B |     ... |

#### 2. 热态变量定义跳转（Warm Navigation）

| 模板变量           | 跳转目标             | <baseline> | <candidate> | 变化 |
| ------------------ | -------------------- | ---------: | ----------: | ---: |
| `warm-1`           | `same-file:<line>`   |     ... ms |      ... ms |  ... |
| `warm-2`           | `external-ts:<line>` |     ... ms |      ... ms |  ... |
| **热态跳转中位数** | —                    |     ... ms |  **... ms** |  ... |

#### 3. 多文件压力诊断与关闭回收（Stress & Lifecycle）

| 指标                                      |             <baseline> |                <candidate> |     变化 |
| ----------------------------------------- | ---------------------: | -------------------------: | -------: |
| 入口文件冷启动 `open`                     |                 ... ms |                     ... ms |      ... |
| 最大 5 个 `.mpx` 诊断总耗时               |                 ... ms |                     ... ms |      ... |
| **诊断最大 5 个 `.mpx` 后稳态堆内存**     | ... MiB（RSS ... MiB） | **... MiB（RSS ... MiB）** |  **...** |
| **关闭项目 + GC 后堆内存**                | ... MiB（RSS ... MiB） | **... MiB（RSS ... MiB）** |      ... |
| **关闭项目 + GC 后存活 `MpxVirtualCode`** |                      0 |                      **0** | 完全回收 |

#### 4. 红线与劣化判定

- ✅ 通过：符号链接去重（`dupMpxGroups === 0`）
- ✅ 通过：关闭文件惰性脱水（`hydratedNonApp <= 33`）
- ✅ 通过：关闭项目完全回收（`liveVcAfterClose === 0`）
- ✅ 通过：语义无损校验（定义跳转 / `quickinfo` / 语义诊断结果完全一致）
```

## 历史参考曲线（匿名大型项目）

以下为同一匿名大型 Mpx 业务项目（`TS 5.9.3`，`--max-old-space-size=3072`，优化后去重规模为 `2,380` 个 `.mpx` / `6,175` 个 TS 源文件）在不同版本阶段的历史观测记录。

> [!NOTE]
> 不同日期的测试受本机后台内存占用与文件缓存冷热影响较大（例如表 1 中 PR #213 的单次跑测出现过 Swap 压缩），跨时段绝对耗时仅用于观察数量级趋势；评估新 PR 是否优化或劣化时，请以**同机紧邻串行 A/B 对照**（如表 2）为准。

### 阶段演进趋势（`v1.26.2` → PR #211 → PR #213）

| 指标                                   |    `v1.26.2`（`3564ce7`） | PR #211（`b1b45af`） |     PR #213（`cf9abfd`） |
| -------------------------------------- | ------------------------: | -------------------: | -----------------------: |
| 冷启动 `open`                          |               `21,720 ms` |        `13,020.6 ms` | `17,767.6 ms`（含 Swap） |
| 首次定义跳转 `definitionAndBoundSpan`  |                  `305 ms` |           `257.4 ms` |               `304.2 ms` |
| **首次变量可跳转总耗时**               |               `22,025 ms` |        `13,278.0 ms` | `18,071.8 ms`（含 Swap） |
| 首次语义诊断 `semanticDiagnosticsSync` |                `1,325 ms` |           `685.1 ms` |               `511.3 ms` |
| 打开后堆内存 `heapUsed`                |             `2,843.5 MiB` |        `2,193.4 MiB` |            `2,166.1 MiB` |
| **GC 后稳态堆内存 `heapUsed`**         |             `2,791.7 MiB` |        `1,969.9 MiB` |        **`1,970.5 MiB`** |
| **5 个最大 `.mpx` 诊断后稳态堆**       |                         — |        `2,023.5 MiB` |        **`2,024.0 MiB`** |
| **关闭项目 + GC 后堆 / 存活 VC**       |                         — |     `47.2 MiB` / `0` |     **`47.1 MiB` / `0`** |
| 重复加载 `.mpx` / 常驻非 `app.mpx`     | `225–226` 重复 / `~2,605` |            `0` / `1` |            **`0` / `1`** |

### 同机紧邻 A/B 对照示例（PR #211 `500f3eb` vs PR #213 `cf9abfd`）

| 指标                                  |               `500f3eb`（PR #211） |                   `cf9abfd`（PR #213） |                         差异 |
| ------------------------------------- | ---------------------------------: | -------------------------------------: | ---------------------------: |
| 冷启动 `open`（墙钟 / CPU）           | `14,268.5 ms`（CPU `19,114.0 ms`） | **`13,529.8 ms`**（CPU `18,700.5 ms`） |       `-738.7 ms`（`-5.2%`） |
| 首次定义跳转 `definitionAndBoundSpan` |            `1,066.6 ms`（触发 GC） |       **`321.5 ms`**（CPU `638.4 ms`） |                  `-745.1 ms` |
| **首次变量可跳转总耗时**              |                      `15,335.1 ms` |                      **`13,851.3 ms`** | **`-1,483.8 ms`（`-9.7%`）** |
| 热态变量跳转中位数（4 个样例变量）    |         `11.1 ms`（`8.9–13.8 ms`） |         **`10.7 ms`**（`8.6–18.2 ms`） |                    `-0.4 ms` |
| 全局类型文件大小（`mpx_0_0_0.d.ts`）  |                         `20,089 B` |                             `20,429 B` |          `+340 B`（`+1.7%`） |
