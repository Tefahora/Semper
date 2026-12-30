"""Compares agents on the same tasks. Uses the accounts.
  cargo build -p semper-probe --bin measure
  python bench/measure/run.py <results.jsonl> <runs at once> <agent>:<task> ...
A trial that is in the file is not done again. `*` stands for all."""
import concurrent.futures as cf, itertools, json, os, subprocess, sys, tempfile, threading, time
import tasks
FLASH = 'opencode=opencode/deepseek-v4.1-flash'
AGENTS = {'opus': 'claude=opus', 'sonnet': 'claude=sonnet', 'deepseek': FLASH,
          'haiku': 'claude=haiku,mode=default,effort=high',
          'opencode-ds': 'opencode=deepseek/deepseek-flash,effort=high',
          # The same model, for the same work: only what is around it differs.
          'nunc-ds': 'nunc=deepseek/deepseek-flash,effort=high,suggestions=false',
          'helium': 'antigravity=gemini-helium,mode=default,thought_level=high'}
TASKS = ['bugs', 'sheet', 'questions']
STOP_AT = 80  # percent of a limit of the account
exe = os.path.join(tasks.HERE, '..', '..', 'target', 'debug', 'measure.exe')
box = os.path.join(tempfile.gettempdir(), 'semper-measure'); os.makedirs(box, exist_ok=True)
lock = threading.Lock(); full = threading.Event()

def trial(results, case, task, number):
    if full.is_set(): return
    folder = os.path.join(box, f'{task}-{case}-{number}-{int(time.time())}')
    said = tasks.make(task, folder); words = folder + '.txt'
    open(words, 'w', encoding='utf-8').write(said)
    out = subprocess.run([exe, AGENTS[case], words, folder], capture_output=True, text=True, encoding='utf-8', errors='replace')
    try: result = json.loads(out.stdout.splitlines()[-1])
    except Exception: result = {'end': 'crash', 'error': (out.stderr or out.stdout)[-600:]}
    result = {'case': case, 'task': task, 'number': number, 'folder': folder, **result, 'mark': tasks.grade(task, folder)}
    with lock:
        open(results, 'a', encoding='utf-8').write(json.dumps(result, ensure_ascii=False) + '\n')
        mark = result['mark']
        print(f"{case:10} {task:10} #{number} {mark['score']}/{mark['of']} broken={len(mark.get('broken', []))} {result.get('seconds', 0):5}s ${result.get('cost', 0):.3f} refused={len(result.get('refused', []))} {result['end']} {result.get('error', '')[-200:]} {result.get('limits', {})}", flush=True)
    if any((percent or 0) >= STOP_AT for name, percent in result.get('limits', {}).items()): full.set()

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    results, at_once, *wanted = sys.argv[1:]
    done = {(r['case'], r['task'], r['number']) for r in map(json.loads, open(results, encoding='utf-8'))} if os.path.exists(results) else set()
    todo = []
    for item in wanted:
        case, task, *number = item.split(':')
        for c, t in itertools.product(AGENTS if case == '*' else case.split(','), TASKS if task == '*' else task.split(',')):
            for n in (number[0].split(',') if number else ['1']):
                if (c, t, int(n)) not in done: todo.append((c, t, int(n)))
    with cf.ThreadPoolExecutor(int(at_once)) as pool: list(pool.map(lambda one: trial(results, *one), todo))
    print('stopped: a limit is near' if full.is_set() else 'all done')
