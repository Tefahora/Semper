# sheet.py: a small spreadsheet

Write `sheet.py` (Python, standard library only) with a class `Sheet`. Create no other module that it depends on.

## Cells
- A reference is made of letters, then of a number: `A1`, `AB12`. Upper and lower case are the same. Rows begin at 1.
- `set(ref, text)` writes a cell. `set(ref, "")` empties it. A text that is a number (`12`, `-3.5`, spaces around allowed) becomes a number. An apostrophe at the start forces a text: `'12` is the text `12`. A text that begins with `=` is a formula. The rest is text, kept as it is.
- `get(ref)` gives the value: `None` if empty, a number, a text, `True`/`False`, or an error, which is a text: `#REF!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#CYCLE!`, `#ERROR!`. A whole number is given as an `int` (`4/2` is `2`, not `2.0`).
- `source(ref)` gives what was written (the formula with its `=`, the apostrophe included), or `""` if the cell is empty.

## Formulas
- Operators, from the lowest to the highest priority: comparisons `= <> < <= > >=`; `&` (joins two texts); `+ -`; `* /`; `^`; sign `-` or `+` in front; `%` after (divides by 100). So `-2^2` is 4. All the operators with two sides associate to the left, `^` too: `2^3^2` is 64.
- Numbers (`1`, `2.5`, `.5`), texts in quotes (`"a""b"` is `a"b`), `TRUE`, `FALSE`, references, ranges `A1:B3` (the corners in any order), parentheses. `$` fixes a column or a row: `$A1`, `A$1`, `$A$1`.
- Functions, arguments separated by `;`, names in any case: `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `IF`, `ROUND`, `CONCAT`, `ISERROR`.
- In a calculation: an empty cell is 0, `TRUE` is 1, `FALSE` is 0, a text that is a number is converted, any other text gives `#VALUE!`. With `&` and `CONCAT`: an empty cell is the empty text, a number is written as `get` gives it, a boolean is written `TRUE` or `FALSE`.
- Comparisons: numbers with each other; texts with each other in any case; an empty cell is 0 against a number and `""` against a text; a number is always smaller than a text, and a text smaller than a boolean. Against a boolean, an empty cell is `FALSE`.
- `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`: in a range or a single reference, they ignore empty cells, texts and booleans. A value given directly is converted as in a calculation. `COUNT` counts the numbers. `AVERAGE` without any number gives `#DIV/0!`; `MIN` and `MAX` without any number give 0.
- `IF(condition; then; else)` only calculates the chosen branch. Without `else`, it gives `FALSE`. A number that is not zero is true; a text gives `#VALUE!`.
- `ROUND(x; n)` rounds to `n` decimals, halves going away from zero: `ROUND(2.675; 2)` is `2.68`, `ROUND(-2.5; 0)` is `-3`. `n` can be negative, and is 0 if missing.
- `CONCAT` accepts ranges, read row by row. `ISERROR(x)` gives `TRUE` or `FALSE`.
- An error spreads to every calculation that uses it, also in a range given to a function (`COUNT` too). If there are several, it is the first in reading order, from left to right. Only `ISERROR` stops it.
- Division by zero: `#DIV/0!`. Unknown function or unknown name: `#NAME?`. Wrong number of arguments, or a range where a value is needed: `#VALUE!`. Badly written formula: `#ERROR!`. Result that is not a real number, or too large: `#VALUE!`.
- A formula that is only a reference to an empty cell is 0.
- Every cell that is part of a cycle, or that depends on one, is `#CYCLE!`. A branch of `IF` that is not chosen makes no cycle.
- A chain of 5000 cells that depend on each other must work.

## Changing the sheet
- `insert_row(n)` and `insert_column(n)` add an empty row or column before the n-th (`A` is column 1). `delete_row(n)` and `delete_column(n)` remove it. The cells move, and all the formulas follow, `$` included.
- A range grows if something is inserted inside (after its first edge and up to its last edge included), and shrinks if one of its rows or columns is removed, edges included. A removed reference, or a range removed whole, becomes `#REF!` in the text of the formula, which is then `#REF!`.
- `copy(source, target)` copies a cell. The parts of the references without `$` move, the others do not. A reference that would leave the sheet becomes `#REF!`.
- In `source`, a formula that changed keeps its spaces, its texts in quotes and the case of its functions. A reference that moved is written in upper case.
- `undo()` undoes the last change (`set`, insertion, removal, copy), `redo()` does it again. They return `True` if something changed, otherwise `False`. A new change erases what could be done again.
