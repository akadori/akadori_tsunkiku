import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, ExternalLink, FileText, FolderPlus, Headphones, Leaf, Link, ListMusic, LoaderCircle, MousePointer2, Play, Plus, ShieldCheck, Square, Trash2, Upload, Volume2, X } from 'lucide-react';
import { demo, makeDocument, type PageDocument } from './document';
import { ReaderAudio } from './audio';
import { defaultModels, extractText, extractionStorageKey, loadModels, readElementText, type ExtractionModel } from './extraction';
import { ExtractionEditor } from './ExtractionEditor';
import './styles.css';

type Clip = { id: string; text: string; title: string; url: string };
type ReadingList = { id: string; name: string; items: Clip[] };
const storageKey = 'tsunkiku.lists.v1';
const defaultLists: ReadingList[] = [{ id: 'later', name: 'あとで聴く', items: [] }];
export const sampleLists: ReadingList[] = [{ id: 'later', name: 'あとで聴く', items: [
  { id: '1', text: '目を休めても、好奇心はそのままに。', title: '読む時間を、聴く時間に。', url: '' },
  { id: '2', text: '小さな日本語の音声モデルが、ブラウザの中で読み上げます。', title: '読む時間を、聴く時間に。', url: '' },
] }, { id: 'ideas', name: '気になるアイデア', items: [] }];
function readLists(): ReadingList[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (Array.isArray(value) && value.length && value.every(list => typeof list.id === 'string' && typeof list.name === 'string' && Array.isArray(list.items) && list.items.every((item: Clip) => typeof item.id === 'string' && typeof item.text === 'string' && typeof item.title === 'string' && typeof item.url === 'string'))) return value;
  } catch { /* unavailable storage starts with a fresh list */ }
  return defaultLists;
}
export type AppProps = { initialLists?: ReadingList[]; initialSelection?: string; persist?: boolean; initialView?: 'reader' | 'list'; initialSettingsOpen?: boolean; initialModelEditorOpen?: boolean };
export function App({ initialLists, initialSelection = '', persist = true, initialView = 'reader', initialSettingsOpen = false, initialModelEditorOpen = false }: AppProps) {
  const [page, setPage] = useState<PageDocument>(() => makeDocument(demo, '', 'つんきくの使い方'));
  const [modelState, setModelState] = useState(() => persist ? loadModels() : { models: defaultModels, selectedId: 'main' });
  const [modelEditorOpen, setModelEditorOpen] = useState(initialModelEditorOpen);
  const selectedModel = modelState.models.find(m => m.id === modelState.selectedId) || modelState.models[0];
  const extraction = useMemo(() => extractText(page.sourceHtml, page.url, page.title, selectedModel), [page, selectedModel]);
  const extractionRef = useRef({ model: selectedModel, url: page.url });
  extractionRef.current = { model: selectedModel, url: page.url };
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState(initialSelection);
  const [lists, setLists] = useState<ReadingList[]>(() => initialLists || (persist ? readLists() : defaultLists));
  const [activeId, setActiveId] = useState(() => (initialLists || (persist ? readLists() : defaultLists))[0].id);
  const [view, setView] = useState<'reader' | 'list'>(initialView);
  const [newList, setNewList] = useState(false);
  const [listName, setListName] = useState('');
  const [voice, setVoice] = useState('mio');
  const [speed, setSpeed] = useState(1);
  const preferences = useRef({ voice, speed });
  preferences.current = { voice, speed };
  const [status, setStatus] = useState<'idle' | 'loading' | 'generating' | 'playing'>('idle');
  const [playingId, setPlayingId] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [help, setHelp] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(initialSettingsOpen);
  const iframe = useRef<HTMLIFrameElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const jsonFile = useRef<HTMLInputElement>(null);
  const audio = useRef<ReaderAudio | null>(null);
  const fetchController = useRef<AbortController | null>(null);
  const activeList = lists.find(l => l.id === activeId) || lists[0];
  const total = lists.reduce((n, l) => n + l.items.length, 0);
  const active = status !== 'idle';
  const statusLabel = { idle: 'いつでも、聴きはじめよう。', loading: '音声モデルを準備中… 初回は約10 MB', generating: '音声をつくっています…', playing: '読み上げています' }[status];
  useEffect(() => {
    const reader = new ReaderAudio(s => { setStatus(s); if (s === 'idle') setPlayingId(''); });
    audio.current = reader;
    return () => { reader.stop(); fetchController.current?.abort(); };
  }, []);
  useEffect(() => {
    if (persist) try { localStorage.setItem(storageKey, JSON.stringify(lists)); } catch { setError('保存領域が足りないか、保存が許可されていません。リストを書き出して保管してください。'); }
  }, [lists, persist]);
  useEffect(() => {
    if (persist) try { localStorage.setItem(extractionStorageKey, JSON.stringify(modelState)); } catch { setError('抽出モデルを保存できませんでした。ブラウザの保存領域を確認してください。'); }
  }, [modelState, persist]);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(''), 3000); return () => clearTimeout(timer); } }, [notice]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setHelp(false); setSettingsOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const stop = () => audio.current?.stop();
  const speak = (texts: string[], ids: string[] = []) => {
    if (!texts.length) return;
    setError('');
    void audio.current?.play(texts, preferences.current.voice, preferences.current.speed, i => setPlayingId(ids[i] || '')).catch(e => setError(`読み上げできませんでした。通信環境とブラウザの対応を確認して再試行してください。${e.message}`));
  };
  function changePage(next: PageDocument) {
    stop(); setPage(next); setSelection(''); setView('reader'); setError('');
  }
  async function openUrl(event: React.FormEvent) {
    event.preventDefault();
    fetchController.current?.abort();
    const controller = new AbortController();
    fetchController.current = controller;
    try {
      const target = new URL(url.includes('://') ? url : `https://${url}`);
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password) throw new Error('http / https のURLを入力してください。');
      setBusy(true); setError('');
      const response = await fetch(target, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]), credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error(`ページの取得に失敗しました（HTTP ${response.status}）。`);
      const type = response.headers.get('content-type') || '';
      if (!/text\/html|application\/xhtml\+xml|text\/plain/.test(type)) throw new Error('HTMLまたはテキストのページを指定してください。');
      const html = await response.text();
      if (controller.signal.aborted) return;
      if (html.length > 5_000_000) throw new Error('ページが大きすぎます。5 MB以下のHTMLを指定してください。');
      changePage(makeDocument(html, response.url || target.href));
      setUrl(target.href);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof TypeError || (e instanceof DOMException && e.name === 'TimeoutError') ? 'このページを取得できませんでした。CORS制限・通信状態をご確認ください。ブラウザでページをHTMLとして保存し、「HTMLを取り込む」から開くこともできます。' : (e as Error).message);
    } finally { if (fetchController.current === controller) setBusy(false); }
  }
  function bindFrame() {
    const doc = iframe.current?.contentDocument;
    if (!doc) return;
    const blockSelector = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,td,th,figcaption';
    const choose = (target: EventTarget | null) => {
      if (!(target instanceof doc.defaultView!.Element)) return null;
      const element = (target as Element).closest(blockSelector) || (target as Element);
      if (['BODY', 'HTML', 'ARTICLE', 'MAIN', 'SECTION', 'DIV', 'UL', 'OL'].includes(element.tagName)) return null;
      return element;
    };
    const select = (target: EventTarget | null) => {
      const element = choose(target);
      const text = element ? readElementText(element, extractionRef.current.model, extractionRef.current.url) : ''; 
      if (!text) return;
      doc.querySelector('[data-ts-selected]')?.removeAttribute('data-ts-selected');
      element?.setAttribute('data-ts-selected', '');
      setSelection(text);
      speak([text]);
    };
    doc.querySelectorAll(blockSelector).forEach(el => { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); });
    doc.addEventListener('click', e => { e.preventDefault(); select(e.target); });
    doc.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(e.target); } });
    doc.addEventListener('mouseover', e => {
      doc.querySelector('[data-ts-hover]')?.removeAttribute('data-ts-hover');
      choose(e.target)?.setAttribute('data-ts-hover', '');
    });
    doc.addEventListener('mouseout', () => doc.querySelector('[data-ts-hover]')?.removeAttribute('data-ts-hover'));
  }
  function addClip(text = selection) {
    if (!text) return;
    if (activeList.items.some(item => item.text === text && item.url === page.url)) { setNotice('この文章は追加済みです'); return; }
    const clip: Clip = { id: crypto.randomUUID(), text, title: page.title, url: page.url };
    setLists(ls => ls.map(l => l.id === activeList.id ? { ...l, items: [...l.items, clip] } : l));
    setNotice(`「${activeList.name}」に追加しました`);
  }
  function moveClip(index: number, direction: number) {
    stop();
    setLists(ls => ls.map(l => {
      if (l.id !== activeList.id) return l;
      const items = [...l.items];
      [items[index], items[index + direction]] = [items[index + direction], items[index]];
      return { ...l, items };
    }));
  }
  async function importHtml(selected?: File) {
    if (!selected) return;
    if (selected.size > 5_000_000) { setError('5 MB以下のHTMLファイルを選択してください。'); return; }
    try { fetchController.current?.abort(); setBusy(false); changePage(makeDocument(await selected.text(), '', selected.name)); setNotice('HTMLを読み込みました'); } catch (e) { setError((e as Error).message); }
  }
  function exportLists() {
    const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(lists, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = objectUrl; a.download = 'tsunkiku-lists.json'; a.click(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setView('reader'); }}><span className="brand-mark"><Headphones size={23}/><span/></span><span>つんきく<small>TSUNKIKU</small></span></a>
      <div className="sidebar-section">YOUR SPACE</div>
      <button className={`nav-item ${view === 'reader' ? 'selected' : ''}`} onClick={() => setView('reader')}><BookOpen size={18}/>ページを聴く<ChevronRight size={15}/></button>
      <div className="section-line"><span className="sidebar-section">マイリスト</span><button className="icon-button" aria-label="リストを作成" onClick={() => setNewList(!newList)}><Plus size={17}/></button></div>
      {newList && <form className="new-list" onSubmit={e => { e.preventDefault(); if (!listName.trim()) return; const id = crypto.randomUUID(); setLists(ls => [...ls, { id, name: listName.trim(), items: [] }]); setActiveId(id); setListName(''); setNewList(false); setView('list'); }}><input aria-label="新しいリスト名" placeholder="リスト名を入力" autoFocus maxLength={40} value={listName} onChange={e => setListName(e.target.value)}/><button type="submit" aria-label="リスト名を確定"><Check size={16}/></button></form>}
      <nav aria-label="マイリスト">{lists.map(l => <button className={`nav-item list-nav ${view === 'list' && activeList.id === l.id ? 'selected' : ''}`} key={l.id} onClick={() => { setActiveId(l.id); setView('list'); }}><ListMusic size={17}/><span>{l.name}</span><span className="count">{l.items.length}</span></button>)}</nav>
      <button className="new-list-button" onClick={() => setNewList(true)}><FolderPlus size={16}/>新しいリスト</button>
      <div className="sidebar-bottom"><div className="local-note"><span className="small-leaf"><Leaf size={18}/></span><strong>小さく、やさしく、ローカルに。</strong><p>音声合成はブラウザの中で。<br/>あなたの言葉は、あなたの手元に。</p><span className="technology">POWERED BY CHIBI-TTS</span></div><button className="help-button" onClick={() => setHelp(true)}><CircleHelp size={16}/>使い方と、このアプリについて</button><div className="sidebar-footer"><span>つついて、聴く。</span><span>v0.1</span></div></div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><div className="breadcrumbs"><span className="desktop-crumb">マイスペース</span><span className="mobile-brand">つんきく</span><ChevronRight size={13}/><strong>{view === 'reader' ? 'ページを聴く' : activeList.name}</strong></div></header>
      <main>
        {view === 'reader' && <section className="url-section" aria-label="ページを開く"><form className="url-form" onSubmit={openUrl}><Link size={18}/><input type="text" aria-label="ページのURL" placeholder="聴きたいページのURLを貼り付けてください" value={url} onChange={e => setUrl(e.target.value)} required/><button className="primary" disabled={busy} type="submit">{busy ? <LoaderCircle size={16} className="spin"/> : null}{busy ? '読み込み中' : 'ページを開く'}<ArrowRight size={16}/></button></form><div className="url-hint"><span><ShieldCheck size={13}/>外部からの取得を許可したページに対応しています。<button onClick={() => setHelp(true)}>詳しく</button></span><button className="text-button" onClick={() => file.current?.click()}><Upload size={14}/>HTMLを取り込む</button></div></section>}
        {error && <div className="alert" role="alert"><CircleHelp size={18}/><span>{error}</span><button className="icon-button" onClick={() => setError('')} aria-label="エラーを閉じる"><X size={16}/></button></div>}
        {view === 'list' && <><div className="mobile-list-picker"><select aria-label="表示するリスト" value={activeList.id} onChange={e => setActiveId(e.target.value)}>{lists.map(l => <option key={l.id} value={l.id}>{l.name}（{l.items.length}）</option>)}</select><button aria-label="新しいリストを作る" onClick={() => setNewList(!newList)}><Plus size={19}/></button></div>{newList && <form className="mobile-create" onSubmit={e => { e.preventDefault(); if (!listName.trim()) return; const id = crypto.randomUUID(); setLists(ls => [...ls, { id, name: listName.trim(), items: [] }]); setActiveId(id); setListName(''); setNewList(false); }}><input aria-label="モバイルの新しいリスト名" placeholder="リスト名" maxLength={40} value={listName} onChange={e => setListName(e.target.value)}/><button className="primary">作成</button></form>}</>}
        <div className="workspace">
          <section className="reader-card">
            <div className="reader-toolbar"><div><span className="window-dots"><i/><i/><i/></span><FileText size={15}/><span>{view === 'reader' ? (page.url ? new URL(page.url).hostname : 'つんきくへ、ようこそ') : '聴くリスト'}</span></div>{view === 'reader' ? <span className="reader-mode">リーダー表示</span> : <button className="text-button" onClick={exportLists}><ArrowDownToLine size={14}/>書き出す</button>}</div>
            {view === 'reader' ? <><div className="extraction-bar"><label htmlFor="extraction-model">抽出モデル</label><select id="extraction-model" value={selectedModel.id} onChange={e => { stop(); setSelection(''); setModelState(state => ({ ...state, selectedId: e.target.value })); }}>{modelState.models.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select><button className="secondary" onClick={() => setModelEditorOpen(true)}>編集</button></div>{extraction.error && <p className="extraction-warning" role="status">{extraction.error}</p>}<div className="article-actions"><button className="primary" disabled={!extraction.text} onClick={() => speak([extraction.text])}><Play size={15}/>抽出した本文を聴く</button><button className="secondary" disabled={!extraction.text} onClick={() => addClip(extraction.text)}><Plus size={15}/>記事を保存</button></div><div className="click-hint"><MousePointer2 size={14}/><span>文章をクリックすると、その部分を読み上げます</span><span className="hint-tag">CLICK TO LISTEN</span></div><iframe ref={iframe} title="読み上げるページ" sandbox="allow-same-origin" srcDoc={page.srcdoc} onLoad={bindFrame}/></> : <div className="list-content"><div className="list-content-heading"><div><span className="eyebrow">YOUR LISTENING COLLECTION</span><h2>{activeList.name}</h2></div><button className="primary" disabled={!activeList.items.length || active} onClick={() => speak(activeList.items.map(i => i.text), activeList.items.map(i => i.id))}><Play size={15}/>すべて再生</button></div>{activeList.items.length ? activeList.items.map((item, index) => <div className={`clip-card ${playingId === item.id ? 'is-playing' : ''}`} key={item.id}><span className="clip-number">{String(index + 1).padStart(2, '0')}</span><div className="clip-body"><p className="clip-preview">{item.text}</p><small><FileText size={12}/>{item.title}</small>{item.url && <a href={/^https?:/.test(item.url) ? item.url : undefined} target="_blank" rel="noreferrer">元のページ<ExternalLink size={11}/></a>}<div className="clip-actions"><button onClick={() => speak([item.text], [item.id])}><Play size={13}/>聴く</button><button disabled={index === 0} aria-label={`${index + 1}番目を上へ`} onClick={() => moveClip(index, -1)}><ArrowUp size={14}/></button><button disabled={index === activeList.items.length - 1} aria-label={`${index + 1}番目を下へ`} onClick={() => moveClip(index, 1)}><ArrowDown size={14}/></button><button aria-label={`${index + 1}番目を削除`} onClick={() => { stop(); setLists(ls => ls.map(l => l.id === activeList.id ? { ...l, items: l.items.filter(i => i.id !== item.id) } : l)); }}><Trash2 size={14}/></button></div></div></div>) : <div className="empty-list"><ListMusic size={32}/><h3>気になる言葉を、ここに。</h3><p>ページで文章を選んで、リストに追加しましょう。</p><button className="secondary" onClick={() => setView('reader')}><ArrowLeft size={15}/>ページを聴く</button></div>}<div className="list-footer"><button className="text-button" onClick={() => jsonFile.current?.click()}><Upload size={13}/>リストを読み込む</button>{lists.length > 1 && <button className="text-button danger" onClick={() => { if (window.confirm(`「${activeList.name}」と中の文章を削除しますか？`)) { stop(); setLists(ls => ls.filter(l => l.id !== activeList.id)); setActiveId(lists.find(l => l.id !== activeList.id)!.id); } }}><Trash2 size={13}/>このリストを削除</button>}</div></div>}
          </section>
          {settingsOpen && <div className="sheet-backdrop" onClick={() => setSettingsOpen(false)}/>}<aside className={`inspector ${settingsOpen ? 'is-open' : ''}`} aria-label="読み上げ設定"><div className="sheet-handle"/><div className="inspector-heading"><Volume2 size={17}/><h2>聴く準備</h2><span className="tiny-label">LISTEN</span><button className="sheet-close icon-button" aria-label="設定を閉じる" onClick={() => setSettingsOpen(false)}><X size={18}/></button></div><div className="settings"><label htmlFor="voice">読み上げる声</label><div className="voice-options">{['mio', 'yamato'].map(v => <button key={v} className={voice === v ? 'active' : ''} onClick={() => { stop(); setVoice(v); }}><span className={`voice-avatar ${v}`}>{v === 'mio' ? 'm' : 'y'}</span><span>{v}<small>{v === 'mio' ? 'やわらかく、軽やか' : '穏やかで、落ち着いた'}</small></span>{voice === v && <Check size={13}/>}</button>)}</div><div className="speed-label"><label htmlFor="speed">再生スピード</label><span>{speed.toFixed(1)}<small>×</small></span></div><input id="speed" aria-label="再生スピード" type="range" min="0.6" max="1.6" step="0.1" value={speed} onChange={e => { stop(); setSpeed(Number(e.target.value)); }}/><div className="range-labels"><span>ゆっくり</span><span>はやく</span></div></div>
          <div className="selection-panel"><div className="section-line"><h3>選んだ文章</h3><span>{selection.length}文字</span></div>{selection ? <p className="selection-text">{selection}</p> : <div className="selection-empty"><MousePointer2 size={22}/><p>気になる文章を<br/>クリックしてみてください。</p></div>}<button className="primary full" disabled={!selection && !active} onClick={() => active ? stop() : speak([selection])}>{active ? <Square size={14}/> : <Play size={15}/>} {active ? '読み上げを停止' : 'この文章を聴く'}</button><label className="save-label" htmlFor="save-list">保存先のリスト</label><div className="select-wrapper"><ListMusic size={15}/><select id="save-list" value={activeList.id} onChange={e => setActiveId(e.target.value)}>{lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select><ChevronDown size={14}/></div><button className="secondary full" disabled={!selection} onClick={() => addClip()}><Plus size={16}/>リストに追加</button></div></aside>
        </div>
        {selection && view === 'reader' && <button className="mobile-selection" onClick={() => setSettingsOpen(true)}><Check size={14}/><span>選んだ文章をリストに保存</span><Plus size={16}/></button>}<div className="workspace-footer"><span><span className="status-dot"/>CHIBI-TTS + CHIBI-YOMI</span><span>{total}件の文章を保存済み</span></div>
      </main>
      <nav className="mobile-nav" aria-label="メインナビゲーション"><button className={view === 'reader' && !settingsOpen ? 'selected' : ''} onClick={() => { setSettingsOpen(false); setView('reader'); }}><BookOpen/>ページ</button><button className={view === 'list' && !settingsOpen ? 'selected' : ''} onClick={() => { setSettingsOpen(false); setView('list'); }}><ListMusic/>リスト<span className="sr-only">{total}件</span></button><button className={settingsOpen ? 'selected' : ''} onClick={() => setSettingsOpen(!settingsOpen)}><Volume2/>声・保存</button><button onClick={() => setHelp(true)}><CircleHelp/>使い方</button></nav>
      <footer className="player"><div className={`player-art ${active ? 'active' : ''}`}><Headphones size={22}/></div><div className="player-info"><span className="sr-only" role="status">{active ? statusLabel : '停止中'}</span><span>{voice} · {speed.toFixed(1)}×</span></div><div className={`waveform ${active ? 'active' : ''}`} aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ height: `${[7, 13, 21, 10, 26, 17, 32, 12][i % 8]}px`, animationDelay: `${i * .065}s` }}/>)}</div><button className="stop-button" disabled={!active} onClick={stop}><Square size={14} fill="currentColor"/>停止</button><span className="player-divider"/><Volume2 className="player-volume" size={18}/></footer>
    </div>
    <input ref={file} type="file" accept=".html,.htm,text/html" hidden onChange={e => { void importHtml(e.target.files?.[0]); e.target.value = ''; }}/>
    <input ref={jsonFile} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { if (f.size > 5_000_000) throw new Error(); const data = JSON.parse(await f.text()); if (!Array.isArray(data) || !data.length || data.some(l => typeof l.name !== 'string' || !Array.isArray(l.items) || l.items.some((i: Clip) => typeof i.text !== 'string' || typeof i.title !== 'string' || typeof i.url !== 'string'))) throw new Error(); setLists(ls => [...ls, ...data.map(l => ({ id: crypto.randomUUID(), name: l.name, items: l.items.map((i: Clip) => ({ ...i, id: crypto.randomUUID() })) }))]); setNotice('リストを読み込みました'); } catch { setError('リスト形式のJSONファイル（5 MB以下）を選んでください。'); } }}/>
    {modelEditorOpen && <ExtractionEditor model={selectedModel} sourceHtml={page.sourceHtml} pageUrl={page.url} pageTitle={page.title} canDelete={modelState.models.length > 1} onClose={() => setModelEditorOpen(false)} onSave={(model: ExtractionModel) => { stop(); setSelection(''); setModelState(state => ({ models: state.models.some(m => m.id === model.id) ? state.models.map(m => m.id === model.id ? model : m) : [...state.models, model], selectedId: model.id })); setModelEditorOpen(false); setNotice('抽出モデルを保存しました'); }} onDelete={id => { stop(); setSelection(''); setModelState(state => { const models = state.models.filter(m => m.id !== id); return { models, selectedId: models[0].id }; }); setModelEditorOpen(false); }}/>} 
    {notice && <div className="toast" role="status"><Check size={16}/>{notice}</div>}
    {help && <div className="modal-backdrop" onClick={() => setHelp(false)}><section className="help-modal" role="dialog" aria-modal="true" aria-label="使い方" onClick={e => e.stopPropagation()}><button className="modal-close icon-button" autoFocus aria-label="使い方を閉じる" onClick={() => setHelp(false)}><X size={20}/></button><div className="eyebrow">HELLO, TSUNKIKU.</div><h2>つついて、聴く。</h2><p>URLを開くかHTMLを取り込み、「抽出した本文を聴く」で記事を最後まで連続再生。「記事を保存」で抽出した文章をひとつの項目として保存できます。「抽出モデル」の編集から、対象・除外するCSSセレクターと外部リンクの読み方を設定できます。mainがないページでは、対象に一致するモデルを選んでください。文章をクリックすると、その部分だけを聴けます。</p><h3>開けるページについて</h3><p>URL取得には相手サイトのCORS許可が必要です。取得できないときは、そのページをブラウザの「ページを別名で保存」でHTMLにして取り込んでください。JavaScriptで生成される内容や元のレイアウトは再現しません。</p><h3>ブラウザの中で、読み上げます</h3><p>chibi-tts / chibi-yomiのモデルを初回にHugging Faceから約10 MB取得します。以後モデルはブラウザにキャッシュされます。WebAssembly SIMD対応のブラウザとHTTPS環境（開発時はlocalhost）が必要です。</p><p>URLの取得先には通信が発生します。表示時はページ内のスクリプト・フォーム・外部リソースを無効化しています。保存リストは端末間で同期されません。大切なリストは書き出して保管してください。</p><button className="primary full" onClick={() => setHelp(false)}>はじめる<ArrowRight size={16}/></button></section></div>}
  </div>;
}
