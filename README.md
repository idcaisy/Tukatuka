# Tukatuka

Render a Bases-style image card gallery inside `tuka` code blocks in Obsidian notes.

- Renders entirely inside the code block — **no full-vault scanning, no interference with native Bases**; embed as many galleries as you like, anywhere in any note
- Image sources: hotlinked images (http/https only) and local vault images
- **Double-sided cards**: write two image links on one line (`front||back`) — a flip button appears in the card's top-right corner, the card flips in 3D, and flips back automatically when the mouse leaves
- Styles reuse Obsidian's native CSS variables and adapt to all themes (including dark mode)

## Installation

**From the community plugin store** (once listed): Settings → Community plugins → Browse, search "Tukatuka" and install.

**Manual**: copy the release files into `<your vault>/.obsidian/plugins/tukatuka/`, then enable **Tukatuka** under Settings → Community plugins. (First-time third-party installs require Safe Mode to be turned off.)

## Usage

### Header configuration (optional)

At the **top** of the code block you can write gallery options as `key: value` lines (the colon accepts both `:` and `：`). Parsing stops at the first image line:

````tuka
size: 220
ratio: 0.5
cols: 10
Cover|[[My Note]]|https://xxx/4.jpg
````

| Key | Aliases | Description |
|---|---|---|
| `size` | 大小、宽度 | Minimum card width in px (default 160) |
| `ratio` | 宽高比、比例 | Height-to-width ratio: with width as 1, `0.5` means half as tall as wide; by default cards have a fixed 160px height |
| `cols` | 列数、每行 | Maximum cards per row. Caps only, never pads: if the note width fits only 5 cards you get 5; the cap of 10 applies only when the width could fit more |
| `fit` | 图像适配 | `裁剪铺满` (cover, default) or `完整包含` (contain: the whole image is scaled into the card, which may leave blank edges) |
| `title` | 标题、名称 | `开` (default) or `关`; also accepts on/off, true/false (case-insensitive). When off, the title bar under each card is not rendered at all |

**When both `size` and `cols` are set**: the card width is fixed to `size`, and `cols` only caps how many fit per row (extras wrap to the next line) — both settings apply strictly and never override each other.

- A line with a valid key but an invalid value (e.g. `ratio: abc`) is ignored, without affecting other options or images
- Config lines placed after the image lines take no effect (only the leading consecutive config block is read)

### Settings page (defaults)

**Settings → Tukatuka** sets the gallery defaults: default card width, default height ratio, default per-row cap, default fit mode, and default title bar. **Options written inside a gallery code block take precedence**; when neither is set, the plugin's built-in defaults are used.

### Image line syntax

````tuka
https://xxx/1.jpg
Scenery|https://xxx/2.jpg
![alt note](https://xxx/3.jpg)
Cover|[[My Note]]|https://xxx/4.jpg
````

| Syntax | Behavior |
|---|---|
| Bare link | http(s) or a vault-relative path; clicking does nothing |
| `alt text\|image link` | The alt text shows in the bottom info area; clicking does nothing |
| `![alt](link)` | Standard Markdown image syntax; the link may be http(s) or a vault path |
| `alt\|[[Note Name]]\|image link` | **Clicking the card opens the note** |
| `alt\|website URL\|image link` | **Clicking the card opens the website in a new tab**; without the middle field, clicking does nothing |
| `front link\|\|back link` | **Double-sided card**: a flip button appears in the card's top-right corner; click to flip, and it flips back automatically when the mouse leaves. The back supports http / local paths / `[[image.jpg]]`, combinable with any front-side syntax |
| `- [ ] Title\|image link` (also `- [x]`, `* [ ]`, `+ [ ]`, bare `[ ]`) | **Todo title**: the title bar renders a clickable checkbox + text; clicking the checkbox writes the change back to the source (`[ ]` ↔ `[x]`) (v0.0.7). Combines freely with note/website links and double-sided cards, e.g. `- [ ] My Task\|[[Note]]\|front\|\|back` |
| `front link\|\|any text` | **Text back** (v0.0.8): when the part after `||` is plain text (not an image link), flipping shows a text panel instead of an image. Avoid `||` inside the text (it is auto-converted to full-width) |

- **Clicking a card**: with `[[Note Name]]` it opens that note (**Ctrl/Cmd + click** opens it in a new tab); with a website URL it opens the site in a new tab; with no middle field there is no click action (no pointer cursor)
- **Local images**: write the path relative to the vault root, e.g. `Attachments/pic.png` (the result of Obsidian's right-click → Copy path on an image); freely mixable with hotlinks. If the path points to a missing file, the card shows a "找不到本地图片" placeholder

### Right-click menu

Right-click a card to open the menu (works in **Reading view**):

| Item | Behavior |
|---|---|
| Copy alt | Copies the alt text (disabled when there is no alt) |
| Copy note link | Copies the link in `[[Note Name]]` format (disabled when there is no note) |
| Copy image link | Copies the image URL |
| View image | Opens Obsidian's native image zoom (disabled when the image failed to load; **Reading view only**, greyed out in Live Preview) |
| Add new card… | Opens a dialog for title, note/website link, image link and back image link (all optional except the image link, which is required — http/https or an existing vault-relative path); inserts a new line after the current card |
| Modify… | The same dialog layout as "Add new card", with the current card's title, note/website link, image link and back image link prefilled; confirming rewrites the whole line. Invalid input (e.g. a missing local file) keeps the dialog open. Ctrl+Z undoable |
| Swap front/back | Double-sided cards only: swaps the front and back image links in the source file (persistent; run it again to swap back). The title and the note/website jump stay unchanged. Disabled for single-sided cards |
| Batch add from properties… | A Bases-style filter UI: filter vault notes by property conditions (is / is not / contains / is empty / is not empty, combined with Any/All), then pick an "image property" to collect image links from the matching notes (a list property produces one card per link), dedupe them and append to the end of the code block. The dialog shows live counts of matched notes / extracted images / new cards. Greyed out in Live Preview |
| Delete this card | Removes this line from the code block; the gallery reflows instantly |
| Reveal note in system explorer | Locates the target note (or the current note if the card has none) in the system file manager (desktop only) |

> Left-click never triggers Obsidian's native image zoom — click behavior is fully decided by the card configuration (jump if a note is set, otherwise nothing). To zoom an image, use "View image" in the right-click menu.

- Error cards (missing local image / missing image link / invalid link) support the right-click menu too: "Delete this card" removes the line directly; "Modify…" prefills whatever the card already has, so fixing it is just a matter of completing the image link; "Add new card" is also available and inserts after the error card
- Delete / modify / add write directly to the current note's source file and can be undone with Ctrl+Z
- Multiple `tuka` galleries in one note do not interfere with each other (line-level targeting per code block)
- **Live Preview** renders the gallery directly: viewing, copying and click-jumps all work; delete/modify cannot locate the code block in preview mode, so those menu items are greyed out there (switch to Reading view to use them)
- **Load failure**: the image area shows a "加载失败" placeholder without breaking the layout
- **Invalid links**: an empty or space-containing link shows an error hint inside the card; a `[[Note]]` with no image link shows "缺少图片链接"
- **Empty code block**: shows "没有图片链接"

### About `[[Note Name]]`

- Alias syntax `[[Note Name|Alias]]` is supported; the alias is stripped when jumping
- The note name resolves by Obsidian's link rules — matching the actual file name is enough (the `.md` extension is optional); for notes inside subfolders, prefer relative or full paths, e.g. `[[Subfolder/My Note]]`

## Files

| File | Purpose |
|---|---|
| `manifest.json` | Plugin manifest (required) |
| `main.js` | Compiled plugin entry (required) |
| `styles.css` | Card styles (required) |
| `main.ts` | TypeScript source, for further development |

## Development

```bash
npm install obsidian esbuild typescript
npx esbuild main.ts --bundle --format=cjs --external:obsidian --outfile=main.js
```

## Changelog

- **0.0.8**: **Text backs** — the part after `||` is no longer limited to image links: anything that still looks like an image (http / `[[image]]` / a path with an extension or `/`) renders as an image; **plain text renders as a text panel** (centered, wraps, scrolls when too long, selectable and copyable). The flip button and animation are unchanged; the dialog's back field accepts text directly (`||` inside the text auto-converts to full-width); text backs disable "Swap front/back" (greyed out)
- **0.0.7**: **Todo titles** — a title starting with `- [ ]` / `- [x]` (also `* [ ]`, `+ [ ]`, bare `[ ]`) renders as a clickable checkbox + text, matching Obsidian's native todo syntax; clicking the checkbox writes the change back to the source (`[ ]` ↔ `[x]`), can be undone with Ctrl+Z, works in Live Preview too; Tasks and similar plugins can still scan these todos
- **0.0.6**: Hotfix — fixed "定位失败：找不到目标代码块" caused by overly strict fingerprint matching: trailing blank lines, Windows line endings (CRLF) and trailing spaces no longer break the match (the whole block content must still match — safety unchanged)
- **0.0.5**: Two new checkboxes in the batch-add dialog (both on by default): **auto-fill title** (the source note's name goes into the card title) and **auto-fill note link** (clicking the card jumps to the source note); with both unchecked, only the bare image link is written
- **0.0.4**: Fixed cross-block writes when one note contains multiple `tuka` code blocks (batch-adding in the second block wrote into the first) — all write-backs (add / modify / delete / swap / batch append) now locate their target by **content fingerprinting**: the code block's own content is matched against the source file; line numbers are only a hint, never the basis. When two blocks are identical, the one closest to the estimated line wins
- **0.0.3**: Right-click "Batch add from properties…" — a Bases-style filter dialog (condition rows: property + is / is not / contains / is empty / is not empty, in Any / All combination modes), filter the whole vault, then pick an "image property" and collect all image links from it (a list property yields one card per link), dedupe them and append to the end of the `tuka` code block; the dialog live-previews "Matched N notes · Extracted M images · K new"
- **0.0.2**: Hotfix — the flip button did nothing on click (Obsidian's `toggleClass(cls, value)` requires the second argument; omitting it always *removes* the class, so clicks never flipped and no error was raised); switched to native `classList.toggle`
- **0.0.1 (Tukatuka)**: Renamed to **Tukatuka** and started fresh — **double-sided cards**: put the back image link after `||` on the same line; a flip button in the top-right corner flips the card in 3D (only the image area flips; auto-flips back when the mouse leaves); new right-click "Swap front/back" (source-level, persistent); the add/modify dialogs gain a "Back image link" field; "Add images from note body" dedupe covers back images
- **1.0.0** (pre-rename, Image Card Block): MVP first release — three image syntaxes, grid cards, failure placeholders, link validation, click-to-open
- **1.1.0**: `alt|[[Note Name]]|image link` syntax — click a card to jump to the note (Ctrl/Cmd+click opens it in a new tab); cards without a note kept opening the image
- **1.2.0**: Click behavior tightened — only cards with `[[Note]]` jump; cards without one do nothing on click. Header config lines `size` / `ratio` / `cols` (bilingual key names, invalid values auto-ignored)
- **1.3.0**: Card right-click menu: copy alt / copy note link / copy image link / replace image link / delete this card / reveal note in system explorer (delete and replace write back to the source with precise per-gallery line targeting)
- **1.4.0**: Left-click fully hijacked — blocks Obsidian's native image zoom; viewing moved to right-click "View image" (native zoom). With both `size` and `cols` set, card width is fixed to `size` and extra cards wrap at the row cap. New `fit/显示` option (cover / contain)
- **1.5.0**: Local vault images supported (write vault-relative paths directly, mixable with hotlinks, error on missing file); "Replace" became a confirm dialog (shows the current link, smart clipboard prefill, local path existence check) instead of guessing intent
- **1.6.0**: The middle field accepts website URLs (`alt|https://site|image` opens the site in a new tab — mutually exclusive with `[[Note]]`); new `title/标题` option (show / hide, default show) to hide the title bar under cards
- **1.7.0**: Replace dialog inputs stretched to full width, long links wrap; `标题` values changed to `开/关` (default on); error cards support right-click delete/replace (replace completes a missing link); Live Preview rendering (view/copy/jump work; delete/replace require Reading view); settings page with five default values
- **1.7.1**: Fixed a Live Preview crash when opening a note (`Decorations that replace line breaks` RangeError) — rendering moved from ViewPlugin to StateField (CM6 only allows StateField to provide multi-line replacement decorations)
- **1.7.2**: Fixed "View image" not responding in Live Preview (preview mode doesn't trigger Obsidian's native zoom — synthetic events aren't recognized) — the plugin's own lightbox is used instead (click anywhere or press Esc to close); Reading view keeps the native zoom
- **1.7.3**: Live Preview "View image" now auto-switches to Reading mode for the zoom and switches back afterwards (clicks pass through while viewing, so no accidental note jumps); fallback: if the rendered image can't be found, it notifies and switches back
- **1.7.4**: Live Preview "View image" is greyed out with a "（仅阅读模式）" label; the mode-switching logic was removed — native zoom cannot be triggered reliably in preview; the feature is Reading-view-first
- **1.8.0**: New right-click "Add new card…" — a dialog for title (optional), note or website link (optional; `[[Note Name]]` or an https URL), and image link (required, local paths existence-checked); confirms inserts a new line after the current card following the existing line syntax; Ctrl+Z undoable
- **1.8.1**: Write-back hardening — before writing, verifies the target line still contains the original link/line (prevents wrong-line writes when the file changed externally while Reading view was open); when section-info line numbers fail, falls back to scanning by code block content; on location failure it reports clearly instead of silently "succeeding"
- **2.1.0**: Empty-gallery entry — the placeholder text is clickable (left-click opens "Add new card" directly, right-click opens the menu); new right-click "Add images from note body" — extracts `![alt](url)` and `![[image]]` from the note body (excludes images inside code blocks, dedupes by link, skips images already in the gallery) and appends them in batch
- **2.2.0**: Local images unified to the note-link syntax `[[image.jpg]]` — new line syntaxes `[[image.jpg]]` (whole line) and `alt|[[image.jpg]]`; local images resolve by file name across the whole vault (images in subfolders match too; same name → first hit); legacy relative-path syntax remains compatible; "Add images from note body" and "Add new card" always write local images as `[[…]]`; "Replace image link" accepts `[[…]]` or a bare file name, and the replaced result is unified to `[[…]]` too
- **2.2.1**: Fix — one failing card blanked the entire gallery; now a broken card shows its own error and the rest render fine; Reading-mode right-click "View image" renamed "View image (reading view)"
- **2.3.0**: Scope trimmed — kept only one code block identifier; Live Preview rendering fully delegated to Obsidian's native mechanism; the plugin's own editor extension removed
- **2.4.0**: Identifier unified to ` ```tu++ ` — since `+` is an invalid CSS character, it cannot be registered via Obsidian's official code block processor (Obsidian internally uses `code.language-tu++` as a selector, which throws and breaks Reading mode rendering), so Reading mode matched `language-tu++` manually via a generic Markdown post-processor; Live Preview rendered by a plugin StateField (`Decoration.replace` with `block: true`, falling back to the source when the cursor enters the block). Gallery rendering, right-click menu and write-back unchanged
- **2.5.0**: Identifier changed to ` ```tuka ` (no special characters — sidesteps the tu++ registration restriction) — back to Obsidian's official code block processor registration; Live Preview back to Obsidian's native rendering; the generic post-processor matching and LP StateField decorations removed. Gallery rendering, right-click menu and write-back unchanged
- **2.5.1**: "Add new card" dialog layout — the three inputs each take a full row at full width; hint text moved from grey text under the field to a grey parenthetical right after the field name; "inserts a line after the current card, Ctrl+Z to undo" moved onto the button row, before "Cancel"
- **2.5.2**: "Add new card" dialog hint update — a bare note name is enough (auto-normalization already handles it; no need to type `[[]]`); the placeholder example changed to "笔记名 或 https://…"
- **2.6.0**: Right-click "Replace image link…" upgraded to "Modify…" — same dialog layout as "Add new card" (title / note or website link / image link), prefilled with the current card's values, rewriting the whole line on confirm; the old replace dialog (ReplaceLinkModal) removed
- **2.6.1**: Fix for a refactor oversight — CardEditModal.submit() called the old field this.onSubmit (should be this.options.onSubmit), so clicking Add/Modify threw a TypeError
- **2.6.2**: Config key aliases adjusted — `fit`'s Chinese alias "显示" changed to "图像适配", fully decoupled from `title` values; `title` values tightened to `开`/`关`, on/off, true/false (case-insensitive); legacy "显示/不显示" writes are no longer compatible (those lines are silently ignored, other options unaffected)
- **2.6.3**: Gallery images lazy-load (`loading="lazy"`) — opening a note loads only the visible images; scrolling loads the rest; large galleries open faster and hotlink traffic is saved

---

# Tukatuka

在 Obsidian 笔记中用 `tuka` 代码块渲染仿 Bases 风格的图片卡片画廊。

- 独立代码块渲染，**不扫描全库、不侵入原生 Bases**，可在任意笔记多处嵌入
- 图片来源：图床外链（仅支持 http/https）与库内本地图片
- **双面卡片**：一行写两个图片链接（`正面||背面`），卡片右上角图标翻转查看背面，鼠标移开自动翻回
- 样式复用 Obsidian 原生 CSS 变量，自动适配所有主题（含暗色模式）

## 安装

把本文件夹（或解压 zip 后的 `tukatuka` 文件夹）整个复制到：

```
<你的库>/.obsidian/plugins/tukatuka/
```

然后在 Obsidian 中：**设置 → 第三方插件 → 已安装的插件**，开启 **Tukatuka**。

> 首次安装第三方插件需在设置中关闭"安全模式"。

## 用法

### 头部配置（可选）

代码块**开头几行**可写画廊属性，键值对格式 `键:值`（冒号兼容中英文），遇到第一行图片即自动停止识别：

````
```tuka
size: 220
ratio: 0.5
cols: 10
封面|[[我的笔记]]|https://xxx/4.jpg
```
````

| 配置项 | 别名 | 说明 |
|---|---|---|
| `size` | 大小、宽度 | 卡片最小宽度（px），默认 160 |
| `ratio` | 宽高比、比例 | 高宽比：宽按 1 算，`0.5` 表示高是宽的一半；默认固定 160px 高 |
| `cols` | 列数、每行 | 每行**最多**卡片数。只封顶不硬凑：笔记宽度只放得下 5 张就显示 5 张，放得下 15 张时才会限制为一行 10 张 |
| `fit` | 图像适配 | `裁剪铺满`（cover，默认）或 `完整包含`（contain，整图缩放进卡片、可能留白边） |
| `title` | 标题、名称 | `开`（默认）或 `关`，兼容 on/off、true/false（大小写不敏感）；关时卡片下方的标题栏整条不渲染 |

**`size` 与 `cols` 同时配置时**：卡片宽度固定为 `size`，`cols` 只管每行最多放几张、放不下的换行——两个配置都严格生效，互不覆盖。

- 键名合法但值非法（如 `ratio: abc`）：该行被忽略，不影响其他配置和图片
- 配置行放在图片行之后则不生效（只认开头连续的配置段）

### 设置页（默认值）

**设置 → Tukatuka** 可配置画廊默认值：默认卡片宽度、默认高宽比、默认每行上限、默认显示方式、默认标题栏开关。**画廊代码块内的同名配置优先**，两处都没设置时用插件内置默认。

### 图片行写法

````
```tuka
https://xxx/1.jpg
风景|https://xxx/2.jpg
![alt备注](https://xxx/3.jpg)
封面|[[我的笔记]]|https://xxx/4.jpg
```
````

| 写法 | 说明 |
|---|---|
| 单行纯链接 | http(s) 或库内相对路径，点击无动作 |
| `alt文字\|图片链接` | 底部信息区显示 alt 文字，点击无动作 |
| `![alt](链接)` | 标准 Markdown 图片语法，链接支持 http(s) 或库内路径 |
| `alt\|[[笔记名]]\|图片链接` | **点击卡片跳转指定笔记** |
| `alt\|网站地址\|图片链接` | **点击卡片新标签打开网站**；不写中间位则点击无动作 |
| `正面链接\|\|背面链接` | **双面卡**：卡片右上角出现翻转按钮，点击翻面查看背面，鼠标移开自动翻回；背面支持 http/本地路径/`[[图片.jpg]]`，与正面写法任意组合 |
| `- [ ] 标题\|图片链接`（或 `- [x]`、`* [ ]`、`+ [ ]`、裸 `[ ]`） | **待办标题**：标题栏渲染成可点击的勾选框 + 文字，点击自动写回源码切换完成状态（v0.0.7）；可与笔记/网站链接、双面卡任意组合，如 `- [ ] 烽火十四\|[[笔记]]\|正面\|\|背面` |
| `正面链接\|\|任意文字` | **文字背面**（v0.0.8）：`||` 后是普通文字（不是图片链接）时，翻过来显示文字面板而不是图；文字中的 `\|\|` 请避免（会自动转全角） |

- **点击卡片**：中间位写了 `[[笔记名]]` 的卡片打开该笔记（**Ctrl/Cmd + 点击**在新标签页）；中间位是网站地址的卡片新标签打开网站；没有中间位的卡片点击无动作（无手型光标）
- **本地图片**：链接位置直接写基于库根目录的相对路径，如 `附件/图.png`（即 Obsidian 右键图片「复制路径」的结果），与图床外链可混用；路径指向不存在的文件时卡片显示「找不到本地图片」

### 右键菜单

在卡片上**右键**弹出菜单（阅读视图下生效）：

| 菜单项 | 行为 |
|---|---|
| 复制 alt | 复制 alt 文字（无 alt 时禁用） |
| 复制笔记链接 | 复制 `[[笔记名]]` 格式链接（无笔记时禁用） |
| 复制图片链接 | 复制图片 URL |
| 查看图片 | Obsidian 原生放大查看（图片加载失败时禁用；**仅阅读模式可用**，实时预览下置灰） |
| 添加新卡片… | 弹出面板填写标题、笔记或网站链接、图片链接、背面图片链接（可留空），确认后在当前卡片之后插入一行；图片链接必填（http/https 或库内相对路径，本地路径校验存在性）；其余可留空 |
| 修改… | 弹出与「添加新卡片」相同布局的面板，当前卡片的标题、笔记或网站链接、图片链接、背面图片链接**自动填入**编辑框，改完点「修改」整行重写生效；图片链接必填（本地路径校验存在性，非法输入弹窗保持打开）；可 Ctrl+Z 撤销 |
| 正反面互换 | 双面卡专用：源码级对调正反面图片（持久生效，再执行一次换回来）；标题、笔记/网站跳转不变；单面卡禁用 |
| 从属性批量添加… | 仿 Bases 筛选界面：按属性条件（is / is not / 包含 / 为空 / 不为空，任意或所有组合）筛选全库笔记，再选一个「图像属性」，自动收集匹配笔记中该属性的图片链接（列表属性每条链接一张卡片），去重后批量追加到代码块末尾；弹窗实时预览匹配数量；实时预览下置灰 |
| 删除此卡片 | 从代码块中删除该行，画廊即时重排 |
| 打开笔记在电脑上的位置 | 在系统文件管理器中定位目标笔记（无笔记卡则定位当前笔记；仅桌面端） |

> 左键点击不会触发 Obsidian 原生的图片放大——点击行为完全由卡片配置决定（有笔记则跳转，无笔记无动作）。看图请用右键菜单「查看图片」。

- 错误卡（找不到本地图片 / 缺少图片链接 / 无效链接）同样支持右键菜单：「删除此卡片」直接移除该行；「修改…」自动填入已有信息，补全图片链接即可修复；「添加新卡片」同样可用，新行插在错误卡之后
- 删除/修改/添加直接修改当前笔记源文件，可 Ctrl+Z 撤销
- 一篇笔记里放多个 `tuka` 画廊互不影响（按代码块精确定位行号）
- **实时预览**（Live Preview）下画廊直接渲染，可正常查看图片、复制、点击跳转；「删除/替换」因预览模式无法定位代码块，需切到阅读视图使用（菜单项置灰提示）
- **加载失败**：图区域显示「加载失败」占位，不破坏布局
- **无效链接**：链接为空或含空格时在卡片内显示错误提示；写了 `[[笔记]]` 但漏了图片链接会提示「缺少图片链接」
- **空代码块**：显示「没有图片链接」

### 关于 `[[笔记名]]` 的说明

- 支持别名写法 `[[笔记名|别名]]`，跳转时自动去掉别名
- 笔记名按 Obsidian 链接规则解析，与笔记实际文件名一致即可（可不带 `.md`），嵌套文件夹中的笔记建议写相对路径或完整路径，如 `[[子文件夹/我的笔记]]`

## 文件说明

| 文件 | 作用 |
|---|---|
| `manifest.json` | 插件清单（必需） |
| `main.js` | 编译后的插件入口（必需） |
| `styles.css` | 卡片样式（必需） |
| `main.ts` | TypeScript 源码，供二次开发 |

## 二次开发

```bash
npm install obsidian esbuild typescript
npx esbuild main.ts --bundle --format=cjs --external:obsidian --outfile=main.js
```

## 版本记录

- **0.0.8**：**文字背面**——`||` 后的内容不再限于图片链接：看起来像图片（http / `[[图]]` / 带扩展名或 `/` 的路径）照旧渲染图片，**普通文字则渲染成文字面板**（居中排版、自动换行、超长滚动、可选中复制）；翻转按钮和动画不变；弹窗「背面图片链接」框可直接填文字（文字中的 `||` 自动转全角）；文字背面禁用「正反面互换」（置灰）
- **0.0.7**：**待办标题**——标题以 `- [ ]` / `- [x]`（兼容 `* [ ]`、`+ [ ]`、裸 `[ ]`）开头时，卡片标题栏渲染成可点击的勾选框 + 文字，与 Obsidian 原生待办语法一致；点击勾选框自动写回源码（`[ ]` ↔ `[x]` 对调），可 Ctrl+Z，实时预览下同样可用，Tasks 等插件也能扫描到这些待办
- **0.0.6**：热修——修复指纹定位过于严格导致的「定位失败：找不到目标代码块」：块尾空行、Windows 换行符（CRLF）、行尾空格这些无意义的格式差异不再影响匹配（仍要求整个块内容一致，安全性不变）
- **0.0.5**：「从属性批量添加」弹窗新增两个勾选项（默认勾选）——**自动填标题**（把来源笔记名填进卡片标题栏）、**自动填笔记链接**（点击卡片直接跳转到来源笔记）；两个都不勾则只写纯图片链接
- **0.0.4**：修复同笔记多个 `tuka` 代码块时回写串块的问题（在第二个块执行批量添加却写进第一个块）——所有回写操作（添加/修改/删除/互换/批量追加）统一改为**内容指纹定位**：拿代码块自身内容在源文件里精确匹配目标块，行号信息只作辅助提示，不再作为定位依据；两个块内容完全相同时取行号最近的一个
- **0.0.3**：右键新增「**从属性批量添加…**」——仿 Bases 筛选界面（条件行：属性名 + is / is not / 包含 / 为空 / 不为空，任意/所有两种组合模式），筛选全库笔记后指定一个「图像属性」，自动收集其中所有图片链接（列表属性每条链接一张卡片），去重后批量追加到 `tuka` 代码块末尾；弹窗实时显示「匹配 N 篇 · 提取 M 张 · 新图 K 张」预览
- **0.0.2**：热修——翻转按钮点击无反应（Obsidian 的 `toggleClass(cls, value)` 第二参必传，缺省恒为移除 class，点击永远翻不过去也不报错），改用原生 `classList.toggle`
- **0.0.1（Tukatuka）**：插件更名为 **Tukatuka** 并重新起步——新增**双面卡片**：行内用 `||` 连接背面图片链接，卡片右上角翻转按钮查看背面（3D 翻转动画，仅图片区翻转，鼠标移开自动回正）；右键菜单新增「正反面互换」（源码级持久对调）；添加/修改弹窗新增「背面图片链接」一栏；「一键添加正文图片」去重覆盖背面图
- **1.0.0**（更名前版本，Image Card Block）：MVP 首版，实现核心需求（三种图片写法、网格卡片、失败占位、链接校验、点击开新窗口）
- **1.1.0**：新增 `alt|[[笔记名]]|图片链接` 写法，点击卡片可跳转指定笔记（Ctrl/Cmd+点击在新标签页打开），未写笔记的卡片维持开原图
- **1.2.0**：点击行为收紧——仅写了 `[[笔记]]` 的卡片可点击跳转，未写笔记的卡片点击无动作；新增头部配置行 `size` / `ratio` / `cols`（支持中英文键名，值非法自动忽略）
- **1.3.0**：新增卡片右键菜单：复制 alt / 复制笔记链接 / 复制图片链接 / 替换图片链接 / 删除此卡片 / 打开笔记在电脑上的位置（删除与替换直接回写源文件，多画廊行号精确定位）
- **1.4.0**：左点击彻底接管——阻断 Obsidian 原生图片放大，看图移至右键菜单「查看图片」（原生放大）；`size`+`cols` 双配置时卡片宽度固定为 size、列数封顶换行，两配置同时严格生效；新增 `fit/显示` 配置（裁剪铺满/完整包含）
- **1.5.0**：支持库内本地图片（相对路径直写，与外链混用，缺失时报错）；「替换」改为弹窗确认（显示当前链接、剪贴板智能预填、本地路径校验存在性），不再猜测用户意图
- **1.6.0**：卡片中间位支持网站地址（`alt|https://网站|图片` 点击新标签打开网站，与 `[[笔记]]` 二选一）；新增 `title/标题` 配置（显示/不显示，默认显示），不显示时隐藏卡片下方标题栏
- **1.7.0**：替换弹窗输入框拉满宽度、长链接可换行；`标题` 配置取值改为 `开/关`（默认开）；错误卡支持右键删除/替换（缺链接时替换自动追加补全）；支持实时预览渲染画廊（查看图片/复制/跳转均可用，删除替换限阅读视图）；新增设置页配置五项默认值
- **1.7.1**：修复实时预览在打开笔记时崩溃（`Decorations that replace line breaks` RangeError）——渲染方式从 ViewPlugin 改为 StateField，CM6 仅允许 StateField 提供跨行替换装饰
- **1.7.2**：修复实时预览下「查看图片」无反应——预览模式不走 Obsidian 原生放大（合成事件不被识别），改用插件自带灯箱（点击任意处或 Esc 关闭）；阅读视图维持原生放大
- **1.7.3**：实时预览「查看图片」改为自动切阅读模式放大、关闭后自动切回原编辑模式（查看期间点击穿透，不会误触发笔记跳转）；兜底：找不到渲染图时提示并切回
- **1.7.4**：实时预览下「查看图片」置灰并标注「（仅阅读模式）」，移除切换逻辑——该模式无法稳定触发 Obsidian 原生放大，此功能以阅读视图为准
- **1.8.0**：卡片右键菜单新增「添加新卡片…」——弹窗填写标题（可留空）、笔记或网站链接（可留空，支持 `[[笔记名]]` 或 https 网址）、图片链接（必填，本地路径校验存在性），确认后按既有行语法插到当前卡片之后，可 Ctrl+Z 撤销
- **1.8.1**：回写定位加固——写前校验目标行仍包含原链接/原始行（防止阅读视图挂着时文件被外部修改导致错行）；section info 行号失效时按代码块内容扫描兜底；定位失败明确提示不再假成功
- **2.1.0**：补上「空画廊」入口——空画廊提示文字可点击（左键直接弹「添加新卡片」，右键出菜单）；卡片右键菜单新增「一键添加正文图片」——提取当前笔记正文中的 `![alt](url)` 与 `![[图片]]`（排除代码块内的、按链接去重、跳过画廊已有），批量追加到画廊末尾
- **2.2.0**：本地图片统一改为笔记链接写法 `[[图片.jpg]]`——行语法新增 `[[图片.jpg]]`（整行）与 `alt|[[图片.jpg]]`；本地图片按文件名全库解析（子文件夹里的图也能命中，同名取第一个），旧相对路径写法继续兼容；「一键添加正文图片」和「添加新卡片」写入的本地图片一律用 `[[…]]`，「替换图片链接」输入 `[[…]]` 或直接粘贴文件名均可，替换结果也统一为 `[[…]]`
- **2.2.1**：修复——单卡渲染异常升级为整片空白——现在一张卡出错只显示该卡错误信息，其余卡片不受影响；阅读模式右键「查看图片」改为「查看图片（阅读模式）」
- **2.3.0**：精简插件范围——仅保留一种代码块标识；实时预览（Live Preview）下的画廊渲染完全交给 Obsidian 原生机制，移除插件自带的编辑器扩展
- **2.4.0**：代码块标识统一改为 ` ```tu++ `——因 `+` 是非法 CSS 字符，不能走 Obsidian 官方代码块处理器注册（Obsidian 内部用 `code.language-tu++` 做选择器会直接抛错中断阅读模式渲染），故阅读模式改用通用 Markdown 后处理器手动匹配 `language-tu++`；实时预览由插件 StateField 整段替换渲染（`Decoration.replace` 带 `block: true`，光标进入块范围回退源码）；画廊渲染、右键菜单、回写定位等功能不变
- **2.5.0**：代码块标识改为 ` ```tuka `（无特殊字符，避开 tu++ 的注册限制）——恢复 Obsidian 官方代码块处理器注册，实时预览回归 Obsidian 原生渲染，移除通用后处理器手动匹配与 LP StateField 装饰；画廊渲染、右键菜单、回写定位等功能不变
- **2.5.1**：优化「添加新卡片」弹窗布局——三个输入框各自独占一行并拉满宽度；提示文字从字段下方灰字改为紧随字段名的括号灰字；「在当前卡片之后插入一行，可用 Ctrl+Z 撤销」移到按钮行、位于「取消」之前
- **2.5.2**：「添加新卡片」弹窗的「笔记或网站链接」字段提示语更新——直接填纯笔记名即可（本就支持自动归一化，无需手写 `[[]]`），占位示例改为「笔记名 或 https://…」
- **2.6.0**：右键「替换图片链接…」升级为「修改…」——弹窗与「添加新卡片」同布局（标题/笔记或网站链接/图片链接三字段），打开时自动填入当前卡片已有信息，确认后整行重写；旧替换弹窗（ReplaceLinkModal）移除
- **2.6.1**：修复重构遗漏——CardEditModal.submit() 误调旧字段 this.onSubmit（应为 this.options.onSubmit），导致点「添加/修改」报 TypeError 不生效
- **2.6.2**：配置键别名调整——`fit` 的中文别名「显示」改为「图像适配」，与 title 取值彻底解耦；`title` 取值收紧为 `开`/`关`、on/off、true/false（大小写不敏感），「显示/不显示」等旧写法不再兼容（旧写法所在行被静默忽略，不影响其他配置）
- **2.6.3**：画廊图片启用懒加载（`loading="lazy"`）——打开笔记只加载可见区域的图片，滚动到哪加载到哪，大画廊打开更快、图床流量更省
