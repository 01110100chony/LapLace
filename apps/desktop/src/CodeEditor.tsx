import { t as tr } from "./locale/index.ts";
import { useLayoutEffect, useRef, useState } from "react";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  keymap,
  rectangularSelection,
  highlightSpecialChars,
} from "@codemirror/view";
import {
  historyField,
  history,
  historyKeymap,
  defaultKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  syntaxHighlighting,
  indentOnInput,
} from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
  search,
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  gotoLine,
} from "@codemirror/search";
import { tags as t } from "@lezer/highlight";
import { VisualIcon } from "./VisualIcon";

function syntax(path: string): [string, () => Promise<Extension>] {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (/^[cm]?[jt]sx?$/.test(ext)) {
    const typescript = ext.includes("ts");
    return [
      typescript ? "TypeScript" : "JavaScript",
      async () =>
        (await import("@codemirror/lang-javascript")).javascript({
          typescript,
          jsx: ext.endsWith("x"),
        }),
    ];
  }
  switch (ext) {
    case "json":
      return [
        "JSON",
        async () => (await import("@codemirror/lang-json")).json(),
      ];
    case "css":
      return ["CSS", async () => (await import("@codemirror/lang-css")).css()];
    case "htm":
    case "html":
      return [
        "HTML",
        async () => (await import("@codemirror/lang-html")).html(),
      ];
    case "md":
    case "markdown":
      return [
        "Markdown",
        async () => (await import("@codemirror/lang-markdown")).markdown(),
      ];
    case "py":
      return [
        "Python",
        async () => (await import("@codemirror/lang-python")).python(),
      ];
    case "rs":
      return [
        "Rust",
        async () => (await import("@codemirror/lang-rust")).rust(),
      ];
    default:
      return [tr("Texto"), async () => []];
  }
}

const highlight = HighlightStyle.define([
  {
    tag: [t.keyword, t.operatorKeyword, t.modifier, t.tagName],
    color: "var(--graph-task)",
  },
  { tag: [t.string, t.regexp, t.attributeValue, t.url], color: "var(--green)" },
  {
    tag: [t.number, t.bool, t.null, t.constant(t.name)],
    color: "var(--accent)",
  },
  {
    tag: [t.className, t.typeName, t.namespace, t.attributeName],
    color: "var(--graph-source)",
  },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.heading],
    color: "var(--yellow)",
    fontWeight: "600",
  },
  { tag: [t.propertyName, t.labelName], color: "var(--graph-record)" },
  { tag: t.comment, color: "var(--dim)", fontStyle: "italic" },
  { tag: t.invalid, color: "var(--red)" },
]);

const theme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "14px",
    color: "var(--text)",
    background: "var(--bg)",
  },
  "&.cm-focused": { outline: "none", boxShadow: "inset 2px 0 var(--accent)" },
  ".cm-scroller": {
    fontFamily: "var(--mono)",
    lineHeight: "1.7",
    overflow: "auto",
  },
  ".cm-content": { caretColor: "var(--accent)", paddingBlock: "12px 40px" },
  ".cm-line": { paddingInline: "14px" },
  ".cm-cursor": { borderLeft: "2px solid var(--accent)" },
  ".cm-gutters": {
    background: "var(--bg)",
    color: "var(--dim)",
    borderRight: "1px solid var(--rule)",
    fontSize: "12px",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "4ch",
    paddingInline: "10px 6px",
  },
  ".cm-activeLineGutter": { color: "var(--accent)", background: "var(--soft)" },
  ".cm-activeLine": {
    background: "color-mix(in srgb,var(--accent) 6%,transparent)",
  },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection":
    { background: "color-mix(in srgb,var(--graph-task) 30%,transparent)" },
  ".cm-searchMatch, .cm-selectionMatch,.cm-matchingBracket": {
    background: "color-mix(in srgb,var(--yellow) 25%,transparent)",
    outline: "1px solid var(--yellow)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    background: "var(--accent)",
    color: "var(--ink)",
  },
  ".cm-panels, .cm-tooltip": {
    background: "var(--panel)",
    color: "var(--text)",
    borderColor: "var(--rule)",
    font: "13px var(--sans)",
  },
  ".cm-panel.cm-search, .cm-panel.cm-gotoLine": {
    padding: "8px 30px 8px 10px",
    lineHeight: "2.6",
  },
  ".cm-panel.cm-search label": { fontSize: "13px", whiteSpace: "normal" },
  ".cm-textfield, .cm-button": {
    font: "inherit",
    color: "inherit",
    background: "var(--side)",
    border: "1px solid var(--control-rule)",
    borderRadius: "6px",
    padding: "6px 8px",
    maxWidth: "95%",
    boxSizing: "border-box",
    textTransform: "none",
    lineHeight: "1.2",
  },
  ".cm-button:hover": { background: "var(--raised)", cursor: "pointer" },
  ".cm-panel button[name=close]": { color: "var(--text)", cursor: "pointer" },
  ".cm-panel :focus-visible": { outline: "2px solid var(--focus)" },
  input: { accentColor: "var(--accent)" },
});

const phrases = EditorState.phrases.of({
  Find: tr("Buscar"),
  Replace: tr("Substituir"),
  next: tr("próximo"),
  previous: "anterior",
  all: "todos",
  "match case": tr("Maiúsculas"),
  "by word": tr("Palavra inteira"),
  regexp: "Regex",
  replace: "substituir",
  "replace all": tr("substituir tudo"),
  close: tr("Fechar"),
  "Go to line": tr("Ir para linha"),
  go: "Ir",
  "Fold line": tr("Recolher linha"),
  "Unfold line": tr("Expandir linha"),
  "current match": tr("resultado atual"),
  "on line": tr("na linha"),
  "Control character": tr("Caractere de controle"),
});
const permission = new Compartment();
const language = new Compartment();

// These objects are scoped to the open tabs of a single verified checkout.
// Only paths go into preferences. Undo data never leaves this window.
export type EditorSession = {
  revision: string;
  state: unknown;
  top: number;
  left: number;
};
const fields = { history: historyField };
type Props = {
  sessions: Map<string, EditorSession>;
  revision: string;
  path: string;
  text: string;
  readOnly: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
  onSelection: (first: number, last: number, text: string) => void;
};

export default function CodeEditor(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const current = useRef(props);
  const [position, setPosition] = useState({ line: 1, column: 1 });
  const [plain, setPlain] = useState(false);
  useLayoutEffect(() => {
    current.current = props;
  });
  useLayoutEffect(() => {
    const host = container.current!;
    // Style-mod uses a constructable stylesheet in a shadow root under the desktop CSP.
    const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    const { text, path, readOnly } = current.current;
    const { sessions, revision } = current.current;
    const cached = sessions.get(path);
    function report(state: EditorState) {
      const { from, to } = state.selection.main;
      current.current.onSelection(
        state.doc.lineAt(from).number,
        state.doc.lineAt(Math.max(from, to - 1)).number,
        state.sliceDoc(from, Math.min(to, from + 800)),
      );
    }
    const extensions = [
      theme,
      phrases,
      syntaxHighlighting(highlight),
      language.of([]),
      permission.of(EditorState.readOnly.of(readOnly)),
      EditorView.contentAttributes.of({
        "aria-label": tr("Editor de") + " " + path,
        spellcheck: "false",
        autocorrect: "off",
        autocapitalize: "off",
      }),
      lineNumbers(),
      highlightActiveLineGutter(),
      foldGutter(),
      highlightActiveLine(),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      rectangularSelection(),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      search({ top: true }),
      highlightSelectionMatches(),
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            current.current.onSave();
            return true;
          },
        },
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
        ...foldKeymap,
        indentWithTab,
      ]),
      EditorView.updateListener.of(({ docChanged, selectionSet, state }) => {
        if (docChanged) current.current.onChange(state.doc.toString());
        if (docChanged || selectionSet) {
          report(state);
          const offset = state.selection.main.head,
            line = state.doc.lineAt(offset);
          setPosition({ line: line.number, column: offset - line.from + 1 });
        }
      }),
    ];
    const restored =
      cached?.revision === revision
        ? EditorState.fromJSON(cached.state, { extensions }, fields)
        : null;
    const state =
      restored && restored.doc.toString() === text
        ? restored
        : EditorState.create({ doc: text, extensions });
    const view = new EditorView({ root, parent: root, state });
    if (cached && state === restored) {
      report(state);
      view.scrollDOM.scrollTo(cached.left, cached.top);
      const offset = state.selection.main.head,
        line = state.doc.lineAt(offset);
      setPosition({ line: line.number, column: offset - line.from + 1 });
    }
    editor.current = view;
    void syntax(path)[1]().then(
      (extension) => {
        if (editor.current === view)
          view.dispatch({ effects: language.reconfigure(extension) });
      },
      () => {
        if (editor.current === view) setPlain(true);
      },
    );
    view.focus();
    return () => {
      sessions.set(path, {
        revision: current.current.revision,
        state: view.state.toJSON(fields),
        top: view.scrollDOM.scrollTop,
        left: view.scrollDOM.scrollLeft,
      });
      editor.current = null;
      view.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    const view = editor.current;
    if (view && view.state.readOnly !== props.readOnly)
      view.dispatch({
        effects: permission.reconfigure(
          EditorState.readOnly.of(props.readOnly),
        ),
      });
  }, [props.readOnly]);
  return (
    <div className="code-workspace">
      <div className="code-surface" ref={container} />
      <div className="code-status">
        <button
          type="button"
          title={tr("Ir para linha (Ctrl+G)")}
          onClick={() => editor.current && gotoLine(editor.current)}
        >
          Ln {position.line}, Col {position.column}
        </button>
        <span>UTF-8</span>
        <span>{plain ? tr("Texto") : syntax(props.path)[0]}</span>
        <button
          type="button"
          title={tr("Buscar e substituir (Ctrl+F)")}
          onClick={() => editor.current && openSearchPanel(editor.current)}
        >
          <VisualIcon name="search" />
          {" " + tr("Buscar") + " "}
          <kbd>Ctrl F</kbd>
        </button>
      </div>
    </div>
  );
}
