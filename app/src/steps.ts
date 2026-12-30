import type { Field } from "./api";

const choice = ({ kind }: Field) => kind === "one" || kind === "many";

/** Several choices are asked one after the other, each with the fields that follow it. Anything else is one form. */
export function steps(fields: Field[]): Field[][] {
  if (fields.filter(choice).length < 2) return [fields];
  const all: Field[][] = [];
  for (const field of fields) {
    // What comes before the first choice goes with it.
    if (all.length === 0 || (choice(field) && all.at(-1)!.some(choice))) all.push([]);
    all.at(-1)!.push(field);
  }
  return all;
}
