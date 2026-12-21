import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { extractText, validateModel, type ExtractionModel } from './extraction';

export type ExtractionEditorProps = {
  model: ExtractionModel;
  sourceHtml: string;
  pageUrl: string;
  pageTitle: string;
  canDelete: boolean;
  onSave: (model: ExtractionModel) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};
export function ExtractionEditor({ model, sourceHtml, pageUrl, pageTitle, canDelete, onSave, onDelete, onClose }: ExtractionEditorProps) {
  const [draft, setDraft] = useState({ ...model });
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useMemo(() => extractText(sourceHtml, pageUrl, pageTitle, draft), [sourceHtml, pageUrl, pageTitle, draft]);
  const invalid = validateModel(draft);
  const update = (patch: Partial<ExtractionModel>) => setDraft(m => ({ ...m, ...patch }));
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="extraction-editor" onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <form onSubmit={e => { e.preventDefault(); if (!invalid) onSave({ ...draft, name: draft.name.trim() }); }}>
      <header className="editor-heading"><h2>抽出モデルを編集</h2><button type="button" className="icon-button" aria-label="モデル編集を閉じる" onClick={onClose}><X size={20}/></button></header>
      <div className="editor-scroll">
        <div className="editor-form">
          <div className="editor-name"><label>モデル名<input autoFocus maxLength={60} value={draft.name} onChange={e => update({ name: e.target.value })}/></label><button type="button" className="secondary" onClick={() => setDraft({ ...draft, id: crypto.randomUUID(), name: '新しいモデル' })}><Plus size={15}/>複製して新規</button></div>
          <label>抽出方法<select value={draft.mode} onChange={e => update({ mode: e.target.value as ExtractionModel['mode'] })}><option value="selector">CSSセレクターで指定</option><option value="auto">記事を自動抽出</option></select></label>
          {draft.mode === 'selector' && <label>対象のCSSセレクター<input value={draft.selector} placeholder="main / #main / .entry-content" onChange={e => update({ selector: e.target.value })}/></label>}
          <label>除外するCSSセレクター<input value={draft.exclude} placeholder="nav, aside, footer, .comments" onChange={e => update({ exclude: e.target.value })}/></label>
          <label className="editor-checkbox"><input type="checkbox" checked={draft.includeTitle} onChange={e => update({ includeTitle: e.target.checked })}/>範囲外の記事タイトルも先頭に追加する</label>
          <label>外部リンクの読み方<select value={draft.externalLinks} onChange={e => update({ externalLinks: e.target.value as ExtractionModel['externalLinks'] })}><option value="domain">ドメインの案内に置き換える</option><option value="text">リンクの表示テキストを読む</option><option value="omit">読み飛ばす</option></select></label>
          {draft.externalLinks === 'domain' && <label>置き換える文章<input maxLength={200} value={draft.linkTemplate} onChange={e => update({ linkTemplate: e.target.value })}/><small>{'{domain}'} にリンク先のホスト名が入ります。別のホストを外部リンクとして扱います。</small></label>}
          {!pageUrl && <p className="editor-note">HTML取り込み時は、絶対URLのリンクを外部リンクとして扱います。相対URLは表示テキストを読みます。</p>}
          {invalid && <p className="editor-error" role="alert">{invalid}</p>}
        </div>
        <section className="editor-preview"><div><h3>抽出結果</h3><span>{preview.matched}要素 · {preview.text.length}文字</span></div>{preview.error && !invalid && <p className="editor-error">{preview.error}</p>}<textarea aria-label="抽出結果" readOnly value={preview.text} placeholder="現在のページから抽出したテキストが表示されます。"/></section>
      </div>
      <footer className="editor-actions">{draft.id === model.id && canDelete && <button type="button" className="text-button danger" onClick={() => onDelete(draft.id)}><Trash2 size={14}/>削除</button>}<button type="button" className="secondary" onClick={onClose}>キャンセル</button><button type="submit" className="primary" disabled={!!invalid}>保存して適用</button></footer>
    </form>
  </dialog>;
}
