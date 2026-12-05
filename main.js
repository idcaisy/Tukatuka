var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ImageCardBlockPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = { size: 0, ratio: 0, cols: 0, fit: "cover", title: true };
var previewOnce = false;
var ImageCardBlockPlugin = class extends import_obsidian.Plugin {
  settings = { ...DEFAULT_SETTINGS };
  async onload() {
    await this.loadSettings();
    const processor = (source, el, ctx) => {
      try {
        renderImageCardGallery(this.app, this.settings, source, el, ctx, ctx.sourcePath, false);
      } catch (err) {
        el.empty();
        el.createDiv({
          cls: "image-card-error",
          text: `\u753B\u5ECA\u6E32\u67D3\u5931\u8D25\uFF1A${err instanceof Error ? err.message : String(err)}\uFF08\u8BF7\u628A\u753B\u5ECA\u6E90\u7801\u53D1\u7ED9\u5F00\u53D1\u8005\uFF09`
        });
      }
    };
    this.registerMarkdownCodeBlockProcessor("tuka", processor);
    this.addSettingTab(new ImageCardSettingTab(this.app, this));
  }
  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }
  async saveSettings() {
    await this.saveData(this.settings);
  }
};
function summarizeUrl(url) {
  try {
    const u = new URL(url);
    const segments = u.pathname.split("/").filter((s) => s.length > 0);
    const last = segments[segments.length - 1];
    if (last) {
      const decoded = decodeURIComponent(last);
      return decoded.length > 28 ? decoded.slice(0, 28) + "\u2026" : decoded;
    }
    return u.hostname;
  } catch {
    return url;
  }
}
function extractNoteName(wikiInner) {
  return wikiInner.split("|")[0].trim();
}
function resolveLocalImage(app, ref, sourcePath) {
  const wiki = ref.match(/^\[\[(.+)\]\]$/);
  const target = wiki ? extractNoteName(wiki[1]) : ref;
  if (!target) return null;
  const byName = app.metadataCache?.getFirstLinkpathDest(target, sourcePath);
  if (byName instanceof import_obsidian.TFile) return byName;
  const byPath = app.vault.getAbstractFileByPath(target);
  return byPath instanceof import_obsidian.TFile ? byPath : null;
}
function makeItem(url, alt, lineIndex, note, href) {
  if (!url) {
    return { url, alt, note, href, lineIndex, error: "\u65E0\u6548\u94FE\u63A5\uFF08\u4EC5\u652F\u6301 http/https \u6216\u5E93\u5185\u8DEF\u5F84\uFF09" };
  }
  if (/^https?:\/\//i.test(url)) {
    return { url, alt, note, href, lineIndex };
  }
  return { url, alt, note, href, lineIndex, local: true };
}
var CONFIG_KEYS = {
  size: "size",
  \u5927\u5C0F: "size",
  \u5BBD\u5EA6: "size",
  ratio: "ratio",
  \u5BBD\u9AD8\u6BD4: "ratio",
  \u6BD4\u4F8B: "ratio",
  cols: "cols",
  \u5217\u6570: "cols",
  \u6BCF\u884C: "cols",
  fit: "fit",
  \u56FE\u50CF\u9002\u914D: "fit",
  title: "title",
  \u6807\u9898: "title",
  \u540D\u79F0: "title"
};
var FIT_VALUES = {
  cover: "cover",
  \u88C1\u526A\u94FA\u6EE1: "cover",
  \u88C1\u526A: "cover",
  \u94FA\u6EE1: "cover",
  contain: "contain",
  \u5B8C\u6574\u5305\u542B: "contain",
  \u5B8C\u6574: "contain",
  \u5305\u542B: "contain"
};
var TITLE_VALUES = {
  \u5F00: true,
  on: true,
  true: true,
  \u5173: false,
  off: false,
  false: false
};
function parseConfigLine(line) {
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
    return title !== void 0 ? { key: "title", value: title } : "invalid";
  }
  const value = parseFloat(m[2]);
  if (!Number.isFinite(value) || value <= 0) return "invalid";
  return { key: mapped, value };
}
function splitConfig(source) {
  const config = {};
  const allLines = source.split("\n");
  let i = 0;
  for (; i < allLines.length; i++) {
    const cfg = parseConfigLine(allLines[i]);
    if (cfg === null) break;
    if (cfg === "invalid") continue;
    if (cfg.key === "fit") {
      config.fit = cfg.value;
    } else if (cfg.key === "title") {
      config.title = cfg.value;
    } else if (cfg.key === "cols") {
      config.cols = Math.max(1, Math.floor(cfg.value));
    } else if (cfg.key === "size") {
      config.size = Math.max(40, Math.floor(cfg.value));
    } else {
      config.ratio = cfg.value;
    }
  }
  return { config, lines: allLines.slice(i), configCount: i };
}
function parseLine(line, lineIndex) {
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
      const wiki = backRef.match(/^\[\[(.+)\]\]$/);
      item.backUrl = wiki ? extractNoteName(wiki[1]) : backRef;
      item.backLocal = true;
    } else {
      item.backText = backRef;
    }
  }
  return item;
}
function parseFront(trimmed, lineIndex) {
  if (!trimmed) return null;
  const mdMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
  if (mdMatch) {
    return makeItem(mdMatch[2].trim(), mdMatch[1].trim(), lineIndex);
  }
  const wikiMatch = trimmed.match(/\[\[([^\[\]]+)\]\]/);
  let note;
  let rest = trimmed;
  if (wikiMatch) {
    note = extractNoteName(wikiMatch[1]);
    rest = (trimmed.slice(0, wikiMatch.index) + trimmed.slice(wikiMatch.index + wikiMatch[0].length)).trim();
  }
  const parts = rest.split("|").map((s) => s.trim()).filter((s) => s.length > 0);
  let alt = "";
  let url = "";
  let href;
  if (parts.length >= 3) {
    alt = parts[0];
    url = parts[2];
    if (/^https?:\/\/\S+$/i.test(parts[1])) {
      href = parts[1];
    } else {
      alt = [parts[0], parts[1]].filter(Boolean).join("|");
    }
  } else if (parts.length === 2) {
    if (/^https?:\/\//i.test(parts[0])) {
      href = parts[0];
      url = parts[1];
    } else {
      [alt, url] = [parts[0], parts[1]];
    }
  } else if (parts.length === 1) {
    if (/^https?:\/\//i.test(parts[0])) {
      url = parts[0];
    } else {
      if (/[\\/]|\.\w{2,5}$/.test(parts[0])) {
        url = parts[0];
      } else {
        alt = parts[0];
      }
    }
  }
  if ((note !== void 0 || href !== void 0) && !url) {
    if (note !== void 0 && href === void 0) {
      return makeItem(note, alt, lineIndex);
    }
    return { url, alt, note, href, lineIndex, error: "\u7F3A\u5C11\u56FE\u7247\u94FE\u63A5" };
  }
  if (note === void 0 && href === void 0 && !url && !alt) {
    return null;
  }
  return makeItem(url, alt, lineIndex, note, href);
}
var FENCE_OPEN_RE = /^\s*(?:>\s*)*```tuka[ \t]*$/;
var FENCE_CLOSE_RE = /^\s*(?:>\s*)*```\s*$/;
function stripCalloutPrefix(line) {
  return line.replace(/^\s*(?:>\s*)*/, "");
}
function sourceContentLines(source) {
  const ls = source.split("\n");
  return ls.length === 1 && ls[0].trim() === "" ? [] : ls;
}
function findBlockByContent(lines, source, preferredStart) {
  const content = sourceContentLines(source).map((l) => l.trimEnd());
  while (content.length > 0 && content[content.length - 1].trim() === "") content.pop();
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    if (!FENCE_OPEN_RE.test(lines[i])) continue;
    let tail = -1;
    for (let j = i + 1; j < lines.length; j++) {
      if (FENCE_CLOSE_RE.test(lines[j])) {
        tail = j;
        break;
      }
    }
    if (tail === -1) continue;
    const blockLines = lines.slice(i + 1, tail).map((l) => stripCalloutPrefix(l).trimEnd());
    while (blockLines.length > 0 && blockLines[blockLines.length - 1].trim() === "") blockLines.pop();
    if (blockLines.length !== content.length) continue;
    let ok = true;
    for (let k = 0; k < content.length; k++) {
      if (blockLines[k] !== content[k]) {
        ok = false;
        break;
      }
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
function preferredBlockStart(ctx, el, source) {
  const section = ctx.getSectionInfo(el);
  if (!section) return null;
  const secLines = section.text.split("\n");
  const tailFence = FENCE_CLOSE_RE.test(secLines[secLines.length - 1].trim()) ? 1 : 0;
  const head = secLines.length - source.split("\n").length - tailFence;
  return section.lineStart + head;
}
async function editSourceLine(app, ctx, el, source, lineIndex, mutator, anchor) {
  const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
  if (!(file instanceof import_obsidian.TFile)) {
    new import_obsidian.Notice("\u627E\u4E0D\u5230\u5F53\u524D\u7B14\u8BB0\u6587\u4EF6");
    return false;
  }
  const preferred = preferredBlockStart(ctx, el, source);
  let done = false;
  await app.vault.process(file, (data) => {
    const lines = data.replace(/\r\n?/g, "\n").split("\n");
    const blockStart = findBlockByContent(lines, source, preferred);
    if (blockStart === null) {
      new import_obsidian.Notice("\u5B9A\u4F4D\u5931\u8D25\uFF1A\u627E\u4E0D\u5230\u76EE\u6807\u4EE3\u7801\u5757\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u91CD\u8BD5");
      return data;
    }
    const absLine = blockStart + 1 + lineIndex;
    if (absLine >= lines.length || FENCE_CLOSE_RE.test(lines[absLine])) {
      new import_obsidian.Notice("\u5B9A\u4F4D\u5931\u8D25\uFF1A\u76EE\u6807\u884C\u8D85\u51FA\u4EE3\u7801\u5757\u8303\u56F4\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u91CD\u8BD5");
      return data;
    }
    if (anchor && !lines[absLine].includes(anchor)) {
      new import_obsidian.Notice("\u5B9A\u4F4D\u5931\u8D25\uFF1A\u76EE\u6807\u884C\u5185\u5BB9\u5DF2\u53D8\u5316\uFF0C\u4E3A\u907F\u514D\u6539\u9519\u884C\u5DF2\u4E2D\u6B62");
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
async function appendSourceLines(app, ctx, el, source, newLines) {
  const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
  if (!(file instanceof import_obsidian.TFile)) {
    new import_obsidian.Notice("\u627E\u4E0D\u5230\u5F53\u524D\u7B14\u8BB0\u6587\u4EF6");
    return false;
  }
  const preferred = preferredBlockStart(ctx, el, source);
  let done = false;
  await app.vault.process(file, (data) => {
    const lines = data.replace(/\r\n?/g, "\n").split("\n");
    const blockStart = findBlockByContent(lines, source, preferred);
    if (blockStart === null) {
      new import_obsidian.Notice("\u5B9A\u4F4D\u5931\u8D25\uFF1A\u627E\u4E0D\u5230\u76EE\u6807\u4EE3\u7801\u5757\uFF0C\u6587\u4EF6\u53EF\u80FD\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u91CD\u8BD5");
      return data;
    }
    let tail = blockStart + 1 + sourceContentLines(source).length;
    if (tail >= lines.length || !FENCE_CLOSE_RE.test(lines[tail])) {
      tail = -1;
      for (let i = blockStart + 1; i < lines.length; i++) {
        if (FENCE_CLOSE_RE.test(lines[i])) {
          tail = i;
          break;
        }
      }
    }
    if (tail === -1) {
      new import_obsidian.Notice("\u5B9A\u4F4D\u5931\u8D25\uFF1A\u4EE3\u7801\u5757\u672A\u95ED\u5408");
      return data;
    }
    lines.splice(tail, 0, ...newLines);
    done = true;
    return lines.join("\n");
  });
  return done;
}
function extractNoteImages(data) {
  const body = data.replace(/^[ \t]*(?:>\s*)*```[\s\S]*?^[ \t]*(?:>\s*)*```/gm, "");
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  let m;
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
function collectNoteImages(app, ctx, el, source, existingUrls) {
  if (!ctx) return;
  const file = app.vault.getAbstractFileByPath(ctx.sourcePath);
  if (!(file instanceof import_obsidian.TFile)) {
    new import_obsidian.Notice("\u627E\u4E0D\u5230\u5F53\u524D\u7B14\u8BB0\u6587\u4EF6");
    return;
  }
  app.vault.read(file).then((data) => {
    const existing = /* @__PURE__ */ new Set();
    for (const u of existingUrls) {
      existing.add(u);
      existing.add(u.split("/").pop() ?? u);
    }
    const fresh = extractNoteImages(data).filter((f) => {
      const base = f.url.split("/").pop() ?? f.url;
      return !existing.has(f.url) && !existing.has(base);
    });
    if (fresh.length === 0) {
      new import_obsidian.Notice("\u6B63\u6587\u4E2D\u6CA1\u6709\u53EF\u6DFB\u52A0\u7684\u56FE\u7247\uFF08\u6216\u5747\u5DF2\u5728\u672C\u753B\u5ECA\u4E2D\uFF09");
      return;
    }
    const lines = fresh.map((f) => {
      const target = /^https?:\/\//i.test(f.url) ? f.url : `[[${f.url}]]`;
      return f.alt ? `${f.alt}|${target}` : target;
    });
    appendSourceLines(app, ctx, el, source, lines).then((ok) => {
      if (ok) new import_obsidian.Notice(`\u5DF2\u6DFB\u52A0 ${fresh.length} \u5F20\u6B63\u6587\u56FE\u7247`);
    }).catch(() => new import_obsidian.Notice("\u6DFB\u52A0\u5931\u8D25"));
  }).catch(() => new import_obsidian.Notice("\u8BFB\u53D6\u7B14\u8BB0\u5931\u8D25"));
}
function openAddCardModal(app, ctx, el, source, afterLineIndex, anchor) {
  if (!ctx) return;
  const modal = new CardEditModal(app, {
    title: "\u6DFB\u52A0\u65B0\u5361\u7247",
    btnHint: "\u5728\u5F53\u524D\u5361\u7247\u4E4B\u540E\u63D2\u5165\u4E00\u884C\uFF0C\u53EF\u7528 Ctrl+Z \u64A4\u9500",
    submitLabel: "\u6DFB\u52A0",
    onSubmit: (data) => {
      const newLine = buildCardLine(data);
      const apply = afterLineIndex === null ? appendSourceLines(app, ctx, el, source, [newLine]) : editSourceLine(app, ctx, el, source, afterLineIndex, (line) => line + "\n" + newLine, anchor);
      apply.then((ok) => {
        if (ok) new import_obsidian.Notice("\u5DF2\u6DFB\u52A0\u65B0\u5361\u7247");
      }).catch(() => new import_obsidian.Notice("\u6DFB\u52A0\u5931\u8D25"));
    }
  });
  modal.open();
}
function openEditCardModal(app, item, onSubmit) {
  const modal = new CardEditModal(app, {
    title: "\u4FEE\u6539\u5361\u7247",
    btnHint: "\u91CD\u5199\u5F53\u524D\u5361\u7247\u6240\u5728\u884C\uFF0C\u53EF\u7528 Ctrl+Z \u64A4\u9500",
    submitLabel: "\u4FEE\u6539",
    initial: { alt: item.alt, note: item.note, href: item.href, url: item.url, backUrl: item.backUrl, backText: item.backText },
    onSubmit
  });
  modal.open();
}
function buildCardLine(data) {
  const parts = [];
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
var CardEditModal = class extends import_obsidian.Modal {
  constructor(app, options) {
    super(app);
    this.options = options;
  }
  options;
  onOpen() {
    const { contentEl, titleEl } = this;
    titleEl.setText(this.options.title);
    contentEl.addClass("icb-add-modal");
    const init = this.options.initial;
    let altComp;
    let targetComp;
    let urlComp;
    let backComp;
    const submit = () => this.submit(altComp.getValue(), targetComp.getValue(), urlComp.getValue(), backComp.getValue());
    const addField = (name, hint, placeholder, value, assign) => {
      const s = new import_obsidian.Setting(contentEl).setName(name);
      s.setClass("icb-field");
      if (s.nameEl) {
        s.nameEl.createSpan({ cls: "icb-field-hint", text: `\uFF08${hint}\uFF09` });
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
    const targetInitial = init ? init.note ? `[[${init.note}]]` : init.href ?? "" : "";
    addField("\u6807\u9898", "\u5361\u7247\u4E0B\u65B9\u663E\u793A\u7684 alt \u6587\u5B57\uFF0C\u53EF\u7559\u7A7A", "\u5982\uFF1A\u98CE\u666F", init?.alt ?? "", (t) => {
      altComp = t;
    });
    addField("\u7B14\u8BB0\u6216\u7F51\u7AD9\u94FE\u63A5", "\u586B\u7B14\u8BB0\u540D\u70B9\u51FB\u8DF3\u7B14\u8BB0\uFF08\u4E0D\u7528\u52A0 [[]]\uFF09\uFF0C\u6216 https:// \u7F51\u5740\u70B9\u51FB\u5F00\u7F51\u7AD9\uFF0C\u53EF\u7559\u7A7A", "\u7B14\u8BB0\u540D \u6216 https://\u2026", targetInitial, (t) => {
      targetComp = t;
    });
    addField("\u56FE\u7247\u94FE\u63A5", "\u5FC5\u586B\uFF1Bhttps://\u2026 \u6216\u5E93\u5185\u76F8\u5BF9\u8DEF\u5F84\uFF08\u5982 \u9644\u4EF6/\u56FE\u7247.png\uFF09", "https://\u2026 \u6216 \u9644\u4EF6/\u56FE\u7247.png", init?.url ?? "", (t) => {
      urlComp = t;
    });
    addField("\u80CC\u9762\u56FE\u7247\u94FE\u63A5", "\u53EF\u7559\u7A7A\uFF1B\u56FE\u7247\u94FE\u63A5\u6216\u7EAF\u6587\u5B57\u5747\u53EF\uFF0C\u586B\u5199\u540E\u5361\u7247\u53F3\u4E0A\u89D2\u51FA\u73B0\u7FFB\u8F6C\u6309\u94AE\uFF1B\u7EAF\u6587\u5B57\u663E\u793A\u5728\u5361\u7247\u80CC\u9762\uFF08\u6587\u5B57\u4E2D\u7684 || \u4F1A\u81EA\u52A8\u8F6C\u5168\u89D2\uFF09", "https://\u2026 \u3001\u9644\u4EF6/\u56FE\u7247.png \u6216\u4EFB\u610F\u6587\u5B57", init?.backUrl ?? init?.backText ?? "", (t) => {
      backComp = t;
    });
    const btnRow = new import_obsidian.Setting(contentEl);
    btnRow.controlEl.createSpan({
      cls: "icb-btn-hint",
      text: this.options.btnHint
    });
    btnRow.addButton(
      (b) => b.setButtonText("\u53D6\u6D88").onClick(() => this.close())
    ).addButton(
      (b) => b.setButtonText(this.options.submitLabel).setCta().onClick(submit)
    );
    const input = contentEl.querySelector("input");
    if (input) input.focus();
  }
  submit(altRaw, targetRaw, urlRaw, backRaw) {
    let url = urlRaw.trim();
    if (!url) {
      new import_obsidian.Notice("\u56FE\u7247\u94FE\u63A5\u4E0D\u80FD\u4E3A\u7A7A");
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      const wiki = url.match(/^\[\[(.+)\]\]$/);
      const target2 = wiki ? extractNoteName(wiki[1]) : url;
      if (!target2 || !/^\S+$/.test(target2)) {
        new import_obsidian.Notice("\u65E0\u6548\u56FE\u7247\u94FE\u63A5\uFF1A\u4EC5\u652F\u6301 http/https\u3001[[\u56FE\u7247.jpg]] \u6216\u5E93\u5185\u76F8\u5BF9\u8DEF\u5F84");
        return;
      }
      if (!resolveLocalImage(this.app, target2, "")) {
        new import_obsidian.Notice(`\u5E93\u5185\u627E\u4E0D\u5230\u8BE5\u6587\u4EF6\uFF1A${target2}`);
        return;
      }
      url = target2;
    }
    let backUrl;
    let backText;
    const backTrim = backRaw.trim();
    if (backTrim) {
      if (/^https?:\/\//i.test(backTrim)) {
        backUrl = backTrim;
      } else if (/^\[\[(.+)\]\]$/.test(backTrim) || backTrim.includes("/") || /\.[a-zA-Z0-9]{1,8}$/.test(backTrim)) {
        const wikiB = backTrim.match(/^\[\[(.+)\]\]$/);
        const targetB = wikiB ? extractNoteName(wikiB[1]) : backTrim;
        if (!targetB || !/^\S+$/.test(targetB)) {
          new import_obsidian.Notice("\u65E0\u6548\u80CC\u9762\u56FE\u7247\u94FE\u63A5\uFF1A\u4EC5\u652F\u6301 http/https\u3001[[\u56FE\u7247.jpg]] \u6216\u5E93\u5185\u76F8\u5BF9\u8DEF\u5F84");
          return;
        }
        if (!resolveLocalImage(this.app, targetB, "")) {
          new import_obsidian.Notice(`\u5E93\u5185\u627E\u4E0D\u5230\u8BE5\u6587\u4EF6\uFF1A${targetB}`);
          return;
        }
        backUrl = targetB;
      } else {
        backText = backTrim.replace(/\|\|/g, "\u2016\u2016");
      }
    }
    const alt = altRaw.trim().replace(/\|/g, "\uFF5C");
    const target = targetRaw.trim();
    let note;
    let href;
    if (target) {
      if (/^https?:\/\/\S+$/i.test(target)) {
        href = target;
      } else {
        const wiki = target.match(/^\[\[(.+)\]\]$/);
        note = extractNoteName(wiki ? wiki[1] : target);
        if (!note) {
          new import_obsidian.Notice("\u7B14\u8BB0\u540D\u4E0D\u80FD\u4E3A\u7A7A");
          return;
        }
      }
    }
    this.options.onSubmit({ alt, note, href, url, backUrl, backText });
    this.close();
  }
  onClose() {
    this.contentEl.empty();
  }
};
function collectPropertyKeys(app) {
  const keys = /* @__PURE__ */ new Set();
  for (const path of app.metadataCache.getCachedFiles()) {
    const fm = app.metadataCache.getCache(path)?.frontmatter;
    if (!fm) continue;
    for (const k of Object.keys(fm)) {
      if (k !== "position") keys.add(k);
    }
  }
  return [...keys].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
}
function fmStrings(raw) {
  if (raw === void 0 || raw === null) return [];
  if (Array.isArray(raw)) return raw.filter((x) => typeof x !== "object").map(String);
  if (typeof raw === "object") return [];
  return [String(raw)];
}
function fmIsEmpty(raw) {
  if (raw === void 0 || raw === null) return true;
  if (typeof raw === "string") return raw.trim() === "";
  if (Array.isArray(raw)) return raw.length === 0;
  return false;
}
function checkFilter(fm, f) {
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
function matchFilters(fm, filters, mode) {
  if (filters.length === 0) return true;
  const results = filters.map((f) => checkFilter(fm, f));
  return mode === "all" ? results.every(Boolean) : results.some(Boolean);
}
function normalizePropImage(raw) {
  if (typeof raw !== "string") return null;
  let s = raw.trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return s;
  const embed = s.match(/^!\[\[(.+)\]\]$/);
  if (embed) s = embed[1].trim();
  const wiki = s.match(/^\[\[(.+)\]\]$/);
  if (wiki) return `[[${extractNoteName(wiki[1])}]]`;
  if (s.includes("/")) return s;
  if (/\.[a-zA-Z0-9]{1,8}$/.test(s)) return `[[${s}]]`;
  return null;
}
function extractPropImages(raw) {
  const arr = Array.isArray(raw) ? raw : raw === void 0 || raw === null ? [] : [raw];
  const out = [];
  for (const item of arr) {
    const img = normalizePropImage(item);
    if (img) out.push(img);
  }
  return out;
}
function computeBatchImages(app, filters, mode, imageKey, existing) {
  const existingKeys = /* @__PURE__ */ new Set();
  for (const u of existing) {
    existingKeys.add(u);
    existingKeys.add(u.split("/").pop() ?? u);
  }
  const seen = /* @__PURE__ */ new Set();
  const fresh = [];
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
var BatchAddModal = class extends import_obsidian.Modal {
  constructor(app, existing, ctx, el, source) {
    super(app);
    this.existing = existing;
    this.ctx = ctx;
    this.el = el;
    this.source = source;
  }
  existing;
  ctx;
  el;
  source;
  filters = [];
  mode = "any";
  imageKey = "";
  fillTitle = true;
  // 自动填标题：笔记名作为 alt（卡片下方显示）
  fillNote = true;
  // 自动填笔记链接：点击卡片跳转到来源笔记
  keys = [];
  rowsEl;
  previewEl;
  confirmBtn = null;
  previewTimer = null;
  onOpen() {
    const { contentEl, titleEl } = this;
    titleEl.setText("\u4ECE\u5C5E\u6027\u6279\u91CF\u6DFB\u52A0");
    contentEl.addClass("icb-batch-modal");
    this.keys = collectPropertyKeys(this.app);
    if (this.keys.length === 0) {
      contentEl.createDiv({ cls: "icb-batch-empty", text: "\u5E93\u4E2D\u8FD8\u6CA1\u6709\u4EFB\u4F55\u5C5E\u6027\uFF08Properties\uFF09\uFF0C\u8BF7\u5148\u7ED9\u7B14\u8BB0\u6DFB\u52A0\u5C5E\u6027" });
      new import_obsidian.Setting(contentEl).addButton((b) => b.setButtonText("\u5173\u95ED").onClick(() => this.close()));
      return;
    }
    const modeRow = contentEl.createDiv({ cls: "icb-batch-mode" });
    modeRow.createSpan({ text: "\u6EE1\u8DB3\u4EE5\u4E0B" });
    new import_obsidian.DropdownComponent(modeRow).addOption("any", "\u4EFB\u610F\u6761\u4EF6").addOption("all", "\u6240\u6709\u6761\u4EF6").setValue(this.mode).onChange((v) => {
      this.mode = v;
      this.refreshPreview();
    });
    this.rowsEl = contentEl.createDiv({ cls: "icb-batch-filters" });
    this.addFilterRow();
    const addBtn = contentEl.createEl("button", { cls: "icb-batch-addbtn" });
    (0, import_obsidian.setIcon)(addBtn, "plus");
    addBtn.createSpan({ text: " \u6DFB\u52A0\u7B5B\u9009" });
    addBtn.addEventListener("click", () => this.addFilterRow());
    const imgRow = new import_obsidian.Setting(contentEl).setName("\u56FE\u50CF\u5C5E\u6027");
    imgRow.setClass("icb-field");
    if (imgRow.nameEl) {
      imgRow.nameEl.createSpan({ cls: "icb-field-hint", text: "\uFF08\u53D6\u5339\u914D\u7B14\u8BB0\u4E2D\u8BE5\u5C5E\u6027\u7684\u56FE\u7247\u94FE\u63A5\uFF0C\u5217\u8868\u5C5E\u6027\u6BCF\u6761\u94FE\u63A5\u4E00\u5F20\u5361\u7247\uFF09" });
    }
    imgRow.addDropdown((dd) => {
      dd.addOption("", "\u2014 \u9009\u62E9\u5C5E\u6027 \u2014");
      for (const k of this.keys) dd.addOption(k, k);
      dd.onChange((v) => {
        this.imageKey = v;
        this.refreshPreview();
      });
    });
    new import_obsidian.Setting(contentEl).setName("\u81EA\u52A8\u586B\u6807\u9898").setDesc("\u628A\u6765\u6E90\u7B14\u8BB0\u540D\u586B\u8FDB\u5361\u7247\u6807\u9898").addToggle(
      (t) => t.setValue(this.fillTitle).onChange((v) => {
        this.fillTitle = v;
      })
    );
    new import_obsidian.Setting(contentEl).setName("\u81EA\u52A8\u586B\u7B14\u8BB0\u94FE\u63A5").setDesc("\u70B9\u51FB\u5361\u7247\u8DF3\u8F6C\u5230\u6765\u6E90\u7B14\u8BB0").addToggle(
      (t) => t.setValue(this.fillNote).onChange((v) => {
        this.fillNote = v;
      })
    );
    this.previewEl = contentEl.createDiv({ cls: "icb-batch-preview" });
    const btnRow = new import_obsidian.Setting(contentEl);
    btnRow.controlEl.createSpan({ cls: "icb-btn-hint", text: "\u8FFD\u52A0\u5230\u4EE3\u7801\u5757\u672B\u5C3E\uFF0C\u53EF\u7528 Ctrl+Z \u64A4\u9500" });
    btnRow.addButton((b) => b.setButtonText("\u53D6\u6D88").onClick(() => this.close())).addButton((b) => {
      b.setButtonText("\u6DFB\u52A0").setCta().setDisabled(true).onClick(() => this.submit());
      this.confirmBtn = b;
    });
    this.refreshPreview();
  }
  needsValue(op) {
    return op === "is" || op === "isnot" || op === "contains";
  }
  addFilterRow() {
    const f = { prop: this.keys[0], op: "is", value: "" };
    this.filters.push(f);
    const row = this.rowsEl.createDiv({ cls: "icb-filter-row" });
    new import_obsidian.DropdownComponent(row).addOptions(Object.fromEntries(this.keys.map((k) => [k, k]))).setValue(f.prop).onChange((v) => {
      f.prop = v;
      this.refreshPreview();
    });
    new import_obsidian.DropdownComponent(row).addOption("is", "is").addOption("isnot", "is not").addOption("contains", "\u5305\u542B").addOption("empty", "\u4E3A\u7A7A").addOption("notempty", "\u4E0D\u4E3A\u7A7A").setValue(f.op).onChange((v) => {
      f.op = v;
      valueInput.inputEl.style.display = this.needsValue(f.op) ? "" : "none";
      this.refreshPreview();
    });
    const valueInput = new import_obsidian.TextComponent(row);
    valueInput.setPlaceholder("\u503C");
    valueInput.onChange((v) => {
      f.value = v;
      this.schedulePreview();
    });
    const delBtn = row.createEl("button", { cls: "icb-filter-del", attr: { "aria-label": "\u5220\u9664\u6761\u4EF6" } });
    (0, import_obsidian.setIcon)(delBtn, "x");
    delBtn.addEventListener("click", () => {
      this.filters = this.filters.filter((x) => x !== f);
      row.remove();
      this.refreshPreview();
    });
  }
  // 输入框打字防抖 200ms，下拉变更即时刷新
  schedulePreview() {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      this.previewTimer = null;
      this.refreshPreview();
    }, 200);
  }
  refreshPreview() {
    if (!this.previewEl) return;
    if (!this.imageKey) {
      this.previewEl.setText("\u8BF7\u9009\u62E9\u300C\u56FE\u50CF\u5C5E\u6027\u300D");
      this.confirmBtn?.setDisabled(true);
      return;
    }
    const r = computeBatchImages(this.app, this.filters, this.mode, this.imageKey, this.existing);
    if (r.notes === 0) {
      this.previewEl.setText("\u6CA1\u6709\u5339\u914D\u7684\u7B14\u8BB0");
    } else {
      this.previewEl.setText(`\u5339\u914D ${r.notes} \u7BC7\u7B14\u8BB0 \xB7 \u63D0\u53D6 ${r.total} \u5F20\u56FE\u7247 \xB7 \u65B0\u56FE ${r.fresh.length} \u5F20`);
    }
    this.confirmBtn?.setDisabled(r.fresh.length === 0);
  }
  submit() {
    if (!this.imageKey) return;
    const r = computeBatchImages(this.app, this.filters, this.mode, this.imageKey, this.existing);
    if (r.fresh.length === 0) {
      new import_obsidian.Notice("\u6CA1\u6709\u53EF\u6DFB\u52A0\u7684\u65B0\u56FE\u7247");
      return;
    }
    const lines = r.fresh.map(({ img, note }) => {
      const alt = this.fillTitle ? note.replace(/\|/g, "\uFF5C") : "";
      const link = this.fillNote ? `[[${note}]]` : "";
      return [alt, link, img].filter((p) => p.length > 0).join("|");
    });
    appendSourceLines(this.app, this.ctx, this.el, this.source, lines).then((ok) => {
      if (ok) {
        new import_obsidian.Notice(`\u5DF2\u6279\u91CF\u6DFB\u52A0 ${r.fresh.length} \u5F20\u56FE\u7247`);
        this.close();
      }
    }).catch(() => new import_obsidian.Notice("\u6DFB\u52A0\u5931\u8D25"));
  }
  onClose() {
    if (this.previewTimer !== null) window.clearTimeout(this.previewTimer);
    this.contentEl.empty();
  }
};
function openBatchAddModal(app, ctx, el, source, existingUrls) {
  if (!ctx) return;
  new BatchAddModal(app, existingUrls, ctx, el, source).open();
}
function showCardMenu(app, evt, item, el, card, ctx, source, liveMode, galleryUrls) {
  const menu = new import_obsidian.Menu();
  const imgEl = card.querySelector("img");
  const sourceLines = source.split("\n");
  const lineAnchor = (it) => it.url || (sourceLines[it.lineIndex] ?? "");
  menu.addItem(
    (mi) => mi.setTitle("\u590D\u5236 alt").setIcon("text-cursor-input").setDisabled(!item.alt).onClick(() => {
      navigator.clipboard.writeText(item.alt).catch(() => {
      });
      new import_obsidian.Notice("\u5DF2\u590D\u5236 alt");
    })
  );
  menu.addItem(
    (mi) => mi.setTitle("\u590D\u5236\u7B14\u8BB0\u94FE\u63A5").setIcon("link").setDisabled(!item.note && !item.href).onClick(() => {
      const text = item.note ? `[[${item.note}]]` : item.href;
      navigator.clipboard.writeText(text).catch(() => {
      });
      new import_obsidian.Notice("\u5DF2\u590D\u5236\u94FE\u63A5");
    })
  );
  menu.addItem(
    (mi) => mi.setTitle("\u590D\u5236\u56FE\u7247\u94FE\u63A5").setIcon("image").setDisabled(!item.url).onClick(() => {
      navigator.clipboard.writeText(item.url).catch(() => {
      });
      new import_obsidian.Notice("\u5DF2\u590D\u5236\u56FE\u7247\u94FE\u63A5");
    })
  );
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u67E5\u770B\u56FE\u7247\uFF08\u4EC5\u9605\u8BFB\u6A21\u5F0F\uFF09" : "\u67E5\u770B\u56FE\u7247\uFF08\u9605\u8BFB\u6A21\u5F0F\uFF09").setIcon("zoom-in").setDisabled(!imgEl || liveMode).onClick(() => {
      if (!imgEl) return;
      previewOnce = true;
      imgEl.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    })
  );
  menu.addSeparator();
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u6DFB\u52A0\u65B0\u5361\u7247\u2026\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u6DFB\u52A0\u65B0\u5361\u7247\u2026").setIcon("plus").setDisabled(liveMode || !ctx).onClick(() => openAddCardModal(app, ctx, el, source, item.lineIndex, lineAnchor(item)))
  );
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u4E00\u952E\u6DFB\u52A0\u6B63\u6587\u56FE\u7247\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u4E00\u952E\u6DFB\u52A0\u6B63\u6587\u56FE\u7247").setIcon("images").setDisabled(liveMode || !ctx).onClick(() => collectNoteImages(app, ctx, el, source, new Set(galleryUrls)))
  );
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u4ECE\u5C5E\u6027\u6279\u91CF\u6DFB\u52A0\u2026\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u4ECE\u5C5E\u6027\u6279\u91CF\u6DFB\u52A0\u2026").setIcon("filter").setDisabled(liveMode || !ctx).onClick(() => openBatchAddModal(app, ctx, el, source, new Set(galleryUrls)))
  );
  const doEdit = (data) => {
    if (!ctx) return;
    const newLine = buildCardLine(data);
    editSourceLine(app, ctx, el, source, item.lineIndex, () => newLine, lineAnchor(item)).then((ok) => {
      if (ok) new import_obsidian.Notice("\u5DF2\u4FEE\u6539\u5361\u7247");
    }).catch(() => new import_obsidian.Notice("\u4FEE\u6539\u5931\u8D25"));
  };
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u4FEE\u6539\u2026\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u4FEE\u6539\u2026").setIcon("pencil").setDisabled(liveMode).onClick(() => openEditCardModal(app, item, doEdit))
  );
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u6B63\u53CD\u9762\u4E92\u6362\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u6B63\u53CD\u9762\u4E92\u6362").setIcon("flip-horizontal").setDisabled(liveMode || !item.backUrl).onClick(() => {
      if (!ctx || !item.backUrl) return;
      editSourceLine(app, ctx, el, source, item.lineIndex, () => {
        const frontPart = buildCardLine({ alt: item.alt, note: item.note, href: item.href, url: item.backUrl });
        const backPart = item.local ? `[[${item.url}]]` : item.url;
        return `${frontPart}||${backPart}`;
      }, lineAnchor(item)).then((ok) => {
        if (ok) new import_obsidian.Notice("\u5DF2\u4E92\u6362\u6B63\u53CD\u9762");
      }).catch(() => new import_obsidian.Notice("\u4E92\u6362\u5931\u8D25"));
    })
  );
  menu.addItem(
    (mi) => mi.setTitle(liveMode ? "\u5220\u9664\u6B64\u5361\u7247\uFF08\u9605\u8BFB\u89C6\u56FE\u53EF\u7528\uFF09" : "\u5220\u9664\u6B64\u5361\u7247").setIcon("trash").setDisabled(liveMode || !ctx).onClick(() => {
      if (!ctx) return;
      editSourceLine(app, ctx, el, source, item.lineIndex, () => null, lineAnchor(item)).then((ok) => {
        if (ok) new import_obsidian.Notice("\u5DF2\u5220\u9664");
      }).catch(() => new import_obsidian.Notice("\u5220\u9664\u5931\u8D25"));
    })
  );
  menu.addSeparator();
  menu.addItem(
    (mi) => mi.setTitle("\u6253\u5F00\u7B14\u8BB0\u5728\u7535\u8111\u4E0A\u7684\u4F4D\u7F6E").setIcon("folder-open").onClick(() => {
      revealNoteLocation(app, item.note, ctx?.sourcePath ?? "");
    })
  );
  menu.showAtMouseEvent(evt);
}
function revealNoteLocation(app, note, sourcePath) {
  const file = app.vault.getAbstractFileByPath(sourcePath);
  const target = note ? app.metadataCache.getFirstLinkpathDest(note, sourcePath) : file;
  if (!(target instanceof import_obsidian.TFile)) {
    new import_obsidian.Notice(note ? `\u672A\u627E\u5230\u7B14\u8BB0\uFF1A${note}` : "\u627E\u4E0D\u5230\u5F53\u524D\u7B14\u8BB0\u6587\u4EF6");
    return;
  }
  try {
    const electron = require("electron");
    const fullPath = app.vault.adapter.getFullPath(target.path);
    electron.shell.showItemInFolder(fullPath);
  } catch {
    navigator.clipboard.writeText(target.path).catch(() => {
    });
    new import_obsidian.Notice(`\u65E0\u6CD5\u6253\u5F00\u7CFB\u7EDF\u6587\u4EF6\u5939\uFF0C\u5DF2\u590D\u5236\u7B14\u8BB0\u8DEF\u5F84\uFF1A${target.path}`);
  }
}
function renderImageCardGallery(app, settings, source, el, ctx, sourcePath, liveMode) {
  el.empty();
  const { config, lines, configCount } = splitConfig(source);
  const size = config.size ?? (settings.size > 0 ? settings.size : void 0);
  const cols = config.cols ?? (settings.cols > 0 ? settings.cols : void 0);
  const ratio = config.ratio ?? (settings.ratio > 0 ? settings.ratio : void 0);
  const fit = config.fit ?? settings.fit;
  const showTitle = config.title ?? settings.title;
  const root = el.createDiv({ cls: "image-card-gallery" });
  root.style.setProperty("--icb-min", size ? `${size}px` : "160px");
  root.style.setProperty("--icb-cols", cols ? String(cols) : "9999");
  if (size && cols) {
    root.style.setProperty("--icb-cols", "9999");
    root.style.width = `min(100%, calc(${cols} * ${size}px + (${cols} - 1) * var(--icb-gap)))`;
  }
  const items = lines.map((line, idx) => parseLine(line, idx + configCount)).filter((item) => item !== null);
  if (items.length === 0) {
    const empty = root.createDiv({ cls: "image-card-empty", text: "\u6CA1\u6709\u56FE\u7247\u94FE\u63A5\uFF08\u70B9\u51FB\u6216\u53F3\u952E\u6DFB\u52A0\u5361\u7247\uFF09" });
    if (ctx) {
      empty.style.cursor = "pointer";
      empty.addEventListener("click", () => openAddCardModal(app, ctx, el, source, null));
      empty.addEventListener("contextmenu", (evt) => {
        evt.preventDefault();
        evt.stopPropagation();
        const menu = new import_obsidian.Menu();
        menu.addItem(
          (mi) => mi.setTitle("\u6DFB\u52A0\u65B0\u5361\u7247\u2026").setIcon("plus").onClick(() => openAddCardModal(app, ctx, el, source, null))
        );
        menu.addItem(
          (mi) => mi.setTitle("\u4E00\u952E\u6DFB\u52A0\u6B63\u6587\u56FE\u7247").setIcon("images").onClick(() => collectNoteImages(app, ctx, el, source, /* @__PURE__ */ new Set()))
        );
        menu.addItem(
          (mi) => mi.setTitle("\u4ECE\u5C5E\u6027\u6279\u91CF\u6DFB\u52A0\u2026").setIcon("filter").onClick(() => openBatchAddModal(app, ctx, el, source, /* @__PURE__ */ new Set()))
        );
        menu.showAtMouseEvent(evt);
      });
    }
    return;
  }
  const galleryUrls = items.flatMap((it) => [it.url, it.backUrl ?? ""]).filter((u) => u.length > 0);
  for (const item of items) {
    createImageCard(app, item, root, { ratio, fit, showTitle, ctx, source, el, sourcePath, liveMode, galleryUrls });
  }
}
function createImageCard(app, item, parent, o) {
  const card = parent.createDiv({ cls: "image-card" });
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
      text: `\u5361\u7247\u6E32\u67D3\u5931\u8D25\uFF1A${err instanceof Error ? err.message : String(err)}`
    });
  }
}
function buildCardBody(app, item, card, o) {
  let src = item.url;
  if (item.local) {
    const localFile = resolveLocalImage(app, item.url, o.sourcePath);
    if (!localFile) {
      card.createDiv({ cls: "image-card-error", text: `\u627E\u4E0D\u5230\u672C\u5730\u56FE\u7247\uFF1A${item.url}` });
      return;
    }
    src = app.vault.getResourcePath(localFile);
  }
  if (item.error) {
    card.createDiv({ cls: "image-card-error", text: item.error });
    return;
  }
  const imgWrap = card.createDiv({ cls: "image-card-img" });
  if (o.ratio) {
    imgWrap.style.aspectRatio = `1 / ${o.ratio}`;
    imgWrap.style.height = "auto";
  }
  if (item.note) {
    imgWrap.addClass("image-card-img--note");
    imgWrap.setAttribute("title", "\u6253\u5F00\u7B14\u8BB0\uFF1A" + item.note);
  } else if (item.href) {
    imgWrap.addClass("image-card-img--note");
    imgWrap.setAttribute("title", "\u6253\u5F00\u7F51\u7AD9\uFF1A" + item.href);
  }
  const addImg = (parent, imgSrc) => {
    const img = parent.createEl("img", {
      attr: { src: imgSrc, alt: item.alt, loading: "lazy" }
    });
    img.style.objectFit = o.fit;
    img.addEventListener("error", () => {
      parent.empty();
      parent.createDiv({ cls: "image-card-fallback", text: "\u52A0\u8F7D\u5931\u8D25" });
    });
  };
  let backSrc = null;
  if (item.backUrl) {
    if (item.backLocal) {
      const backFile = resolveLocalImage(app, item.backUrl, o.sourcePath);
      backSrc = backFile ? app.vault.getResourcePath(backFile) : null;
    } else {
      backSrc = item.backUrl;
    }
  }
  if (backSrc !== null || item.backText) {
    const flip = imgWrap.createDiv({ cls: "icb-flip" });
    addImg(flip.createDiv({ cls: "icb-flip-face" }), src);
    const backFace = flip.createDiv({ cls: "icb-flip-face icb-flip-face--back" });
    if (item.backText) {
      backFace.addClass("icb-flip-face--text");
      backFace.createSpan({ cls: "icb-back-text", text: item.backText });
    } else {
      addImg(backFace, backSrc);
    }
    const btn = imgWrap.createEl("button", {
      cls: "icb-flip-btn",
      attr: { "aria-label": "\u7FFB\u8F6C\u67E5\u770B\u80CC\u9762" }
    });
    (0, import_obsidian.setIcon)(btn, "flip-horizontal");
    btn.addEventListener("click", (evt) => {
      evt.preventDefault();
      evt.stopPropagation();
      flip.classList.toggle("is-flipped");
    });
    card.addEventListener("mouseleave", () => flip.removeClass("is-flipped"));
  } else {
    addImg(imgWrap, src);
  }
  imgWrap.addEventListener("click", (evt) => {
    if (previewOnce) {
      previewOnce = false;
      return;
    }
    evt.preventDefault();
    evt.stopPropagation();
    if (item.note) {
      app.workspace.openLinkText(
        item.note,
        o.sourcePath,
        evt.ctrlKey || evt.metaKey ? "tab" : false
      );
    } else if (item.href) {
      window.open(item.href, "_blank", "noopener,noreferrer");
    }
  });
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
        evt.stopPropagation();
        if (!o.ctx) return;
        const newMark = checked ? " " : "x";
        const anchor = item.url || (o.source.split("\n")[item.lineIndex] ?? "");
        editSourceLine(
          app,
          o.ctx,
          o.el,
          o.source,
          item.lineIndex,
          (line) => line.replace(/^(\s*(?:[-*+]\s+)?\[)[ xX](\]\s*)/, `$1${newMark}$2`),
          anchor
        ).then((ok) => {
          if (!ok) new import_obsidian.Notice("\u52FE\u9009\u72B6\u6001\u66F4\u65B0\u5931\u8D25");
        }).catch(() => new import_obsidian.Notice("\u52FE\u9009\u72B6\u6001\u66F4\u65B0\u5931\u8D25"));
      });
    } else {
      info.setText(item.alt || summarizeUrl(item.url));
    }
  }
}
var ImageCardSettingTab = class extends import_obsidian.PluginSettingTab {
  plugin;
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Tukatuka \u9ED8\u8BA4\u914D\u7F6E" });
    containerEl.createEl("p", {
      text: "\u753B\u5ECA\u4EE3\u7801\u5757\u5185\u7684\u540C\u540D\u914D\u7F6E\u4F18\u5148\uFF1B\u6B64\u5904\u672A\u8BBE\u7F6E\u7684\u9879\u4F7F\u7528\u4E0B\u5217\u9ED8\u8BA4\u503C\u3002",
      cls: "setting-item-description"
    });
    new import_obsidian.Setting(containerEl).setName("\u9ED8\u8BA4\u5361\u7247\u5BBD\u5EA6").setDesc("\u5355\u4F4D px\uFF0C\u7559\u7A7A\u6216 0 \u8868\u793A\u4E0D\u9650\u5236\uFF08160px \u8D77\u81EA\u9002\u5E94\u6392\u5E03\uFF09").addText(
      (t) => t.setPlaceholder("160").setValue(this.plugin.settings.size > 0 ? String(this.plugin.settings.size) : "").onChange(async (v) => {
        const n = parseInt(v, 10);
        this.plugin.settings.size = Number.isFinite(n) && n > 0 ? n : 0;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("\u9ED8\u8BA4\u9AD8\u5BBD\u6BD4").setDesc("\u9AD8 = \u5BBD \xD7 \u8BE5\u503C\uFF08\u5BBD\u6309 1 \u7B97\uFF09\uFF0C\u5982 0.5\uFF1B\u7559\u7A7A\u6216 0 \u8868\u793A\u56FA\u5B9A 160px \u9AD8").addText(
      (t) => t.setPlaceholder("0.5").setValue(this.plugin.settings.ratio > 0 ? String(this.plugin.settings.ratio) : "").onChange(async (v) => {
        const n = parseFloat(v);
        this.plugin.settings.ratio = Number.isFinite(n) && n > 0 ? n : 0;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("\u9ED8\u8BA4\u6BCF\u884C\u6700\u591A\u5361\u7247\u6570").setDesc("\u53EA\u5C01\u9876\u4E0D\u786C\u51D1\uFF1B\u7559\u7A7A\u6216 0 \u8868\u793A\u4E0D\u9650").addText(
      (t) => t.setPlaceholder("\u4E0D\u9650").setValue(this.plugin.settings.cols > 0 ? String(this.plugin.settings.cols) : "").onChange(async (v) => {
        const n = parseInt(v, 10);
        this.plugin.settings.cols = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("\u9ED8\u8BA4\u663E\u793A\u65B9\u5F0F").setDesc("\u88C1\u526A\u94FA\u6EE1\uFF1A\u586B\u6EE1\u5361\u7247\u3001\u591A\u4F59\u88C1\u6389\uFF1B\u5B8C\u6574\u5305\u542B\uFF1A\u6574\u56FE\u7F29\u653E\u8FDB\u5361\u7247").addDropdown(
      (d) => d.addOption("cover", "\u88C1\u526A\u94FA\u6EE1").addOption("contain", "\u5B8C\u6574\u5305\u542B").setValue(this.plugin.settings.fit).onChange(async (v) => {
        this.plugin.settings.fit = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("\u9ED8\u8BA4\u663E\u793A\u6807\u9898\u680F").setDesc("\u5361\u7247\u4E0B\u65B9\u7684 alt / \u94FE\u63A5\u6458\u8981\u4FE1\u606F\u6761").addDropdown(
      (d) => d.addOption("on", "\u5F00").addOption("off", "\u5173").setValue(this.plugin.settings.title ? "on" : "off").onChange(async (v) => {
        this.plugin.settings.title = v === "on";
        await this.plugin.saveSettings();
      })
    );
  }
};
