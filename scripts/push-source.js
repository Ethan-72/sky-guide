/**
 * 推送源码到 GitHub main 分支（覆盖）
 * ------------------------------------------------------------------
 * 本机 git push 被代理拦截，改用 GitHub Git Data API 逐个写 blob → tree → commit → ref。
 * 会排除 node_modules / dist / .env / .git 等非源码文件。
 *
 * 用法：
 *   set GH_TOKEN=gho_xxx  (cmd)   /   $env:GH_TOKEN='gho_xxx' (PowerShell)
 *   node scripts/push-source.js
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const TOKEN = process.env.GH_TOKEN;
const OWNER = process.env.GH_OWNER || 'Ethan-72';
const REPO = process.env.GH_REPO || 'sky-guide';
const BRANCH = process.env.GH_BRANCH || 'main';
const ROOT = path.resolve(__dirname, '..');

if (!TOKEN) { console.error('缺少 GH_TOKEN'); process.exit(1); }

const BASE = `https://api.github.com/repos/${OWNER}/${REPO}`;

function api(method, url, body) {
  const args = ['-s', '-m', '90', '-X', method,
    '-H', `Authorization: Bearer ${TOKEN}`,
    '-H', 'Accept: application/vnd.github+json',
    '-H', 'X-GitHub-Api-Version: 2022-11-28', url];
  let input;
  if (body) {
    args.push('-H', 'Content-Type: application/json', '--data-binary', '@-');
    input = JSON.stringify(body);
  }
  const out = execFileSync('curl', args, {
    input: input === undefined ? '' : input, maxBuffer: 64 * 1024 * 1024
  }).toString();
  if (!out.trim()) return {};
  return JSON.parse(out);
}

const EXCLUDE_DIRS = new Set(['node_modules', 'dist', 'unpackage', '.git', '.vscode', '.idea', '.vercel']);
const EXCLUDE_FILE_RE = /^(\.env(\.local|\..*\.local)?|project\.private\.config\.json|.*\.bak|.*\.bak\..*|data\.db(-.*)?|.*\.db-wal|.*\.db-shm|\.DS_Store|Thumbs\.db)$/;
const BINARY_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.eot']);

function walk(dir, base = '') {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      if (EXCLUDE_DIRS.has(name)) continue;
      out.push(...walk(full, rel));
    } else {
      if (EXCLUDE_FILE_RE.test(name)) continue;
      out.push({ rel, full });
    }
  }
  return out;
}

(async () => {
  const files = walk(ROOT);
  console.log(`源码文件: ${files.length}`);
  const items = [];
  for (const f of files) {
    const buf = fs.readFileSync(f.full);
    const isBin = BINARY_EXT.has(path.extname(f.rel).toLowerCase()) || buf.includes(0);
    const blob = api('POST', `${BASE}/git/blobs`,
      isBin ? { content: buf.toString('base64'), encoding: 'base64' }
            : { content: buf.toString('utf8'), encoding: 'utf-8' });
    if (!blob.sha) throw new Error(`blob 失败 ${f.rel}`);
    items.push({ path: f.rel, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const tree = api('POST', `${BASE}/git/trees`, { tree: items });
  if (!tree.sha) throw new Error('tree 创建失败');
  const ref = api('GET', `${BASE}/git/ref/heads/${BRANCH}`);
  const parent = ref && ref.object ? ref.object.sha : null;
  const commit = api('POST', `${BASE}/git/commits`, {
    message: `chore: 更新源码 ${new Date().toISOString()}`,
    tree: tree.sha,
    parents: parent ? [parent] : []
  });
  if (!commit.sha) throw new Error('commit 创建失败');
  const res = parent
    ? api('PATCH', `${BASE}/git/refs/heads/${BRANCH}`, { sha: commit.sha, force: true })
    : api('POST', `${BASE}/git/refs`, { ref: `refs/heads/${BRANCH}`, sha: commit.sha });
  console.log('commit:', commit.sha);
  console.log('ref:', res.ref || JSON.stringify(res).slice(0, 200));
  console.log(`仓库: https://github.com/${OWNER}/${REPO}/tree/${BRANCH}`);
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
