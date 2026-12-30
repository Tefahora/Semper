/** Whatever the case, the accents and the kind of space. As long as `text`: places stay true. */
const fold = (text: string) =>
  Array.from({ length: text.length }, (_, at) => {
    const letter = text[at]!;
    if (letter === "’") return "'";
    if (/\s/.test(letter)) return " ";
    return letter.normalize("NFD")[0]!.toLowerCase()[0]!;
  }).join("");

/** Where `words` are in `text`, one after the other. */
export function places(text: string, words: string): number[] {
  const [all, looked] = [fold(text), fold(words.trim())];
  const found: number[] = [];
  if (!looked) return found;
  for (let at = all.indexOf(looked); at >= 0; at = all.indexOf(looked, at + looked.length)) found.push(at);
  return found;
}
