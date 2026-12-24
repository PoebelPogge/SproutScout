#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const versionFilePath = path.join(rootDir, 'VERSION');

if (!fs.existsSync(versionFilePath)) {
  console.error('VERSION file not found at:', versionFilePath);
  process.exit(1);
}

const version = fs.readFileSync(versionFilePath, 'utf8').trim();

if (!version) {
  console.error('VERSION file is empty!');
  process.exit(1);
}

const targetPackageFiles = [
  path.join(rootDir, 'package.json'),
  path.join(rootDir, 'backend', 'package.json'),
  path.join(rootDir, 'frontend', 'package.json'),
  path.join(rootDir, 'shared', 'package.json')
];

let updatedCount = 0;

for (const pkgPath of targetPackageFiles) {
  if (fs.existsSync(pkgPath)) {
    const content = fs.readFileSync(pkgPath, 'utf8');
    const pkg = JSON.parse(content);
    if (pkg.version !== version) {
      pkg.version = version;
      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      console.log(`Updated ${path.relative(rootDir, pkgPath)} -> ${version}`);
      updatedCount++;
    } else {
      console.log(`Unchanged ${path.relative(rootDir, pkgPath)} (${version})`);
    }
  }
}

console.log(`Done. Synced version ${version} across monorepo packages.`);
