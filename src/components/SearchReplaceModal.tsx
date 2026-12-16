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

  if (opts.wholeWord) {
    pattern = `\\b(?:${pattern})\\b`;
  }

  try {
    const flags = 'g' + (opts.caseSensitive ? '' : 'i');
    const re = new RegExp(pattern, flags);
    let count = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(docText)) !== null) {
      count++;
      if (m.index === re.lastIndex) re.lastIndex++;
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
  getViewRef.current = getView;

  // Reset saat modal dibuka
  useEffect(() => {
    if (!open) return;

    const view = getViewRef.current();
    let initialSearch = '';

    if (view) {
      const sel = view.state.selection.main;
      if (sel.from !== sel.to) {
        const text = view.state.sliceDoc(sel.from, sel.to);
        if (text && !text.includes('\n')) initialSearch = text;
      }
    }

    setSearchText(initialSearch);
    setReplaceText('');
    setCaseSensitive(true); // default: peka huruf besar/kecil
    setWholeWord(false);
    setRegexp(false);
    setConfirmReplaceAll(false);
    setNotice('');

    setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  // Sinkronisasi query ke CodeMirror & hitung kecocokan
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

    const res = countRegexMatches(view.state.doc.toString(), searchText, {
      caseSensitive,
      wholeWord,
      regexp,
    });

    setMatchCount(res.count);
    setErrorMsg(res.error || '');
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

    const res = countRegexMatches(view.state.doc.toString(), searchText, {
      caseSensitive,
      wholeWord,
      regexp,
    });
    setMatchCount(res.count);
    setErrorMsg(res.error || '');
  };

  const handleNext = () => {
    const view = applyQuery(true);
    if (!view) return;
    findNext(view);
  };

  const handlePrev = () => {
    const view = applyQuery(true);
    if (!view) return;
    findPrevious(view);
  };

  const handleReplaceOne = () => {
    const view = applyQuery(true);
    if (!view || matchCount === 0) return;
    replaceNext(view);
    recount();
    setNotice('1 kecocokan diganti.');
    setConfirmReplaceAll(false);
  };

  const handleReplaceAllRequest = () => {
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
    setNotice(`${replaced} kecocokan diganti.`);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl p-4 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold">Cari &amp; Ganti</h2>
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-sm"
          >
            Tutup ×
          </button>
        </div>

        <div className="space-y-2">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Cari</label>
            <input
              ref={inputRef}
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Teks yang dicari..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Ganti dengan</label>
            <input
              type="text"
              value={replaceText}
              onChange={(e) => {
                setReplaceText(e.target.value);
                setConfirmReplaceAll(false);
              }}
              placeholder="Teks pengganti..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-1 text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
              <span>Match case (huruf besar/kecil)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={wholeWord}
                onChange={(e) => setWholeWord(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
              <span>Kata utuh</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={regexp}
                onChange={(e) => setRegexp(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
              <span>Regex</span>
            </label>
          </div>

          <div className="text-xs pt-1 min-h-[1.5rem]">
            {errorMsg ? (
              <span className="text-red-400">{errorMsg}</span>
            ) : searchText ? (
              <span className="text-emerald-400">
                {matchCount} kecocokan
                {!caseSensitive ? ' (case-insensitive)' : ''}
              </span>
            ) : (
              <span className="text-slate-500">Masukkan teks pencarian</span>
            )}
          </div>

          {!caseSensitive && searchText && (
            <div className="rounded-lg border border-amber-600/60 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
              Peringatan: <b>Match case</b> tidak dicentang. Huruf besar dan kecil
              dianggap sama, sehingga <code>mono</code> juga cocok dengan{' '}
              <code>Mono</code>. Centang <b>Match case</b> bila ingin membedakannya.
            </div>
          )}

          {notice && (
            <div className="rounded-lg border border-emerald-700 bg-emerald-950/70 px-3 py-2 text-xs text-emerald-200">
              {notice}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handlePrev}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm"
            >
              Berikutnya
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleReplaceOne}
              disabled={matchCount === 0}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sm"
            >
              Ganti
            </button>
            <button
              type="button"
              onClick={handleReplaceAllRequest}
              disabled={matchCount === 0}
              className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white text-sm font-medium"
            >
              Ganti Semua
            </button>
          </div>

          {confirmReplaceAll && (
            <div className="rounded-lg border border-red-600/70 bg-red-950/70 p-3 text-xs text-red-100 space-y-2">
              <div className="font-semibold">
                Yakin mengganti {matchCount} kecocokan?
              </div>

              {!caseSensitive && (
                <div className="text-amber-200">
                  Match case nonaktif — huruf besar/kecil yang berbeda akan ikut
                  terganti.
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmReplaceAll(false)}
                  className="px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleReplaceAllRequest}
                  className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                >
                  Ya, Ganti Semua
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
