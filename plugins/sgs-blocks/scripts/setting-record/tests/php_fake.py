"""The result a fake subprocess.run hands back in place of the PHP runner: render.py::Renderer._render_side gives PHP an
open file for stdout and one for stderr, so a fake writes its output to those handles, as PHP would."""
from types import SimpleNamespace


def php_result(k: dict, stdout: str, stderr: str = '') -> SimpleNamespace:
    k['stdout'].write(stdout.encode('utf-8'))
    k['stderr'].write(stderr.encode('utf-8'))
    return SimpleNamespace(returncode=0)
