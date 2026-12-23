#!/bin/bash
# macOS，使用 .nvmrc 指定的 Node 版本。在一次性目录运行，保留日志供核对。
set -euo pipefail
cd "$(dirname "$0")/../.."
[ "$(node -v)" = "v$(cat .nvmrc)" ]
workspace="$(cd .. && pwd -P)"
root="$(mktemp -d -t vsa-k08)"
echo "$root"
mkdir "$root/demo"
rsync -a --exclude /.git --exclude /.env --exclude /node_modules --exclude /dist --exclude /data --exclude /docs --exclude /crm "$PWD/" "$root/demo/"
cd "$root/demo"
printf '(version 1) (allow default) (deny file-read* (subpath "%s"))\n' "$workspace" > ../deny.sb
exec > >(tee ../clean-room.log) 2>&1
run() { echo "+ $*"; sandbox-exec -f ../deny.sb "$@"; }
date
node -v
npm -v
shasum -a 256 vendor/*.tgz
test -r "$workspace/$(basename "$OLDPWD")/package.json"
if run /bin/cat "$workspace/$(basename "$OLDPWD")/package.json" > ../probe.log 2>&1; then exit 1; fi
cat ../probe.log
grep -Eq 'Operation not permitted|Permission denied' ../probe.log
run npm ci --no-audit --no-fund
run npm run check
run npm run typecheck
run npm run build
run npm run check:isolation
run npm test -- --reporter=verbose
echo 'K08 clean-room PASS'
