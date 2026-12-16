import { RefObject } from 'react';
import type { ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { openSearchPanel } from '@codemirror/search';
import { undo, redo } from '@codemirror/commands';
import type { NoteTab } from '../types';

export function useEditorActions(editorRef: RefObject<ReactCodeMirrorRef>) {
  const getView = () => editorRef.current?.view;

  const handleOpenSearch = () => {
    const view = getView();
    if (view) {
      view.focus();
      openSearchPanel(view);
    }
  };

  const handleUndo = () => {
    const view = getView();
    if (view) undo(view);
  };

  const handleRedo = () => {
    const view = getView();
    if (view) redo(view);
  };

  const handleInsertText = (text: string, cursorOffset = 0) => {
    const view = getView();
    if (!view) return;
    view.focus();
    const { from, to } = view.state.selection.main;
    view.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length + cursorOffset },
    });
  };

  const handleTransformCase = (type: 'upper' | 'lower' | 'title') => {
    const view = getView();
    if (!view) return;
    const { from, to } = view.state.selection.main;
    if (from === to) return;
    const selectedText = view.state.sliceDoc(from, to);

    let transformed = selectedText;
    if (type === 'upper') transformed = selectedText.toUpperCase();
    if (type === 'lower') transformed = selectedText.toLowerCase();
    if (type === 'title') {
      transformed = selectedText.replace(
        /\w\S*/g,
        (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
      );
    }

    view.dispatch({
      changes: { from, to, insert: transformed },
      selection: { anchor: from, head: from + transformed.length },
    });
  };

  const handleExportFile = (activeTab: NoteTab | undefined) => {
    if (!activeTab) return;
    const blob = new Blob([activeTab.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeTab.title || 'note.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return {
    getView,
    handleOpenSearch,
    handleUndo,
    handleRedo,
    handleInsertText,
    handleTransformCase,
    handleExportFile,
  };
}
