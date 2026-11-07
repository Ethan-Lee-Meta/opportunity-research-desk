#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || $(id -u) -ne 0 ]]; then
  echo 'Usage (as root): bash deploy/install-monitor-service.sh /absolute/release /absolute/bin/node' >&2
  exit 2
fi

release=$1
node=$2
if [[ ! "$release" =~ ^/[a-zA-Z0-9._/-]+$ || ! "$node" =~ ^/[a-zA-Z0-9._/-]+$ ]] ||
   [[ ! -r "$release/scripts/monitor.mjs" || ! -x "$node" ]]; then
  echo 'Provide the installed release directory and the executable Node path.' >&2
  exit 2
fi
id opportunity-desk >/dev/null

stage=$(mktemp -d)
trap 'rm -f -- "$stage/opportunity-desk-monitor.service" "$stage/opportunity-desk-monitor.timer"; rmdir -- "$stage"' EXIT

cat > "$stage/opportunity-desk-monitor.service" <<EOF
[Unit]
Description=Collect Opportunity Desk game and developer updates
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=opportunity-desk
Group=opportunity-desk
WorkingDirectory=$release
Environment=DESK_MONITOR_CACHE=/var/lib/opportunity-desk/monitor.json
ExecStart=$node $release/scripts/monitor.mjs
StateDirectory=opportunity-desk
StateDirectoryMode=0700
UMask=0077
TimeoutStartSec=4min
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
EOF

cat > "$stage/opportunity-desk-monitor.timer" <<'EOF'
[Unit]
Description=Update Opportunity Desk game and developer sources every six hours

[Timer]
OnCalendar=*-*-* 00,06,12,18:00:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemd-analyze verify "$stage/opportunity-desk-monitor.service" "$stage/opportunity-desk-monitor.timer"
install -o root -g root -m 0644 "$stage/opportunity-desk-monitor.service" "$stage/opportunity-desk-monitor.timer" /etc/systemd/system/
