#!/bin/bash
# K07：在无法读取工作区（框架源码不可见）的干净目录里，仅用 Demo 文件与 vendor tgz 重新安装、检查、构建。
set -u
PROFILE=/tmp/vsa-t71/deny-workspace.sb
DEMO=/Users/leon/Desktop/Vue-Schema-Admin-Workspace/vue-schema-admin-demo
ROOT="$(mktemp -d -t vsa-k07)"
CLEAN="$ROOT/vue-schema-admin-demo"
LOG="$ROOT/k07-clean-room.log"
echo "$ROOT" > /tmp/vsa-t71/clean-root
# 只排除根目录下的 .git / node_modules / dist（写成 /dist，避免把 node_modules 里的 dist 一起排除）。
rsync -a --exclude /.git --exclude /node_modules --exclude /dist "$DEMO/" "$CLEAN/"
{
  echo "# K07 干净目录验证"
  echo "date: $(date '+%Y-%m-%d %H:%M:%S %z')"
  echo "clean: $CLEAN"
  echo "node: $(node -v)  npm: $(npm -v)"
  echo "profile: $PROFILE"
  echo "profile-content: $(tr '\n' ' ' < "$PROFILE")"
  echo "copied-files: $(cd "$CLEAN" && find . -type f | sort | tr '\n' ' ')"
} > "$LOG"
step() {
  local name="$1"; shift
  local started=$(date +%s)
  printf '\n$ %s\n' "$*" >> "$LOG"
  (cd "$CLEAN" && sandbox-exec -f "$PROFILE" "$@") >> "$LOG" 2>&1
  local code=$?
  printf '[exit=%s] %s（%ss）\n' "$code" "$name" "$(( $(date +%s) - started ))" >> "$LOG"
  echo "$name => exit=$code"
}
step "沙箱内读取框架源码（应被拒绝）" /bin/cat /Users/leon/Desktop/Vue-Schema-Admin-Workspace/vue-schema-admin/package.json
step "沙箱内列出工作区（应被拒绝）" /bin/ls /Users/leon/Desktop/Vue-Schema-Admin-Workspace
step "npm ci（按锁文件安装，框架包只来自 vendor tgz）" npm ci --no-audit --no-fund
step "接入约束检查（安装后）" npm run check:isolation
step "vsa check" npx vsa check
step "类型检查" npx tsc --noEmit
step "生产构建" npx vsa build
step "接入约束检查（构建后，含 dist）" npm run check:isolation
echo "LOG=$LOG"
