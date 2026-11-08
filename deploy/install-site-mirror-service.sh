#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 || $(id -u) -ne 0 ]]; then
  echo 'Usage (as root): bash deploy/install-site-mirror-service.sh /absolute/release /absolute/bin/node' >&2
  exit 2
fi

release=$1
node=$2
if [[ ! "$release" =~ ^/[a-zA-Z0-9._/-]+$ || ! "$node" =~ ^/[a-zA-Z0-9._/-]+$ ]] ||
   [[ ! -r "$release/scripts/pull-site-mirror.mjs" || ! -x "$node" ]]; then
  echo 'Provide the installed release directory and the executable Node path.' >&2
  exit 2
fi

account=opportunity-desk-mirror
repo=/var/lib/opportunity-desk-mirror/git
cache_dir=/var/lib/opportunity-desk-mirror/public
key=/etc/opportunity-desk-mirror/github_ed25519
hosts=/etc/opportunity-desk-mirror/known_hosts
id "$account" >/dev/null
getent group opportunity-desk >/dev/null

# The unprivileged service needs the key; the web service only needs the cache.
if [[ ! -d "$repo" || -L "$repo" || ! -d "$cache_dir" || -L "$cache_dir" ||
      ! -f "$key" || -L "$key" || ! -f "$hosts" || -L "$hosts" ||
      $(stat -c '%a:%U' "$repo") != "700:$account" ||
      $(stat -c '%a:%U:%G' "$cache_dir") != "2750:$account:opportunity-desk" ||
      ! $(stat -c '%a:%U' "$key") =~ ^[46]00:$account$ ||
      ! $(stat -c '%a:%U:%G' "$hosts") =~ ^64[04]:root:$account$ ]]; then
  echo 'Provision the mirror repo, setgid public cache directory and pinned SSH files before installing.' >&2
  exit 2
fi

stage=$(mktemp -d)
trap 'rm -f -- "$stage/opportunity-desk-site-mirror.service" "$stage/opportunity-desk-site-mirror.timer"; rmdir -- "$stage"' EXIT

cat > "$stage/opportunity-desk-site-mirror.service" <<EOF
[Unit]
Description=Refresh Opportunity Desk public site mirror from GitHub
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
User=$account
Group=$account
WorkingDirectory=$release
Environment=DESK_SITE_MIRROR_GIT_DIR=$repo
Environment=DESK_SITE_MIRROR_SSH_KEY=$key
Environment=DESK_SITE_MIRROR_KNOWN_HOSTS=$hosts
Environment=DESK_SITE_MIRROR=$cache_dir/site.json
ExecStart=$node $release/scripts/pull-site-mirror.mjs
ReadWritePaths=$repo $cache_dir
UMask=0077
TimeoutStartSec=2min
NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
ProtectHome=true
ProtectSystem=strict
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
EOF

cat > "$stage/opportunity-desk-site-mirror.timer" <<'EOF'
[Unit]
Description=Check the Opportunity Desk public mirror every fifteen minutes

[Timer]
OnCalendar=*-*-* *:00,15,30,45:00 UTC
Persistent=true
RandomizedDelaySec=30s

[Install]
WantedBy=timers.target
EOF

systemd-analyze verify "$stage/opportunity-desk-site-mirror.service" "$stage/opportunity-desk-site-mirror.timer"
install -o root -g root -m 0644 "$stage/opportunity-desk-site-mirror.service" "$stage/opportunity-desk-site-mirror.timer" /etc/systemd/system/
