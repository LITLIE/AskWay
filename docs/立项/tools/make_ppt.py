"""Regenerate the v1.2 deck with the bundled editable presentation runtime.

The canonical content is in make_ppt.mjs. Team names are read from the charter.
No package installation is performed; all build files stay in the workspace.
"""
import sys
sys.dont_write_bytecode = True
from pathlib import Path
import os
import subprocess

script_dir = Path(__file__).resolve().parent  # docs/立项/tools
base = script_dir  # make_ppt.mjs 同目录；mjs 内 BASE 指向上一级立项目录
node = Path(r'C:\Users\wzc\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe')
if not node.is_file():
    raise SystemExit('Bundled Node.js runtime not found. No installation was attempted.')
# 原脚本相对仓库根上两级；现 tools 在 docs/立项/tools，等价为上四级
temp = script_dir.parent.parent.parent.parent / '.agent_tmp' / 'askway_revision' / 'wrapper_temp'
temp.mkdir(parents=True, exist_ok=True)
env = os.environ.copy()
env.update(TEMP=str(temp), TMP=str(temp), PYTHONDONTWRITEBYTECODE='1', PYTHONIOENCODING='utf-8')
raise SystemExit(subprocess.run([str(node), str(base / 'make_ppt.mjs')], cwd=base, env=env).returncode)
