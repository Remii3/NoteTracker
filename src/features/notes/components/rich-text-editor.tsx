import { EditorContent, useEditor } from "@tiptap/react";

import { EditorToolbar } from "./editor-toolbar";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import type { NoteContent } from "../types/model";
import Placeholder from "@tiptap/extension-placeholder";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { useEffect } from "react";

const baseExtensions = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4, 5, 6] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
    },
  }),
  TextStyleKit,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Highlight.configure({ multicolor: true }),
  Image.configure({
    allowBase64: true,
    inline: true,
    HTMLAttributes: {
      class: "max-h-[32rem] max-w-full rounded-md object-contain",
    },
  }),
  TableKit.configure({
    table: {
      resizable: true,
      lastColumnResizable: false,
      renderWrapper: true,
    },
  }),
];

const editorExtensions = [
  ...baseExtensions,
  Placeholder.configure({ placeholder: "Zacznij pisać notatkę…" }),
];

type EditorProps = {
  content: NoteContent;
  onChange: (content: NoteContent) => void;
};

export function RichTextEditor({ content, onChange }: EditorProps) {
  const editor = useEditor({
    immediatelyRender: true,
    extensions: editorExtensions,
    content,
    editorProps: {
      handleDOMEvents: {
        keydown: (_view, event) => {
          event.stopPropagation();
          return false;
        },
      },
      attributes: {
        class:
          "tiptap-content max-h-[60vh] overflow-y-auto prose prose-neutral min-h-72 max-w-none px-4 py-3 outline-none prose-p:leading-6 prose-li:leading-6 dark:prose-invert",
      },
    },
    onUpdate: ({ editor: currentEditor }) => onChange(currentEditor.getJSON()),
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(content))
      editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);

  if (!editor) return null;

  return (
    <div className="overflow-hidden rounded-md border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
      <EditorToolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

export function RichTextViewer({ content }: { content: NoteContent }) {
  const editor = useEditor({
    immediatelyRender: true,
    editable: false,
    extensions: baseExtensions,
    content,
    editorProps: {
      attributes: {
        class:
          "tiptap-content prose prose-neutral min-h-40 max-w-none outline-none prose-p:leading-6 prose-li:leading-6 dark:prose-invert",
      },
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (JSON.stringify(editor.getJSON()) !== JSON.stringify(content))
      editor.commands.setContent(content, { emitUpdate: false });
  }, [content, editor]);

  if (editor?.isEmpty) {
    return (
      <p className="py-10 text-sm text-muted-foreground">
        Ten temat nie ma jeszcze notatki.
      </p>
    );
  }

  return <EditorContent editor={editor} />;
}
