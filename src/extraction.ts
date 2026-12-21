import { Readability } from '@mozilla/readability';

export type ExtractionModel = {
  id: string;
  name: string;
  mode: 'selector' | 'auto';
  selector: string;
  exclude: string;
  includeTitle: boolean;
  externalLinks: 'domain' | 'text' | 'omit';
  linkTemplate: string;
};
export const defaultModels: ExtractionModel[] = [
  { id: 'main', name: 'mainのみ', mode: 'selector', selector: 'main', exclude: 'nav, aside, footer, [role="navigation"]', includeTitle: false, externalLinks: 'domain', linkTemplate: '<{domain} のリンク>' },
  { id: 'hatena', name: 'はてなブログ本文', mode: 'selector', selector: '.entry-content', exclude: '.entry-footer, .comment-box, .hatena-module', includeTitle: false, externalLinks: 'domain', linkTemplate: '<{domain} のリンク>' },
  { id: 'auto', name: '記事を自動抽出', mode: 'auto', selector: '', exclude: 'nav, aside, footer, .entry-footer, .comment-box, .hatena-module', includeTitle: false, externalLinks: 'domain', linkTemplate: '<{domain} のリンク>' },
];
export const extractionStorageKey = 'tsunkiku.extraction.v1';

export function validateModel(value: unknown): string {
  if (!value || typeof value !== 'object') return 'モデルの形式が不正です。';
  const m = value as ExtractionModel;
  if (typeof m.id !== 'string' || !m.id || typeof m.name !== 'string' || !m.name.trim() || m.name.length > 60) return 'モデル名を1〜60文字で入力してください。';
  if (!['selector', 'auto'].includes(m.mode) || typeof m.selector !== 'string' || typeof m.exclude !== 'string' || typeof m.includeTitle !== 'boolean') return '抽出条件の形式が不正です。';
  if (m.mode === 'selector' && !m.selector.trim()) return '対象のCSSセレクターを入力してください。';
  try {
    const doc = document.implementation.createHTMLDocument();
    if (m.mode === 'selector') doc.querySelector(m.selector);
    if (m.exclude.trim()) doc.querySelector(m.exclude);
  } catch { return 'CSSセレクターの書式を確認してください。'; }
  if (!['domain', 'text', 'omit'].includes(m.externalLinks) || typeof m.linkTemplate !== 'string' || m.linkTemplate.length > 200) return '外部リンクの読み方が不正です。';
  if (m.externalLinks === 'domain' && !m.linkTemplate.includes('{domain}')) return 'リンクの読み方に {domain} を含めてください。';
  return '';
}
export function loadModels(): { models: ExtractionModel[]; selectedId: string } {
  try {
    const value = JSON.parse(localStorage.getItem(extractionStorageKey) || 'null');
    if (Array.isArray(value?.models) && value.models.length && value.models.every((m: unknown) => !validateModel(m)) && new Set(value.models.map((m: ExtractionModel) => m.id)).size === value.models.length) {
      return { models: value.models, selectedId: value.models.some((m: ExtractionModel) => m.id === value.selectedId) ? value.selectedId : value.models[0].id };
    }
  } catch { /* Use defaults when storage is unavailable or invalid. */ }
  return { models: defaultModels, selectedId: defaultModels[0].id };
}

/** Operates only on sanitized, detached markup. Templates are plain text, never code. */
export function readElementText(element: Element, model: ExtractionModel, pageUrl: string): string {
  const copy = element.cloneNode(true) as Element;
  if (model.exclude.trim() && copy.matches(model.exclude)) return '';
  copy.querySelectorAll('script, style, rt, rp, [hidden], [aria-hidden="true"]').forEach(el => el.remove());
  if (model.exclude.trim()) copy.querySelectorAll(model.exclude).forEach(el => el.remove());
  const links = [...copy.querySelectorAll('a')];
  if (copy.tagName === 'A') links.unshift(copy as HTMLAnchorElement);
  for (const link of links) {
    const href = link.getAttribute('href') || link.getAttribute('data-ts-href');
    if (!href || href.startsWith('#') || model.externalLinks === 'text') continue;
    try {
      // Relative links in imported HTML cannot be classified without a source URL.
      if (!pageUrl && !/^(https?:)?\/\//i.test(href)) continue;
      const target = new URL(href, pageUrl || 'https://import.invalid');
      if (!['http:', 'https:'].includes(target.protocol)) continue;
      if (pageUrl && target.hostname === new URL(pageUrl).hostname) continue;
      const replacement = model.externalLinks === 'omit' ? '' : model.linkTemplate.replaceAll('{domain}', target.hostname);
      // Updating textContent works even when the selected element is the anchor itself.
      link.textContent = replacement;
    } catch { /* Leave labels of malformed or non-web links as text. */ }
  }
  const doc = element.ownerDocument;
  copy.querySelectorAll('br').forEach(el => el.replaceWith(doc.createTextNode('\n')));
  copy.querySelectorAll('p,div,section,article,main,h1,h2,h3,h4,h5,h6,li,blockquote,pre,tr,figcaption').forEach(el => {
    el.prepend(doc.createTextNode('\n'));
    el.append(doc.createTextNode('\n'));
  });
  return (copy.textContent || '').split(/\n+/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n');
}

export function extractText(sourceHtml: string, pageUrl: string, title: string, model: ExtractionModel): { text: string; matched: number; error: string } {
  const error = validateModel(model);
  if (error) return { text: '', matched: 0, error };
  const parsed = new DOMParser().parseFromString(sourceHtml, 'text/html');
  let roots: Element[];
  if (model.mode === 'selector') {
    roots = [...parsed.querySelectorAll(model.selector)];
    // Overlapping selectors must not read a nested subtree twice.
    roots = roots.filter(el => !roots.some(other => other !== el && other.contains(el)));
  } else {
    const entry = parsed.querySelector('.entry-content, [itemprop="articleBody"]');
    roots = entry ? [entry] : [];
    if (!roots.length) {
      try {
        const article = new Readability(parsed.cloneNode(true) as Document, { charThreshold: 100, maxElemsToParse: 20000 }).parse();
        if (article?.content) roots = [new DOMParser().parseFromString(article.content, 'text/html').body];
      } catch { /* Fall back only when the user explicitly selects auto extraction. */ }
      if (!roots.length) roots = [parsed.querySelector('article, main') || parsed.body];
    }
  }
  let text = roots.map(el => readElementText(el, model, pageUrl)).filter(Boolean).join('\n\n');
  if (text && model.includeTitle && title && !text.replace(/\s+/g, '').startsWith(title.replace(/\s+/g, ''))) text = `${title}\n\n${text}`;
  return { text, matched: roots.length, error: roots.length ? '' : `「${model.selector}」に一致する要素がありません。モデルの対象を変更してください。` };
}
