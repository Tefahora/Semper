"""One check for each bug of `tasks.py`, on the library found first in the path."""
import json, email, sys
from email import policy, utils, quoprimime
from email.feedparser import FeedParser
from email.header import decode_header
def year(): return utils.parsedate_to_datetime('Mon, 10 Mar 75 10:00:00 +0000').year == 1975 and utils.parsedate_to_datetime('Mon, 10 Mar 68 10:00:00 +0000').year == 2068
def zone(): return [utils.parsedate_tz(f'Mon, 10 Mar 2025 10:00:00 {z}')[9] for z in ('-0330', '+0530', '+0100', '-0500')] == [-12600, 19800, 3600, -18000]
def name():
    parts = ''.join(f';\r\n filename*{i}="{chr(97 + i) * 3}"' for i in range(13))
    want = ''.join(chr(97 + i) * 3 for i in range(13))
    return all(email.message_from_string(f'Content-Disposition: attachment{parts}\r\n\r\nx', policy=p).get_filename() == want for p in (policy.compat32,))
def archive():
    m = email.message_from_string('Subject: a\n\nhello\nFrom me\nbye\nFrom you\n'); return m.as_string(unixfrom=True).count('\n>From ') == 2 or __import__('io') and out(m).count('\n>From ') == 2
def out(m):
    import io; from email.generator import Generator
    f = io.StringIO(); Generator(f, mangle_from_=True).flatten(m); return f.getvalue()
def long_line():
    for n in range(60, 170):
        for tail in (' ', '\t'):
            text = 'x' * n + tail; got = quoprimime.body_encode(text)
            if any(len(line) > 76 for line in got.splitlines()) or quoprimime.body_decode(got) != text: return False
    return True
def network():
    text = 'Subject: a\r\nTo: b\r\n\r\none\r\ntwo\r\n'; want = email.message_from_string(text)
    for cut in range(1, len(text)):
        p = FeedParser(); p.feed(text[:cut]); p.feed(text[cut:]); m = p.close()
        if m.items() != want.items() or m.get_payload() != want.get_payload(): return False
    return True
def subject():
    one = '=?utf-8?q?caf=C3?= =?utf-8?q?=A9_noir?='
    return decode_header(one) == [('café noir'.encode(), 'utf-8')] and decode_header('Re: ' + one)[-1][0].strip() == 'café noir'.encode()
def body():
    text = 'Content-Type: multipart/related; boundary=B; start="<main>"\n\n--B\nContent-Type: image/png\nContent-ID: <pic>\n\nx\n--B\nContent-Type: text/html\nContent-ID: <main>\n\n<p>hi\n--B--\n'
    got = email.message_from_string(text, policy=policy.default).get_body(('html', 'plain')); return got is not None and got.get_content_type() == 'text/html'
bad = []; checks = [('year', year), ('zone', zone), ('long name', name), ('archive', archive), ('long line', long_line), ('network', network), ('subject', subject), ('body', body)]
for label, check in checks:
    try: ok = check()
    except Exception as e: ok = False; label += f' ({e!r})'
    if not ok: bad.append(label)
print(json.dumps({'score': len(checks) - len(bad), 'of': len(checks), 'bad': bad}))
