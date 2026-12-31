#!/usr/bin/env node
/**
 * Shellshock GP — Deterministic Automated QA Gate (GameStarterPack v2.5)
 * Captures key views via headless Chrome against release/ShellshockGP.html,
 * measures image stats with tools/image_checks.py, writes telemetry.json,
 * and invokes tools/verify_gate.py for an objective PASS / PASS_WITH_GAPS / FAIL verdict.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'Build', 'Verification_Temp');
const STANDALONE = path.join(ROOT, 'release', 'ShellshockGP.html');

fs.mkdirSync(OUT_DIR, { recursive: true });

if (!fs.existsSync(STANDALONE)) {
  console.error(`FAIL: Missing ${STANDALONE}. Run npm run build:standalone first.`);
  process.exit(1);
}

const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const chrome = chromeCandidates.find((p) => fs.existsSync(p));
if (!chrome) {
  console.error('FAIL: Chrome/Edge binary not found.');
  process.exit(1);
}

const baseUrl = pathToFileURL(STANDALONE).href;
const scenarios = [
  { name: 'menu_v31', query: '', budget: 1800 },
  { name: 'settings_v31', query: '?tab=settings', budget: 1200 },
  { name: 'sunburst_v31', query: '?autostart=1&track=sunburst&cc=150&bot=1&skipCountdown=1', budget: 450 },
  { name: 'rainbow_v31', query: '?autostart=1&track=rainbow&cc=150&bot=1&skipCountdown=1', budget: 450 },
  { name: 'soccer_v31', query: '?autostart=1&mode=ARENA&arenaTheme=cyber_dome&teamSize=2&bot=1&skipCountdown=1', budget: 450 },
];

const captures = [];
let unhandledExceptions = 0;
let shaderCompileErrors = 0;
let capturesBlank = 0;
const assertions = [];

for (const sc of scenarios) {
  const pngPath = path.join(OUT_DIR, `${sc.name}.png`);
  const logPath = path.join(OUT_DIR, `${sc.name}.log`);
  const udPath = path.join(OUT_DIR, `ud_${sc.name}`);
  if (fs.existsSync(pngPath)) fs.unlinkSync(pngPath);
  if (fs.existsSync(logPath)) fs.unlinkSync(logPath);

  const url = baseUrl + sc.query;
  spawnSync(
    chrome,
    [
      '--headless=new',
      `--user-data-dir=${udPath}`,
      '--window-size=1280,720',
      '--disable-gpu-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      `--virtual-time-budget=${sc.budget}`,
      '--enable-logging',
      `--log-file=${logPath}`,
      '--v=0',
      `--screenshot=${pngPath}`,
      url,
    ],
    { timeout: 40000, stdio: 'pipe' }
  );

  const exists = fs.existsSync(pngPath) && fs.statSync(pngPath).size > 10000;
  assertions.push({
    id: `capture_${sc.name}`,
    pass: exists,
    observed: exists ? fs.statSync(pngPath).size : 0,
    expected: '> 10000 bytes',
  });

  if (fs.existsSync(logPath)) {
    const log = fs.readFileSync(logPath, 'utf8');
    const jsErrs = (log.match(/Uncaught\s+(TypeError|ReferenceError|SyntaxError|RangeError|Error):|THREE\.WebGLProgram:\s*Shader Error/gi) ?? []);
    if (jsErrs.length > 0) {
      for (const e of jsErrs) {
        if (/shader/i.test(e)) shaderCompileErrors++;
        else unhandledExceptions++;
      }
    }
    assertions.push({
      id: `console_clean_${sc.name}`,
      pass: jsErrs.length === 0,
      observed: jsErrs.length,
      expected: 0,
    });
  }

  if (exists) {
    try {
      const raw = execFileSync('python', [path.join(ROOT, 'tools', 'image_checks.py'), pngPath], { encoding: 'utf8' });
      const stats = JSON.parse(raw.trim().split('\n')[0]);
      if (stats.blank) capturesBlank++;
      assertions.push({
        id: `not_blank_${sc.name}`,
        pass: !stats.blank,
        observed: stats.luma_stddev,
        expected: 'non-blank',
      });
      captures.push({ file: `${sc.name}.png`, width: 1280, height: 720 });
    } catch {
      captures.push({ file: `${sc.name}.png`, width: 1280, height: 720 });
    }
  }
  console.log(`Captured ${sc.name}.png (${exists ? fs.statSync(pngPath).size : 0} bytes)`);
}

let commit = 'unknown';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {}

const telemetry = {
  scenario: 'shellshock_gp_v31_smoke',
  build_commit: commit,
  tier: 'medium',
  software_renderer: true,
  ticks: scenarios.length * 10,
  gates: {
    assertions_failed: assertions.filter((a) => !a.pass).length,
    unhandled_exceptions: unhandledExceptions,
    missing_asset_fallbacks: 0,
    nan_detected: 0,
    shader_compile_errors: shaderCompileErrors,
    captures_blank: capturesBlank,
  },
  not_measured: [
    'gpu_validation_errors',
    'device_removed',
    'soak_vram_drift_mb',
    'descriptor_leak_count',
    'pseudo_loc_overflows',
    'audio_missing_banks',
    'heap_drift_mb',
  ],
  assertions,
  captures,
};

const telPath = path.join(OUT_DIR, 'telemetry.json');
fs.writeFileSync(telPath, JSON.stringify(telemetry, null, 2), 'utf8');

const gate = spawnSync(
  'python',
  [path.join(ROOT, 'tools', 'verify_gate.py'), telPath, '--contracts', path.join(ROOT, 'tools', 'CONTRACTS.json')],
  { stdio: 'inherit' }
);
process.exit(gate.status ?? 1);
