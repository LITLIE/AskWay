/** Package the two existing APKs after checking their signed, embedded metadata. No build or download. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workspace = resolve(project, '../..');
const scratch = resolve(workspace, '.agent_tmp/askway-resume/package');
const evidence = resolve(project, process.env.ASKWAY_EVIDENCE_DIR || 'docs/upgrade-2026-10-09');
const java = 'C:/Program Files/Eclipse Adoptium/jdk-21.0.10.7-hotspot/bin/java.exe';
const signer = 'D:/AndroidSdk/Sdk/build-tools/34.0.0/lib/apksigner.jar';
const aapt = 'D:/AndroidSdk/Sdk/build-tools/34.0.0/aapt.exe';
for (const tool of [java, signer, aapt]) {
  if (!existsSync(tool)) throw new Error(`Required existing tool missing: ${tool}; no download attempted.`);
}
function insideWorkspace(path) {
  const suffix = relative(workspace, path);
  if (isAbsolute(suffix) || suffix === '..' || suffix.startsWith(`..${sep}`) || resolve(workspace, suffix) !== path) {
    throw new Error(`Output outside workspace: ${path}`);
  }
  let current = workspace;
  for (const part of suffix.split(sep)) {
    current = resolve(current, part);
    if (existsSync(current) && lstatSync(current).isSymbolicLink()) {
      throw new Error(`Refusing to write through a symbolic link or junction: ${current}`);
    }
  }
  return path;
}
mkdirSync(insideWorkspace(scratch), { recursive: true });
mkdirSync(insideWorkspace(evidence), { recursive: true });
mkdirSync(resolve(scratch, 'java-user'), { recursive: true });
const env = {
  ...process.env, TEMP: scratch, TMP: scratch, NODE_DISABLE_COMPILE_CACHE: '1',
  JAVA_TOOL_OPTIONS: '', JDK_JAVA_OPTIONS: '', _JAVA_OPTIONS: '',
};
function run(executable, args, cwd = project) {
  const result = spawnSync(executable, args, {
    cwd, env, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`${executable} failed (${result.status}): ${result.error?.message ?? result.stderr ?? ''}`);
  }
  return (result.stdout ?? '') + (result.stderr ?? '');
}
const javaOptions = [
  '-XX:-UsePerfData', '-Dfile.encoding=UTF-8', `-Djava.io.tmpdir=${scratch}`,
  `-Duser.home=${resolve(scratch, 'java-user')}`, `-XX:ErrorFile=${resolve(scratch, 'hs_err_pid%p.log')}`,
];
const checked = [];
for (const variant of ['debug', 'release']) {
  const outputDir = resolve(project, `askway-android/app/build/outputs/apk/${variant}`);
  const metadata = JSON.parse(readFileSync(resolve(outputDir, 'output-metadata.json'), 'utf8'));
  const element = metadata.elements?.[0];
  if (metadata.applicationId !== 'com.askway.app' || metadata.elements?.length !== 1 ||
      !/^\d+\.\d+\.\d+$/.test(element?.versionName ?? '') ||
      !Number.isSafeInteger(element?.versionCode) || element.outputFile !== `app-${variant}.apk`) {
    throw new Error(`Unexpected ${variant} output metadata; inspect the build before packaging.`);
  }
  const source = resolve(outputDir, element.outputFile);
  // This older Windows aapt cannot decode Chinese absolute paths in argv; an ASCII basename works.
  const badging = run(aapt, ['dump', 'badging', element.outputFile], outputDir);
  const embeddedPackage = badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
  const minSdk = Number(badging.match(/^sdkVersion:'(\d+)'/m)?.[1]);
  const targetSdk = Number(badging.match(/^targetSdkVersion:'(\d+)'/m)?.[1]);
  if (!embeddedPackage || embeddedPackage[1] !== metadata.applicationId ||
      Number(embeddedPackage[2]) !== element.versionCode || embeddedPackage[3] !== element.versionName ||
      !Number.isSafeInteger(minSdk) || minSdk < 1 || !Number.isSafeInteger(targetSdk) || targetSdk < minSdk) {
    throw new Error(`${variant} APK metadata differs from the build output; do not ship it.`);
  }
  const signature = run(java, [...javaOptions, '-jar', signer, 'verify', '--verbose', '--print-certs', source]);
  const certificateSha256 = signature.match(/Signer #1 certificate SHA-256 digest: ([0-9a-f]+)/i)?.[1];
  const certificateSha1 = signature.match(/Signer #1 certificate SHA-1 digest: ([0-9a-f]+)/i)?.[1];
  if (!certificateSha256 || !certificateSha1) throw new Error(`${variant} signer certificate was not reported.`);
  writeFileSync(insideWorkspace(resolve(evidence, `${variant}-signature.log`)), signature, 'utf8');
  const entries = run(aapt, ['list', element.outputFile], outputDir).split(/\r?\n/);
  const abis = [...new Set(entries.map(entry => /^lib\/([^/]+)\//.exec(entry)?.[1]).filter(Boolean))].sort();
  const audioFiles = entries.filter(entry => /^assets\/audio\/[^/]+\.mp3$/i.test(entry)).sort();
  const architectureOk = variant === 'debug'
    ? abis.length === 0
    : ['arm64-v8a', 'armeabi-v7a'].every(abi => abis.includes(abi));
  if (!architectureOk || audioFiles.length !== 20) {
    throw new Error(`${variant} APK architecture differs from its delivery target or does not contain all 20 bundled MP3 files.`);
  }
  const bytes = readFileSync(source);
  checked.push({
    source, variant, file: `AskWay-${element.versionName}-${variant}.apk`,
    applicationId: embeddedPackage[1], versionName: element.versionName, versionCode: element.versionCode,
    minSdk, targetSdk, abis, audioFileCount: audioFiles.length, bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    deliveryTarget: variant === 'debug' ? 'MuMu/x86_64 emulator (native libraries stripped)' : 'ARM64 and ARMv7 Android devices',
    certificateSha256: certificateSha256.toLowerCase(), certificateSha1: certificateSha1.toLowerCase(),
    signatureVerified: true,
  });
}
if (checked[0].versionName !== checked[1].versionName || checked[0].versionCode !== checked[1].versionCode) {
  throw new Error('Debug and release versions differ; build both variants before packaging.');
}
const delivery = insideWorkspace(resolve(project, `交付/AskWay-${checked[0].versionName}`));
mkdirSync(delivery, { recursive: true });
for (const artifact of checked) {
  const destination = insideWorkspace(resolve(delivery, artifact.file));
  copyFileSync(artifact.source, destination);
  if (createHash('sha256').update(readFileSync(destination)).digest('hex') !== artifact.sha256) {
    throw new Error(`Copied APK failed SHA-256 verification: ${artifact.file}`);
  }
}
const manifest = {
  schemaVersion: 1, checkedAt: new Date().toISOString(),
  deviceTested: false,
  note: 'APK signatures and embedded metadata are verified on the computer. MuMu debug installation evidence is documented in docs/release-hardening-2026-12-10/verification.md; the ARM release APK is not device-tested. Static Room schema comparison is documented in docs/release-hardening-2026-12-10/android/room-schema-comparison-2026-12-12.json; device install upgrade and cached-data persistence remain unverified.',
  artifacts: checked.map(({ source, ...artifact }) => artifact),
};
writeFileSync(insideWorkspace(resolve(delivery, 'artifacts.json')), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
writeFileSync(insideWorkspace(resolve(delivery, 'SHA256SUMS.txt')), checked.map(a => `${a.sha256}  ${a.file}`).join('\n') + '\n', 'utf8');
writeFileSync(insideWorkspace(resolve(delivery, 'README.md')), [
  '# AskWay 0.5.0 Android candidates',
  '',
  'Both APKs use application ID `com.askway.app`, version code 8, minSdk 24 and targetSdk 34. `artifacts.json` records embedded metadata, verified signing certificates, ABI targets, file sizes and SHA-256 values; `SHA256SUMS.txt` contains the file checksums.',
  '',
  '- `AskWay-0.5.0-debug.apk` targets the MuMu/x86_64 emulator. Its native libraries are deliberately stripped and its map uses the emulator fallback path. It was installed on the Android 12 MuMu instance for the UI checks listed in `docs/release-hardening-2026-12-10/verification.md`.',
  '- `AskWay-0.5.0-release.apk` contains ARM64 and ARMv7 native libraries for Android devices. Its signature and embedded metadata were verified on the build host; it has not been installed on an ARM device. Static APK comparison shows the 0.4.2 and 0.5.0 Room schemas match, but package-upgrade and cached-data persistence have not been device-tested.',
  '',
].join('\n'), 'utf8');
console.log(JSON.stringify({ delivery, artifacts: manifest.artifacts }, null, 2));
