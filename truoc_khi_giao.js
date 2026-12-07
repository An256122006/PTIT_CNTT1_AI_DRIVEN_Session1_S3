'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function run(command, dir) {
  const r = spawnSync(command, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_PAGER: 'cat',
      LC_ALL: 'C.UTF-8',
      NO_COLOR: '1',
      FORCE_COLOR: '0',
    },
  });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

function parseTestCounts(output) {
  const readCount = name => {
    const match = output.match(new RegExp(`^\\s*(?:#|ℹ)\\s*${name}\\s+(\\d+)`, 'm'));
    return match ? Number(match[1]) : null;
  };
  return {
    tests: readCount('tests'),
    pass: readCount('pass'),
    fail: readCount('fail'),
  };
}

function realPathLower(p) {
  const resolved = path.resolve(p);
  try {
    return (fs.realpathSync.native ? fs.realpathSync.native(resolved) : fs.realpathSync(resolved)).toLowerCase();
  } catch (e) {
    return resolved.toLowerCase();
  }
}

function checkRepo(targetDir) {
  const absDir = path.resolve(targetDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    return { ok: false, errors: [`Thư mục không tồn tại: ${absDir}`], ignored: [], counts: null };
  }

  const inTree = run('git rev-parse --is-inside-work-tree', absDir);
  const topLevel = run('git rev-parse --show-toplevel', absDir);
  const isRootRepo =
    inTree.code === 0 &&
    inTree.out.trim() === 'true' &&
    topLevel.code === 0 &&
    realPathLower(topLevel.out.trim()) === realPathLower(absDir);

  if (!isRootRepo) {
    return { ok: false, errors: ['Thư mục không phải là một repo git.'], ignored: [], counts: null };
  }

  const errors = [];
  const headCheck = run('git rev-parse --verify HEAD', absDir);
  if (headCheck.code !== 0) {
    errors.push('Repo git chưa có commit nào.');
  }

  const shortStatus = run('git status --short', absDir);
  if (shortStatus.code !== 0) {
    errors.push('Không chạy được git status --short.');
  } else if (shortStatus.out.trim() !== '') {
    errors.push('Working tree chưa sạch (git status --short còn thay đổi chưa commit).');
  }

  const ignoredStatus = run('git status --short --ignored', absDir);
  const ignored = ignoredStatus.code === 0
    ? ignoredStatus.out
        .split(/\r?\n/)
        .filter(line => line.startsWith('!! '))
        .map(line => line.slice(3).trim())
    : [];

  const testRun = run('npm test', absDir);
  const counts = parseTestCounts(testRun.out);
  if (counts.tests === null || counts.tests < 1) {
    errors.push(
      testRun.code !== 0
        ? `npm test thất bại (mã thoát ${testRun.code}) và không chạy được ít nhất 1 test.`
        : 'npm test không chạy được ít nhất 1 test.'
    );
  } else if (counts.fail !== 0) {
    errors.push(`npm test có ${counts.fail} test lỗi (tests: ${counts.tests}, pass: ${counts.pass}, fail: ${counts.fail}).`);
  } else if (testRun.code !== 0) {
    errors.push(`Lệnh npm test thoát với mã ${testRun.code}.`);
  }

  return {
    ok: errors.length === 0,
    errors,
    ignored,
    counts,
  };
}

function main() {
  const targetDir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
  const result = checkRepo(targetDir);

  if (result.ignored.length > 0) {
    console.log(`Nhắc nhở (không chặn): có mục bị .gitignore bỏ qua (nằm ngoài git): ${result.ignored.join(', ')}`);
  }

  if (!result.ok) {
    console.log('CHƯA ĐƯỢC GIAO VIỆC:');
    for (const err of result.errors) {
      console.log(`- ${err}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`ĐƯỢC GIAO VIỆC (tests: ${result.counts.tests}, pass: ${result.counts.pass}, fail: ${result.counts.fail}).`);
  process.exitCode = 0;
}

if (require.main === module) {
  main();
}

module.exports = { run, parseTestCounts, checkRepo };
