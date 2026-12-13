#!/usr/bin/env node
// Prefix of every workspace package `test` script:
//   "test": "node ../../scripts/test-guard.mjs \"<real command>\""
// pnpm appends the caller's arguments after the quoted command, so they are
// argv[3..]. A Mac runs targeted tests only: with no file or name filter the
// guard refuses the whole package suite. CI and Linux boxes are never refused.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function refuses(args, platform, env) {
  if (platform !== 'darwin' || env.KORTIX_FULL_TEST === '1') return false;
  if (env.CI && env.CI !== 'false' && env.CI !== '0') return false;
  const targeted = args.some(
    (arg) => !arg.startsWith('-') || arg === '-t' || arg.startsWith('--test-name-pattern'),
  );
  return !targeted;
}

function findExeOnPath(name, pathValue) {
  for (const dir of (pathValue || '').split(delimiter).filter(Boolean)) {
    const candidate = join(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function buildWindowsExec(env) {
  const nextEnv = { ...env };
  const currentPath = nextEnv.PATH || nextEnv.Path || '';
  const prependDirs = [];

  const bunBin = join(homedir(), '.bun', 'bin');
  if (existsSync(bunBin)) prependDirs.push(bunBin);

  const candidateShellDirs = [];
  const gitExe = findExeOnPath('git.exe', currentPath);
  if (gitExe) {
    const gitRoot = resolve(dirname(gitExe), '..');
    candidateShellDirs.push(join(gitRoot, 'usr', 'bin'), join(gitRoot, 'bin'));
  }

  const localPrograms = process.env.LOCALAPPDATA
    ? join(process.env.LOCALAPPDATA, 'Programs')
    : join(homedir(), 'AppData', 'Local', 'Programs');
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

  for (const base of [
    join(programFiles, 'Git'),
    join(programFilesX86, 'Git'),
    join(localPrograms, 'Git'),
    join(localPrograms, 'MinGit'),
  ]) {
    candidateShellDirs.push(join(base, 'usr', 'bin'), join(base, 'bin'));
  }

  let shExe = findExeOnPath('bash.exe', currentPath) || findExeOnPath('sh.exe', currentPath);
  let bashExe = findExeOnPath('bash.exe', currentPath);

  for (const dir of candidateShellDirs) {
    if (!existsSync(dir)) continue;
    const dirBash = join(dir, 'bash.exe');
    const dirSh = join(dir, 'sh.exe');
    if (existsSync(dirBash) || existsSync(dirSh)) {
      if (!prependDirs.includes(dir)) prependDirs.push(dir);
      if (!bashExe && existsSync(dirBash)) bashExe = dirBash;
      if (!shExe) shExe = existsSync(dirBash) ? dirBash : dirSh;
    }
  }

  if (prependDirs.length > 0) {
    const updatedPath = [...prependDirs, ...currentPath.split(delimiter).filter((d) => d && !prependDirs.includes(d))].join(delimiter);
    nextEnv.PATH = updatedPath;
    if ('Path' in nextEnv && nextEnv.Path !== updatedPath) nextEnv.Path = updatedPath;
  }

  return { env: nextEnv, shExe, hasBash: Boolean(bashExe) };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  // KORTIX_TEST_GUARD_PLATFORM: tests only, to prove the Linux path on a Mac.
  if (refuses(args, process.env.KORTIX_TEST_GUARD_PLATFORM || process.platform, process.env)) {
    const pkg = process.env.npm_package_name || '<pkg>';
    console.error(
      `refused: whole ${pkg} suite on a Mac; pass the test file(s): pnpm --filter ${pkg} test <file>  (KORTIX_FULL_TEST=1 overrides)`,
    );
    process.exit(2);
  }
  if (process.platform === 'win32') {
    const { env, shExe, hasBash } = buildWindowsExec(process.env);
    if (shExe) {
      const script = hasBash
        ? `${command} "$@"`
        : `bash() { "${shExe.replace(/\\/g, '/')}" "$@"; }; export -f bash; ${command} "$@"`;
      const run = spawnSync(shExe, ['-c', script, 'sh', ...args], { stdio: 'inherit', env });
      process.exit(run.status ?? 1);
    }
    const run = spawnSync(command, args, { stdio: 'inherit', shell: true, env });
    process.exit(run.status ?? 1);
  }
  const run = spawnSync('sh', ['-c', `${command} "$@"`, 'sh', ...args], { stdio: 'inherit' });
  process.exit(run.status ?? 1);
}
