import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const mode = process.argv[2] || 'clean'

const CLEAN_DIRS = [
  'target',
  path.join('src-tauri', 'target'),
  path.join('src-tauri', 'target-check'),
  'dist',
  '.vite',
]

const BUNDLE_DIRS = [
  path.join(rootDir, 'target', 'release', 'bundle'),
  path.join(rootDir, 'src-tauri', 'target', 'release', 'bundle'),
]

function removeDirIfExists(relPath) {
  const fullPath = path.join(rootDir, relPath)
  if (!fs.existsSync(fullPath)) return
  console.log(`[clean] Removing ${relPath}...`)
  fs.rmSync(fullPath, { recursive: true, force: true })
}

function cleanArtifacts() {
  for (const dir of CLEAN_DIRS) {
    removeDirIfExists(dir)
  }
  console.log('[clean] Done.')
}

function copyInstallersOut() {
  const outDir = path.join(rootDir, 'build-output')
  const allowedExt = new Set(['.exe', '.msi', '.appimage', '.deb', '.rpm', '.dmg'])
  let copied = 0

  for (const bundleRoot of BUNDLE_DIRS) {
    if (!fs.existsSync(bundleRoot)) continue
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          walk(full)
        } else if (allowedExt.has(path.extname(entry.name).toLowerCase())) {
          fs.mkdirSync(outDir, { recursive: true })
          const dest = path.join(outDir, entry.name)
          fs.copyFileSync(full, dest)
          console.log(`[build] Saved installer -> build-output/${entry.name}`)
          copied++
        }
      }
    }
    walk(bundleRoot)
  }

  if (copied === 0) {
    console.log('[build] No installer files found in bundle directory.')
  }
}

function runNpmScript(scriptName) {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const res = spawnSync(npmCmd, ['run', scriptName], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  return res.status ?? 1
}

if (mode === 'clean') {
  cleanArtifacts()
} else if (mode === 'build') {
  let exitCode = 1
  try {
    exitCode = runNpmScript('tauri:build')
    if (exitCode === 0) {
      copyInstallersOut()
    }
  } finally {
    cleanArtifacts()
  }
  process.exit(exitCode)
} else if (mode === 'dev') {
  let exitCode = 1
  try {
    exitCode = runNpmScript('tauri:dev')
  } finally {
    cleanArtifacts()
  }
  process.exit(exitCode)
} else {
  console.error(`Unknown mode "${mode}". Use: build | dev | clean`)
  process.exit(1)
}
