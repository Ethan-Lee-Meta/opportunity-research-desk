import { execFile } from 'node:child_process';
import { lstat } from 'node:fs/promises';
import { promisify } from 'node:util';
import { replaceSiteMirror, SITE_MIRROR_LIMIT } from './site-mirror.mjs';

const execute = promisify(execFile);
const remote = 'ssh://git@ssh.github.com:443/Ethan-Lee-Meta/opportunity-research-desk.git';

function setting(name) {
  const value = process.env[name];
  if (!value || !/^\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+$/.test(value) ||
      value.split('/').some(part => part === '.' || part === '..')) throw new Error(`${name} must be an absolute deployment path`);
  return value;
}

async function fetchSiteExport(gitDir, key, knownHosts) {
  if (!(await lstat(gitDir)).isDirectory() || !(await lstat(key)).isFile() || !(await lstat(knownHosts)).isFile()) {
    throw new Error('Mirror git and SSH paths must be regular deployment paths, without symlinks');
  }

  const gitOptions = ['--git-dir=' + gitDir, '-c', 'core.hooksPath=/dev/null',
    '-c', 'protocol.allow=never', '-c', 'protocol.ssh.allow=always', '-c', 'fetch.fsckObjects=true'];
  const sshCommand = ['/usr/bin/ssh', '-F', '/dev/null', '-oBatchMode=yes', '-oStrictHostKeyChecking=yes',
    '-oUpdateHostKeys=no', '-oHostKeyAlgorithms=ssh-ed25519', '-oGlobalKnownHostsFile=/dev/null',
    '-oUserKnownHostsFile=' + knownHosts, '-oIdentitiesOnly=yes', '-oIdentityAgent=none',
    '-oPasswordAuthentication=no', '-oConnectTimeout=12', '-oServerAliveInterval=15', '-oServerAliveCountMax=2', '-i', key].join(' ');
  const env = {
    PATH: '/usr/bin:/bin', LC_ALL: 'C', GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_SSH_COMMAND: sshCommand,
  };
  const git = async (args, maxBuffer = 8192, timeout = 8000) => {
    try {
      return (await execute('/usr/bin/git', [...gitOptions, ...args], {env, encoding:'buffer', maxBuffer, timeout})).stdout;
    } catch (error) {
      throw new Error(`Git ${args[0]} failed (${error.killed ? 'timeout' : error.code ?? 'unknown'})`);
    }
  };

  if ((await git(['rev-parse', '--is-bare-repository'])).toString().trim() !== 'true' ||
      (await git(['remote', 'get-url', 'origin'])).toString().trim() !== remote) throw new Error('Unexpected mirror repository or origin');

  await git(['fetch', '--quiet', '--depth=1', '--no-tags', '--no-recurse-submodules',
    '--no-auto-maintenance', '--no-write-commit-graph', '--force', 'origin', 'refs/heads/desk-sync'], 32768, 90000);
  const tip = (await git(['rev-parse', '--verify', 'FETCH_HEAD^{commit}'])).toString().trim();
  if (!/^[a-f0-9]{40}$/.test(tip)) throw new Error('Invalid fetched commit ID');
  const tree = (await git(['ls-tree', '-z', tip, '--', 'site-export.json'])).toString();
  const blob = tree.match(/^100644 blob ([a-f0-9]{40})\tsite-export\.json\x00$/)?.[1];
  if (!blob) throw new Error('Mirror branch must contain a non-executable regular site-export.json');
  const size = Number((await git(['cat-file', '-s', blob])).toString().trim());
  if (!Number.isSafeInteger(size) || size < 1 || size > SITE_MIRROR_LIMIT) throw new Error('Mirror export exceeds the size limit');
  const raw = await git(['cat-file', 'blob', blob], SITE_MIRROR_LIMIT);
  if (raw.length !== size) throw new Error('Incomplete mirror export');
  return { tip, raw };
}

try {
  const { tip, raw } = await fetchSiteExport(
    setting('DESK_SITE_MIRROR_GIT_DIR'), setting('DESK_SITE_MIRROR_SSH_KEY'), setting('DESK_SITE_MIRROR_KNOWN_HOSTS'),
  );
  const result = await replaceSiteMirror(setting('DESK_SITE_MIRROR'), raw);
  console.log(`Site mirror ${result.updated ? 'updated' : 'unchanged'}: commit ${tip.slice(0, 12)}, revision ${result.revision}, ${result.entries} public entries`);
} catch (error) {
  console.error('Site mirror pull failed; previous cache retained:', error.message);
  process.exitCode = 1;
}
