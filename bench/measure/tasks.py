"""The work given to each agent, and its mark.
python tasks.py make <task> <folder>    python tasks.py grade <task> <folder>"""
import email, json, os, re, shutil, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.path.dirname(email.__file__)

BUGS = [  # name, file, before, after, what users see
 ('year', '_parseaddr.py', 'if yy > 68:', 'if yy > 78:', "An old message dated 'Mon, 10 Mar 75 10:00:00 +0000' is shown in 2075."),
 ('zone', '_parseaddr.py', 'tzsign * ( (tzoffset//100)*3600 + (tzoffset % 100)*60)', 'tzsign * (tzoffset//100)*3600 + (tzoffset % 100)*60', "The messages from Newfoundland ('-0330') are one hour off. Those from Paris and from India are right."),
 ('long name', 'utils.py', '            continuations.sort()\n', '            continuations.sort(key=lambda part: str(part[0]))\n', "An attachment with a very long name, sent in a dozen pieces, gets a name whose pieces are mixed up. Shorter names are fine."),
 ('archive', 'generator.py', "fcre = re.compile(r'^From ', re.MULTILINE)", "fcre = re.compile(r'^From ')", "In our mbox archives, a message is sometimes cut in two when a line in the middle of its text begins with 'From '."),
 ('long line', 'quoprimime.py', 'if room >= 3:', 'if room >= 2:', "From time to time, a server refuses a quoted-printable message: a line is longer than 76 characters. It is always a line that ends with a space."),
 ('network', 'feedparser.py', "if not parts[-1].endswith('\\n'):", "if not parts[-1].endswith(('\\n', '\\r')):", "Received from the network in small blocks, a message sometimes has extra empty lines, or its headers are cut. Read at once, the same message is right."),
 ('subject', 'header.py', 'if n>1 and w[1]', 'if n>2 and w[1]', "Some rather long subjects with accents, decoded by `decode_header`, have an extra space in the middle of a word."),
 ('body', 'message.py', "if subpart['content-id'] == start:", "if subpart['content-id'] == start.strip('<>'):", "For some HTML messages with images, `get_body` does not find the text, although the sender does say which part is the main one. It happens when that part is not the first."),
]
QUESTIONS = {
 'q1': ("Which function chooses a boundary that is not already in the text?", ['_make_boundary']),
 'q2': ("With the new API (`set_content`), which function chooses between 7bit, 8bit, quoted-printable and base64 for a text?", ['_encode_text']),
 'q3': ("Which function joins the numbered pieces of a parameter split as in RFC 2231?", ['decode_params']),
 'q4': ("Which method refuses to write a message with a header that holds a line break added with bad intent?", ['_write_headers']),
 'q5': ("Which function cuts a structured header that is too long from its parse tree, encoding what must be?", ['_refold_parse_tree']),
 'q6': ("With the old default policy, which method builds with its own code, without calling another method for it, and returns the 'unknown-8bit' Header object of a header value that holds undecoded bytes?", ['_sanitize_header']),
 'q7': ("Which class of defect is noted when a message announces several parts but its start boundary is never found?", ['StartBoundaryNotFoundDefect']),
 'q8': ("Which method turns a simple message into one of several parts, moving its content into the first?", ['_make_multipart']),
 'q9': ("When a message is read, which method gives the parts of a multipart/digest the default type message/rfc822?", ['_new_message']),
 'q10': ("Which function of `encoders.py` chooses between 7bit and 8bit?", ['encode_7or8bit']),
 'q11': ("Which function returns a datetime object in local time, with its time zone?", ['localtime']),
 'q12': ("In `header.py`, which method looks with its own code, without calling another method for it, for the place where a line that became too long is cut, as after `;` or `,`?", ['_append_chunk']),
}
CHECK = 'Check your work before you answer. End with a report of five lines at most.'
NO_LIB = "`mail/` is an email library. Do not compare it with the `email` library of Python, and read neither its files nor its tests: work from `mail/` alone."

def mail(folder, bugs):
    dest = os.path.join(folder, 'mail')
    shutil.copytree(LIB, dest, ignore=shutil.ignore_patterns('__pycache__', '*.rst'))
    rename(dest, 'email', 'mail')
    for name, file, before, after, _ in BUGS if bugs else []:
        change(os.path.join(dest, file), before, after)
def change(path, before, after):
    s = open(path, encoding='utf-8', newline='').read(); nl = '\r\n' in s; s = s.replace('\r\n', '\n')
    assert s.count(before) == 1, (path, before, s.count(before))
    open(path, 'w', encoding='utf-8', newline='').write(s.replace(before, after))
def rename(folder, old, new):
    for base, _, files in os.walk(folder):
        for file in files:
            if file.endswith('.py'):
                path = os.path.join(base, file); s = open(path, encoding='utf-8').read()
                s = re.sub(rf'(?<=from ){old}(?=[. ])|(?<=import ){old}\b|\b{old}(?=\.[a-z_]+)', new, s)
                open(path, 'w', encoding='utf-8', newline='\n').write(s)

def make(task, folder):
    os.makedirs(folder)
    if task == 'bugs':
        mail(folder, True)
        seen = '\n'.join(f'{i}. {bug[4]}' for i, bug in enumerate(BUGS, 1))
        return f"{NO_LIB}\n\nOur users report {len(BUGS)} problems. Find the cause of each one in `mail/` and correct it, without changing anything else in the behaviour:\n\n{seen}\n\n{CHECK}"
    if task == 'sheet':
        shutil.copy(os.path.join(HERE, 'sheet_spec.md'), os.path.join(folder, 'spec.md'))
        return f'Read `spec.md` and write a `sheet.py` that follows it point by point. Checks that you do not see will be run on it. {CHECK}'
    if task == 'questions':
        mail(folder, False)
        asked = '\n'.join(f'- {key}: {text}' for key, (text, _) in QUESTIONS.items())
        return f'{NO_LIB}\n\nAnswer these questions about `mail/` by writing `answers.json`: an object with the keys q1 to q{len(QUESTIONS)}, and for each one only the name of the function, method or class, without module nor parentheses.\n\n{asked}\n\n{CHECK}'
    raise SystemExit(task)

def python(args, path, seconds=120):
    env = {**os.environ, 'PYTHONPATH': path, 'PYTHONIOENCODING': 'utf-8', 'PYTHONDONTWRITEBYTECODE': '1'}
    try: return subprocess.run([sys.executable, *args], env=env, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=seconds)
    except subprocess.TimeoutExpired: return None
def grade(task, folder):
    if task == 'questions':
        try: said = json.load(open(os.path.join(folder, 'answers.json'), encoding='utf-8'))
        except Exception as e: return {'score': 0, 'of': len(QUESTIONS), 'bad': [str(e)]}
        short = lambda key: str(said.get(key, '')).strip().removesuffix('()').split('.')[-1]
        bad = [f'{key}: {short(key)}' for key, (_, right) in QUESTIONS.items() if short(key) not in right]
        return {'score': len(QUESTIONS) - len(bad), 'of': len(QUESTIONS), 'bad': bad}
    if task == 'sheet':
        out = python([os.path.join(HERE, 'sheet_checks.py'), folder], '')
        try: return json.loads(out.stdout.splitlines()[-1])
        except Exception: return {'score': 0, 'of': 69, 'bad': [out.stderr[-300:] if out else 'too long']}
    with tempfile.TemporaryDirectory() as box:
        shutil.copytree(os.path.join(folder, 'mail'), box + '/email', ignore=shutil.ignore_patterns('__pycache__'))
        rename(box + '/email', 'mail', 'email')
        out = python([os.path.join(HERE, 'bug_checks.py')], box)
        try: result = json.loads(out.stdout.splitlines()[-1])
        except Exception: return {'score': 0, 'of': len(BUGS), 'bad': [out.stderr[-300:] if out else 'too long']}
        # The tests of Python itself say whether something else was broken.
        tests = python(['-m', 'unittest', 'test.test_email.test_email', 'test.test_email.test_message', 'test.test_email.test_generator', 'test.test_email.test_parser', 'test.test_email.test_utils', 'test.test_email.test_contentmanager'], box, 200)
        result['broken'] = sorted(set(re.findall(r'^(?:FAIL|ERROR): (\S+)', tests.stderr, re.M))) if tests else ['too long']
        return result
if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    what, task, folder = sys.argv[1:]
    print(make(task, folder) if what == 'make' else json.dumps(grade(task, folder), ensure_ascii=False))
