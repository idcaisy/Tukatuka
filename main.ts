import { App, ButtonComponent, DropdownComponent, MarkdownPostProcessorContext, MarkdownView, Menu, Modal, Notice, Plugin, PluginSettingTab, setIcon, Setting, TFile, TextComponent } from "obsidian";

interface ImageCardItem {
	url: string; // http(s) 链接或库内相对路径（原始书写文本）
	alt: string;
	note?: string; // 点击跳转的目标笔记（[[笔记]]）
	href?: string; // 点击跳转的网站地址（http/https，与 note 二选一）
	local?: boolean; // 库内相对路径（渲染时解析）
	backUrl?: string; // 背面图片链接（`||` 之后，Tukatuka 新增；纯名，不含 [[]]）
	backLocal?: boolean; // 背面为库内图片（渲染时解析）
	backText?: string; // 背面纯文字（v0.0.8；`||` 后不像图片的内容按文字渲染）
	error?: string;
	lineIndex: number; // 在代码块内容中的行号（用于回写源文件）
}

interface GalleryConfig {
	size?: number; // 卡片最小宽度 px
	ratio?: number; // 高宽比：高 = 宽 × ratio（宽按 1 算）
	cols?: number; // 每行最多卡片数（仅封顶，不强制凑满）
	fit?: "cover" | "contain"; // 图片填充方式：裁剪铺满 / 完整包含
	title?: boolean; // 卡片下方标题栏：开（默认）/ 关
}

interface ImageCardSettings {
	size: number; // 默认卡片宽度，0 = 不限制
	ratio: number; // 默认高宽比，0 = 固定 160px 高
	cols: number; // 默认每行上限，0 = 不限
	fit: "cover" | "contain";
	title: boolean;
}

const DEFAULT_SETTINGS: ImageCardSettings = { size: 0, ratio: 0, cols: 0, fit: "cover", title: true };

// 「查看图片」菜单触发原生放大时，放行一次点击（不拦截、不跳转）
// 注：实时预览下 Obsidian 原生放大不可用，该菜单项在此模式下置灰提示
let previewOnce = false;

export default class ImageCardBlockPlugin extends Plugin {
	settings: ImageCardSettings = { ...DEFAULT_SETTINGS };

	async onload() {
		await this.loadSettings();
		const processor = (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
			// v2.2.1：渲染整体兜底，异常时显示错误信息而不是空白
			try {
				renderImageCardGallery(this.app, this.settings, source, el, ctx, ctx.sourcePath, false);
			} catch (err) {
				el.empty();
				el.createDiv({
					cls: "image-card-error",
					text: `画廊渲染失败：${err instanceof Error ? err.message : String(err)}（请把画廊源码发给开发者）`,
				});
			}
		};
		// tuka 无特殊字符，走官方注册；实时预览（LP）由 Obsidian 原生替换渲染，插件无需编辑器扩展
		this.registerMarkdownCodeBlockProcessor("tuka", processor);
		this.addSettingTab(new ImageCardSettingTab(this.app, this));
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

function summarizeUrl(url: string): string {
	try {
		const u = new URL(url);
		const segments = u.pathname.split("/").filter((s) => s.length > 0);
		const last = segments[segments.length - 1];
		if (last) {
			const decoded = decodeURIComponent(last);
			return decoded.length > 28 ? decoded.slice(0, 28) + "…" : decoded;
		}
		return u.hostname;
	} catch {
		// 库内相对路径：直接显示，超出部分由 CSS 省略号截断
		return url;
	}
}

// 从 [[笔记名]] 或 [[笔记名|别名]] 中提取纯笔记名（去掉别名）
function extractNoteName(wikiInner: string): string {
	return wikiInner.split("|")[0].trim();
}

// v2.2.0：本地图片统一按文件名全库解析（metadataCache.getFirstLinkpathDest，子文件夹也能命中），
// 再按库内相对路径兜底；接受 [[图片.jpg]] / [[路径/图片.jpg]] / 纯路径 三种写法
function resolveLocalImage(app: App, ref: string, sourcePath: string): TFile | null {
	const wiki = ref.match(/^\[\[(.+)\]\]$/);
	const target = wiki ? extractNoteName(wiki[1]) : ref;
	if (!target) return null;
	const byName = app.metadataCache?.getFirstLinkpathDest(target, sourcePath);
	if (byName instanceof TFile) return byName;
	const byPath = app.vault.getAbstractFileByPath(target);
	return byPath instanceof TFile ? byPath : null;
}

function makeItem(url: string, alt: string, lineIndex: number, note?: string, href?: string): ImageCardItem {
	if (!url) {
		return { url, alt, note, href, lineIndex, error: "无效链接（仅支持 http/https 或库内路径）" };
	}
	if (/^https?:\/\//i.test(url)) {
		return { url, alt, note, href, lineIndex };
	}
	// 其他非空文本视为库内相对路径，渲染时再解析验证
	return { url, alt, note, href, lineIndex, local: true };
}

// 配置行：键:值（兼容中文冒号，键支持中英文别名）
const CONFIG_KEYS: Record<string, keyof GalleryConfig> = {
	size: "size", 大小: "size", 宽度: "size",
	ratio: "ratio", 宽高比: "ratio", 比例: "ratio",
	cols: "cols", 列数: "cols", 每行: "cols",
	fit: "fit", 图像适配: "fit",
	title: "title", 标题: "title", 名称: "title",
};

const FIT_VALUES: Record<string, "cover" | "contain"> = {
	cover: "cover", 裁剪铺满: "cover", 裁剪: "cover", 铺满: "cover",
	contain: "contain", 完整包含: "contain", 完整: "contain", 包含: "contain",
};

// v2.6.2：取值收紧为 开/关、on/off、true/false（大小写不敏感）；「显示/不显示」等旧写法不再兼容
const TITLE_VALUES: Record<string, boolean> = {
	开: true, on: true, true: true,
	关: false, off: false, false: false,
};

// 返回值：配置项 | "invalid"（键名合法但值非法，整行忽略）| null（非配置行，停止解析）
function parseConfigLine(line: string): { key: keyof GalleryConfig; value: number | string | boolean } | "invalid" | null {
	const m = line.match(/^\s*([A-Za-z\u4e00-\u9fa5]+)\s*[:：]\s*(\S+)\s*$/);
	if (!m) return null;
	const mapped = CONFIG_KEYS[m[1].toLowerCase()];
	if (!mapped) return null;
	if (mapped === "fit") {
		const fit = FIT_VALUES[m[2]];
		return fit ? { key: "fit", value: fit } : "invalid";
	}
	if (mapped === "title") {
		const title = TITLE_VALUES[m[2].toLowerCase()];
		return title !== undefined ? { key: "title", value: title } : "invalid";
	}
	const value = parseFloat(m[2]);
	if (!Number.isFinite(value) || value <= 0) return "invalid";
	return { key: mapped, value };
}

// 从代码块开头提取连续的配置行，返回配置与剩余图片行
function splitConfig(source: string): { config: GalleryConfig; lines: string[]; configCount: number } {
	const config: GalleryConfig = {};
	const allLines = source.split("\n");
	let i = 0;
	for (; i < allLines.length; i++) {
		const cfg = parseConfigLine(allLines[i]);
		if (cfg === null) break; // 遇到非配置行即停止
		if (cfg === "invalid") continue; // 非法配置值：忽略该行，继续解析后续
		if (cfg.key === "fit") {
			config.fit = cfg.value as "cover" | "contain";
		} else if (cfg.key === "title") {
			config.title = cfg.value as boolean;
		} else if (cfg.key === "cols") {
			config.cols = Math.max(1, Math.floor(cfg.value as number));
		} else if (cfg.key === "size") {
			config.size = Math.max(40, Math.floor(cfg.value as number));
		} else {
			config.ratio = cfg.value as number;
		}
	}
	return { config, lines: allLines.slice(i), configCount: i };
}

// `||` 分隔背面图片（Tukatuka 新增）：最后一个 `||` 之后的部分为背面链接（http 或库内路径/[[图.jpg]]），
// 归一化为纯链接文本；其余部分按既有行语法解析为正面
function parseLine(line: string, lineIndex: number): ImageCardItem | null {
	const trimmed = line.trim();
	if (!trimmed) return null;

	let backRef = "";
	let main = trimmed;
	const segs = trimmed.split("||");
	if (segs.length > 1) {
		backRef = (segs.pop() ?? "").trim();
		main = segs.join("||").trim();
	}

	const item = parseFront(main, lineIndex);
	if (item && backRef) {
		if (/^https?:\/\//i.test(backRef)) {
			item.backUrl = backRef;
		} else if (/^\[\[(.+)\]\]$/.test(backRef) || backRef.includes("/") || /\.[a-zA-Z0-9]{1,8}$/.test(backRef)) {
			// 像图片：wiki 写法 / 库内路径 / 带扩展名文件名，剥括号存纯名渲染时解析（与弹窗校验同一套规则）
			const wiki = backRef.match(/^\[\[(.+)\]\]$/);
			item.backUrl = wiki ? extractNoteName(wiki[1]) : backRef;
			item.backLocal = true;
		} else {
			// 不像图片：按纯文字渲染（v0.0.8 文字背面）
			item.backText = backRef;
		}
	}
	return item;
}

function parseFront(trimmed: string, lineIndex: number): ImageCardItem | null {
	if (!trimmed) return null;

	// 写法C：标准 Markdown 图片语法 ![alt](url)
	const mdMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
	if (mdMatch) {
		return makeItem(mdMatch[2].trim(), mdMatch[1].trim(), lineIndex);
	}

	// 先提取 [[笔记]] 链接（内部可能含 | 别名，整体提取避免被拆分）
	const wikiMatch = trimmed.match(/\[\[([^\[\]]+)\]\]/);
	let note: string | undefined;
	let rest = trimmed;
	if (wikiMatch) {
		note = extractNoteName(wikiMatch[1]);
		rest = (trimmed.slice(0, wikiMatch.index) + trimmed.slice(wikiMatch.index + wikiMatch[0].length)).trim();
	}

	// 按 | 拆分剩余部分
	const parts = rest.split("|").map((s) => s.trim()).filter((s) => s.length > 0);

	let alt = "";
	let url = "";
	let href: string | undefined;
	if (parts.length >= 3) {
		// alt|中间位|url：中间位是网站地址 → 点击开网站；否则并入 alt
		alt = parts[0];
		url = parts[2];
		if (/^https?:\/\/\S+$/i.test(parts[1])) {
			href = parts[1];
		} else {
			alt = [parts[0], parts[1]].filter(Boolean).join("|");
		}
	} else if (parts.length === 2) {
		if (/^https?:\/\//i.test(parts[0])) {
			// 网站地址|img：无 alt，点击开网站（[[笔记]] 已在前面被提取）
			href = parts[0];
			url = parts[1];
		} else {
			// alt|url
			[alt, url] = [parts[0], parts[1]];
		}
	} else if (parts.length === 1) {
		if (/^https?:\/\//i.test(parts[0])) {
			url = parts[0];
		} else {
			// 单段非链接：可能是库内路径，也可能是只有 alt
			// 按路径特征猜测：含 / 或图片扩展名 → 视为本地图片
			if (/[\\/]|\.\w{2,5}$/.test(parts[0])) {
				url = parts[0];
			} else {
				alt = parts[0];
			}
		}
	}

	// 含 [[笔记]] 或网站但没有图片链接
	if ((note !== undefined || href !== undefined) && !url) {
		// v2.2.0：[[图片.jpg]]（整行，或 alt|[[图片.jpg]]）视为本地图片链接本体
		if (note !== undefined && href === undefined) {
			return makeItem(note, alt, lineIndex);
		}
		return { url, alt, note, href, lineIndex, error: "缺少图片链接" };
	}

	// 无链接目标且无任何内容
	if (note === undefined && href === undefined && !url && !alt) {
		return null;
	}

	return makeItem(url, alt, lineIndex, note, href);
}

/* ================= 源文件回写 ================= */

/* ================= 源文件回写（v0.0.4 起统一走内容指纹定位） ================= */

// 不看行号，拿代码块内容本身当身份证：遍历全文所有 ```tuka 块，找「块内内容逐行一致」的那个。
// 多个相同内容的块：取与 preferredStart（section info 估算行号）最接近的，避免无脑命中第一个块。
// callout 引用（> 前缀）剥掉再比对，兼容块被引用的情况。
const FENCE_OPEN_RE = /^\s*(?:>\s*)*```tuka[ \t]*$/;
const FENCE_CLOSE_RE = /^\s*(?:>\s*)*```\s*$/;

function stripCalloutPrefix(line: string): string {
	return line.replace(/^\s*(?:>\s*)*/, "");
}

// 代码块内容行数：空块（source 为空串）按 0 行算
function sourceContentLines(source: string): string[] {
	const ls = source.split("\n");
	return ls.length === 1 && ls[0].trim() === "" ? [] : ls;
}

// 返回匹配块的头围栏行号；找不到返回 null
// 宽容规则（v0.0.6 热修）：尾部空行剥掉再比（块尾空行很常见，不算指纹差异）、行尾空白与 \r 不敏感；
// 指纹安全性不变——仍要求整个块的内容逐行一致，只是容忍无意义的格式差异
function findBlockByContent(lines: string[], source: string, preferredStart: number | null): number | null {
	const content = sourceContentLines(source).map((l) => l.trimEnd());
	while (content.length > 0 && content[content.length - 1].trim() === "") content.pop();

	const hits: number[] = [];
	for (let i = 0; i < lines.length; i++) {
		if (!FENCE_OPEN_RE.test(lines[i])) continue;
		// 块区域 = 头围栏后到第一个闭合围栏前
		let tail = -1;
		for (let j = i + 1; j < lines.length; j++) {
			if (FENCE_CLOSE_RE.test(lines[j])) { tail = j; break; }
		}
		if (tail === -1) continue;
		const blockLines = lines.slice(i + 1, tail).map((l) => stripCalloutPrefix(l).trimEnd());
		while (blockLines.length > 0 && blockLines[blockLines.length - 1].trim() === "") blockLines.pop();
		if (blockLines.length !== content.length) continue;
		let ok = true;
		for (let k = 0; k < content.length; k++) {
			if (blockLines[k] !== content[k]) { ok = false; break; }
		}
		if (ok) hits.push(i);
	}
	if (hits.length === 0) return null;
	if (hits.length === 1 || preferredStart === null) return hits[0];
	let best = hits[0];
	for (const h of hits) {
		if (Math.abs(h - preferredStart) < Math.abs(best - preferredStart)) best = h;
	}
	return best;
}

// section info 换算头围栏行号：仅作「多个相同内容块」时的偏好提示，不再作为定位依据（可能过期）
function preferredBlockStart(ctx: MarkdownPostProcessorContext, el: HTMLElement, source: string): number | null {
	const section = ctx.getSectionInfo(el);
	if (!section) return null;
	const secLines = section.text.split("\n");
	const tailFence = FENCE_CLOSE_RE.test(secLines[secLines.length - 1].trim()) ? 1 : 0;
	const head = secLines.length - source.split("\n").length - tailFence;
	return section.lineStart + head;
}

// 修改/删除代码块内指定行。mutator 返回新行内容；返回 null 表示删除该行。
// anchor：期望目标行包含的文本（通常是图片链接），写前校验，防止内容漂移改错行。
async function editSourceLine(
	app: App,
	ctx: MarkdownPostProcessorContext,
	el: HTMLElement,
	source: string,
	lineIndex: number,
	mutator: (line: string) => string | null,
	anchor?: string
): Promise<boolean> {
	const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
	if (!(file instanceof TFile)) {
		new Notice("找不到当前笔记文件");
		return false;
	}
	const preferred = preferredBlockStart(ctx, el, source);

	let done = false;
	await app.vault.process(file, (data) => {
		// CRLF/CR 统一归一成 LF，避免行尾 \r 导致围栏正则与指纹比对失配
		const lines = data.replace(/\r\n?/g, "\n").split("\n");
		const blockStart = findBlockByContent(lines, source, preferred);
		if (blockStart === null) {
			new Notice("定位失败：找不到目标代码块，文件可能已变更，请重试");
			return data;
		}
		const absLine = blockStart + 1 + lineIndex;
		if (absLine >= lines.length || FENCE_CLOSE_RE.test(lines[absLine])) {
			new Notice("定位失败：目标行超出代码块范围，文件可能已变更，请重试");
			return data;
		}
		if (anchor && !lines[absLine].includes(anchor)) {
			new Notice("定位失败：目标行内容已变化，为避免改错行已中止");
			return data;
		}
		const newLine = mutator(lines[absLine]);
		if (newLine === null) lines.splice(absLine, 1);
		else lines[absLine] = newLine;
		done = true;
		return lines.join("\n");
	});
	return done;
}

// 在代码块内容末尾（尾围栏前）追加若干行。定位与 editSourceLine 同源：内容指纹找块，不再从文件顶扫第一个围栏。
async function appendSourceLines(
	app: App,
	ctx: MarkdownPostProcessorContext,
	el: HTMLElement,
	source: string,
	newLines: string[]
): Promise<boolean> {
	const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
	if (!(file instanceof TFile)) {
		new Notice("找不到当前笔记文件");
		return false;
	}
	const preferred = preferredBlockStart(ctx, el, source);

	let done = false;
	await app.vault.process(file, (data) => {
		// CRLF/CR 统一归一成 LF，避免行尾 \r 导致围栏正则与指纹比对失配
		const lines = data.replace(/\r\n?/g, "\n").split("\n");
		const blockStart = findBlockByContent(lines, source, preferred);
		if (blockStart === null) {
			new Notice("定位失败：找不到目标代码块，文件可能已变更，请重试");
			return data;
		}
		// 内容比对已通过：尾围栏 = 头围栏 + 内容行数 + 1
		let tail = blockStart + 1 + sourceContentLines(source).length;
		if (tail >= lines.length || !FENCE_CLOSE_RE.test(lines[tail])) {
			tail = -1;
			for (let i = blockStart + 1; i < lines.length; i++) {
				if (FENCE_CLOSE_RE.test(lines[i])) { tail = i; break; }
			}
		}
		if (tail === -1) {
			new Notice("定位失败：代码块未闭合");
			return data;
		}
		lines.splice(tail, 0, ...newLines);
		done = true;
		return lines.join("\n");
	});
	return done;
}

// 从笔记正文提取图片：![alt](url) 与 ![[图片.png]]（含别名），
// 排除围栏代码块内的图片（画廊自身/示例代码不重复抓），按链接去重、保持出现顺序
function extractNoteImages(data: string): { alt: string; url: string }[] {
	const body = data.replace(/^[ \t]*(?:>\s*)*```[\s\S]*?^[ \t]*(?:>\s*)*```/gm, "");
	const out: { alt: string; url: string }[] = [];
	const seen = new Set<string>();
	let m: RegExpExecArray | null;
	const mdRe = /!\[([^\]]*)\]\(([^)\s]+)\)/g;
	while ((m = mdRe.exec(body)) !== null) {
		const url = m[2].trim();
		if (!url || seen.has(url)) continue;
		seen.add(url);
		out.push({ alt: m[1].trim(), url });
	}
	const wikiRe = /!\[\[([^\[\]]+)\]\]/g;
	while ((m = wikiRe.exec(body)) !== null) {
		const name = m[1].split("|")[0].trim();
		if (!name || seen.has(name)) continue;
		seen.add(name);
		out.push({ alt: "", url: name });
	}
	return out;
}

// 「一键添加正文图片」：提取当前笔记正文图片，去重画廊已有链接后追加到块尾
function collectNoteImages(
	app: App,
	ctx: MarkdownPostProcessorContext | null,
	el: HTMLElement,
	source: string,
	existingUrls: Set<string>
): void {
	if (!ctx) return;
	const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
	if (!(file instanceof TFile)) {
		new Notice("找不到当前笔记文件");
		return;
	}
	app.vault.read(file).then((data) => {
		const existing = new Set<string>();
		for (const u of existingUrls) {
			existing.add(u);
			existing.add(u.split("/").pop() ?? u); // [[图.png]] 与 附件/图.png 视为同一张，避免重复添加
		}
		const fresh = extractNoteImages(data).filter((f) => {
			const base = f.url.split("/").pop() ?? f.url;
			return !existing.has(f.url) && !existing.has(base);
		});
		if (fresh.length === 0) {
			new Notice("正文中没有可添加的图片（或均已在本画廊中）");
			return;
		}
		// v2.2.0：本地图片统一写成 [[图片.jpg]] 笔记链接形式，http 保持原样
		const lines = fresh.map((f) => {
			const target = /^https?:\/\//i.test(f.url) ? f.url : `[[${f.url}]]`;
			return f.alt ? `${f.alt}|${target}` : target;
		});
		appendSourceLines(app, ctx, el, source, lines)
			.then((ok) => { if (ok) new Notice(`已添加 ${fresh.length} 张正文图片`); })
			.catch(() => new Notice("添加失败"));
	}).catch(() => new Notice("读取笔记失败"));
}

// 打开「添加新卡片」弹窗；afterLineIndex 为 null 时（空画廊）追加到块尾
function openAddCardModal(
	app: App,
	ctx: MarkdownPostProcessorContext | null,
	el: HTMLElement,
	source: string,
	afterLineIndex: number | null,
	anchor?: string
): void {
	if (!ctx) return;
	const modal = new CardEditModal(app, {
		title: "添加新卡片",
		btnHint: "在当前卡片之后插入一行，可用 Ctrl+Z 撤销",
		submitLabel: "添加",
		onSubmit: (data) => {
			const newLine = buildCardLine(data);
			const apply = afterLineIndex === null
				? appendSourceLines(app, ctx, el, source, [newLine])
				: editSourceLine(app, ctx, el, source, afterLineIndex, (line) => line + "\n" + newLine, anchor);
			apply.then((ok) => { if (ok) new Notice("已添加新卡片"); })
				.catch(() => new Notice("添加失败"));
		},
	});
	modal.open();
}

// 打开「修改卡片」弹窗：与添加同布局，自动把当前卡片已有信息填入编辑框；确认后整行重写
function openEditCardModal(app: App, item: ImageCardItem, onSubmit: (data: NewCardData) => void): void {
	const modal = new CardEditModal(app, {
		title: "修改卡片",
		btnHint: "重写当前卡片所在行，可用 Ctrl+Z 撤销",
		submitLabel: "修改",
		initial: { alt: item.alt, note: item.note, href: item.href, url: item.url, backUrl: item.backUrl, backText: item.backText },
		onSubmit,
	});
	modal.open();
}


/* ================= 添加新卡片弹窗 ================= */

interface NewCardData {
	alt: string; // 标题（卡片下方显示），可为空
	note?: string; // 点击跳转的笔记名（不含 [[]]）
	href?: string; // 点击跳转的网站地址（与 note 二选一）
	url: string; // 图片链接（http/https、[[图片.jpg]] 或库内相对路径），必填
	backUrl?: string; // 背面图片链接（归一化纯名），可留空
	backText?: string; // 背面纯文字（v0.0.8，与 backUrl 二选一）
}

// 按既有行语法拼装：`alt|[[笔记]]|url` / `alt|https://…|url` / `alt|url` / `url`
// v2.2.0：本地图片统一写成 [[图片.jpg]] 笔记链接形式，http 保持原样
// 按既有行语法拼装：`alt|[[笔记]]|url` / `alt|https://…|url` / `alt|url` / `url`，有背面追加 `||背面`
function buildCardLine(data: NewCardData): string {
	const parts: string[] = [];
	if (data.alt) parts.push(data.alt);
	if (data.note) parts.push(`[[${data.note}]]`);
	else if (data.href) parts.push(data.href);
	parts.push(/^https?:\/\//i.test(data.url) ? data.url : `[[${data.url}]]`);
	let line = parts.join("|");
	if (data.backUrl) {
		line += "||" + (/^https?:\/\//i.test(data.backUrl) ? data.backUrl : `[[${data.backUrl}]]`);
	} else if (data.backText) {
		line += "||" + data.backText;
	}
	return line;
}

// 添加/修改共用的卡片编辑弹窗：同布局（三字段独占成行），修改时传入 initial 预填已有信息
interface CardModalOptions {
	title: string; // 弹窗标题：添加新卡片 / 修改卡片
	btnHint: string; // 按钮行说明文字（位于「取消」之前）
	submitLabel: string; // 主按钮文字：添加 / 修改
	initial?: NewCardData; // 修改时传入已有卡片数据，自动填入编辑框
	onSubmit: (data: NewCardData) => void;
}

class CardEditModal extends Modal {
	constructor(
		app: App,
		private options: CardModalOptions
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl } = this;
		titleEl.setText(this.options.title);
		contentEl.addClass("icb-add-modal");

		const init = this.options.initial;

		let altComp: TextComponent;
		let targetComp: TextComponent;
		let urlComp: TextComponent;
		let backComp: TextComponent;
		const submit = () => this.submit(altComp.getValue(), targetComp.getValue(), urlComp.getValue(), backComp.getValue());

		// 三个字段各自独占一行：名称（括号灰字提示）在上，输入框拉满整行宽度
		const addField = (name: string, hint: string, placeholder: string, value: string, assign: (t: TextComponent) => void) => {
			const s = new Setting(contentEl).setName(name);
			s.setClass("icb-field");
			if (s.nameEl) {
				s.nameEl.createSpan({ cls: "icb-field-hint", text: `（${hint}）` });
			}
			s.addText((t) => {
				t.setPlaceholder(placeholder);
				if (value) t.setValue(value);
				assign(t);
				t.inputEl.addEventListener("keydown", (e) => {
					if (e.key === "Enter") submit();
				});
			});
		};

		// 笔记预填：笔记卡显示 [[笔记名]]，网站卡显示网址
		const targetInitial = init ? (init.note ? `[[${init.note}]]` : init.href ?? "") : "";

		addField("标题", "卡片下方显示的 alt 文字，可留空", "如：风景", init?.alt ?? "", (t) => { altComp = t; });
		addField("笔记或网站链接", "填笔记名点击跳笔记（不用加 [[]]），或 https:// 网址点击开网站，可留空", "笔记名 或 https://…", targetInitial, (t) => { targetComp = t; });
		addField("图片链接", "必填；https://… 或库内相对路径（如 附件/图片.png）", "https://… 或 附件/图片.png", init?.url ?? "", (t) => { urlComp = t; });
		addField("背面图片链接", "可留空；图片链接或纯文字均可，填写后卡片右上角出现翻转按钮；纯文字显示在卡片背面（文字中的 || 会自动转全角）", "https://… 、附件/图片.png 或任意文字", init?.backUrl ?? init?.backText ?? "", (t) => { backComp = t; });

		// 说明文字与按钮同处一行，位于「取消」之前
		const btnRow = new Setting(contentEl);
		btnRow.controlEl.createSpan({
			cls: "icb-btn-hint",
			text: this.options.btnHint,
		});
		btnRow
			.addButton((b) =>
				b.setButtonText("取消").onClick(() => this.close())
			)
			.addButton((b) =>
				b.setButtonText(this.options.submitLabel).setCta().onClick(submit)
			);

		// 聚焦第一个输入框
		const input = contentEl.querySelector("input");
		if (input) input.focus();
	}

	private submit(altRaw: string, targetRaw: string, urlRaw: string, backRaw: string): void {
		let url = urlRaw.trim();
		if (!url) {
			new Notice("图片链接不能为空");
			return;
		}
		if (!/^https?:\/\//i.test(url)) {
			// 本地：支持 [[图片.jpg]] 写法（v2.2.0），按文件名全库解析
			const wiki = url.match(/^\[\[(.+)\]\]$/);
			const target = wiki ? extractNoteName(wiki[1]) : url;
			if (!target || !/^\S+$/.test(target)) {
				new Notice("无效图片链接：仅支持 http/https、[[图片.jpg]] 或库内相对路径");
				return;
			}
			if (!resolveLocalImage(this.app, target, "")) {
				new Notice(`库内找不到该文件：${target}`);
				return;
			}
			url = target;
		}

		// 背面（可留空）：图片链接走存在性校验；不像图片的内容按纯文字写入（v0.0.8）
		let backUrl: string | undefined;
		let backText: string | undefined;
		const backTrim = backRaw.trim();
		if (backTrim) {
			if (/^https?:\/\//i.test(backTrim)) {
				backUrl = backTrim;
			} else if (/^\[\[(.+)\]\]$/.test(backTrim) || backTrim.includes("/") || /\.[a-zA-Z0-9]{1,8}$/.test(backTrim)) {
				// 像图片：校验规则与正面一致
				const wikiB = backTrim.match(/^\[\[(.+)\]\]$/);
				const targetB = wikiB ? extractNoteName(wikiB[1]) : backTrim;
				if (!targetB || !/^\S+$/.test(targetB)) {
					new Notice("无效背面图片链接：仅支持 http/https、[[图片.jpg]] 或库内相对路径");
					return;
				}
				if (!resolveLocalImage(this.app, targetB, "")) {
					new Notice(`库内找不到该文件：${targetB}`);
					return;
				}
				backUrl = targetB;
			} else {
				// 纯文字背面：|| 会破坏行格式，转全角
				backText = backTrim.replace(/\|\|/g, "‖‖");
			}
		}

		// alt 中的 | 会破坏行格式，替换为全角
		const alt = altRaw.trim().replace(/\|/g, "｜");

		const target = targetRaw.trim();
		let note: string | undefined;
		let href: string | undefined;
		if (target) {
			if (/^https?:\/\/\S+$/i.test(target)) {
				href = target;
			} else {
				// 支持 [[笔记|别名]] 写法，也支持直接填纯笔记名
				const wiki = target.match(/^\[\[(.+)\]\]$/);
				note = extractNoteName(wiki ? wiki[1] : target);
				if (!note) {
					new Notice("笔记名不能为空");
					return;
				}
			}
		}

		this.options.onSubmit({ alt, note, href, url, backUrl, backText });
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/* ================= 从属性批量添加（v0.0.3） ================= */

// 筛选条件：属性名 + 操作符 + 值（is/isnot/contains 需要值，empty/notempty 忽略值）
interface BatchFilter {
	prop: string;
	op: "is" | "isnot" | "contains" | "empty" | "notempty";
	value: string;
}

// 收集全库出现过的 frontmatter 属性名（排除 position 内部键），排序后供下拉框用
function collectPropertyKeys(app: App): string[] {
	const keys = new Set<string>();
	for (const path of app.metadataCache.getCachedFiles()) {
		const fm = app.metadataCache.getCache(path)?.frontmatter;
		if (!fm) continue;
		for (const k of Object.keys(fm)) {
			if (k !== "position") keys.add(k);
		}
	}
	return [...keys].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}

// frontmatter 值统一成字符串数组再比对；嵌套对象不支持，视为空
function fmStrings(raw: unknown): string[] {
	if (raw === undefined || raw === null) return [];
	if (Array.isArray(raw)) return raw.filter((x) => typeof x !== "object").map(String);
	if (typeof raw === "object") return [];
	return [String(raw)];
}

function fmIsEmpty(raw: unknown): boolean {
	if (raw === undefined || raw === null) return true;
	if (typeof raw === "string") return raw.trim() === "";
	if (Array.isArray(raw)) return raw.length === 0;
	return false;
}

function checkFilter(fm: Record<string, unknown>, f: BatchFilter): boolean {
	const raw = fm[f.prop];
	const empty = fmIsEmpty(raw);
	switch (f.op) {
		case "empty":
			return empty;
		case "notempty":
			return !empty;
		case "is": {
			if (empty) return false;
			const v = f.value.trim().toLowerCase();
			return fmStrings(raw).some((s) => s.trim().toLowerCase() === v);
		}
		case "isnot": {
			if (empty) return true;
			const v = f.value.trim().toLowerCase();
			return !fmStrings(raw).some((s) => s.trim().toLowerCase() === v);
		}
		case "contains": {
			if (empty || !f.value.trim()) return false;
			const v = f.value.trim().toLowerCase();
			return fmStrings(raw).some((s) => s.toLowerCase().includes(v));
		}
	}
}

// 整条笔记是否命中：无条件 = 全库；any/all 两种组合模式（对应 Bases 的 任意/所有）
function matchFilters(fm: Record<string, unknown>, filters: BatchFilter[], mode: "any" | "all"): boolean {
	if (filters.length === 0) return true;
	const results = filters.map((f) => checkFilter(fm, f));
	return mode === "all" ? results.every(Boolean) : results.some(Boolean);
}

// 从属性值提取图片链接并归一化成 tuka 行内写法：http 原样；[[图]] 归一；纯文件名包双方括号；纯路径原样
// 无扩展名且不含 / 的普通文字不收（避免把标题之类误当图片）
function normalizePropImage(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	let s = raw.trim();
	if (!s) return null;
	if (/^https?:\/\//i.test(s)) return s;
	const embed = s.match(/^!\[\[(.+)\]\]$/); // ![[图]] 嵌入写法
	if (embed) s = embed[1].trim();
	const wiki = s.match(/^\[\[(.+)\]\]$/);
	if (wiki) return `[[${extractNoteName(wiki[1])}]]`;
	if (s.includes("/")) return s;
	if (/\.[a-zA-Z0-9]{1,8}$/.test(s)) return `[[${s}]]`;
	return null;
}

function extractPropImages(raw: unknown): string[] {
	const arr = Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw];
	const out: string[] = [];
	for (const item of arr) {
		const img = normalizePropImage(item);
		if (img) out.push(img);
	}
	return out;
}

// 按筛选条件扫全库，从匹配笔记的 imageKey 属性收集图片；去重（含与画廊已有图按文件名去重），保持出现顺序
// fresh 携带来源笔记名（不含 .md），供「自动填标题/笔记链接」拼行用
function computeBatchImages(
	app: App,
	filters: BatchFilter[],
	mode: "any" | "all",
	imageKey: string,
	existing: Set<string>
): { notes: number; total: number; fresh: { img: string; note: string }[] } {
	const existingKeys = new Set<string>();
	for (const u of existing) {
		existingKeys.add(u);
		existingKeys.add(u.split("/").pop() ?? u); // [[图.png]] 与 附件/图.png 视为同一张
	}
	const seen = new Set<string>();
	const fresh: { img: string; note: string }[] = [];
	let notes = 0;
	let total = 0;
	for (const path of app.metadataCache.getCachedFiles()) {
		const fm = app.metadataCache.getCache(path)?.frontmatter;
		if (!fm || !matchFilters(fm, filters, mode)) continue;
		const imgs = extractPropImages(fm[imageKey]);
		if (imgs.length === 0) continue;
		notes++;
		const note = path.split("/").pop()?.replace(/\.md$/i, "") ?? path;
		for (const img of imgs) {
			total++;
			const plain = img.replace(/^\[\[(.+)\]\]$/, "$1");
			const base = plain.split("/").pop() ?? plain;
			if (seen.has(plain) || seen.has(base)) continue;
			if (existingKeys.has(plain) || existingKeys.has(base)) continue;
			seen.add(plain);
			seen.add(base);
			fresh.push({ img, note });
		}
	}
	return { notes, total, fresh };
}

// 「从属性批量添加」弹窗：仿 Bases 筛选界面（条件行任意/所有组合），再指定图像属性收集链接
class BatchAddModal extends Modal {
	private filters: BatchFilter[] = [];
	private mode: "any" | "all" = "any";
	private imageKey = "";
	private fillTitle = true; // 自动填标题：笔记名作为 alt（卡片下方显示）
	private fillNote = true; // 自动填笔记链接：点击卡片跳转到来源笔记
	private keys: string[] = [];
	private rowsEl!: HTMLElement;
	private previewEl!: HTMLElement;
	private confirmBtn: ButtonComponent | null = null;
	private previewTimer: number | null = null;

	constructor(
		app: App,
		private existing: Set<string>,
		private ctx: MarkdownPostProcessorContext,
		private el: HTMLElement,
		private source: string
	) {
		super(app);
	}

	onOpen(): void {
		const { contentEl, titleEl } = this;
		titleEl.setText("从属性批量添加");
		contentEl.addClass("icb-batch-modal");
		this.keys = collectPropertyKeys(this.app);

		if (this.keys.length === 0) {
			contentEl.createDiv({ cls: "icb-batch-empty", text: "库中还没有任何属性（Properties），请先给笔记添加属性" });
			new Setting(contentEl).addButton((b) => b.setButtonText("关闭").onClick(() => this.close()));
			return;
		}

		// 组合模式：满足以下 任意条件 / 所有条件
		const modeRow = contentEl.createDiv({ cls: "icb-batch-mode" });
		modeRow.createSpan({ text: "满足以下" });
		new DropdownComponent(modeRow)
			.addOption("any", "任意条件")
			.addOption("all", "所有条件")
			.setValue(this.mode)
			.onChange((v) => {
				this.mode = v as "any" | "all";
				this.refreshPreview();
			});

		this.rowsEl = contentEl.createDiv({ cls: "icb-batch-filters" });
		this.addFilterRow();

		const addBtn = contentEl.createEl("button", { cls: "icb-batch-addbtn" });
		setIcon(addBtn, "plus");
		addBtn.createSpan({ text: " 添加筛选" });
		addBtn.addEventListener("click", () => this.addFilterRow());

		// 图像属性
		const imgRow = new Setting(contentEl).setName("图像属性");
		imgRow.setClass("icb-field");
		if (imgRow.nameEl) {
			imgRow.nameEl.createSpan({ cls: "icb-field-hint", text: "（取匹配笔记中该属性的图片链接，列表属性每条链接一张卡片）" });
		}
		imgRow.addDropdown((dd) => {
			dd.addOption("", "— 选择属性 —");
			for (const k of this.keys) dd.addOption(k, k);
			dd.onChange((v) => {
				this.imageKey = v;
				this.refreshPreview();
			});
		});

		// 自动填充选项（v0.0.5）：标题 = 来源笔记名；笔记链接 = 点击卡片跳转来源笔记
		new Setting(contentEl)
			.setName("自动填标题")
			.setDesc("把来源笔记名填进卡片标题")
			.addToggle((t) =>
				t.setValue(this.fillTitle).onChange((v) => { this.fillTitle = v; })
			);
		new Setting(contentEl)
			.setName("自动填笔记链接")
			.setDesc("点击卡片跳转到来源笔记")
			.addToggle((t) =>
				t.setValue(this.fillNote).onChange((v) => { this.fillNote = v; })
			);

		this.previewEl = contentEl.createDiv({ cls: "icb-batch-preview" });

		// 按钮行：说明文字在「取消」之前
		const btnRow = new Setting(contentEl);
		btnRow.controlEl.createSpan({ cls: "icb-btn-hint", text: "追加到代码块末尾，可用 Ctrl+Z 撤销" });
		btnRow
			.addButton((b) => b.setButtonText("取消").onClick(() => this.close()))
			.addButton((b) => {
				b.setButtonText("添加").setCta().setDisabled(true).onClick(() => this.submit());
				this.confirmBtn = b;
			});

		this.refreshPreview();
	}

	private needsValue(op: BatchFilter["op"]): boolean {
		return op === "is" || op === "isnot" || op === "contains";
	}

	private addFilterRow(): void {
		const f: BatchFilter = { prop: this.keys[0], op: "is", value: "" };
		this.filters.push(f);
		const row = this.rowsEl.createDiv({ cls: "icb-filter-row" });

		new DropdownComponent(row)
			.addOptions(Object.fromEntries(this.keys.map((k) => [k, k])))
			.setValue(f.prop)
			.onChange((v) => {
				f.prop = v;
				this.refreshPreview();
			});

		new DropdownComponent(row)
			.addOption("is", "is")
			.addOption("isnot", "is not")
			.addOption("contains", "包含")
			.addOption("empty", "为空")
			.addOption("notempty", "不为空")
			.setValue(f.op)
			.onChange((v) => {
				f.op = v as BatchFilter["op"];
				valueInput.inputEl.style.display = this.needsValue(f.op) ? "" : "none";
				this.refreshPreview();
			});

		const valueInput = new TextComponent(row);
		valueInput.setPlaceholder("值");
		valueInput.onChange((v) => {
			f.value = v;
			this.schedulePreview();
		});

		const delBtn = row.createEl("button", { cls: "icb-filter-del", attr: { "aria-label": "删除条件" } });
		setIcon(delBtn, "x");
		delBtn.addEventListener("click", () => {
			this.filters = this.filters.filter((x) => x !== f);
			row.remove();
			this.refreshPreview();
		});
	}

	// 输入框打字防抖 200ms，下拉变更即时刷新
	private schedulePreview(): void {
		if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
		this.previewTimer = window.setTimeout(() => {
			this.previewTimer = null;
			this.refreshPreview();
		}, 200);
	}

	private refreshPreview(): void {
		if (!this.previewEl) return;
		if (!this.imageKey) {
			this.previewEl.setText("请选择「图像属性」");
			this.confirmBtn?.setDisabled(true);
			return;
		}
		const r = computeBatchImages(this.app, this.filters, this.mode, this.imageKey, this.existing);
		if (r.notes === 0) {
			this.previewEl.setText("没有匹配的笔记");
		} else {
			this.previewEl.setText(`匹配 ${r.notes} 篇笔记 · 提取 ${r.total} 张图片 · 新图 ${r.fresh.length} 张`);
		}
		this.confirmBtn?.setDisabled(r.fresh.length === 0);
	}

	private submit(): void {
		if (!this.imageKey) return;
		const r = computeBatchImages(this.app, this.filters, this.mode, this.imageKey, this.existing);
		if (r.fresh.length === 0) {
			new Notice("没有可添加的新图片");
			return;
		}
		// 按行语法拼行：标题|[[笔记]]|图片链接（标题/笔记链接按勾选项取舍；笔记名中的 | 转全角防破格式）
		const lines = r.fresh.map(({ img, note }) => {
			const alt = this.fillTitle ? note.replace(/\|/g, "｜") : "";
			const link = this.fillNote ? `[[${note}]]` : "";
			return [alt, link, img].filter((p) => p.length > 0).join("|");
		});
		appendSourceLines(this.app, this.ctx, this.el, this.source, lines)
			.then((ok) => {
				if (ok) {
					new Notice(`已批量添加 ${r.fresh.length} 张图片`);
					this.close();
				}
			})
			.catch(() => new Notice("添加失败"));
	}

	onClose(): void {
		if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
		this.contentEl.empty();
	}
}

// 右键菜单入口
function openBatchAddModal(
	app: App,
	ctx: MarkdownPostProcessorContext | null,
	el: HTMLElement,
	source: string,
	existingUrls: Set<string>
): void {
	if (!ctx) return;
	new BatchAddModal(app, existingUrls, ctx, el, source).open();
}

/* ================= 右键菜单 ================= */

function showCardMenu(
	app: App,
	evt: MouseEvent,
	item: ImageCardItem,
	el: HTMLElement,
	card: HTMLElement,
	ctx: MarkdownPostProcessorContext | null,
	source: string,
	liveMode: boolean,
	galleryUrls: string[]
): void {
	const menu = new Menu();
	// 图片加载失败/本地图片缺失时 img 不存在，此时无法原生放大
	const imgEl = card.querySelector("img");

	// 回写锚点：优先图片链接；错误卡（无链接）退化为该卡原始行文本，用于写前校验目标行
	const sourceLines = source.split("\n");
	const lineAnchor = (it: ImageCardItem) => it.url || (sourceLines[it.lineIndex] ?? "");

	menu.addItem((mi) =>
		mi.setTitle("复制 alt")
			.setIcon("text-cursor-input")
			.setDisabled(!item.alt)
			.onClick(() => {
				navigator.clipboard.writeText(item.alt).catch(() => {});
				new Notice("已复制 alt");
			})
	);

	menu.addItem((mi) =>
		mi.setTitle("复制笔记链接")
			.setIcon("link")
			.setDisabled(!item.note && !item.href)
			.onClick(() => {
				const text = item.note ? `[[${item.note}]]` : item.href!;
				navigator.clipboard.writeText(text).catch(() => {});
				new Notice("已复制链接");
			})
	);

	menu.addItem((mi) =>
		mi.setTitle("复制图片链接").setIcon("image").setDisabled(!item.url).onClick(() => {
			navigator.clipboard.writeText(item.url).catch(() => {});
			new Notice("已复制图片链接");
		})
	);

	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "查看图片（仅阅读模式）" : "查看图片（阅读模式）")
			.setIcon("zoom-in")
			.setDisabled(!imgEl || liveMode)
			.onClick(() => {
				if (!imgEl) return;
				// 阅读视图：放行一次点击给 Obsidian 原生图片放大（我们的处理器会跳过拦截与跳转）
				previewOnce = true;
				imgEl.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
			})
	);

	menu.addSeparator();

	// 添加新卡片：弹窗填写 标题/笔记或网站/图片链接，插到当前卡片所在行之后
	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "添加新卡片…（阅读视图可用）" : "添加新卡片…")
			.setIcon("plus")
			.setDisabled(liveMode || !ctx)
			.onClick(() => openAddCardModal(app, ctx, el, source, item.lineIndex, lineAnchor(item)))
	);

	// 一键添加正文图片：提取当前笔记正文中的图片链接，去重后追加到块尾
	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "一键添加正文图片（阅读视图可用）" : "一键添加正文图片")
			.setIcon("images")
			.setDisabled(liveMode || !ctx)
			.onClick(() => collectNoteImages(app, ctx, el, source, new Set(galleryUrls)))
	);

	// 从属性批量添加（v0.0.3）：仿 Bases 筛选界面按属性筛笔记，取指定属性的图片链接批量入库
	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "从属性批量添加…（阅读视图可用）" : "从属性批量添加…")
			.setIcon("filter")
			.setDisabled(liveMode || !ctx)
			.onClick(() => openBatchAddModal(app, ctx, el, source, new Set(galleryUrls)))
	);

	// 修改：整行重写（标题/笔记或网站/图片链接一并生效）；错误卡（无链接）同样适用
	const doEdit = (data: NewCardData) => {
		if (!ctx) return;
		const newLine = buildCardLine(data);
		editSourceLine(app, ctx, el, source, item.lineIndex, () => newLine, lineAnchor(item))
			.then((ok) => { if (ok) new Notice("已修改卡片"); })
			.catch(() => new Notice("修改失败"));
	};

	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "修改…（阅读视图可用）" : "修改…")
			.setIcon("pencil")
			.setDisabled(liveMode)
			.onClick(() => openEditCardModal(app, item, doEdit))
	);

	// 正反面互换（Tukatuka）：源码级对调（持久），标题/笔记/网站跳转保持不变；仅双面卡可用
	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "正反面互换（阅读视图可用）" : "正反面互换")
			.setIcon("flip-horizontal")
			.setDisabled(liveMode || !item.backUrl)
			.onClick(() => {
				if (!ctx || !item.backUrl) return;
				editSourceLine(app, ctx, el, source, item.lineIndex, () => {
					// 正面段用既有行语法重建（背面升为正面），原正面追加到 || 之后
					const frontPart = buildCardLine({ alt: item.alt, note: item.note, href: item.href, url: item.backUrl });
					const backPart = item.local ? `[[${item.url}]]` : item.url;
					return `${frontPart}||${backPart}`;
				}, lineAnchor(item))
					.then((ok) => { if (ok) new Notice("已互换正反面"); })
					.catch(() => new Notice("互换失败"));
			})
	);

	menu.addItem((mi) =>
		mi.setTitle(liveMode ? "删除此卡片（阅读视图可用）" : "删除此卡片")
			.setIcon("trash")
			.setDisabled(liveMode || !ctx)
			.onClick(() => {
				if (!ctx) return;
				editSourceLine(app, ctx, el, source, item.lineIndex, () => null, lineAnchor(item))
					.then((ok) => { if (ok) new Notice("已删除"); })
					.catch(() => new Notice("删除失败"));
			})
	);

	menu.addSeparator();

	menu.addItem((mi) =>
		mi.setTitle("打开笔记在电脑上的位置").setIcon("folder-open").onClick(() => {
			revealNoteLocation(app, item.note, ctx?.sourcePath ?? "");
		})
	);

	menu.showAtMouseEvent(evt);
}

// 打开笔记在电脑上的位置（无笔记卡则打开当前笔记的位置）
function revealNoteLocation(app: App, note: string | undefined, sourcePath: string): void {
	const file = app.vault.getAbstractFileByPath(sourcePath);
	const target = note
		? app.metadataCache.getFirstLinkpathDest(note, sourcePath)
		: file;
	if (!(target instanceof TFile)) {
		new Notice(note ? `未找到笔记：${note}` : "找不到当前笔记文件");
		return;
	}
	try {
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		const electron = require("electron");
		const fullPath = (app.vault.adapter as unknown as { getFullPath(p: string): string }).getFullPath(target.path);
		electron.shell.showItemInFolder(fullPath);
	} catch {
		// 非桌面端：退化为复制路径
		navigator.clipboard.writeText(target.path).catch(() => {});
		new Notice(`无法打开系统文件夹，已复制笔记路径：${target.path}`);
	}
}

/* ================= 渲染 ================= */

function renderImageCardGallery(
	app: App,
	settings: ImageCardSettings,
	source: string,
	el: HTMLElement,
	ctx: MarkdownPostProcessorContext | null,
	sourcePath: string,
	liveMode: boolean
): void {
	el.empty();
	const { config, lines, configCount } = splitConfig(source);

	// 画廊内配置优先，未配置时用设置页默认值
	const size = config.size ?? (settings.size > 0 ? settings.size : undefined);
	const cols = config.cols ?? (settings.cols > 0 ? settings.cols : undefined);
	const ratio = config.ratio ?? (settings.ratio > 0 ? settings.ratio : undefined);
	const fit = config.fit ?? settings.fit;
	const showTitle = config.title ?? settings.title;

	const root = el.createDiv({ cls: "image-card-gallery" });
	// 网格 CSS 变量：最小宽度、每行上限（未配置时用极大值 = 纯自适应）
	root.style.setProperty("--icb-min", size ? `${size}px` : "160px");
	root.style.setProperty("--icb-cols", cols ? String(cols) : "9999");
	if (size && cols) {
		// 同时配置大小与列数：卡片宽度固定为 size，列数封顶，放不下的换行
		// 实现：收窄画廊容器至恰好容纳 cols 张，内部仍按 size 自适应排布
		root.style.setProperty("--icb-cols", "9999");
		root.style.width = `min(100%, calc(${cols} * ${size}px + (${cols} - 1) * var(--icb-gap)))`;
	}

	const items = lines
		.map((line, idx) => parseLine(line, idx + configCount))
		.filter((item): item is ImageCardItem => item !== null);

	if (items.length === 0) {
		// 空画廊入口：左键直接弹「添加新卡片」，右键出菜单（添加/一键导入正文图片）
		const empty = root.createDiv({ cls: "image-card-empty", text: "没有图片链接（点击或右键添加卡片）" });
		if (ctx) {
			empty.style.cursor = "pointer";
			empty.addEventListener("click", () => openAddCardModal(app, ctx, el, source, null));
			empty.addEventListener("contextmenu", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				const menu = new Menu();
				menu.addItem((mi) =>
					mi.setTitle("添加新卡片…").setIcon("plus").onClick(() => openAddCardModal(app, ctx, el, source, null))
				);
				menu.addItem((mi) =>
					mi.setTitle("一键添加正文图片").setIcon("images")
						.onClick(() => collectNoteImages(app, ctx, el, source, new Set()))
				);
				menu.addItem((mi) =>
					mi.setTitle("从属性批量添加…").setIcon("filter")
						.onClick(() => openBatchAddModal(app, ctx, el, source, new Set()))
				);
				menu.showAtMouseEvent(evt);
			});
		}
		return;
	}

	// 去重集合同时覆盖背面图，防止「一键添加正文图片」把背面图当新卡片重复导入
	const galleryUrls = items.flatMap((it) => [it.url, it.backUrl ?? ""]).filter((u) => u.length > 0);
	for (const item of items) {
		createImageCard(app, item, root, { ratio, fit, showTitle, ctx, source, el, sourcePath, liveMode, galleryUrls });
	}
}

interface CardBuildOptions {
	ratio?: number;
	fit: "cover" | "contain";
	showTitle: boolean;
	ctx: MarkdownPostProcessorContext | null;
	source: string;
	el: HTMLElement; // 代码块根元素（getSectionInfo 定位用）
	sourcePath: string;
	liveMode: boolean;
	galleryUrls: string[]; // 画廊已有链接（「一键添加正文图片」去重用）
}

// v2.2.1：单卡渲染异常隔离——body 出错时清空该卡显示错误信息，不影响画廊其余卡片
function createImageCard(
	app: App,
	item: ImageCardItem,
	parent: HTMLElement,
	o: CardBuildOptions
): void {
	const card = parent.createDiv({ cls: "image-card" });

	// 右键菜单（含错误卡：删除/替换正是修错误卡用的）
	card.addEventListener("contextmenu", (evt) => {
		evt.preventDefault();
		evt.stopPropagation();
		showCardMenu(app, evt, item, o.el, card, o.ctx, o.source, o.liveMode, o.galleryUrls);
	});

	try {
		buildCardBody(app, item, card, o);
	} catch (err) {
		card.empty();
		card.createDiv({
			cls: "image-card-error",
			text: `卡片渲染失败：${err instanceof Error ? err.message : String(err)}`,
		});
	}
}

function buildCardBody(
	app: App,
	item: ImageCardItem,
	card: HTMLElement,
	o: CardBuildOptions
): void {
	// 本地图片：v2.2.0 起按文件名全库解析（getFirstLinkpathDest，子文件夹可命中），相对路径兜底；找不到文件按错误卡处理
	let src = item.url;
	if (item.local) {
		const localFile = resolveLocalImage(app, item.url, o.sourcePath);
		if (!localFile) {
			card.createDiv({ cls: "image-card-error", text: `找不到本地图片：${item.url}` });
			return;
		}
		src = app.vault.getResourcePath(localFile);
	}

	if (item.error) {
		card.createDiv({ cls: "image-card-error", text: item.error });
		return;
	}

	// 图片区
	const imgWrap = card.createDiv({ cls: "image-card-img" });
	if (o.ratio) {
		// 宽高比：高 = 宽 × ratio（卡片实际宽度由网格决定）
		imgWrap.style.aspectRatio = `1 / ${o.ratio}`;
		imgWrap.style.height = "auto";
	}
	if (item.note) {
		imgWrap.addClass("image-card-img--note");
		imgWrap.setAttribute("title", "打开笔记：" + item.note);
	} else if (item.href) {
		imgWrap.addClass("image-card-img--note");
		imgWrap.setAttribute("title", "打开网站：" + item.href);
	}
	// 图片创建：懒加载 + objectFit + 失败占位
	const addImg = (parent: HTMLElement, imgSrc: string): void => {
		const img = parent.createEl("img", {
			attr: { src: imgSrc, alt: item.alt, loading: "lazy" },
		});
		img.style.objectFit = o.fit;
		img.addEventListener("error", () => {
			parent.empty();
			parent.createDiv({ cls: "image-card-fallback", text: "加载失败" });
		});
	};

	// 背面图解析（Tukatuka）：本地按文件名全库解析；文件缺失时退化为单面卡
	let backSrc: string | null = null;
	if (item.backUrl) {
		if (item.backLocal) {
			const backFile = resolveLocalImage(app, item.backUrl, o.sourcePath);
			backSrc = backFile ? app.vault.getResourcePath(backFile) : null;
		} else {
			backSrc = item.backUrl;
		}
	}

	if (backSrc !== null || item.backText) {
		// 双面卡：3D 翻转容器（只翻转图片区，标题栏不动）；背面支持图片或纯文字（v0.0.8）
		const flip = imgWrap.createDiv({ cls: "icb-flip" });
		addImg(flip.createDiv({ cls: "icb-flip-face" }), src);
		const backFace = flip.createDiv({ cls: "icb-flip-face icb-flip-face--back" });
		if (item.backText) {
			backFace.addClass("icb-flip-face--text");
			backFace.createSpan({ cls: "icb-back-text", text: item.backText });
		} else {
			addImg(backFace, backSrc!);
		}

		// 右上角翻转按钮：点击翻面，鼠标移出卡片自动翻回正面
		const btn = imgWrap.createEl("button", {
			cls: "icb-flip-btn",
			attr: { "aria-label": "翻转查看背面" },
		});
		setIcon(btn, "flip-horizontal");
		btn.addEventListener("click", (evt) => {
			evt.preventDefault();
			evt.stopPropagation(); // 不触发卡片点击跳转
			flip.classList.toggle("is-flipped"); // Obsidian 的 toggleClass(cls, value) 第二参必传，缺省恒为移除，故用原生 classList
		});
		card.addEventListener("mouseleave", () => flip.removeClass("is-flipped"));
	} else {
		addImg(imgWrap, src);
	}
	imgWrap.addEventListener("click", (evt) => {
		if (previewOnce) {
			// 「查看图片」放行：不拦截，事件继续冒泡触发 Obsidian 原生图片放大
			previewOnce = false;
			return;
		}
		// 阻断 Obsidian 原生点击图片放大，点击行为完全由本插件接管
		evt.preventDefault();
		evt.stopPropagation();
		// 点击目标优先级：笔记 > 网站 > 无动作
		if (item.note) {
			// Ctrl/Cmd+点击在新标签页打开
			app.workspace.openLinkText(
				item.note,
				o.sourcePath,
				evt.ctrlKey || evt.metaKey ? "tab" : false
			);
		} else if (item.href) {
			window.open(item.href, "_blank", "noopener,noreferrer");
		}
	});

	// 信息区：有 alt 显示 alt，否则显示链接摘要；配置 标题:关 时整条不渲染
	// v0.0.7 待办标题：alt 以 - [ ] / - [x]（兼容 * + 与裸 [ ]）开头时渲染成可点勾选框，点击写回源码
	if (o.showTitle) {
		const info = card.createDiv({ cls: "image-card-info" });
		const todo = item.alt.match(/^\s*(?:[-*+]\s+)?\[([ xX])\]\s*(.*)$/);
		if (todo) {
			info.addClass("image-card-info--todo");
			const checked = todo[1] !== " ";
			const box = info.createEl("input", { type: "checkbox" });
			box.checked = checked;
			if (todo[2]) info.createSpan({ cls: "icb-todo-text", text: todo[2] });
			box.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation(); // 不触发卡片其他点击行为
				if (!o.ctx) return;
				const newMark = checked ? " " : "x";
				const anchor = item.url || (o.source.split("\n")[item.lineIndex] ?? "");
				editSourceLine(app, o.ctx, o.el, o.source, item.lineIndex, (line) =>
					line.replace(/^(\s*(?:[-*+]\s+)?\[)[ xX](\]\s*)/, `$1${newMark}$2`)
				, anchor)
					.then((ok) => { if (!ok) new Notice("勾选状态更新失败"); })
					.catch(() => new Notice("勾选状态更新失败"));
			});
		} else {
			info.setText(item.alt || summarizeUrl(item.url));
		}
	}
}

/* ================= 设置页 ================= */

class ImageCardSettingTab extends PluginSettingTab {
	plugin: ImageCardBlockPlugin;

	constructor(app: App, plugin: ImageCardBlockPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		containerEl.createEl("h2", { text: "Tukatuka 默认配置" });
		containerEl.createEl("p", {
			text: "画廊代码块内的同名配置优先；此处未设置的项使用下列默认值。",
			cls: "setting-item-description",
		});

		new Setting(containerEl)
			.setName("默认卡片宽度")
			.setDesc("单位 px，留空或 0 表示不限制（160px 起自适应排布）")
			.addText((t) =>
				t.setPlaceholder("160").setValue(this.plugin.settings.size > 0 ? String(this.plugin.settings.size) : "").onChange(async (v) => {
					const n = parseInt(v, 10);
					this.plugin.settings.size = Number.isFinite(n) && n > 0 ? n : 0;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("默认高宽比")
			.setDesc("高 = 宽 × 该值（宽按 1 算），如 0.5；留空或 0 表示固定 160px 高")
			.addText((t) =>
				t.setPlaceholder("0.5").setValue(this.plugin.settings.ratio > 0 ? String(this.plugin.settings.ratio) : "").onChange(async (v) => {
					const n = parseFloat(v);
					this.plugin.settings.ratio = Number.isFinite(n) && n > 0 ? n : 0;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("默认每行最多卡片数")
			.setDesc("只封顶不硬凑；留空或 0 表示不限")
			.addText((t) =>
				t.setPlaceholder("不限").setValue(this.plugin.settings.cols > 0 ? String(this.plugin.settings.cols) : "").onChange(async (v) => {
					const n = parseInt(v, 10);
					this.plugin.settings.cols = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
					await this.plugin.saveSettings();
				})
			);

		new Setting(containerEl)
			.setName("默认显示方式")
			.setDesc("裁剪铺满：填满卡片、多余裁掉；完整包含：整图缩放进卡片")
			.addDropdown((d) =>
				d.addOption("cover", "裁剪铺满").addOption("contain", "完整包含")
					.setValue(this.plugin.settings.fit)
					.onChange(async (v) => {
						this.plugin.settings.fit = v as "cover" | "contain";
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("默认显示标题栏")
			.setDesc("卡片下方的 alt / 链接摘要信息条")
			.addDropdown((d) =>
				d.addOption("on", "开").addOption("off", "关")
					.setValue(this.plugin.settings.title ? "on" : "off")
					.onChange(async (v) => {
						this.plugin.settings.title = v === "on";
						await this.plugin.saveSettings();
					})
			);
	}
}
