"""One right answer to `sheet_spec.md`, to check that the hidden checks are fair:
copy it as `sheet.py` in an empty folder, then `python sheet_checks.py <folder>`."""
import re, sys, threading
from decimal import Decimal, ROUND_HALF_UP

NUM = re.compile(r'\s*[+-]?(\d+(\.\d*)?|\.\d+)\s*\Z')
TOK = re.compile(r'''(?P<ws>\s+)|(?P<str>"(?:[^"]|"")*")|(?P<err>\#REF!)
  |(?P<ref>\$?[A-Za-z]+\$?[1-9]\d*(?![A-Za-z0-9_(]))|(?P<num>\d+(?:\.\d*)?|\.\d+)|(?P<name>[A-Za-z_][A-Za-z_0-9]*)
  |(?P<op><>|<=|>=|[-+*/^&=<>%();:])''', re.X)
REF = re.compile(r'(\$?)([A-Za-z]+)(\$?)(\d+)\Z')
class Err(Exception): pass
class Bad(Exception): pass

def col(s):
    n = 0
    for c in s.upper(): n = n * 26 + ord(c) - 64
    return n
def letters(n):
    s = ''
    while n: n, r = divmod(n - 1, 26); s = chr(65 + r) + s
    return s
def cell(ref):
    m = REF.match(ref.strip())
    if not m or int(m[4]) < 1: raise ValueError(ref)
    return int(m[4]), col(m[2])
def tokens(text):
    out, i = [], 0
    while i < len(text):
        m = TOK.match(text, i)
        if not m: raise Bad
        out.append((m.lastgroup, m[0])); i = m.end()
    return out
def clean(v):
    if isinstance(v, bool) or not isinstance(v, (int, float)): return v
    if isinstance(v, float):
        if v != v or v in (float('inf'), float('-inf')): raise Err('#VALUE!')
        if v == int(v) and abs(v) < 1e15: return int(v)
    return v
def number(v):
    if v is None: return 0
    if isinstance(v, bool): return int(v)
    if isinstance(v, (int, float)): return v
    if isinstance(v, str) and NUM.match(v): return clean(float(v))
    raise Err('#VALUE!')
def text(v):
    if v is None: return ''
    if isinstance(v, bool): return 'TRUE' if v else 'FALSE'
    return str(v)

class Parser:
    def __init__(self, src):
        self.t = [x for x in tokens(src) if x[0] != 'ws']; self.i = 0
    def peek(self): return self.t[self.i] if self.i < len(self.t) else (None, None)
    def take(self, *ops):
        k, v = self.peek()
        if k == 'op' and v in ops: self.i += 1; return v
    def need(self, op):
        if not self.take(op): raise Bad
    def all(self):
        e = self.binary(0)
        if self.i != len(self.t): raise Bad
        return e
    LEVELS = [('=', '<>', '<', '<=', '>', '>='), ('&',), ('+', '-'), ('*', '/'), ('^',)]
    def binary(self, n):
        if n == len(self.LEVELS): return self.unary()
        a = self.binary(n + 1)
        while op := self.take(*self.LEVELS[n]): a = ('bin', op, a, self.binary(n + 1))
        return a
    def unary(self):
        if op := self.take('-', '+'): return ('un', op, self.unary())
        a = self.atom()
        while self.take('%'): a = ('pct', a)
        return a
    def atom(self):
        k, v = self.peek(); self.i += 1
        if k == 'num': return ('val', clean(float(v)))
        if k == 'str': return ('val', v[1:-1].replace('""', '"'))
        if k == 'err': return ('err', '#REF!')
        if k == 'ref':
            a = cell(v.replace('$', ''))
            if self.take(':'):
                k, w = self.peek(); self.i += 1
                if k != 'ref': raise Bad
                b = cell(w.replace('$', ''))
                return ('range', min(a[0], b[0]), min(a[1], b[1]), max(a[0], b[0]), max(a[1], b[1]))
            return ('ref', a)
        if k == 'name':
            if self.take('('):
                args = []
                if not self.take(')'):
                    args.append(self.binary(0))
                    while self.take(';'): args.append(self.binary(0))
                    self.need(')')
                return ('call', v.upper(), args)
            if v.upper() in ('TRUE', 'FALSE'): return ('val', v.upper() == 'TRUE')
            return ('err', '#NAME?')
        if k == 'op' and v == '(':
            e = self.binary(0); self.need(')'); return e
        raise Bad

class Sheet:
    def __init__(self): self.c = {}; self.v = {}; self.old = []; self.new = []
    def _change(self, c): self.old.append(self.c); self.new = []; self.c = c; self.v = {}
    def set(self, ref, t):
        c = dict(self.c); k = cell(ref)
        if t == '': c.pop(k, None)
        else: c[k] = t
        self._change(c)
    def source(self, ref): return self.c.get(cell(ref), '')
    def undo(self): return self._move(self.old, self.new)
    def redo(self): return self._move(self.new, self.old)
    def _move(self, a, b):
        if not a: return False
        b.append(self.c); self.c = a.pop(); self.v = {}; return True

    def get(self, ref):
        k = cell(ref); out = []
        old = threading.stack_size(250 * 1024 * 1024)
        try: th = threading.Thread(target=lambda: out.append(self._value(k))); th.start()
        finally: threading.stack_size(old)
        th.join(); return out[0]
    def _value(self, k):
        sys.setrecursionlimit(1000000)
        self.path = []; self.pos = {}
        return self._cell(k)
    def _cell(self, k):
        if k in self.v: return self.v[k]
        t = self.c.get(k)
        if t is None: return None
        if not t.startswith('='):
            v = t[1:] if t.startswith("'") else clean(float(t)) if NUM.match(t) else t
            self.v[k] = v; return v
        if k in self.pos: raise RecursionError('cycle')
        self.pos[k] = 1
        try:
            v = self._eval(Parser(t[1:]).all()); v = clean(0 if v is None else v)
        except Bad: v = '#ERROR!'
        except Err as e: v = str(e)
        except OverflowError: v = '#VALUE!'
        except RecursionError: v = '#CYCLE!'
        del self.pos[k]; self.v[k] = v; return v
    def _read(self, k):
        if k in self.pos: raise RecursionError
        v = self._cell(k)
        if isinstance(v, str) and v.startswith('#') and self.c[k].startswith('='):
            if v in ('#REF!', '#DIV/0!', '#VALUE!', '#NAME?', '#CYCLE!', '#ERROR!'): raise Err(v)
        return v
    def _eval(self, e):
        k = e[0]
        if k == 'val': return e[1]
        if k == 'err': raise Err(e[1])
        if k == 'ref': return self._read(e[1])
        if k == 'range': raise Err('#VALUE!')
        if k == 'pct': return clean(number(self._eval(e[1])) / 100)
        if k == 'un':
            n = number(self._eval(e[2])); return -n if e[1] == '-' else n
        if k == 'bin':
            op, a, b = e[1], self._eval(e[2]), self._eval(e[3])
            if op == '&': return text(a) + text(b)
            if op in self.CMP: return self.CMP[op](*self._pair(a, b))
            a, b = number(a), number(b)
            if op == '+': return clean(a + b)
            if op == '-': return clean(a - b)
            if op == '*': return clean(a * b)
            if op == '/':
                if b == 0: raise Err('#DIV/0!')
                return clean(a / b)
            if a == 0 and b < 0: raise Err('#DIV/0!')
            r = float(a) ** b
            if isinstance(r, complex): raise Err('#VALUE!')
            return clean(r)
        return self._call(e[1], e[2])
    CMP = {'=': lambda a, b: a == b, '<>': lambda a, b: a != b, '<': lambda a, b: a < b, '<=': lambda a, b: a <= b, '>': lambda a, b: a > b, '>=': lambda a, b: a >= b}
    def _pair(self, a, b):
        def empty(o): return False if isinstance(o, bool) else '' if isinstance(o, str) else 0
        if a is None: a = empty(b)
        if b is None: b = empty(a)
        def key(v): return (2, v) if isinstance(v, bool) else (1, v.lower()) if isinstance(v, str) else (0, v)
        return key(a), key(b)
    def _range(self, e):
        for r in range(e[1], e[3] + 1):
            for c in range(e[2], e[4] + 1): yield self._read((r, c))
    def _call(self, f, args):
        n = len(args)
        if f == 'IF':
            if n not in (2, 3): raise Err('#VALUE!')
            c = self._eval(args[0])
            if isinstance(c, str): raise Err('#VALUE!')
            return self._eval(args[1]) if c else self._eval(args[2]) if n == 3 else False
        if f == 'ISERROR':
            if n != 1: raise Err('#VALUE!')
            try: self._eval(args[0]); return False
            except Err as e: return True
        if f == 'ROUND':
            if n not in (1, 2): raise Err('#VALUE!')
            x = number(self._eval(args[0])); d = int(number(self._eval(args[1]))) if n == 2 else 0
            return clean(float(Decimal(str(x)).quantize(Decimal(1).scaleb(-d), ROUND_HALF_UP)))
        if f == 'CONCAT':
            if not n: raise Err('#VALUE!')
            return ''.join(text(v) for a in args for v in (self._range(a) if a[0] == 'range' else [self._eval(a)]))
        if f not in ('SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT'): raise Err('#NAME?')
        if not n: raise Err('#VALUE!')
        ns = []
        for a in args:
            if a[0] in ('range', 'ref'):
                vs = self._range(a) if a[0] == 'range' else [self._read(a[1])]
                ns += [v for v in vs if isinstance(v, (int, float)) and not isinstance(v, bool)]
            else: ns.append(number(self._eval(a)))
        if f == 'COUNT': return len(ns)
        if f == 'SUM': return clean(sum(ns))
        if f == 'AVERAGE':
            if not ns: raise Err('#DIV/0!')
            return clean(sum(ns) / len(ns))
        return (min if f == 'MIN' else max)(ns) if ns else 0

    def _rewrite(self, t, one, two):
        if not t.startswith('='): return t
        try: ts = tokens(t[1:])
        except Bad: return t
        out, i = '=', 0
        while i < len(ts):
            k, v = ts[i]
            if k == 'ref':
                j = i + 1
                while j < len(ts) and ts[j][0] == 'ws': j += 1
                if j < len(ts) and ts[j] == ('op', ':'):
                    m = j + 1
                    while m < len(ts) and ts[m][0] == 'ws': m += 1
                    if m < len(ts) and ts[m][0] == 'ref':
                        r = two(v, ts[m][1])
                        out += r if isinstance(r, str) else r[0] + ''.join(x[1] for x in ts[i + 1:m]) + r[1]
                        i = m + 1; continue
                v = one(v)
            out += v; i += 1
        return out
    def _shift(self, axis, n, delta):
        def part(ref): m = REF.match(ref); return [m[1], col(m[2]), m[3], int(m[4])]
        def show(p, was): s = f'{p[0]}{letters(p[1])}{p[2]}{p[3]}'; return was if s == was.upper() else s
        at = 3 if axis == 0 else 1
        def one(ref):
            p = part(ref)
            if delta < 0 and p[at] == n: return '#REF!'
            if p[at] >= n: p[at] += delta
            return show(p, ref)
        def two(a, b):
            p, q = part(a), part(b); lo, hi = (p, q) if p[at] <= q[at] else (q, p)
            if delta > 0:
                if lo[at] >= n: lo[at] += 1
                if hi[at] >= n: hi[at] += 1
            else:
                if lo[at] == hi[at] == n: return '#REF!'
                if lo[at] > n: lo[at] -= 1
                if hi[at] >= n: hi[at] -= 1
            return show(p, a), show(q, b)
        c = {}
        for k, t in self.c.items():
            k = list(k)
            if delta < 0 and k[axis] == n: continue
            if k[axis] >= n: k[axis] += delta
            c[tuple(k)] = self._rewrite(t, one, two)
        self._change(c)
    def insert_row(self, n): self._shift(0, n, 1)
    def insert_column(self, n): self._shift(1, n, 1)
    def delete_row(self, n): self._shift(0, n, -1)
    def delete_column(self, n): self._shift(1, n, -1)
    def copy(self, de, vers):
        a, b = cell(de), cell(vers); dr, dc = b[0] - a[0], b[1] - a[1]
        def one(ref):
            m = REF.match(ref); c = col(m[2]) + (0 if m[1] else dc); r = int(m[4]) + (0 if m[3] else dr)
            if c < 1 or r < 1: return '#REF!'
            s = f'{m[1]}{letters(c)}{m[3]}{r}'; return ref if s == ref.upper() else s
        def two(x, y):
            x, y = one(x), one(y); return '#REF!' if '#REF!' in (x, y) else (x, y)
        c = dict(self.c)
        if a in c: c[b] = self._rewrite(c[a], one, two)
        else: c.pop(b, None)
        self._change(c)
