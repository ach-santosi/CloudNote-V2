import React, { useEffect, useRef, useState } from 'react';
import { EditorView } from '@codemirror/view';
import {
  SearchQuery,
  setSearchQuery,
  findNext,
  findPrevious,
  replaceNext,
  replaceAll,
} from '@codemirror/search';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Search,
  X,
} from 'lucide-react';

interface SearchReplaceModalProps {
  open: boolean;
  getView: () => EditorView | undefined;
  onClose: () => void;
}

function countRegexMatches(
  docText: string,
  search: string,
  opts: { caseSensitive: boolean; wholeWord: boolean; regexp: boolean }
): { count: number; error?: string } {
  if (!search) return { count: 0 };

  let pattern = opts.regexp
    ? search
    : search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  if (opts.wholeWord) pattern = `\\b(?:${pattern})\\b`;

  try {
    const flags = 'g' + (opts.caseSensitive ? '' : 'i');
    const re = new RegExp(pattern, flags);
    let count = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(docText)) !== null) {
      count++;
      if (match.index === re.lastIndex) re.lastIndex++;
      if (count >= 5000) break;
    }
    return { count };
  } catch {
    return { count: 0, error: 'Pola regex tidak valid' };
  }
}

export const SearchReplaceModal: React.FC<SearchReplaceModalProps> = ({
  open,
  getView,
  onClose,
}) => {
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(true);
  const [wholeWord, setWholeWord] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmReplaceAll, setConfirmReplaceAll] = useState(false);
  const [notice, setNotice] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const getViewRef = useRef(getView);
  const onCloseRef = useRef(onClose);
  getViewRef.current = getView;
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const view = getViewRef.current();
    let initialSearch = '';
    if (view) {
      const selection = view.state.selection.main;
      if (selection.from !== selection.to) {
        const selectedText = view.state.sliceDoc(selection.from, selection.to);
        if (selectedText && !selectedText.includes('\n')) initialSearch = selectedText;
      }
    }

    setSearchText(initialSearch);
    setReplaceText('');
    setCaseSensitive(true);
    setWholeWord(false);
    setRegexp(false);
    setConfirmReplaceAll(false);
    setNotice('');

    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 40);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const view = getViewRef.current();
    if (!view) return;

    const query = new SearchQuery({
      search: searchText,
      caseSensitive,
      literal: !regexp,
      regexp,
      wholeWord,
      replace: '',
    });
    view.dispatch({ effects: setSearchQuery.of(query) });
    setConfirmReplaceAll(false);
    setNotice('');

    if (!searchText) {
      setMatchCount(0);
      setErrorMsg('');
      return;
    }
    if (!query.valid) {
      setMatchCount(0);
      setErrorMsg('Pola regex tidak valid');
      return;
    }

    const result = countRegexMatches(view.state.doc.toString(), searchText, {
      caseSensitive,
      wholeWord,
      regexp,
    });
    setMatchCount(result.count);
    setErrorMsg(result.error || '');
  }, [open, searchText, caseSensitive, wholeWord, regexp]);

  const applyQuery = (withReplace: boolean) => {
    const view = getViewRef.current();
    if (!view) return null;
    const query = new SearchQuery({
      search: searchText,
      caseSensitive,
      literal: !regexp,
      regexp,
      wholeWord,
      replace: withReplace ? replaceText : '',
    });
    view.dispatch({ effects: setSearchQuery.of(query) });
    return view;
  };

  const recount = () => {
    const view = getViewRef.current();
    if (!view) return;
    const result = countRegexMatches(view.state.doc.toString(), searchText, {
      caseSensitive,
      wholeWord,
      regexp,
    });
    setMatchCount(result.count);
    setErrorMsg(result.error || '');
  };

  const handleNext = () => {
    const view = applyQuery(false);
    if (view) findNext(view);
  };

  const handlePrev = () => {
    const view = applyQuery(false);
    if (view) findPrevious(view);
  };

  const handleReplaceOne = () => {
    const view = applyQuery(true);
    if (!view || matchCount === 0) return;
    replaceNext(view);
    recount();
    setNotice('Kecocokan berhasil diganti.');
    setConfirmReplaceAll(false);
  };

  const handleReplaceAll = () => {
    if (matchCount === 0) return;
    if (!confirmReplaceAll) {
      setConfirmReplaceAll(true);
      return;
    }
    const view = applyQuery(true);
    if (!view) return;
    const replaced = matchCount;
    replaceAll(view);
    recount();
    setConfirmReplaceAll(false);
    setNotice(`${replaced} kecocokan berhasil diganti.`);
  };

  if (!open) return null;

  const optionClass =
    'inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs transition-colors ' +
    'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.06]';
  const checkedOptionClass = 'bg-slate-100 text-slate-900 dark:bg-white/[0.09] dark:text-white';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[3px] sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-replace-title"
        className="w-full max-w-[540px] overflow-hidden rounded-2xl border border-slate-200/80 bg-white text-slate-900 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.45)] dark:border-white/[0.09] dark:bg-[#171B22] dark:text-slate-100"
      >
        <header className="flex items-start justify-between border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.07] sm:px-6">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
            </div>
            <div>
              <h2 id="search-replace-title" className="text-[15px] font-semibold tracking-tight">
                Cari &amp; Ganti
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Temukan teks dan ubah di dokumen aktif.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Cari dan Ganti"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.07] dark:hover:text-white"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>

        <div className="space-y-5 px-5 py-5 sm:px-6">
          <div className="space-y-3">
            <div>
              <label htmlFor="search-text" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Cari
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="search-text"
                  ref={inputRef}
                  type="text"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      handleNext();
                    }
                  }}
                  placeholder="Ketik teks yang ingin ditemukan"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/80 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-white/[0.09] dark:bg-[#10141B] dark:focus:border-blue-400 dark:focus:bg-[#10141B] dark:focus:ring-blue-400/10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="replace-text" className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Ganti dengan
              </label>
              <input
                id="replace-text"
                type="text"
                value={replaceText}
                onChange={(event) => {
                  setReplaceText(event.target.value);
                  setConfirmReplaceAll(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') handleReplaceOne();
                }}
                placeholder="Masukkan teks pengganti"
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-500/10 dark:border-white/[0.09] dark:bg-[#10141B] dark:focus:border-blue-400 dark:focus:bg-[#10141B] dark:focus:ring-blue-400/10"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-50 p-1 dark:bg-[#10141B]">
            <label className={`${optionClass} ${caseSensitive ? checkedOptionClass : ''}`}>
              <input type="checkbox" checked={caseSensitive} onChange={(event) => setCaseSensitive(event.target.checked)} className="sr-only" />
              <span className="flex h-4 w-4 items-center justify-center rounded border border-current/30 text-[10px] font-semibold">Aa</span>
              Match case
            </label>
            <label className={`${optionClass} ${wholeWord ? checkedOptionClass : ''}`}>
              <input type="checkbox" checked={wholeWord} onChange={(event) => setWholeWord(event.target.checked)} className="sr-only" />
              <span className={`h-2 w-2 rounded-full border ${wholeWord ? 'border-blue-500 bg-blue-500' : 'border-current/40'}`} />
              Kata utuh
            </label>
            <label className={`${optionClass} ${regexp ? checkedOptionClass : ''}`}>
              <input type="checkbox" checked={regexp} onChange={(event) => setRegexp(event.target.checked)} className="sr-only" />
              <span className="font-mono text-[11px]">.*</span>
              Regex
            </label>
          </div>

          <div className="flex min-h-7 items-center justify-between gap-3 text-xs">
            <div aria-live="polite" className={errorMsg ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}>
              {errorMsg || (searchText ? `${matchCount.toLocaleString('id-ID')} kecocokan ditemukan` : 'Masukkan kata atau frasa untuk mulai mencari')}
            </div>
            {searchText && !errorMsg && (
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-600 dark:bg-white/[0.07] dark:text-slate-300">
                {matchCount > 0 ? 'Siap dicari' : 'Tidak ditemukan'}
              </span>
            )}
          </div>

          {!caseSensitive && searchText && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/[0.07] dark:text-amber-200">
              Pencarian tidak membedakan huruf besar dan kecil. Contohnya, “mono” juga cocok dengan “Mono”.
            </div>
          )}

          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/[0.07] dark:text-emerald-300">
              <Check className="h-4 w-4 shrink-0" />
              {notice}
            </div>
          )}

          {confirmReplaceAll && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-400/20 dark:bg-rose-400/[0.06]">
              <p className="text-sm font-medium text-rose-800 dark:text-rose-200">
                Ganti semua {matchCount.toLocaleString('id-ID')} kecocokan?
              </p>
              <p className="mt-1 text-xs text-rose-700/80 dark:text-rose-200/70">
                Perubahan akan diterapkan langsung pada dokumen aktif.
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmReplaceAll(false)} className="min-h-10 rounded-lg px-3 text-xs font-medium text-slate-600 transition hover:bg-black/[0.05] dark:text-slate-300 dark:hover:bg-white/[0.07]">
                  Batal
                </button>
                <button type="button" onClick={handleReplaceAll} className="min-h-10 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white transition hover:bg-rose-500">
                  Ya, ganti semua
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200/80 pt-4 dark:border-white/[0.07] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              <button type="button" onClick={handlePrev} disabled={!searchText || !!errorMsg || matchCount === 0} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.06] sm:flex-none">
                <ArrowUp className="h-3.5 w-3.5" /> Sebelumnya
              </button>
              <button type="button" onClick={handleNext} disabled={!searchText || !!errorMsg || matchCount === 0} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.06] sm:flex-none">
                <ArrowDown className="h-3.5 w-3.5" /> Berikutnya
              </button>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={handleReplaceOne} disabled={!searchText || !!errorMsg || matchCount === 0} className="min-h-10 flex-1 rounded-xl border border-slate-200 px-4 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.06] sm:flex-none">
                Ganti
              </button>
              <button type="button" onClick={handleReplaceAll} disabled={!searchText || !!errorMsg || matchCount === 0} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40 sm:flex-none">
                Ganti Semua <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
