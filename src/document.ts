import DOMPurify from 'dompurify';

export const demo = `<main><article><p>TSUNKIKU JOURNAL / はじめに</p><h1>読む時間を、<br>聴く時間に。</h1><p>気になっていた記事も、あとで読みたい言葉も。つんきくなら、ページの文章をクリックするだけで、あなたの耳に届きます。</p><h2>ひとつのクリックから、はじめよう。</h2><p>この文章をクリックしてみてください。小さな日本語の音声モデルが、ブラウザの中で読み上げます。最初の一度だけ、約10メガバイトのモデルをダウンロードします。</p><p>声にしたい文章を見つけたら、右側の「リストに追加」で保存。自分だけの聴くリストを作って、好きなときにまとめて再生できます。</p><blockquote>目を休めても、好奇心はそのままに。</blockquote><h2>あなたのブラウザが、読み手になる。</h2><p>音声合成にはchibi-ttsとchibi-yomiを使っています。読み上げる文章を音声合成サーバーへ送ることはありません。声はmioとyamatoの二種類から選べます。</p><h2>ほかのページを聴くには？</h2><p>上の入力欄にURLを入れて「ページを開く」を押してください。外部からの取得を許可しているページに対応しています。</p><p>取得できないページは、ブラウザで「ページを別名で保存」して、HTMLファイルを取り込めます。表示は読み上げ用に整えられ、元のページのスクリプトやフォームは動作しません。</p><hr><p>さあ、気になる一文をつついてみましょう。</p></article></main>`;

export type PageDocument = { title: string; url: string; srcdoc: string; sourceHtml: string };
export function makeDocument(html: string, url = '', fallback = '取り込んだページ'): PageDocument {
  // Parse only after sanitization; never mount untrusted markup into the application.
  const clean = DOMPurify.sanitize(html, {
    WHOLE_DOCUMENT: true,
    FORBID_TAGS: ['script', 'style', 'link', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'meta', 'base', 'svg', 'math', 'video', 'audio', 'source', 'img'],
    FORBID_ATTR: ['style', 'srcset', 'src', 'name', 'autofocus', 'contenteditable', 'tabindex'],
    ALLOW_DATA_ATTR: false,
  });
  const parsed = new DOMParser().parseFromString(clean, 'text/html');
  const title = parsed.querySelector('.entry-title, h1')?.textContent?.trim() || parsed.title.trim() || fallback;
  const sourceHtml = parsed.documentElement.outerHTML;
  parsed.querySelectorAll('[class], [id]').forEach(el => { el.removeAttribute('class'); el.removeAttribute('id'); });
  parsed.querySelectorAll('a').forEach(a => { const href = a.getAttribute('href'); if (href) a.setAttribute('data-ts-href', href); a.removeAttribute('href'); a.removeAttribute('target'); });
  parsed.querySelectorAll('[hidden], [aria-hidden="true"]').forEach(el => el.remove());
  const text = parsed.body.textContent?.trim();
  if (!text) throw new Error('読み上げられる文章が見つかりませんでした。');
  return { title, url, sourceHtml, srcdoc: `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none';"><style>
  :root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;padding:54px 12%;font:16px/2.1 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#f3f6f8;background:#353c40;overflow-wrap:anywhere}article,main{max-width:760px;margin:auto}h1{font-family:inherit;font-size:40px;line-height:1.55;letter-spacing:.025em;margin:16px 0 32px;color:#f3f6f8}h2{border-left:3px solid #00aeef;padding-left:12px;font-size:21px;line-height:1.7;margin:36px 0 14px}h3{font-size:18px}p{margin:0 0 22px}article>p:first-child{font-size:11px;letter-spacing:.16em;color:#b3bfc6}blockquote{border-left:3px solid #00aeef;background:#292f33;margin:28px 0;padding:20px 26px;font-family:inherit;font-size:21px}hr{border:0;border-top:1px solid #66747d;margin:35px 0}pre{white-space:pre-wrap;font-size:13px;background:#292f33;padding:18px}table{border-collapse:collapse;font-size:14px;max-width:100%}td,th{border:1px solid #66747d;padding:8px}a{color:inherit}p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption{cursor:pointer;outline-offset:5px;border-radius:0} [data-ts-hover]{outline:2px dashed #00aeef;background:#292f33}[data-ts-selected]{outline:2px solid #00aeef;background:#00aeef!important;color:#292f33!important}*:focus-visible{outline:2px solid #00aeef}@media(max-width:600px){body{padding:30px 8%;font-size:15px}h1{font-size:30px}}
  </style></head><body>${parsed.body.innerHTML}</body></html>` };
}
