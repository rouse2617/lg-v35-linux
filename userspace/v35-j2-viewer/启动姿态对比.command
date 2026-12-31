#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [[ -z "$*" ]] && curl -fsS --noproxy '*' --max-time 1 http://127.0.0.1:18087/state 2>/dev/null | grep -q '"protocol":1'; then
    open http://127.0.0.1:18087/
    exit 0
fi
if command -v python3 >/dev/null; then
    exec python3 -B serve.py --open "$@"
fi
echo "需要 Python 3.9 或更高版本。"
read -r -p "按回车退出 "
