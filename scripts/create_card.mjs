#!/usr/bin/env node
/**
 * xmas-tree-card · create_card.mjs
 *
 * Build a personalized Christmas tree card (name + blessing + any mp3)
 * and publish it as a public GitHub Pages site.
 *
 * Usage:
 *   node scripts/create_card.mjs --name "Jadiy" \
 *        --blessing "圣诞快乐，天天开心" \
 *        --music "C:/path/to/song.mp3" [--greeting "Merry Christmas"] \
 *        [--music-title "歌名"] [--repo custom-repo-name] [--owner gh-user] \
 *        [--workdir build-root] [--dry-run]
 *
 * Requires: Node 18+, git, gh CLI (logged in: `gh auth login`).
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(SKILL_DIR, 'assets', 'template.html');

// ---------------------------------------------------------------- CLI args
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) fail(`Missing value for ${a}`);
      args[key] = val;
      i++;
    } else {
      fail(`Unexpected argument: ${a}`);
    }
  }
  return args;
}

function fail(msg) {
  console.error('Error: ' + msg);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    shell: false,
    ...opts,
  });
  if (res.error) fail(`${cmd} failed to start: ${res.error.message}`);
  if (res.status !== 0) {
    const detail = [res.stdout, res.stderr].filter(Boolean).join('\n').trim();
    fail(`${cmd} ${args.join(' ')} failed (exit ${res.status})${detail ? '\n' + detail.slice(-1200) : ''}`);
  }
  return (res.stdout || '').trim();
}

function tryRun(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: 'utf8', shell: false, ...opts });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- helpers
async function ensureDeps() {
  try {
    await import('pinyin-pro');
  } catch {
    console.error('Installing pinyin-pro into skill scripts folder…');
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const res = spawnSync(npm, ['install', '--no-audit', '--no-fund', '--omit=dev'], {
      cwd: __dirname, encoding: 'utf8', shell: process.platform === 'win32',
    });
    if (res.status !== 0) fail('npm install failed:\n' + (res.stderr || res.stdout || ''));
  }
}

let pinyinFn;
async function loadPinyin() {
  await ensureDeps();
  const mod = await import('pinyin-pro');
  pinyinFn = mod.pinyin;
}

function toSlug(text) {
  const tokens = pinyinFn(String(text), {
    toneType: 'none',
    type: 'array',
    nonZh: 'consecutive',
    v: true,
  });
  return tokens
    .join('-')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function truncateSlug(slug, max = 80) {
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max);
  const idx = cut.lastIndexOf('-');
  return (idx > 10 ? cut.slice(0, idx) : cut).replace(/-+$/g, '');
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsStringLiteral(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function ghJson(args, opts = {}) {
  const out = run('gh', args, opts);
  return out ? JSON.parse(out) : null;
}

function getViewer() {
  const user = ghJson(['api', 'user']);
  return { login: user.login, name: user.name || user.login };
}

function repoExists(owner, repo) {
  const r = tryRun('gh', ['api', `repos/${owner}/${repo}`, '--jq', '.name']);
  return r.status === 0;
}

// ---------------------------------------------------------------- render
function renderCard({ name, blessing, greeting, musicTitle, musicPath, musicUrls, photos, outDir }) {
  const template = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const safeName = String(name).trim();
  const safeBlessing = String(blessing).replace(/\s*\n+\s*/g, ' ').trim();
  const safeGreeting = String(greeting || 'Merry Christmas').replace(/\s+/g, ' ').trim();

  const photoPaths = (photos || []).map(p => path.resolve(String(p).trim())).filter(Boolean);
  if (photoPaths.length > 7) fail('At most 7 photos are supported (one photo ornament per second).');
  const photoData = photoPaths.map(p => {
    if (!fs.existsSync(p) || !fs.statSync(p).isFile()) fail(`Photo file not found: ${p}`);
    const ext = path.extname(p).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) fail(`Unsupported photo format: ${p}`);
    const size = fs.statSync(p).size;
    if (size > 12 * 1024 * 1024) fail(`Photo is larger than 12 MB, please compress it first: ${p}`);
    return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
  });

  const lines = [];
  const firstLine = safeName ? `${safeName}, ${safeGreeting}` : safeGreeting;
  if (firstLine) lines.push(firstLine);
  if (safeBlessing) lines.push(safeBlessing);
  if (!lines.length) fail('name / blessing cannot both be empty');

  const extraUrls = (musicUrls || []).map(u => String(u).trim()).filter(Boolean);
  const musicUrlList = [...new Set([...extraUrls, './music.mp3'])];
  const html = template
    .replace('__TITLE__', () => escapeHtml(`送给 ${safeName || '你'} 的圣诞树 🎄`))
    .replace('__MUSIC_TITLE__', () => escapeHtml(musicTitle || '背景音乐'))
    .replace('__TEXT_JSON__', () => jsStringLiteral(lines.slice(0, 2)))
    .replace('__MUSIC_URLS_JSON__', () => jsStringLiteral(musicUrlList))
    .replace('__PHOTOS_JSON__', () => jsStringLiteral(photoData));

  if (html.includes('__TITLE__') || html.includes('__MUSIC_TITLE__') || html.includes('__TEXT_JSON__') || html.includes('__PHOTOS_JSON__') || html.includes('__MUSIC_URLS_JSON__')) {
    fail('Template placeholder replacement failed');
  }

  fs.mkdirSync(outDir, { recursive: true });
  const htmlPath = path.join(outDir, 'index.html');
  fs.writeFileSync(htmlPath, html, 'utf8');

  const musicOut = path.join(outDir, 'music.mp3');
  fs.copyFileSync(musicPath, musicOut);
  return { htmlPath, musicPath: musicOut, lines };
}

// ---------------------------------------------------------------- publish
// Uses the GitHub REST API through `gh api` instead of `git push`, so
// publishing still works on networks where github.com:443 is unreachable
// but api.github.com is available.
function uploadRepoFile({ owner, repo, name, filePath }) {
  const content = fs.readFileSync(filePath).toString('base64');
  let sha = null;
  const existing = tryRun('gh', ['api', `repos/${owner}/${repo}/contents/${name}`, '--jq', '.sha'], { encoding: 'utf8' });
  if (existing.status === 0) sha = existing.stdout.trim() || null;
  const body = { message: `${sha ? 'Update' : 'Add'} ${name}`, content };
  if (sha) body.sha = sha;
  const put = tryRun('gh', ['api', '--method', 'PUT', `repos/${owner}/${repo}/contents/${name}`, '--input', '-', '--jq', '.commit.sha'], {
    input: JSON.stringify(body), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  if (put.status !== 0) {
    fail(`Uploading ${name} to ${owner}/${repo} failed:\n` + ((put.stderr || '') + (put.stdout || '')).slice(-1200));
  }
}

async function publish({ outDir, owner, repo }) {
  const existed = repoExists(owner, repo);
  if (!existed) {
    const created = tryRun('gh', ['repo', 'create', `${owner}/${repo}`, '--public',
      '--description', 'Personalized Christmas tree card (generated with xmas-tree-card skill)']);
    if (created.status !== 0 && !/already exists/i.test((created.stderr || '') + (created.stdout || ''))) {
      fail('Could not create repository:\n' + ((created.stderr || '') + (created.stdout || '')).slice(-800));
    }
    await sleep(1500);
  }
  uploadRepoFile({ owner, repo, name: 'index.html', filePath: path.join(outDir, 'index.html') });
  uploadRepoFile({ owner, repo, name: 'music.mp3', filePath: path.join(outDir, 'music.mp3') });

  // Enable GitHub Pages if needed
  const pages = tryRun('gh', ['api', `repos/${owner}/${repo}/pages`], { encoding: 'utf8' });
  if (pages.status !== 0) {
    const created = tryRun('gh', ['api', '--method', 'POST', `repos/${owner}/${repo}/pages`, '--input', '-'], {
      input: JSON.stringify({ source: { branch: 'main', path: '/' } }),
      encoding: 'utf8',
    });
    if (created.status !== 0 && !/already exists/i.test((created.stderr || '') + (created.stdout || ''))) {
      fail('Could not enable GitHub Pages:\n' + (created.stderr || created.stdout || ''));
    }
  }

  const url = `https://${owner}.github.io/${repo}/`;
  // Wait for the Pages build to finish, then verify the URL responds.
  let built = false;
  let lastStatus = 'unknown';
  for (let i = 0; i < 40; i++) {
    await sleep(4000);
    const r = tryRun('gh', ['api', `repos/${owner}/${repo}/pages/builds/latest`], { encoding: 'utf8' });
    if (r.status === 0) {
      try {
        lastStatus = JSON.parse(r.stdout).status;
        if (lastStatus === 'built') { built = true; break; }
      } catch {}
    }
  }
  let reachable = false;
  for (let i = 0; i < 8; i++) {
    try {
      const res = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (res.ok) { reachable = true; break; }
    } catch {}
    await sleep(3000);
  }
  return { url, built, reachable, lastStatus, existed };
}

// ---------------------------------------------------------------- main
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(`Usage:
  node scripts/create_card.mjs --name <称呼> --blessing <祝福语> --music <xx.mp3>
      [--photos "photo1.jpg,photo2.jpg,..."] [--greeting "Merry Christmas"]
      [--music-title <歌名>] [--repo <仓库名>] [--owner <GitHub 用户名>]
      [--workdir <构建目录>] [--dry-run]

Options:
  --name         收礼人称呼，如 Jadiy / 小明（必填）
  --blessing     祝福语，页面第二行（必填）
  --music        本地 mp3 文件路径（必填）
  --photos       可选，最多 7 张照片，用逗号分隔；上传后每秒出现 1 张挂在圣诞树上
  --music-url    可选，更快的 mp3 直链（可用英文逗号传多个）；会优先播放，失败或超时自动回退 ./music.mp3
  --greeting     第一行英文祝福，默认 "Merry Christmas"
  --music-title  声音按钮提示文字，默认取 mp3 文件名
  --repo         仓库名（即链接里的路径），默认 <名字>-merry-christmas-<祝福语拼音>
  --owner        GitHub 用户名，默认取 gh 当前登录账号
  --workdir      本地构建目录，默认 ~/.xmas-tree-card
  --dry-run      只生成页面，不推送 GitHub
`);
    return;
  }
  for (const k of ['name', 'blessing', 'music']) {
    if (!args[k]) fail(`Missing required --${k}. Use --help for usage.`);
  }

  const musicPath = path.resolve(args.music);
  if (!fs.existsSync(musicPath) || !fs.statSync(musicPath).isFile()) fail(`Music file not found: ${musicPath}`);
  if (path.extname(musicPath).toLowerCase() !== '.mp3') fail('Music must be an .mp3 file');
  const musicSize = fs.statSync(musicPath).size;
  if (musicSize < 1024) fail('Music file looks empty');
  if (musicSize > 95 * 1024 * 1024) fail('Music file is larger than 95 MB; GitHub rejects larger files');

  await loadPinyin();

  const nameSlug = toSlug(args.name) || 'friend';
  const blessingSlug = toSlug(args.blessing) || 'merry-christmas';
  const repo = args.repo || truncateSlug(`${nameSlug}-merry-christmas-${blessingSlug}`, 90);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo)) fail(`Invalid repo name: ${repo}`);

  const workroot = path.resolve(args.workdir || path.join(os.homedir(), '.xmas-tree-card'));
  const owner = args.owner || (args.dryRun ? 'dry-run' : getViewer().login);
  const musicTitle = args.musicTitle || path.parse(musicPath).name;

  const meta = {
    name: args.name,
    blessing: args.blessing,
    greeting: args.greeting || 'Merry Christmas',
    musicTitle,
    musicPath,
    musicUrls: args.musicUrl ? String(args.musicUrl).split(',').map(s => s.trim()).filter(Boolean) : [],
    photos: args.photos ? String(args.photos).split(',').map(s => s.trim()).filter(Boolean) : [],
  };

  if (args.dryRun) {
    const outDir = path.join(workroot, repo);
    const built = renderCard({ ...meta, outDir });
    console.log(JSON.stringify({ ok: true, dryRun: true, repo, outDir, ...built }, null, 2));
    return;
  }

  const outDir = path.join(workroot, repo);
  fs.mkdirSync(outDir, { recursive: true });

  const built = renderCard({ ...meta, outDir });
  const pub = await publish({ outDir, owner, repo });

  console.log(JSON.stringify({
    ok: true,
    url: pub.url,
    repo: `${owner}/${repo}`,
    updated: pub.existed,
    built: pub.built,
    pagesStatus: pub.lastStatus,
    reachable: pub.reachable,
    localDir: outDir,
    lines: built.lines,
  }, null, 2));
}

main().catch(err => {
  console.error(err?.stack || String(err));
  process.exit(1);
});