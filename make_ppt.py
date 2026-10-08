"""Regenerate the v1.2 deck with the bundled editable presentation runtime.

The canonical content is in make_ppt.mjs. Team names are read from the charter.
No package installation is performed; all build files stay in the workspace.
"""
import sys
sys.dont_write_bytecode = True
from pathlib import Path
import os
import subprocess

base = Path(__file__).resolve().parent
node = Path(r'C:\Users\wzc\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe')
if not node.is_file():
    raise SystemExit('Bundled Node.js runtime not found. No installation was attempted.')
temp = base.parent.parent / '.agent_tmp' / 'askway_revision' / 'wrapper_temp'
temp.mkdir(parents=True, exist_ok=True)
env = os.environ.copy()
env.update(TEMP=str(temp), TMP=str(temp), PYTHONDONTWRITEBYTECODE='1', PYTHONIOENCODING='utf-8')
raise SystemExit(subprocess.run([str(node), str(base / 'make_ppt.mjs')], cwd=base, env=env).returncode)
