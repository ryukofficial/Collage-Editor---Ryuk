// Runs before every build (npm "prebuild"): lists the skin-picture repos once and
// writes public/skin-index.json, so the website never has to ask GitHub for
// file lists (slow on weak internet, and limited to 60 requests an hour).
// Three ways to list the pictures, so a bad or expired GITHUB_TOKEN can't leave
// new skins without pictures:
//   1. GitHub API with GITHUB_TOKEN   2. GitHub API without a token
//   3. git itself (a tiny clone with only the file names, no pictures)
// If all three fail, the last index in the repo is kept, and the site looks
// up any missing pictures by name in the browser.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ASSET_REPOS, IMAGE_RE, resolveIndex } from '../src/lib/skinIndex.js'

const heroes = JSON.parse(fs.readFileSync(new URL('../skins.json', import.meta.url), 'utf8'))

async function viaApi(repo, token) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'ryukcreates-build' }
  if (token) headers.Authorization = `Bearer ${token}`
  const r = await fetch(`https://api.github.com/repos/${repo}/git/trees/main`, { headers })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const tree = await r.json()
  return (tree.tree || []).filter(t => t.type === 'blob' && !t.path.includes('/')).map(t => t.path)
}

function viaGit(repo) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skins-'))
  try {
    execFileSync('git', ['clone', '-q', '--depth', '1', '--filter=blob:none', '--no-checkout', `https://github.com/${repo}.git`, dir], { stdio: 'pipe', timeout: 60000 })
    return execFileSync('git', ['-C', dir, '-c', 'core.quotepath=false', 'ls-tree', '--name-only', 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

async function list(repo) {
  const tries = []
  if (process.env.GITHUB_TOKEN) tries.push(['API with token', () => viaApi(repo, process.env.GITHUB_TOKEN)])
  tries.push(['API', () => viaApi(repo, null)], ['git', () => viaGit(repo)])
  const errors = []
  for (const [how, fn] of tries) {
    try { return await fn() } catch (err) { errors.push(`${how}: ${String(err.message).split('\n')[0]}`) }
  }
  throw new Error(`${repo}: ${errors.join('; ')}`)
}

try {
  const files = []
  for (const repo of ASSET_REPOS) for (const name of await list(repo)) if (IMAGE_RE.test(name)) files.push({ name, repo })
  const index = resolveIndex(files, heroes)
  fs.writeFileSync(new URL('../public/skin-index.json', import.meta.url), JSON.stringify({ built: new Date().toISOString(), index }))
  const all = heroes.reduce((n, h) => n + (h.skins || []).length, 0)
  console.log(`[skin-index] ${Object.keys(index).length} of ${all} skins have pictures (${files.length} pictures)`)
} catch (err) {
  console.warn('[skin-index] kept the last index:', err.message)
}
