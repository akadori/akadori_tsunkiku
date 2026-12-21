import { test, expect } from '@playwright/test';

test('mobile: select, save, create lists, persist and delete', async ({ page }) => {
  // The worker stays in loading so stop/cancel is deterministic without downloading models.
  await page.route('**/tts.worker.ts*', route => route.fulfill({ contentType: 'application/javascript', body: 'self.onmessage = ({data}) => self.postMessage({ id:data.id, type:"loading" });' }));
  await page.goto('/');
  const reader = page.frameLocator('iframe[title="読み上げるページ"]');
  await reader.getByRole('button', { name: '目を休めても、好奇心はそのままに。', exact: true }).click();
  await expect(page.getByRole('button', { name: '停止', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '停止', exact: true }).click();
  await expect(page.getByRole('button', { name: '停止', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '選んだ文章をリストに保存' }).click();
  await page.getByRole('button', { name: 'リストに追加', exact: true }).click();
  await page.getByRole('button', { name: 'リストに追加', exact: true }).click();
  await page.getByRole('button', { name: '設定を閉じる' }).click();
  await page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: /リスト/ }).click();
  await expect(page.locator('.clip-card')).toHaveCount(1);
  await page.reload();
  await page.getByRole('navigation', { name: 'メインナビゲーション' }).getByRole('button', { name: /リスト/ }).click();
  await expect(page.locator('.clip-card')).toHaveCount(1);
  await page.getByRole('button', { name: '新しいリストを作る' }).click();
  await page.getByRole('textbox', { name: 'モバイルの新しいリスト名' }).fill('ニュース');
  await page.getByRole('button', { name: '作成', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ニュース', exact: true }).first()).toBeVisible();
  await page.getByLabel('表示するリスト').selectOption('later');
  await page.getByRole('button', { name: '1番目を削除' }).click();
  await expect(page.locator('.clip-card')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('HTML import strips active content while keeping selectable text', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file][accept*=".html"]').setInputFiles({ name: 'sample.html', mimeType: 'text/html', buffer: Buffer.from('<title>試験用ページ</title><script>parent.document.body.innerHTML="HACKED"</script><form action="https://example.com"><input autofocus></form><p onclick="alert(1)">取り込んだ文章です。</p><iframe src="https://example.com"></iframe><img src="https://example.com/track">') });
  const frame = page.frameLocator('iframe[title="読み上げるページ"]');
  await expect(frame.getByRole('button', { name: '取り込んだ文章です。' })).toBeVisible();
  await expect(frame.locator('script,form,input,iframe,img')).toHaveCount(0);
  await expect(frame.locator('[onclick]')).toHaveCount(0);
  await expect(page.locator('.mobile-nav')).toBeVisible();
});

test('URL loading handles CORS errors and successful HTML', async ({ page }) => {
  await page.route('https://blocked.example/**', route => route.abort('failed'));
  await page.route('https://allowed.example/**', route => route.fulfill({ contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: '<h1>外部ページ</h1><p>取得した文章です。</p>' }));
  await page.goto('/');
  await page.getByLabel('ページのURL').fill('https://blocked.example/article');
  await page.getByRole('button', { name: 'ページを開く' }).click();
  await expect(page.getByRole('alert')).toContainText('CORS');
  await page.getByLabel('ページのURL').fill('https://allowed.example/article');
  await page.getByRole('button', { name: 'ページを開く' }).click();
  await expect(page.frameLocator('iframe[title="読み上げるページ"]').getByRole('button', { name: '取得した文章です。' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('an article is read through and saved as one item, without navigation or duplicate nested paragraphs', async ({ page }) => {
  await page.addInitScript(() => {
    const scope = window as typeof window & { spoken: string[] };
    scope.spoken = [];
    const OriginalWorker = window.Worker;
    window.Worker = class extends OriginalWorker {
      postMessage(data: { text: string }) { scope.spoken.push(data.text); super.postMessage(data); }
    };
  });
  await page.route('**/tts.worker.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    self.onmessage = ({data}) => {
      if (data.text === '装飾記号') return self.postMessage({id:data.id,type:'skip'});
      self.postMessage({id:data.id,type:'audio',audio:new Float32Array(1200),sampleRate:24000});
    };
  ` }));
  await page.goto('/');
  await page.locator('input[type=file][accept*=".html"]').setInputFiles({ name: 'article.html', mimeType: 'text/html', buffer: Buffer.from(`<nav>読み上げないメニュー</nav><article><h1 class="entry-title">連続再生のテスト</h1><div class="entry-content"><p>最初の段落です。</p><blockquote><p>入れ子の引用も一度だけ読みます。</p></blockquote><p>装飾記号</p><p>${'長い文章も読みます。'.repeat(24)}</p><p>最後の段落まで読みました。</p></div><footer>読み上げないフッター</footer></article><aside>読み上げないプロフィール</aside>`) });
  await page.getByLabel('抽出モデル', { exact: true }).selectOption('hatena');
  await page.getByRole('button', { name: '記事を保存', exact: true }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tsunkiku.lists.v1')!)[0].items);
  expect(saved).toHaveLength(1);
  expect(saved[0].text).toContain('最初の段落です。');
  expect(saved[0].text).toContain('最後の段落まで読みました。');
  expect(saved[0].text).not.toContain('読み上げない');
  expect(saved[0].text.split('入れ子の引用も一度だけ読みます。')).toHaveLength(2);
  await page.getByRole('button', { name: '抽出した本文を聴く' }).click();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { spoken: string[] }).spoken.at(-1))).toBe('最後の段落まで読みました。');
  await expect(page.getByRole('button', { name: '停止', exact: true })).toBeDisabled();
  const spoken = await page.evaluate(() => (window as typeof window & { spoken: string[] }).spoken);
  expect(spoken.join('')).toBe(saved[0].text.replace(/\n/g, ''));
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('stop cancels playback while the next passage is being prepared', async ({ page }) => {
  await page.route('**/tts.worker.ts*', route => route.fulfill({ contentType: 'application/javascript', body: `
    let count = 0;
    self.onmessage = ({data}) => {
      if (++count === 1) self.postMessage({id:data.id,type:'audio',audio:new Float32Array(24000),sampleRate:24000});
    };
  ` }));
  await page.goto('/');
  await page.getByRole('button', { name: '抽出した本文を聴く' }).click();
  await expect(page.getByRole('status')).toContainText('読み上げています');
  await page.getByRole('button', { name: '停止', exact: true }).click();
  await expect(page.getByRole('button', { name: '停止', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '抽出した本文を聴く' }).click();
  await expect(page.getByRole('status')).toContainText('読み上げています');
  await page.getByRole('button', { name: '停止', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('extraction models edit, preview, save and survive reload with external link rules', async ({ page }) => {
  const html = `<title>範囲外のタイトル</title><header><p>範囲外のヘッダー</p></header><main id="body"><p>本文のはじまり。</p><section id="article-body"><p>対象の文章。<a href="https://other.example/path?token=secret">外部の長いタイトル</a>と<a href="/next">内部リンク</a>です。</p><p class="skip">読みたくない広告</p><blockquote><p>引用は一度だけ。</p></blockquote></section><footer>除外するフッター</footer></main><aside>範囲外のメニュー</aside>`;
  await page.route('https://reader.example/**', route => route.fulfill({ contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: html }));
  const open = async () => {
    await page.getByLabel('ページのURL').fill('https://reader.example/post');
    await page.getByRole('button', { name: 'ページを開く', exact: true }).click();
    await expect(page.getByText('reader.example', { exact: true })).toBeVisible();
  };
  await page.goto('/');
  await open();
  await page.getByRole('button', { name: '編集', exact: true }).click();
  let preview = await page.getByLabel('抽出結果', { exact: true }).inputValue();
  expect(preview).toContain('<other.example のリンク>');
  expect(preview).toContain('内部リンク');
  expect(preview).not.toContain('範囲外');
  expect(preview).not.toContain('外部の長いタイトル');
  expect(preview).not.toContain('token=secret');
  await page.getByRole('button', { name: '複製して新規' }).click();
  await page.getByLabel('モデル名', { exact: true }).fill('自分用の本文');
  await page.getByLabel('対象のCSSセレクター', { exact: true }).fill('[');
  await expect(page.getByRole('button', { name: '保存して適用' })).toBeDisabled();
  await expect(page.getByRole('alert')).toContainText('CSSセレクター');
  await page.getByLabel('対象のCSSセレクター', { exact: true }).fill('#article-body');
  await page.getByLabel('除外するCSSセレクター', { exact: true }).fill('.skip');
  await page.getByLabel('置き換える文章').fill('【{domain} へのリンク】');
  preview = await page.getByLabel('抽出結果', { exact: true }).inputValue();
  expect(preview).toContain('【other.example へのリンク】');
  expect(preview).not.toContain('本文のはじまり');
  expect(preview).not.toContain('読みたくない広告');
  expect(preview.split('引用は一度だけ。')).toHaveLength(2);
  await page.getByRole('button', { name: '保存して適用' }).click();
  await expect(page.getByLabel('抽出モデル', { exact: true })).toContainText('自分用の本文');
  await page.reload();
  expect(await page.getByLabel('抽出モデル', { exact: true }).locator('option:checked').textContent()).toBe('自分用の本文');
  await open();
  await page.getByRole('button', { name: '記事を保存', exact: true }).click();
  const text = await page.evaluate(() => JSON.parse(localStorage.getItem('tsunkiku.lists.v1')!)[0].items[0].text);
  expect(text).toContain('【other.example へのリンク】');
  expect(text).not.toContain('読みたくない広告');
  // Switching models applies to the open page immediately.
  await page.getByLabel('抽出モデル', { exact: true }).selectOption('main');
  await page.getByRole('button', { name: '編集', exact: true }).click();
  expect(await page.getByLabel('抽出結果', { exact: true }).inputValue()).toContain('本文のはじまり');
  await page.getByRole('button', { name: 'モデル編集を閉じる' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('missing main never falls back to reading the whole page', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file][accept*=".html"]').setInputFiles({ name: 'no-main.html', mimeType: 'text/html', buffer: Buffer.from('<article><h1>記事</h1><div class="entry-content"><p>ここだけ読みたい。</p></div></article><aside>読まないメニュー</aside>') });
  await expect(page.getByRole('button', { name: '抽出した本文を聴く' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '記事を保存', exact: true })).toBeDisabled();
  await expect(page.locator('.extraction-warning')).toContainText('一致する要素がありません');
  await page.getByLabel('抽出モデル', { exact: true }).selectOption('hatena');
  await expect(page.getByRole('button', { name: '抽出した本文を聴く' })).toBeEnabled();
  await page.getByRole('button', { name: '記事を保存', exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tsunkiku.lists.v1')!)[0].items[0].text)).toBe('ここだけ読みたい。');
});

test('external link modes handle relative links, hostnames, exclusions and overlapping roots', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async () => {
    const path = '/src/extraction.ts';
    const { extractText, defaultModels } = await import(path);
    const html = '<main><article><p>本文<a href="/next">同じサイト</a><a href="https://reader.example/same">同じホスト</a><a href="//outside.example/path">外部タイトル</a><a href="#part">ページ内</a><a href="mailto:hello@example.com">メール</a></p><aside>除外する文章</aside></article></main>';
    const base = { ...defaultModels[0], selector: 'main, article', exclude: 'aside' };
    return {
      domain: extractText(html, 'https://reader.example/current', '範囲外のタイトル', base),
      text: extractText(html, 'https://reader.example/current', '', { ...base, externalLinks: 'text' }),
      omit: extractText(html, 'https://reader.example/current', '', { ...base, externalLinks: 'omit' }),
    };
  });
  expect(results.domain.matched).toBe(1);
  expect(results.domain.text).toBe('本文同じサイト同じホスト<outside.example のリンク>ページ内メール');
  expect(results.text.text).toBe('本文同じサイト同じホスト外部タイトルページ内メール');
  expect(results.omit.text).toBe('本文同じサイト同じホストページ内メール');
});
