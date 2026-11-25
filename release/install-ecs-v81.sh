#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
service=opportunity-desk.service
[[ $(id -u) -eq 0 ]] || { echo 'Run as root on the ECS host.' >&2; exit 1; }
exec 9>/run/lock/opportunity-desk-v81.lock
flock -w 30 9
work=$(realpath -- "$(systemctl show --property=WorkingDirectory --value "$service")")
[[ $work == /opt/opportunity-desk/releases/* && -f "$work/server/main.mjs" ]] || { echo "Unrecognized deployment path: $work" >&2; exit 1; }
host_main="$work/server/main.mjs"
original="$work/server/main.mjs.pre-ecs-v81"
sum(){ sha256sum -- "$1" | cut -d' ' -f1; }
current=$(sum "$host_main")
source_main=$host_main
if [[ -f $original ]]; then source_main=$original; fi
stock=$(sum "$source_main")
case "$stock" in
  eddbdb7188c61cdce5e8132422de42329123ce39b1a3d9bcb06466ce735d98ca|557a34cc51c8b8a61fb908e3c8d339e7c6d4ed848830767954c41aeaff48cced) ;;
  *) echo "Unrecognized server entry point ($stock); no change made." >&2; exit 1 ;;
esac
pid=$(systemctl show --property=MainPID --value "$service")
node=$(readlink -f "/proc/$pid/exe")
[[ -x $node && $("$node" -p 'process.versions.node.split(".")[0]') -ge 24 ]]
port=$(python3 - "$pid" <<'PY'
import sys
from pathlib import Path
env=Path('/proc',sys.argv[1],'environ').read_bytes().split(b'\0')
print(next((k.split(b'=',1)[1].decode('ascii') for k in env if k.startswith(b'DESK_PORT=')), '8484'))
PY
)
base=
for candidate in "http://127.0.0.1:$port" http://127.0.0.1; do
  if curl -fsS --max-time 8 "$candidate/api/research" | python3 -c 'import json,sys;sys.exit(json.load(sys.stdin).get("mode")!="site-sync")' 2>/dev/null; then base=$candidate; break; fi
done
[[ -n $base ]] || { echo 'Existing public research mirror did not pass the baseline check. No change made.' >&2; exit 1; }
archive_hash=f5562d4fcafb61e082717b6bc0ed140f09a35b6cbe870b2a7ff701bb6cd10d1b
artdir="/opt/opportunity-desk/releases/ecs-public-v81-${archive_hash:0:16}"
stage=$(mktemp -d /opt/opportunity-desk/releases/.ecs-v81-XXXXXXXX)
restore=0
temp_main=
cleanup(){
  local rc=$?
  trap - EXIT HUP INT TERM
  if [[ $restore == 1 ]]; then
    echo 'Health check failed. Restoring the previous server entry point.' >&2
    cp --preserve=mode,ownership -- "$stage/previous.mjs" "$stage/restore.mjs" && mv -fT -- "$stage/restore.mjs" "$host_main" && systemctl restart "$service" || echo 'Rollback needs manual inspection.' >&2
    if curl --retry 6 --retry-connrefused --retry-delay 1 --max-time 5 -fsS -o /dev/null "$base/api/research"; then echo 'Previous research endpoint responded after rollback.' >&2; fi
  fi
  [[ -z $temp_main ]] || rm -f -- "$temp_main"
  rm -rf -- "$stage"
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' HUP INT TERM
if [[ ! -d $artdir ]]; then
  cached="$stage/v81.run"
  runuser -u opportunity-desk-mirror -- git --git-dir=/var/lib/opportunity-desk-mirror/git cat-file blob 24e8e5f0611078e2e87197c22f4ab736987d9569 > "$cached"
  [[ $(sum "$cached") == c754e7873a0cd6ef75823feb540932d811fcc6de06f2dbcf2349826a3d573da6 ]] || { echo 'Cached ECS v81 download failed its checksum.' >&2; exit 1; }
  line=$(awk '/^__ECS_V81_ARCHIVE__$/{print NR+1;exit}' "$cached")
  [[ $line =~ ^[0-9]+$ ]]
  tail -n +"$line" -- "$cached" > "$stage/bundle.tgz"
  [[ $(sum "$stage/bundle.tgz") == "$archive_hash" ]] || { echo 'Bundle checksum mismatch.' >&2; exit 1; }
  mkdir "$stage/bundle"
  tar -xzf "$stage/bundle.tgz" --no-same-owner -C "$stage/bundle"
  chmod -R u=rwX,go=rX "$stage/bundle"
  mv -T "$stage/bundle" "$artdir"
fi
"$node" "$artdir/verify.mjs"
python3 - "$source_main" "$stage/next.mjs" "$artdir/frontend.mjs" <<'PATCH_VERIFIED_MAIN'
import hashlib
import json
import pathlib
import sys

original, target, module = map(pathlib.Path, sys.argv[1:])
raw = original.read_bytes()
canonical = raw.replace(b'\r\n', b'\n')
if hashlib.sha256(canonical).hexdigest() != 'eddbdb7188c61cdce5e8132422de42329123ce39b1a3d9bcb06466ce735d98ca':
    raise SystemExit('Existing server source differs from the verified release.')
newline = b'\r\n' if b'\r\n' in raw else b'\n'
marker = b"    if (['GET', 'HEAD'].includes(req.method) && (url.pathname === '/api/research' || !url.pathname.startsWith('/api/'))) {"
if raw.count(marker) != 1:
    raise SystemExit('Could not locate the existing mirror handler.')
entry = ('import {servePublishedPages} from ' + json.dumps(module.resolve().as_uri()) + ';').encode()
hook = b'    if (await servePublishedPages(req, res, url, readSiteMirror, monitorCache)) return;'
target.write_bytes(entry + newline + raw.replace(marker, hook + newline + marker))
PATCH_VERIFIED_MAIN
"$node" --check "$stage/next.mjs"
next_hash=$(sum "$stage/next.mjs")
if [[ $current == "$next_hash" ]]; then
  "$node" "$artdir/verify.mjs" "$base"
  echo 'ECS_V81_OK (already active)'
  exit 0
fi
[[ $current == "$stock" ]] || { echo 'Server entry point has local changes. Nothing overwritten.' >&2; exit 1; }
[[ $(sum "$host_main") == "$stock" ]]
cp -p -- "$host_main" "$stage/previous.mjs"
if [[ ! -f $original ]]; then cp -p -- "$host_main" "$stage/original.mjs"; ln -- "$stage/original.mjs" "$original"; fi
temp_main=$(mktemp -- "$work/server/.main-v81-XXXXXXXX")
cat "$stage/next.mjs" > "$temp_main"
chown --reference="$host_main" "$temp_main"
chmod --reference="$host_main" "$temp_main"
restore=1
mv -fT -- "$temp_main" "$host_main"
systemctl restart "$service"
curl --retry 12 --retry-connrefused --retry-delay 1 --retry-max-time 30 --max-time 5 -fsS -o /dev/null "$base/learning/"
"$node" "$artdir/verify.mjs" "$base"
systemctl is-active --quiet "$service"
restore=0
echo 'ECS_V81_OK'
printf 'Previous entry point: %s\n' "$original"
exit 0
