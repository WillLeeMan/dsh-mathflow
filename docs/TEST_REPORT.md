# MathFlow 测试报告

日期：2026-12-17（Asia/Shanghai）  
插件版本：1.0.1  
运行版本：DeepSeek Harness **0.3.0-rc.2**，Electron Desktop 安装，`desktop` profile

## 1. 测试环境

| 项目 | 值 |
|---|---|
| DSH 运行版本 | `0.3.0-rc.2`（`cordis_inspect` Host `Runtime.getVersion`） |
| 安装形态 | 打包的 Desktop 应用，ASAR 内 `@deepseek-ai/dsh` |
| Profile | `desktop`（`%USERPROFILE%\.dsh\profiles\desktop`） |
| 当前 Web GUI | 本地 DSH Web GUI（端口因启动实例而异） |
| 系统 | Windows 11，当前桌面会话 |
| Node / npm | Node 24.18.0 / npm 11.16.0 |
| MathLive | 0.111.4 |
| KaTeX | 0.19.1 |
| Lexical / @lexical/* | 0.54.0 |
| esbuild | 0.28.2 |
| 测试框架 | Vitest 5.1.2，jsdom 31.3.0 |
| 客户端产物 | `dist/client.js` ≈ 1.71 MiB（MathLive 字体内嵌为 data URI） |
| 安装方式 | `plugin_manager install_bundle` → `application: "applied"`、`warnings: []` |

## 2. 自动化测试结果

最终执行结果：

```
npx tsc --noEmit --pretty false
EXIT=0

npx vitest run --reporter=dot --no-file-parallelism
Test Files  6 passed (6)
Tests       80 passed (80)
```

测试文件与覆盖范围：

| 测试文件 | 覆盖 |
|---|---|
| `test/tex-and-templates.test.ts` | TeX 规范化、占位符清理、KaTeX 校验、模板预览、11 个分类、12 个工程模板、矩阵生成 |
| `test/linear.test.ts` | `a/b`、嵌套分数、上下标、`sqrt`、`root`、`frac`、希腊字母、关系运算、隐式乘法、错误输入诊断、Unicode 输入 |
| `test/importer.test.ts` | `$…$`/`$$…$$`/`\(...\)`/`\[...\]`、中文混合顺序、代码块/行内代码保护、货币/变量/转义保护、裸 LaTeX、Unicode、KaTeX annotation、MathJax、MathML、DSH 的 HTML 复制输出、表格/代码块退化 |
| `test/flow-favorites.test.ts` | 段落/独立公式序列化、相邻行内公式边界安全、本地收藏、剪贴板 HTML 中的 TeX annotation |
| `test/acceptance.test.ts` | 七个验收公式逐个通过行内/独立公式导入→校验→序列化，各自和中文混合往返，以及七公式同段共存与二次解析 |
| `test/env-smoke.test.ts` | jsdom 环境 |

## 3. 真实 DSH Desktop 界面验收

以下是在当前 DSH 运行实例中，通过真实 Electron 窗口截图、实际鼠标/键盘事件与真实 Session 日志完成的检查；“逻辑测试通过”与“真实窗口实测”在下面分开标注。

### 3.1 安装与槽位注册

- `plugin_manager install_bundle` 返回 `stage: enable`、`enabled: true`、`application: applied`、`warnings: []`。
- 卸载 / 重装：`plugin_manager remove_bundle`（target `@local/mathflow`）返回 `stage: remove`、`changed: true`、`application: applied`、`warnings: []`；随后 `install_bundle` 重新安装并启用，返回 `application: applied`、`warnings: []`。
- `cordis_inspect` Client `Slots.listSubTree` 确认：
  - `conversation.input.left` 出现并激活 `mathflow-fx`（order 24，位于 screenshot 按钮之前）；
  - `conversation.input.overlay` 出现并激活 `mathflow-session`；
  - `shell.overlay` 出现并激活 `mathflow-overlay`。
- 刷新/页面载入后，`fx` 按钮出现在真实输入框工具行中。

### 3.2 真实窗口实测记录

| 场景 | 实际执行 | 结果 |
|---|---|---|
| 打开工具栏 | 点击原生工具行 `fx` | 输入框上方展开 11 类分类 + 收藏页的 MathFlow 工具栏，原有发送/模型/权限/计划按钮仍在 |
| 工具栏符号/结构输入 | 点击“基础”中的 `+`、点击“上下标”中的“平方” | 打开 MathLive 实时编辑区，插入带占位框的结构；公式以 KaTeX 可视化显示 |
| MathLive 直接输入 | 在真实 MathLive 控件内键入 | `input` 事件实时更新 Draft MathNode；已观察到节点内容随输入同步变化 |
| 自然输入（真实 UI） | 在实时编辑器的自然输入框粘贴 `G(s)=10/(s^2+3s+2)` 并按 Enter；另一例 `V(s)=1/(1+sT)` | 提示“自然输入已转换为数学公式”；MathLive 与草稿中均显示真正的分式结构 |
| 双击二次编辑（真实 UI） | 双击 Draft 中的 `G(s)=…` 公式 | MathLive 编辑区打开并显示原始公式；随后成功修改并回到草稿 |
| 独立公式切换（真实 UI） | 勾选/取消实时编辑区的“独立公式” | 勾选后草稿序列化为独占行的 `$$\n…\n$$`，编辑器内变为独立居中排版；取消后恢复行内 |
| 原生输入框智能粘贴（真实 UI） | 在 MathFlow 未激活的原生输入框中 `Ctrl+V` 一条含中文及七个验收公式的文本 | 自动激活 MathFlow；七个公式均以可视化排版显示，文字与公式顺序正确 |
| 富编辑器内粘贴（真实 UI） | 在 MathFlow 已激活时 `Ctrl+V` 含 `$G(s)…$`、矩阵、求和的文本 | Lexical 粘贴命令本地解析并插入 MathNode，序列化同步到原生草稿 |
| 发送消息（真实 UI） | 在富编辑器按 Enter | 新建测试 Session（ID 已隐去）收到消息；约 1 秒后收到模型回复“已收到 MathFlow 数学验收。”；草稿清空 |
| 发送给模型的 LaTeX（真实 Session 日志） | 解压并只读检查 `session.v4.jsonl.zstd`，查看 `user/message` seq 8 及 `agent/inbox/spliced` seq 3 | 文本包含七个公式的标准 LaTeX，反斜杠只转义一层；行内/独立定界符与文字顺序正确 |
| AI 回复公式渲染（真实 UI） | 请求模型原样回复含 `$G(s)=…$`、矩阵、求和的文本 | 回复区域通过 DSH 的 KaTeX 正常显示分式、矩阵、求和；无乱码 |
| AI 回复悬浮操作条（真实 UI） | 鼠标悬停回复中的公式 | 显示「复制公式 / 插入到输入框 / 编辑后插入 / 复制 LaTeX」 |
| 复制公式（真实 UI） | 点击「复制公式」，读取 Windows 剪贴板 | plain text 为 `$G(s)=\frac{10}{s^2+3s+2}$`；HTML 含 `class="katex"`、`data-mathflow-copy`、MathML 与 `annotation[encoding="application/x-tex"]` |
| 复制 LaTeX（真实 UI） | 点击「复制 LaTeX」 | 剪贴板为 `G(s)=\frac{10}{s^2+3s+2}`，无 `$` 定界符 |
| 插入到输入框（真实 UI） | 点击悬浮条「插入到输入框」 | 在现有草稿末尾新增 `G(s)=…` 公式，先前的草稿内容没有被覆盖；出现成功提示 |
| 编辑后插入（真实 UI） | 点击「编辑后插入」→ 在快速编辑器自然输入框把公式改为 `H(s)=1/(s+1)` 并转换 → 点击「插入到输入框」 | 快速编辑弹层正常显示/转换；确认后 `H(s)=…` 以可视化公式追加到 Draft，提示“编辑后的公式已插入到输入框” |
| 收藏自定义模板（真实 UI） | 在编辑 `V(s)=1/(1+sT)` 时打开「收藏」页并点击「收藏当前公式」 | 收藏页出现模板卡片「我的公式 1」及预览；标签变为「收藏 1」；提示“已收藏「我的公式 1」”；收藏写入 localStorage |
| 快捷键 `Alt+=`（真实 UI） | 在原生空草稿输入框中按 `Alt+=` | 自动打开 MathFlow、进入实时编辑并定位到空公式 |
| 富编辑全选复制（真实 UI） | 将公式切换为独立公式后全选并复制 | 剪贴板得到规范化的 `$$\nV\left(s\right)=\frac{1}{1+sT}\n$$`（独占行） |
| 禁用插件（真实 UI） | `plugin_manager set_plugin include:mathflow enabled=false` 后等待客户端重组 | `fx` 按钮、MathFlow 工具栏与悬浮叠层消失，原生输入框恢复显示；草稿原样保留 |
| 重新启用 | `set_plugin include:mathflow enabled=true` | 插件回到启用、已应用状态 |

### 3.3 截图证据

所有截图由 DSH Desktop 窗口直接捕获，并裁剪为只保留 MathFlow 编辑区域，保存在 `docs/screenshots/`：

- [输入框、工具栏与七个验收公式](screenshots/01-composer-and-all-formulas.png)
- [AI 回复公式悬浮操作条及可视化公式输入](screenshots/02-reply-formula-actions.png)
- 实时编辑区与连续输入修复截图见第 8 节（`06-…png`、`07-…png`）。

说明：公开仓库中的截图已裁剪到只显示 MathFlow 界面，不包含桌面外围窗口或侧栏内容。

## 4. 七个验收公式的测试矩阵

七个公式如下：

1. `G(s)=\frac{10}{s^2+3s+2}`
2. `\int_0^\infty e^{-st}f(t)\,dt`
3. `\frac{\partial^2 u}{\partial x^2}`
4. `\begin{bmatrix}a&b\\c&d\end{bmatrix}`
5. `\dot{x}=Ax+Bu`
6. `\sum_{i=1}^{n}\frac{x_i^2}{1+x_i}`
7. `\frac{K_p s^2+K_i s+K_d}{s(s+1)}`

### 4.1 逻辑与端到端共同覆盖（7/7）

`test/acceptance.test.ts` 对每个公式分别验证了：

- KaTeX 行内与独立模式都能解析；
- `$…$` 行内输入：导入为 1 个 inline MathNode，往返序列化后完全一致；
- `$$\n…\n$$` 独立输入：导入为 1 个 display MathNode，往返一致；
- 与中文混合：导入后公式 TeX 正确、顺序保留，序列化往返一致；
- 七个公式同时出现在一条混合消息中：解析顺序与输入一致，二次解析（模拟重新打开页面）仍一致。

真实 DSH UI 中，七个公式被一起粘贴到原生输入框并转化为可视化公式（见 3.3 第一张截图），随后通过 Enter 发送；Session 日志中七个公式的 LaTeX 全部正确。七个公式也在通过同一 KaTeX 管线的单元测试中逐一验证了渲染可解析性。

### 4.2 逐公式的实际 UI 专项验证

| 公式 | 原生粘贴→可视化→发送及日志 | AI 回复中实际重渲染 | 工具栏/自然输入等专项 |
|---|---|---|---|
| 1 传递函数 | 是 | 是（模型原样回复） | 自然输入转换实测；双击二次编辑实测；悬停复制公式/复制 LaTeX/插入实测；独立公式切换用同类公式实测 |
| 2 积分 | 是 | 否（仅逻辑/发送日志） | 积分模板通过 KaTeX 预览与解析测试；未在真实 UI 逐个点击其模板 |
| 3 偏导 | 是 | 否（仅逻辑/发送日志） | 偏微分模板通过预览/解析测试；未在真实 UI 逐个点击其模板 |
| 4 矩阵 | 是 | 是（模型原样回复） | 矩阵模板/自定义矩阵生成通过测试；真实 UI 显示矩阵为可视化公式；未单独点击矩阵构建器 |
| 5 状态方程 | 是 | 否（仅逻辑/发送日志） | 点导数模板通过测试；未在真实 UI 逐个点击其模板 |
| 6 求和分式 | 是 | 是（模型原样回复） | 求和模板通过测试；真实 UI 显示嵌套分式为可视化公式 |
| 7 PID/传递函数分式 | 是 | 否（仅逻辑/发送日志） | PID 模板通过预览/解析测试；真实 UI 中该分式随整条消息可视化显示 |

**诚实结论**：没有对每个公式各自独立执行“逐个点击 11 个分类中的相关模板 + 逐个双击 + 逐个从回复复制”的全部组合（7×7 余种排列）。上表清楚区分了真实端到端覆盖、真实专项覆盖和仅逻辑测试覆盖；未单项实测的组合已在 README 的已知限制中说明。

## 5. 其它验收项

| 项目 | 结果 |
|---|---|
| 普通文本 | 含中文与公式的消息可混合编辑/发送；普通纯文本无公式时不拦截原生粘贴；没有把 `$5`、`$HOME`、转义 `\$` 误判为公式（单元测试） |
| 代码块/行内代码 | 围栏代码与反引号内公式样文本不被转换（单元测试）；MathFlow 富编辑器保留背靠背的围栏文本 |
| 中文输入法 | 在 Enter/Esc 与自然输入 Enter 处理中检查 `isComposing` / `keyCode 229`；正常中文内容粘贴与混合显示已实测；完整 IME 组合过程未做逐键自动化截图 |
| 原有快捷键 | `Esc`、`Enter` 在真实 UI 验证；`Shift+Enter`、`Ctrl+Z`/`Ctrl+Y` 使用 Lexical/MathLive 的原生能力，未逐项在真实窗口测试 |
| 附件/图片上传 | 原生工具行的附件按钮与附件 rail 未被替换；MathFlow 激活时未实际完成一次文件上传。富编辑区粘贴文件会被拦截并提示使用回形针；未验证完整上传链路 |
| `@` 引用 | 已加入保护逻辑：草稿含 `occurrences` 引用芯片时，fx / `Alt+=` / 智能粘贴不进入 MathFlow，保留原生编辑模式；未执行真实 @ 引用的端到端自动化 |
| 浅色/深色 | 浅色主题实际截图验收；样式使用 DSH `--dsw-*` 主题 token，阴影优先使用 elevation token（保留普通 CSS 回退），深色主题未单独截图实测 |
| 切换会话与草稿恢复 | 新建测试 Session 时主 Session 的草稿未被破坏；HMR/页面重载后未发送的序列化草稿保留，重新开启 MathFlow 后重新解析为可视化公式并恢复编辑状态 |
| 发送失败保留草稿 | 未伪造 Host 发送失败；实现上仅依赖 DSH 原生失败语义（不清空草稿）与成功清空时的草稿差异监听，未实测失败注入 |

## 6. 开发过程中发现并修复的问题

1. **相邻行内公式边界歧义**：两个相邻 MathNode 直接序列化会形成 `$a$$b$`，Markdown 可能把中间的 `$$` 误读为独立公式。修复为在相邻行内公式间自动加入一个空格，并新增回归测试。
2. **模板占位符丢失**：MathLive 初始值之前被通用 `normalizeTex` 去掉了 `\placeholder`；修复为交给 MathLive 的初始源不过早清理占位符，只在回写 Draft/发送时清理。
3. **激活流程的 StrictMode 竞态**：React 开发态 effects 的 mount→cleanup→mount 可能让 `Alt+=` 的待插入空公式被第一次挂载消费而丢失。改为微任务确认控制器仍存活后再 flush 待处理插入。
4. **独立公式整段复制缺少行边界**：Lexical 的选择文本不包含 DSH Markdown 语法要求的独占行边界。全选复制改为使用与发送相同的规范段落序列化。
5. **自然输入解析边界**：修复了外层括号剥离、`x_i^2` 的上下标归属、`inf→∞`、多字母中间变量（如 `st`）等解析问题，相关用例已加入测试。
6. **UX 评审后的修订**：通过独立子代理评审后，做了以下调整并重新构建：将非公式区域经过时的隐藏延迟从 80ms 提高到 260ms，减少指针移向操作条途中菜单消失；悬浮条改为优先置于公式下方、空间不足才置上方，避免遮挡回复状态行；Toast 改为锚定在 composer 卡片上方，避免覆盖原生底部按钮行；快速编辑弹层加入对话框级 Esc、首尾 Tab 循环和关闭后的焦点恢复；工具栏设为吸顶，长草稿滚动时仍可见；阴影改用 DSH elevation token。上述调整经 TypeScript 检查与构建确认，界面行为未在修订后再次逐项截图回归。

## 7. 未验证或明确限制

- 历史用户消息的“重新编辑”还原：当前 DSH 没有可供本插件接入的 UI 操作；未实现、未验证。
- 深色主题截图、macOS/Linux、其它 DSH 版本。
- 完整附件上传、@ 触发菜单、发送失败注入、原生快捷键逐项回归。
- 极复杂 MathJax v2 CHTML / 纯图形公式、图片剪贴板内容的保真还原；不支持时会保留原文或仅保留 Markdown 文本。
- 7 个验收公式各自在不同入口的全部组合；见 4.2 的矩阵。
- AI 回复公式悬浮操作条仍由指针悬停/指针事件触发，尚无仅键盘唤出该操作条的等价入口。
- UX 评审后的悬停延迟、下方优先定位、Toast 锚定、快速编辑弹层键盘循环与吸顶工具栏调整仅经过静态检查/构建，未在修订后重新逐项截图回归。

真实测试使用过的桌面操作脚本与原始截图位于开发工作区的 `.mathflow-dev/`；它们不属于插件运行包，未随 bundle 交付。

## 8. 后续回归：虚拟键盘与连续输入修复（2026-12-17 晚）

用户反馈两个真实缺陷：点击公式输入框右侧的 MathLive 虚拟键盘按钮后，键盘弹出却无法退出并遮挡聊天框/公式编辑框；以及在公式编辑区每输入一个字符焦点就跳到聊天框，必须重新点击公式编辑框才能继续输入。对应截图见 [07-continuous-input-fixed.png](screenshots/07-continuous-input-fixed.png)（修复后）。

### 8.1 根因

1. **虚拟键盘遮挡**：`mathVirtualKeyboardPolicy = 'manual'` 只阻止自动弹出，MathLive 仍保留 shadow DOM 内的键盘切换按钮和 `toggleVirtualKeyboard` 快捷键，弹出后的桌面面板没有可用的退出路径。
2. **每输入一个字符就失焦**：MathFlow 的 Lexical 富编辑器缺少 DSH 原生输入框 runtime 已有的“外部焦点保护”（参见 `dsh-client-ui-conversation` 的 `DraftEditorRuntime.register()`：根节点不包含 `document.activeElement` 时为其更新添加 `SKIP_DOM_SELECTION_TAG`）。当 MathLive 输入事件触发 `onMathLiveChange → setNodeFormula → editor.update` 时，Lexical 在提交更新时恢复它保存的 DOM selection，把焦点抢回 `.mf-editor-input`，于是后续字符被输入到聊天文字中，而不是公式字段。

### 8.2 修复

- `src/editor/MathLiveField.tsx`：在已挂载 math-field 的开放 shadow root 注入样式隐藏 `.ML__virtual-keyboard-toggle` / `[part="virtual-keyboard-toggle"]`；从 `field.keybindings` 移除 `toggleVirtualKeyboard`；监听 `window.mathVirtualKeyboard` 的 `virtual-keyboard-toggle` 事件并在其可见时立即 `hide({ animate: false })`；字段卸载时清理监听并关闭已打开键盘。
- `src/editor/RichMathEditor.tsx`：注册与 DSH 原生 composer 相同的 `RootNode` 节点变换 + `SELECTION_CHANGE_COMMAND` + `BLUR_COMMAND` 外部焦点保护；在 `setNodeFormula` 更新 MathNode 时，若活动元素不在富编辑器根节点内则显式附加 `SKIP_DOM_SELECTION_TAG`。这样 MathLive 输入引起的 Lexical 更新不会再夺取焦点。

### 8.3 回归验证证据

**无头 Chromium 组件回归（Edge 158 Chromium，真实 `RichMathEditor` + MathLive + React）**

- 打开实时编辑并连续键入：进入时焦点 `MATH-FIELD`；键入 `x` 后仍是 `MATH-FIELD`，序列化 `$x$`；再连续键入 `^2+1` 后仍是 `MATH-FIELD`，序列化 `$x^2+1$`；逐键检查焦点均保持 `isField: true`，实时编辑区持续存在。
- 虚拟键盘：`field.shadowRoot` 中的键盘按钮计算样式为 `display: none`、尺寸 `0×0`；`keybindings` 中无 `toggleVirtualKeyboard`；调用 `executeCommand('toggleVirtualKeyboard')` 后 `mathVirtualKeyboard.visible === false`；直接调用 `mathVirtualKeyboard.show({animate:false})` 后也在 400ms 内被关闭，焦点仍为 `MATH-FIELD`。
- **根因对照**：使用仅把外部焦点保护和显式 SKIP 标签移除的诊断构建（同一源码、其余不变）运行同一输入序列：输入 `x` 后活动元素立即变为 `DIV.mf-editor-input`，序列化 `$x$`；随后键入 `^2` 产出 `$x$^2`，复现用户反馈。加入保护后同一路径保持 `MATH-FIELD` 并得到 `$x^2+1$`。

**真实 DSH Desktop 窗口复测（解锁后，前台确认为 DeepSeek Harness PID）**

- `fx` 打开 MathFlow → `Alt+=` 打开空 MathLive 实时编辑区：原先的两个右侧图标现在只显示菜单图标，虚拟键盘图标已消失（见 [06-virtual-keyboard-button-removed.png](screenshots/06-virtual-keyboard-button-removed.png)）。
- 键入单个 `x`：MathLive 字段仍获得焦点并进入中文输入法组合（候选窗出现），下方聊天输入区保持为空提示，未出现 `x` 文本。
- 取消组合、切换英文输入后，在实时编辑区一次连续键入 `x^2+1`：MathLive 字段显示 `x²+1`，Draft 中同步显示可视公式 `x²+1`，焦点始终在 MathLive；没有字符落到聊天文字区（见 [07-continuous-input-fixed.png](screenshots/07-continuous-input-fixed.png)）。
- 按 `Esc` 结束公式编辑后再按 `Esc` 退出 MathFlow，并清理测试草稿：主会话恢复空草稿、MathFlow 收起、原生 `fx` 仍可用；系统输入法已切回原中文模式。

**代码质量检查**

- `npx tsc --noEmit`：通过。
- `npx vitest run`：6 个文件，80 个测试全部通过。
- `npm run build`：成功，`dist/client.js` 约 1.71 MiB；`plugin_manager set_plugin include:mathflow enabled=true` 返回 `application: applied`、无警告。

### 8.4 本次修复后的仍有限制

- 虚拟键盘在 MathFlow 字段内被有意禁用；需要系统屏幕键盘的用户可退出 MathFlow，在系统/原生输入区使用系统键盘。其它 MathLive 实例不受本插件卸载后残留逻辑影响（监听随字段卸载移除）。
- 其它平台、其它 DSH/MathLive 版本未实测；本次真实 UI 验证与无头回归均在 Windows + MathLive 0.111.4 + DSH 0.3.0-rc.2 上完成。
- 其余限制（历史消息重新编辑、@ 引用保护、深色主题截图等）见第 7 节，不在本次修复范围内改变。
