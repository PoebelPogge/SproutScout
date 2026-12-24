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

const versionTsPath = path.join(rootDir, 'shared', 'src', 'version.ts');
const versionTsContent = `export const APP_VERSION = '${version}';\n`;
if (!fs.existsSync(versionTsPath) || fs.readFileSync(versionTsPath, 'utf8') !== versionTsContent) {
  fs.writeFileSync(versionTsPath, versionTsContent, 'utf8');
  console.log(`Updated shared/src/version.ts -> ${version}`);
  updatedCount++;
}

const envExamplePath = path.join(rootDir, '.env.example');
if (fs.existsSync(envExamplePath)) {
  const content = fs.readFileSync(envExamplePath, 'utf8');
  const updated = content.replace(/^VERSION=.*$/m, `VERSION=${version}`);
  if (updated !== content) {
    fs.writeFileSync(envExamplePath, updated, 'utf8');
    console.log(`Updated .env.example -> ${version}`);
    updatedCount++;
  }
}

console.log(`Done. Synced version ${version} across monorepo packages.`);
