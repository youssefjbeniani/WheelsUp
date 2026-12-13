import { readdir, readFile } from 'node:fs/promises';
import { relative, resolve, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = resolve(process.argv[2] ?? '.');
const scriptPath = fileURLToPath(import.meta.url);
const excluded = new Set(['.git', 'node_modules', '.taste-skill', 'security-postgres', '.temp']);
const textExtensions = new Set([
  '.css', '.html', '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.jsonl', '.log',
  '.map', '.sql', '.toml', '.txt', '.md', '.svg', '.yml', '.yaml', '.cmd', '.ps1', '.local',
]);
const patterns = [
  ['Supabase secret key', /\bsb_secret_[\w-]{16,}/],
  ['Google API key', /\bAIza[\w-]{35}\b/],
  ['Resend API key', /\bre_[\w-]{22,}/],
  ['Supabase personal token', /\bsbp_[a-f0-9]{32,}/i],
  ['GitHub token', /\b(?:gh[pousr]_|github_pat_)[\w-]{24,}/],
  ['Private model API key', /\bsk-[\w-]{30,}/],
  ['Stored login', /^(?:PASSWORD|ACCESS_TOKEN|REFRESH_TOKEN)\s*[:=]\s*\S{8,}/i],
  ['Literal password', /\bpassword["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
  ['database URL with credentials', /postgres(?:ql)?:\/\/[^\s/:'"]+:[^\s@'"]+@/i],
  ['OAuth client secret', /\bGOCSPX-[\w-]{20,}/],
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ['private credential exposed through Vite', /^\s*VITE_\w*(?:SECRET|PASSWORD|SERVICE_ROLE|GEMINI|RESEND|PRIVATE_KEY)\w*\s*=\s*\S+/i],
];
let findings = 0;
let files = 0;
let maps = 0;

function scan(line) {
  const matches = patterns.filter(([, pattern]) => pattern.test(line)).map(([name]) => name);
  for (const [jwt] of line.matchAll(/\beyJ[\w-]+\.[\w-]+\.[\w-]{16,}/g)) {
    try {
      const { role } = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
      if (role !== 'anon') matches.push('Non-public JWT');
    } catch {
      // The string may resemble a JWT without containing a JSON payload.
    }
  }
  return new Set(matches);
}

function inspect(label, source) {
  files++;
  if (extname(label) === '.map') maps++;
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    for (const kind of scan(line)) {
      findings++;
      console.error(label + ':' + (index + 1) + ' ' + kind);
    }
  }
}

async function visit(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const fullPath = resolve(dir, entry.name);
    if (entry.isDirectory() && !excluded.has(entry.name)) await visit(fullPath);
    if (!entry.isFile() || fullPath === scriptPath) continue;
    if (!textExtensions.has(extname(entry.name)) && !basename(entry.name).startsWith('.env')) continue;
    inspect(relative(root, fullPath), await readFile(fullPath, 'utf8'));
  }
}

const sensitivePath = /(^|\/)(?:\.env(?!\.example$).*|\.npmrc|\.envrc|\.temp|security-postgres|SECURITY_AUDIT\.md|LOCAL-START\.txt|.*\.(?:local|key|pem|p8|p12|pfx|dump|backup|har|zip|sqlite\d*)|.*(?:credentials|service[_-]account).*\.json)(?:\/|$)/i;
const git = (...args) => execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024 });

function scanOutgoing() {
  const seen = new Set();
  for (const line of readFileSync(0, 'utf8').split(/\r?\n/).filter(Boolean)) {
    const [, local, , remote] = line.split(' ');
    if (![local, remote].every(id => /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(id))) throw new Error('Invalid push input');
    if (/^0+$/.test(local)) continue; // Deleted ref
    if (git('cat-file', '-t', local).toString().trim() === 'tag') {
      inspect('Annotated tag', git('cat-file', 'tag', local).toString());
    }
    git('rev-parse', '--verify', local + '^{commit}');
    const range = /^0+$/.test(remote) ? local : remote + '..' + local;
    // Check every outgoing snapshot, including files removed in a later commit.
    const commits = git('rev-list', range).toString().trim().split('\n').filter(Boolean);
    for (const commit of commits) {
      inspect('Commit ' + commit.slice(0, 10), git('show', '-s', '--format=%B', commit).toString());
      const tree = git('ls-tree', '-rz', commit).toString().split('\0').filter(Boolean);
      const pending = new Map();
      for (const entry of tree) {
        const tab = entry.indexOf('\t');
        const [, type, id] = entry.slice(0, tab).split(' ');
        const name = entry.slice(tab + 1);
        if (sensitivePath.test(name)) {
          findings++;
          console.error('Blocked private file in ' + commit.slice(0, 10) + ': ' + name);
        }
        if (type === 'blob' && !seen.has(id)) pending.set(id, name);
      }
      if (!pending.size) continue;
      const batch = execFileSync('git', ['cat-file', '--batch'], {
        input: [...pending.keys()].join('\n') + '\n', maxBuffer: 64 * 1024 * 1024,
      });
      let offset = 0;
      for (const [id, name] of pending) {
        const end = batch.indexOf(10, offset);
        const [hash, type, size] = batch.toString('ascii', offset, end).split(' ');
        if (hash !== id || type !== 'blob' || !/^\d+$/.test(size)) throw new Error('Incomplete Git scan');
        offset = end + 1 + Number(size) + 1;
        if (offset > batch.length) throw new Error('Truncated Git object');
        inspect(name, batch.toString('utf8', end + 1, offset - 1));
        seen.add(id);
      }
    }
  }
}

if (process.argv[2] === '--pre-push') scanOutgoing();
else await visit(root);
console.log('Scanned ' + files + ' items, including ' + maps + ' source maps. ' + findings + ' potential secrets or private files.');
if (findings) process.exitCode = 1;
