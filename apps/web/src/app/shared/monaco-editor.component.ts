import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  output,
  viewChild,
} from '@angular/core';
import type * as Monaco from 'monaco-editor';

declare global {
  interface Window {
    require: {
      config(opts: { paths: Record<string, string> }): void;
      (deps: string[], callback: () => void): void;
    };
    monaco: typeof Monaco;
  }
}

const MONACO_LANGUAGE: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  typescript: 'typescript',
  cpp: 'cpp',
  java: 'java',
};

let monacoLoadPromise: Promise<typeof Monaco> | null = null;

/** Loads Monaco via its classic AMD loader from /assets/monaco/vs — avoids bundling its CSS/font assets through esbuild. */
function loadMonaco(): Promise<typeof Monaco> {
  if (monacoLoadPromise) return monacoLoadPromise;
  monacoLoadPromise = new Promise((resolve) => {
    if (window.monaco) {
      registerKeywordCompletions(window.monaco);
      resolve(window.monaco);
      return;
    }
    const script = document.createElement('script');
    script.src = '/assets/monaco/vs/loader.js';
    script.onload = () => {
      window.require.config({ paths: { vs: '/assets/monaco/vs' } });
      window.require(['vs/editor/editor.main'], () => {
        registerKeywordCompletions(window.monaco);
        resolve(window.monaco);
      });
    };
    document.body.appendChild(script);
  });
  return monacoLoadPromise;
}

/**
 * Monaco's bundled JS/TS language service already provides real keyword completion.
 * Its "basic" languages (python, cpp, java) ship only a syntax-highlighting tokenizer with no
 * completion provider at all, so typing "i" suggests nothing there. This registers a plain
 * keyword list per language to close that gap — not full IntelliSense, just keyword completion.
 */
const KEYWORD_SUGGESTIONS: Record<string, string[]> = {
  python: [
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del', 'elif',
    'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import', 'in', 'is',
    'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while',
    'with', 'yield', 'print', 'len', 'range', 'str', 'int', 'float', 'list', 'dict', 'set', 'tuple',
  ],
  cpp: [
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return', 'class',
    'struct', 'public', 'private', 'protected', 'virtual', 'static', 'const', 'int', 'float',
    'double', 'char', 'bool', 'void', 'include', 'namespace', 'using', 'std', 'cout', 'cin', 'endl',
    'new', 'delete', 'template', 'typename',
  ],
  java: [
    'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return', 'class',
    'interface', 'extends', 'implements', 'public', 'private', 'protected', 'static', 'final',
    'void', 'int', 'double', 'float', 'boolean', 'char', 'String', 'new', 'import', 'package',
    'System', 'out', 'println', 'try', 'catch', 'finally', 'throw', 'throws',
  ],
};

let keywordCompletionsRegistered = false;

function registerKeywordCompletions(monaco: typeof Monaco): void {
  if (keywordCompletionsRegistered) return;
  keywordCompletionsRegistered = true;
  for (const [language, keywords] of Object.entries(KEYWORD_SUGGESTIONS)) {
    monaco.languages.registerCompletionItemProvider(language, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        return {
          suggestions: keywords.map((keyword) => ({
            label: keyword,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: keyword,
            range,
          })),
        };
      },
    });
  }
}

@Component({
  selector: 'app-monaco-editor',
  template: `<div #host class="w-full h-full min-h-0"></div>`,
})
export class MonacoEditorComponent implements AfterViewInit, OnDestroy {
  private host = viewChild.required<ElementRef<HTMLDivElement>>('host');

  code = input('');
  language = input<string>('python');
  readOnly = input(false);
  codeChange = output<string>();
  /** Fired when a paste inserts more than a few characters at once — used by assessment integrity tracking. */
  largePaste = output<number>();

  private editor: Monaco.editor.IStandaloneCodeEditor | null = null;
  private applyingExternalChange = false;

  constructor() {
    effect(() => {
      const value = this.code();
      if (this.editor && !this.applyingExternalChange && this.editor.getValue() !== value) {
        this.editor.setValue(value);
      }
    });
    effect(() => {
      const lang = MONACO_LANGUAGE[this.language()] ?? 'plaintext';
      const model = this.editor?.getModel();
      if (model) window.monaco.editor.setModelLanguage(model, lang);
    });
  }

  async ngAfterViewInit(): Promise<void> {
    const monaco = await loadMonaco();
    this.editor = monaco.editor.create(this.host().nativeElement, {
      value: this.code(),
      language: MONACO_LANGUAGE[this.language()] ?? 'plaintext',
      theme: 'vs-dark',
      readOnly: this.readOnly(),
      minimap: { enabled: false },
      fontSize: 13,
      fontFamily: "'Rubik', ui-monospace, monospace",
      automaticLayout: true,
      scrollBeyondLastLine: false,
    });
    this.editor.onDidChangeModelContent(() => {
      this.applyingExternalChange = true;
      this.codeChange.emit(this.editor!.getValue());
      this.applyingExternalChange = false;
    });
    this.editor.onDidPaste((e) => {
      const pasted = this.editor!.getModel()?.getValueInRange(e.range).length ?? 0;
      if (pasted > 40) this.largePaste.emit(pasted);
    });
  }

  ngOnDestroy(): void {
    this.editor?.dispose();
  }
}
