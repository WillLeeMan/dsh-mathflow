# MathFlow — 数学公式增强助手

版本 **1.0.1** · 适用 DeepSeek Harness **0.3.0-rc.2** · 本地 Cordis 客户端插件

MathFlow 把原生聊天输入框升级为所见即所得的数学公式编辑器：无需手写 LaTeX，点击图形化模板即可输入，发送时自动序列化为标准 LaTeX，模型回复中的公式还可以复制、可视化粘贴、二次编辑或重新插入草稿。

![MathFlow 输入框、工具栏与七个验收公式](docs/screenshots/01-composer-and-all-formulas.png)

## 一、已实现的功能

- **原生输入框增强**：在底部工具栏加入 `fx` 按钮；工具栏默认折叠，点击后在输入框上方展开，不替换发送按钮、模型选择、附件、权限和计划控件。
- **所见即所得编辑**：MathLive 图形化编辑区、KaTeX 公式排版；支持普通文字、行内公式、独立公式以及三者任意混合。桌面端使用物理键盘输入：MathLive 屏幕虚拟键盘的按钮、快捷键及自动弹出在该字段内均已禁用，避免覆盖聊天框和公式编辑框。连续输入时焦点保持在 MathLive 字段内，直到点击「完成」、按 `Esc` 或 `Ctrl/Cmd+Enter` 才返回文字编辑区。
- **公式工具栏**：基础、分数、上下标、根式、积分、大型运算符、函数、矩阵、括号、希腊字母、工程数学，共 11 类；每个按钮以排版后的数学结构预览，悬停显示中文提示。
- **可填写的占位框**：点击结构模板会生成可填写占位框，Tab / Shift+Tab 在 MathLive 的占位框之间移动。
- **矩阵构建器**：支持 1–8 行、1–8 列、方括号矩阵 / 圆括号矩阵 / 行列式。
- **AI 回复公式操作**：鼠标悬停 AI 回复中的 KaTeX 公式会显示「复制公式 / 插入到输入框 / 编辑后插入 / 复制 LaTeX」；插入操作保留当前草稿并写入光标位置。
- **智能剪贴板还原**：在原生输入框粘贴含公式的内容会自动切换为可视化编辑。可识别：
  - DSH 自身复制出的 `$…$` / `$$…$$` TeX 文本（DSH 已通过 `copyKatexAsTex` 把渲染公式还原成 TeX）；
  - KaTeX HTML 中的 `annotation[encoding="application/x-tex"]`；
  - MathJax 容器中的 TeX annotation；旧式 `script[type="math/tex"]`；
  - 带 TeX annotation 的 MathML，以及无 annotation 时的结构型 MathML 回退转换；
  - Markdown / LaTeX 行内与独立定界符 `$...$`、`$$...$$`、`\(...\)`、`\[...\]`；
  - 不带定界符的整段 LaTeX；保守识别的 Unicode 数学表达式（上下标、希腊字母、运算符、∑/∫/√ 等）。
  - 无法可靠解析的内容会原样保留为文本，不会丢弃。
- **自动序列化发送**：草稿修改时通过 DSH 的 `inputActions.setDraft` 同步为发送用 Markdown；公式输出为 `$…$` 或独占行的 `$$…$$`，保留文字与公式顺序，不重复转义。
- **二次编辑**：双击任意 Draft 公式重新打开 MathLive；可切换「独立公式」，支持 Esc / 完成、Ctrl/Cmd+Enter。
- **自然输入转换**：仅在公式编辑状态下出现一个输入框，支持 `a/b`、`(a+b)/(c+d)`、`x^2`、`x_1`、`sqrt(x)`、`root(3,x)`、`frac(a,b)`、`abs(x)`、`alpha`、`beta`、`omega`、`pi`、`inf`、`>=`、`<=`、`!=`、`->`、`sin(x)`、`f(x,y)`、`.*` 等，并支持嵌套结构。普通聊天文字、代码和文件路径不会经过该转换器。
- **工程数学内置模板**：传递函数、闭环传递函数、PID 控制器、状态空间方程、微分方程、二阶系统、特征方程、李雅普诺夫函数、雅可比矩阵、拉普拉斯变换、傅里叶变换、优化目标函数。
- **公式收藏**：在编辑公式时可命名并收藏为本地模板，收藏页支持插入与删除；保存在浏览器 `localStorage` 的 `mathflow.favorites.v1`，不上传。
- **快捷键**：`Alt+=` 插入空公式（仅在聊天输入框上下文生效）；`Esc` 退出公式编辑；`Tab` / `Shift+Tab` 切换占位框；`Enter` 发送；`Shift+Enter` 换行；`Ctrl+Z` / `Ctrl+Y` 在文本编辑器内撤销 / 重做。IME 组合输入期间不会触发发送或退出。
- **主题与界面**：使用 DSH 的 `--dsw-*` 主题 token（阴影优先使用 elevation token，并保留普通 CSS 回退值）；中文提示；工具栏在长草稿中吸顶；长公式横向滚动；公式输入区域高度随内容增长。

## 二、当前版本架构检查结论

以下结论来自当前运行实例的真实源码与运行时检查，而不是旧版文档：

1. **运行版本**：`cordis_inspect` 的 Host `Runtime.getVersion` 返回 `0.3.0-rc.2`。当前为打包的 Electron Desktop 安装，DSH 包位于 `app.asar/dsh`；本插件在 `desktop` profile 中安装。
2. **Cordis 加载**：本插件是原生 Cordis bundle：`package.json` 声明 `dsh.bundle.patch` 与 `dsh.client`；补丁在 profile 中插入 `@local/mathflow` 行；Host 入口为空操作；浏览器端产物通过 `window.__ModuleLoader__.load({ id, factory(require) })` 注册。
3. **Web UI**：当前 Web 客户端为 React + TypeScript；聊天输入区由 `dsh-client-ui-conversation` 的 Lexical 编辑器支撑；Markdown 与公式由 `dsh-client-ui-primitives` 的 micromark + KaTeX 管线渲染。
4. **使用的官方 UI 扩展接口**：
   - `conversation.input.left`（list）→ 原生工具行里的 `fx` 按钮；
   - `conversation.input.overlay`（list）→ 每个 Session 的桥接组件，激活时将富编辑器 portal 到原生输入框的 Draft 内容节点内；
   - `shell.overlay`（list）→ AI 回复公式悬浮操作条、快速编辑弹层与提示消息。
5. **发送链路**：未改变模型调用与 Session 提交逻辑。编辑器通过 `InputActions.setDraft` 同步最终 Markdown；发送时向原生 Lexical 输入框派发 Enter，复用原生提交门（附件上传未完成、队列 / 转向、斜杠命令等）；成功后由 DSH 清空草稿，失败则保留。同步写入了 `persistDraft`。
6. **公式渲染与复制源头**：DSH 已用 KaTeX 渲染 AI 回复，并把 TeX 源码保存在 `.katex annotation[encoding="application/x-tex"]`；DSH 的 `copyKatexAsTex` 在复制事件的 plain-text 和 HTML 里把公式写成 `$…$` / `$$…$$`。MathFlow 的剪贴板导入优先直接读取这些原始 TeX 信息，其次才转换 HTML / MathML / 纯文本。
7. **未修改核心源码**：没有改写 `app.asar` 中的 DSH 文件，也没有启动替代服务器；仅新增本 bundle 并通过 `plugin_manager` 安装启用。

### 兼容性取舍

- 输入仍由 DSH 的 Session 草稿机制拥有；MathFlow 只在其上叠加可关闭的富编辑器。
- DSH 原生 @ 引用是内部 `ReferenceChipNode`，当前公开接口无法在第三方富编辑器中重建。因此：**草稿里存在 @ 引用芯片时，MathFlow 会保留原生模式并提示用户**，不会静默把引用芯片压平成文本（智能粘贴与 `Alt+=` 同样遵循此保护）。
- MathFlow 激活期间，附件上传按钮仍属于原生 InputBar，可继续使用；向 MathFlow 富编辑区粘贴文件会被拦截并提示使用回形针或退出 MathFlow。拖放到卡片应由原生附件机制处理。
- 没有引入 TipTap / ProseMirror。富编辑使用与 DSH 同版本的 Lexical 0.54（DSH 的内部编辑器实例没有对插件公开，因此 MathFlow 自带一份同源依赖）；公式编辑引擎为 MathLive 0.111.4，公式校验与静态渲染为 KaTeX 0.19.1。

## 三、安装、启用、禁用与卸载

本仓库是可直接安装的 DSH bundle。先获取代码（任选其一）：

```
git clone https://github.com/WillLeeMan/dsh-mathflow.git
```

或在 GitHub 页面点击 **Code → Download ZIP** 后解压。下面用 `<本地插件目录>` 指代克隆/解压后的 `dsh-mathflow` 目录。

### 通过插件管理器安装或重装

在 DSH 的「插件」页选择「添加插件」，指向 `<本地插件目录>` 并启用即可。脚本 / 工具侧等价操作：

```
plugin_manager(action="install_bundle", target="<本地插件目录的绝对路径>")
```

安装返回 `application: "applied"` 后，`conversation.input.left`、`conversation.input.overlay`、`shell.overlay` 的实时槽位表中应分别出现 `mathflow-fx`、`mathflow-session`、`mathflow-overlay`。

### 启用 / 禁用

在插件页切换 MathFlow 开关。开发期使用的等价入口是（当前条目 id 为 `include:mathflow`）：

```
plugin_manager(action="set_plugin", target="include:mathflow", enabled=true)
plugin_manager(action="set_plugin", target="include:mathflow", enabled=false)
```

`enabled=false` 后：`fx`、工具栏、悬浮操作条、样式和计时器全部移除，原生输入框与原始内容恢复；草稿仍保留原生输入框里的序列化文本。再次启用会恢复 MathFlow。

### 卸载与恢复

在「插件」页移除 MathFlow，或：

```
plugin_manager(action="remove_bundle", target="@local/mathflow")
```

卸载后不保留 Host 数据或核心源码改动。若还需清除本机公式收藏，可在 DSH 页面的浏览器存储中删除 `mathflow.favorites.v1`。重新安装时使用上面的 `install_bundle` 即可恢复。

开发目录中的重建命令：`npm install` → `npm run typecheck` → `npm test` → `npm run build`。修改本地链接插件后，重新启用对应插件条目让 profile 重组并加载 `dist/client.js`；若页面未载入新 bundle，刷新 DSH 页面或重启应用即可。

## 四、使用说明

### 1. 输入一个公式

1. 点击聊天输入框底部工具行的 **fx** 按钮（或按 `Alt+=`）。
2. 在输入框上方出现的 MathFlow 工具栏中选择分类与模板。
3. 点击「分数 / 普通分数」等结构按钮；MathLive 编辑区会打开并聚焦在第一个占位框。
4. 使用 `Tab` / `Shift+Tab` 在占位框之间切换，`Esc` 或「完成」关闭编辑区。此时公式在草稿中显示为标准数学排版。
5. 普通文字可直接在公式前后输入；按 `Enter` 发送，`Shift+Enter` 换行。

![MathFlow 的 MathLive 实时编辑区](docs/screenshots/07-continuous-input-fixed.png)

无需 LaTeX：点击工具栏的「空公式」后，在 MathLive 中直接按键即可形成分数、根式、上下标等结构；结构模板与普通符号都已排版成按钮。工具栏按钮显示 KaTeX 预览图与中文悬停提示。

### 2. 二次编辑和独立公式

- 双击草稿中的任意公式即可重新进入 MathLive 编辑。
- 在编辑区标题行勾选「独立公式」后，公式发送为独占行的 `$$…$$`；取消勾选则发送为 `$…$`。
- 编辑中的每次修改都会立即反映在草稿的可视公式中，同时同步到原生序列化草稿。

### 3. 自然输入

在每个公式编辑区下方有「自然输入」一行。输入线性表达式后按 Enter 或点「转换」：

| 自然输入 | 转换结果 |
|---|---|
| `a/b`、`(a+b)/(c+d)` | 真正的上下分式 |
| `x^2`、`x_1`、`x_i^2` | 上标、下标、上下标组合 |
| `sqrt(x)`、`sqrt(x^2+1)`、`root(3,x)` | 平方根、n 次根 |
| `alpha`、`beta`、`omega`、`pi`、`inf` | 对应希腊字母 / ∞ |
| `x >= y`、`x <= y`、`x != y`、`x -> y` | ≥、≤、≠、→ |
| `sin(x)`、`f(x,y)`、`frac(a,b)`、`abs(x)` | 函数与结构 |

该转换**仅**在公式编辑区生效。普通聊天文本不会自动改写，也不会转换代码块或文件路径。

### 4. 从 AI 回复或剪贴板还原公式

- 选中 AI 回复中的文字与公式并复制，然后在原生输入框粘贴：MathFlow 会自动进入激活状态，按原顺序展示文字与公式。
- 仓库测试使用真实 DSH 会话验证了一个同时包含中文和 7 个验收公式的消息：从原生输入框粘贴后 7 个公式全部以标准数学排版显示；发送后的 Session 日志中保留了标准 LaTeX 定界符。
- 把 Markdown / LaTeX 纯文本直接粘贴到原生输入框也同样会被识别；公式无效或缺失时才保留原样。
- 代码块、行内代码内的公式样文本不被转换。含货币 `$5`、Shell 变量 `$HOME` 或转义 `\$` 的内容不会被误判为公式。

### 5. AI 回复中的公式悬浮操作

![AI 回复公式悬浮操作条](docs/screenshots/02-reply-formula-actions.png)

- **复制公式**：剪贴板同时包含 KaTeX HTML（含 MathML 与 TeX annotation）和 Markdown `$…$` / `$$…$$`；粘贴到 MathFlow 或支持富文本的应用可还原。
- **插入到输入框**：在当前草稿光标位置插入（或替换当前选区），不覆盖其他文字。
- **编辑后插入**：打开 MathFlow 快速公式编辑器，编辑/转换后再插入。
- **复制 LaTeX**：只复制原始 TeX 源码，不带 `$` 定界符。

### 6. 模板、矩阵和收藏

- 「工程数学」分类内置 12 个模板；点击即可填入可编辑公式。
- 「矩阵」分类的「自定义矩阵」可设置行列数（1–8）与括号类型后插入。
- 在公式正在编辑时，切到「收藏」页，可填写名称并点击「收藏当前公式」；自定义模板只存于本机浏览器。收藏卡片可点击插入或点 × 删除。

### 7. 快捷键与输入法

- `Alt+=`：焦点在聊天输入框或 MathFlow 编辑区时插入空公式。焦点位于设置项、标题等其它输入处时不会触发。
- `Esc`：关闭 MathLive 公式编辑或退出 MathFlow（取决于当前焦点/层级）。
- `Enter`：在 MathFlow 文本编辑区发送；只发送题目条件允许的草稿。
- `Shift+Enter`：换行。
- `Ctrl+Z` / `Ctrl+Y`：在 Lexical 文本编辑区内撤销 / 重做；MathLive 内使用 MathLive 自身撤销栈。
- **中文输入法**：文本输入、自然输入框和 MathLive 中的组合输入期间，`Enter` / `Esc` 不会触发发送或退出；中文粘贴、混合文本显示已验证。建议在 MathLive 的公式结构里切换到英文输入法键入拉丁符号。
- **虚拟键盘**：MathFlow Desktop 的公式编辑区不提供屏幕虚拟键盘；隐藏的键盘按钮不会响应，外部强制调用 MathLive 虚拟键盘也会被立即关闭。需要使用系统输入法的用户仍可通过物理键盘和系统 IME 输入。

## 五、隐私与本地处理

- 所有公式解析、自然输入转换、KaTeX 渲染、MathLive 编辑、HTML/MathML 转换都在本机前端完成，不调用额外 AI API，不增加模型调用。
- 不轮询、不保存、不上传剪贴板；只在用户执行粘贴事件时读取该次剪贴板内容，或只在点击「复制公式 / 复制 LaTeX」时写入剪贴板。
- 收藏仅保存在浏览器 `localStorage`；无 Host 数据服务、无遥测。

## 六、已知限制与未单独验证项

- **历史消息重新编辑**：当前 DSH 版本没有可由插件接入的“重新编辑已发送用户消息”操作；MathFlow 只保证当前/切换 Session 的未发送草稿可恢复。重新编辑历史消息时自动还原可视化公式未实现、未实测。
- **回复公式操作条的键盘入口**：悬浮操作条由鼠标悬停/指针事件触发；尚未提供仅用键盘唤出某条 AI 回复公式操作条的等价入口（操作条出现后其按钮可聚焦）。纯键盘用户仍可用 `fx` / `Alt+=` 与自然输入完成公式编辑。
- **@ 引用**：MathFlow 激活时不提供 @ 触发菜单；含 @ 引用芯片的草稿会被保护在原生编辑模式。原生模式下的 @ 引用不受影响。
- **附件**：富编辑模式下向编辑区粘贴文件会被拒绝并提示；原生回形针按钮仍可用。实际附件上传 / 图片上传的完整链路未在本次自动化中逐一实测。
- **AI 回复里的复杂非 KaTeX 内容**：MathJax v3 容器和基础 MathML 可还原；旧版 MathJax v2 的复杂 CHTML 结构、无 TeX annotation 的极复杂 MathML、图片/图形公式可能只能保留原文；表格会转换为基础 Markdown 行，图片不会带入剪贴板文本。
- **Unicode 识别是保守的**：仅识别足够像数学表达式的连续片段；无法确定时保留为原文，用户可手动用快速编辑器重新输入。
- **MATLAB**：自然输入已覆盖 `.*`、`./`、`.^`、`sqrt`、希腊字母、`pi/inf`、关系运算符等常用写法，但不是完整 MATLAB 语法解释器（例如匿名函数、矩阵字面量、函数句柄未实现）。
- **主题**：CSS 主色、边框、背景使用 DSH 主题 token，阴影优先使用 elevation token 并保留普通 CSS 回退；浅色主题已截图验收。深色主题未单独截图实测，按 token 设计应自适应。
- **平台**：仅在 Windows 11 + DSH Desktop 0.3.0-rc.2 上实际安装验证；macOS / Linux / 其它 DSH 版本未验证。
- **自动测试范围**：80 个逻辑测试、TypeScript 编译、真实 DSH 槽位注册、7 个验收公式的真实粘贴/显示/发送、二次编辑、自然输入、收藏、独立公式、AI 回复悬浮操作已实测。不是每个公式在每一种入口组合上的 49 种排列组合都逐一手工点击；完整证据与未覆盖项见 [测试报告](docs/TEST_REPORT.md)。

## 七、交付文件

- `package.json`、`cordis.patch.yml`、`index.js`、`dist/client.js`：可安装 bundle 与宿主/客户端入口。
- `src/`、`scripts/build.mjs`、`test/`、`vitest.config.ts`、`tsconfig.json`：完整 TypeScript 源码、构建脚本与测试。
- `locale/zh.json`、`locale/en.json`、`icon.svg`、`docs/DETAIL.md`：插件管理器的本地化显示信息、图标与详情。
- `docs/TEST_REPORT.md`：测试环境、测试步骤、证据、限制。
- `docs/screenshots/`：真实 DSH Desktop 窗口截图。

许可证：MIT（见 `LICENSE`）。
