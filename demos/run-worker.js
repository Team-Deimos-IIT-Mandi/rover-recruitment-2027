/* Runs Python for run.js, away from the page: so an endless loop can be stopped, and the page never hangs.
   Python itself comes from jsdelivr.net, but only after somebody has clicked on "Run". */
import { loadPyodide } from "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs";

const RUN = `
import builtins, importlib, io, json, os, sys, traceback

def run_program(name, code, after, check):
    """Run it like a file of its own, and return what came out as JSON."""
    for other in list(sys.modules.values()):       # the files of the task can be different next time
        if (getattr(other, '__file__', None) or '').startswith('/work/'):
            del sys.modules[other.__name__]
    importlib.invalidate_caches()
    space, answer = {'__name__': '__main__', '__file__': '/work/' + name}, {'error': None, 'verdict': None}
    try:
        exec(compile(code, name, 'exec'), space)
        if after:
            exec(compile(after, 'after', 'exec'), space)
    except SystemExit as stop:
        if stop.code not in (None, 0):
            answer['error'] = {'kind': 'Stopped', 'text': str(stop.code), 'line': None}
    except BaseException as error:
        line, steps = None, traceback.extract_tb(error.__traceback__)
        if isinstance(error, SyntaxError) and error.filename == name:
            line = error.lineno
        for step in steps:
            if step.filename == name:
                line = step.lineno
        said = ''.join(traceback.format_list([s for s in steps if s.filename == name or s.filename.startswith('/work/')]))
        said = ('Traceback (most recent call last):\\n' + said if said else '') + ''.join(traceback.format_exception_only(type(error), error))
        answer['error'] = {'kind': type(error).__name__, 'text': said.replace('/work/', ''), 'line': line}
    sys.stdout.flush()
    if check and not answer['error']:
        tools = {'space': space, 'code': code, 'out': open('/said').read()}
        try:
            exec(check, tools)
            answer['verdict'] = tools['verdict']
        except Exception as error:
            answer['verdict'] = [False, f'We could not check this: {type(error).__name__}. Is a name from our program missing in yours?']
    return json.dumps(answer)

class Both:
    """What the program prints goes to the page at once, and into a file for the check."""
    def __init__(self, tell):
        self.tell, self.file, self.count = tell, open('/said', 'w'), 0
    def write(self, text):
        self.count += len(text)
        if self.count < 60000:
            self.tell(text)
            self.file.write(text)
        elif self.count - len(text) < 60000:
            self.tell('\\n... and much more. We stop showing it here.\\n')
        return len(text)
    def flush(self):
        self.file.flush()
`;
let python = null, pillow = false;
self.onmessage = async ({ data }) => {
  const tell = (kind, value) => self.postMessage({ kind, value });
  try {
    if (!python) { tell("state", "Python is on its way. The first time takes a moment."); python = await loadPyodide(); python.runPython(RUN); python.FS.mkdir("/work"); }
    if (data.pillow && !pillow) { tell("state", "Now Pillow is on its way."); await python.loadPackage("pillow", { messageCallback() {}, errorCallback() {} }); pillow = true; }
    tell("state", "It's running.");
    const FS = python.FS; try { FS.mkdirTree("/work"); } catch { /* there */ } for (const f of FS.readdir("/work")) if (FS.isFile(FS.stat("/work/" + f).mode)) FS.unlink("/work/" + f);
    FS.chdir("/work"); for (const [name, bytes] of Object.entries(data.files)) { FS.mkdirTree(("/work/" + name).replace(/\/[^/]*$/, "")); FS.writeFile("/work/" + name, new Uint8Array(bytes)); }
    python.globals.set("_tell", (text) => tell("out", text)); python.runPython("import sys; sys.path[:0] = [] if '/work' in sys.path else ['/work']; sys.stdout = sys.stderr = Both(_tell)");
    const answer = JSON.parse(python.globals.get("run_program")(data.name, data.code, data.after || "", data.check || ""));
    answer.files = {}; for (const f of FS.readdir("/work")) if (/\.(png|html)$/.test(f) && !(f in data.files)) answer.files[f] = FS.readFile("/work/" + f);
    tell("done", answer);
  } catch (e) { tell("failed", String(e?.message || e)); }
};
