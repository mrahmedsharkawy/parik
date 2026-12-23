// Run in the disposable Codemagic checkout after flutter pub get.
// Only the core library is linked. SwiftPM also resolves the unused extensions
// archive, so drop those targets from a private copy of the pinned package.
const fs = require('node:fs');
const path = require('node:path');
const {fileURLToPath} = require('node:url');
const {execFileSync} = require('node:child_process');
const source = 'https://github.com/masicai/onnxruntime-swift-package-manager';
const config = JSON.parse(fs.readFileSync('.dart_tool/package_config.json'));
const plugin = config.packages.find(p => p.name === 'flutter_onnxruntime');
const root = fs.mkdtempSync(path.resolve('.dart_tool/ios-ort-'));
const ort = path.join(root, 'onnxruntime-swift-package-manager');
execFileSync('git', ['clone', '--depth=1', '--branch=1.23.1', source, ort]);
const revision = execFileSync('git', ['rev-parse','HEAD'], {cwd:ort}).toString().trim();
if (revision !== '57f28b1fdd6fe33585370b146a46c597d6750953') throw Error('Unexpected ORT revision');
const manifest = path.join(ort,'Package.swift');
let swift = fs.readFileSync(manifest,'utf8').replaceAll('\r\n','\n');
function omit(start, end) {
  const i = swift.indexOf(start);
  const j = end ? swift.indexOf(end,i) : swift.length;
  if (i < 0 || j <= i) throw Error('Unexpected Swift manifest');
  swift = swift.slice(0,i) + swift.slice(j);
}
omit('.library(name: "onnxruntime_extensions"', '],\n    dependencies:');
omit('.target(name: "OnnxRuntimeExtensions"', '],\n    cxxLanguageStandard:');
omit('if let ext_pod_archive_path');
if (!swift.includes('onnxruntime-libs-1.23.0.zip')) throw Error('Missing core runtime');
fs.writeFileSync(manifest,swift);
const copy = path.join(root,'flutter_onnxruntime');
fs.cpSync(fileURLToPath(plugin.rootUri),copy,{recursive:true});
const file = path.join(copy,'ios/flutter_onnxruntime/Package.swift');
const original = fs.readFileSync(file,'utf8');
const patched = original.replace(`.package(url: "${source}", exact: "1.23.1")`,
  `.package(path: "${ort}")`);
if (patched === original) throw Error('Check flutter_onnxruntime package version');
fs.writeFileSync(file,patched);
fs.writeFileSync('pubspec_overrides.yaml',
  'dependency_overrides:\n  flutter_onnxruntime:\n    path: '+JSON.stringify(copy)+'\n',{flag:'wx'});
