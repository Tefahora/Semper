import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { useEffect, useState } from "react";
import { api } from "./api";
import { Outside, Reveal } from "./icons";
import { t } from "./strings";

type Editors = Awaited<ReturnType<typeof api.editors>>;
let known: Promise<Editors> | undefined;

/** Menu entries that open a file, or a folder, outside the app. */
export function OpenWith(props: {
  id: number;
  /** Absolute. */
  path: string;
  line?: number | undefined;
  onDone: () => void;
  onError: (error: string) => void;
}) {
  const { id, path, line, onDone, onError } = props;
  const [editors, setEditors] = useState<Editors>([]);
  useEffect(() => {
    known ??= api.editors();
    known.then(setEditors, console.warn);
  }, []);
  const run = (work: Promise<void>) => {
    onDone();
    work.catch((problem) => onError(String(problem)));
  };
  return (
    <>
      <button onClick={() => run(revealItemInDir(path))}>
        <Reveal />
        {t.reveal}
      </button>
      {editors.map((editor) => (
        <button key={editor.id} onClick={() => run(api.edit(id, editor.id, path, line ?? null))}>
          <Outside />
          {t.openWith(editor.name)}
        </button>
      ))}
    </>
  );
}
