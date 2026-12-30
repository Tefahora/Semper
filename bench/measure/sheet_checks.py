"""Hidden checks of `sheet_spec.md`: each line is one, with what it shows.
python sheet_checks.py <folder with sheet.py>  ->  JSON"""
import json, sys, threading
sys.path.insert(0, sys.argv[1])
def run(cells, ref, *steps):
    from sheet import Sheet
    f = Sheet()
    for k, v in cells.items(): f.set(k, v)
    for name, *a in steps: getattr(f, name)(*a)
    return f.get(ref) if not ref.startswith('=') else f.source(ref[1:])
def f(x, **c): return lambda: run({**c, 'Z9': '=' + x}, 'Z9')
S = lambda src, *steps, at='Z9': (lambda: run({'Z9': src}, '=' + at, *steps))
def undo():
    from sheet import Sheet
    s = Sheet(); r = [s.undo()]; s.set('A1', '1'); s.set('A1', '2'); s.insert_row(1); r += [s.get('A2'), s.undo(), s.undo(), s.get('A1'), s.redo(), s.get('A1')]
    s.set('B1', '5'); r += [s.redo(), s.undo(), s.get('B1'), s.get('A1')]; return r
def chain():
    from sheet import Sheet
    s = Sheet(); s.set('A1', '1')
    for i in range(2, 5001): s.set(f'A{i}', f'=A{i-1}+1')
    return s.get('A5000')
CHECKS = [
 ('whole', f('4/2'), 2), ('written number', lambda: run({'A1': ' -3.5 '}, 'a1'), -3.5), ('apostrophe', lambda: run({'A1': "'12"}, 'A1'), '12'),
 ('source with apostrophe', lambda: run({'A1': "'12"}, '=A1'), "'12"), ('empty', lambda: run({'A1': '3'}, 'A1', ('set', 'A1', '')), None),
 ('minus and power', f('-2^2'), 4), ('power from the left', f('2^3^2'), 64), ('percent', f('-50%*4'), -2), ('priorities', f('1+2*3&"x"="7X"'), True),
 ('quotes', f('"a""b"'), 'a"b'), ('point alone', f('.5+1'), 1.5), ('chained comparison', f('1<2=TRUE'), True), ('number < text', f('99<"a"'), True), ('text < boolean', f('"z"<FALSE'), True),
 ('empty = 0', f('A1=0'), True), ('empty = ""', f('A1=""'), True), ('empty = FALSE', f('A1=FALSE'), True), ('converted text', f('"3"+1'), 4), ('boolean + 1', f('TRUE+1'), 2), ('invalid text', f('"a"+1'), '#VALUE!'),
 ('& number', f('4/2&""'), '2'), ('& boolean', f('TRUE&""'), 'TRUE'), ('empty ref', f('A1'), 0), ('ref $', f('$A$1+a1', A1='2'), 4),
 ('reversed range', f('SUM(B2:A1)', A1='1', B2='2', A2='x', B1="'5"), 3), ('boolean in a range', f('SUM(A1:A2)', A1='=TRUE', A2='2'), 2), ('text in a single reference', f('SUM(A1;1)', A1="'5"), 1), ('direct text', f('sum("5";TRUE)'), 6),
 ('count', f('COUNT(A1:A3;"4")', A1='1', A2='x'), 2), ('count with an error', f('COUNT(A1:A2)', A1='=1/0'), '#DIV/0!'), ('empty average', f('AVERAGE(A1:A3)'), '#DIV/0!'), ('empty min', f('MIN(A1:A3)'), 0), ('negative max', f('MAX(A1:A3)', A1='-4', A2='-2'), -2),
 ('lazy if', f('IF(1;2;1/0)'), 2), ('if without else', f('IF(0;2)'), False), ('if on a text', f('IF("a";1;2)'), '#VALUE!'), ('if and cycle', f('IF(TRUE;1;Z9)'), 1),
 ('round 2.675', f('ROUND(2.675;2)'), 2.68), ('round -2.5', f('ROUND(-2.5)'), -3), ('negative round', f('ROUND(1250;-2)'), 1300),
 ('concat range', f('CONCAT(A1:B2;"!")', A1='a', B1='1', A2='=1=1'), 'a1TRUE!'), ('iserror', f('ISERROR(1/0)'), True), ('iserror no', f('ISERROR("#REF!")'), False),
 ('first error', f('A1+B1', A1='=xyz', B1='=1/0'), '#NAME?'), ('unknown function', f('TRUC(1)'), '#NAME?'), ('badly written', f('1+'), '#ERROR!'), ('arguments', f('ROUND(1;2;3)'), '#VALUE!'), ('range alone', f('A1:A2+1'), '#VALUE!'),
 ('negative root', f('(-8)^0.5'), '#VALUE!'), ('too large', f('10^400'), '#VALUE!'), ('zero over zero', f('0/0'), '#DIV/0!'), ('text that looks like an error', f('A1&"x"', A1='#REF!'), '#REF!x'),
 ('cycle', lambda: [run({'A1': '=B1', 'B1': '=A1', 'C1': '=B1+1'}, r) for r in ('A1', 'B1', 'C1')], ['#CYCLE!'] * 3), ('chain of 5000', chain, 5000),
 ('insert', S('=Sum( a1 ; $B$5 )&"A5"', ('insert_row', 3), at='Z10'), '=Sum( a1 ; $B$6 )&"A5"'), ('insert in the range', S('=SUM(A2:A4)', ('insert_row', 4), at='Z10'), '=SUM(A2:A5)'), ('insert before the range', S('=SUM(A2:A4)', ('insert_row', 2), at='Z10'), '=SUM(A3:A5)'), ('insert after the range', S('=SUM(A2:A4)', ('insert_row', 5), at='Z10'), '=SUM(A2:A4)'),
 ('delete', S('=A3+A5', ('delete_row', 3), at='Z8'), '=#REF!+A4'), ('delete, value', lambda: run({'A3': '1', 'Z9': '=A3+1'}, 'Z8', ('delete_row', 3)), '#REF!'), ('delete the first edge', S('=SUM(A2:A4)', ('delete_row', 2), at='Z8'), '=SUM(A2:A3)'), ('delete the last edge', S('=SUM(A2:A4)', ('delete_row', 4), at='Z8'), '=SUM(A2:A3)'), ('delete the whole range', S('=SUM(A2:C2)', ('delete_row', 2), at='Z8'), '=SUM(#REF!)'),
 ('column Z', S('=Z1+$A1', ('insert_column', 2), at='AA9'), '=AA1+$A1'), ('delete a column', S('=SUM(B1:D1)+C2', ('delete_column', 3), at='Y9'), '=SUM(B1:C1)+#REF!'),
 ('copy', S('=A1+$A1+A$1+$A$1', ('copy', 'Z9', 'AA10'), at='AA10'), '=B2+$A2+B$1+$A$1'), ('copy out of the sheet', S('=Z1+"A1"', ('copy', 'Z9', 'Z8'), at='Z8'), '=#REF!+"A1"'), ('copy an empty one', lambda: run({'A1': '1'}, 'A1', ('copy', 'B1', 'A1')), None),
 ('undo', undo, [False, 2, True, True, 1, True, 2, False, True, None, 2]),
]
def main():
    bad = []
    for name, check, want in CHECKS:
        got = []
        def go():
            try: got.append(check())
            except BaseException as e: got.append(f'{type(e).__name__}: {e}'[:80])
        t = threading.Thread(target=go, daemon=True); t.start(); t.join(20)
        g = got[0] if got else 'too long'
        if g != want or (type(g) != type(want) and not (isinstance(g, str) and isinstance(want, str))): bad.append(f'{name}: {g!r}')
    print(json.dumps({'score': len(CHECKS) - len(bad), 'of': len(CHECKS), 'bad': bad}, ensure_ascii=False)); sys.stdout.flush()
    import os; os._exit(0)
main()
