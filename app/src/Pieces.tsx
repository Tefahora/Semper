import { Fragment, memo, useMemo } from "react";
import { type Piece, useColouring } from "./code";

/** A part of a line of code, in its colours. */
export const Pieces = ({ pieces }: { pieces: Piece[] }) =>
  pieces.map(({ text, kind }, at) => (kind ? <span className={kind} key={at}>{text}</span> : text));

/** A whole code in its colours, as soon as its language is ready. One that is finished is not drawn again with what follows it. */
export const Coloured = memo(function Coloured({ text, language }: { text: string; language: string }) {
  const colouring = useColouring(language);
  const lines = useMemo(() => colouring?.(text), [colouring, text]);
  if (!lines) return text;
  return lines.map((pieces, at) => (
    <Fragment key={at}>
      {at > 0 && "\n"}
      <Pieces pieces={pieces} />
    </Fragment>
  ));
});
