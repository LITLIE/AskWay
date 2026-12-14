#!/usr/bin/env node
/**
 * Provider permission / connectivity check for PM & backend operators.
 *
 * Loads env the same way the server does (dotenv from askway-server/.env).
 * Never prints secret values — only presence and a masked last-4.
 *
 * Usage (from dev/askway-server):
 *   npm run check:providers
 *   node scripts/check-providers.mjs
 *   node scripts/check-providers.mjs --ping
 *   node scripts/check-providers.mjs --require-keys
 *   node scripts/check-providers.mjs --no-ping
 *
 * Exit codes:
 *   0  configured checks OK, or missing keys SKIPPED (default without --require-keys)
 *   1  a live ping failed, or (--require-keys) a required key/base is missing
 *   2  unexpected script error
 *
 * Budget / quota numbers are NOT invented here — print a human checklist only.
 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { config as loadDotenv } from 'dotenv';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const envPath = resolve(rootDir, '.env');

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log(`Usage: node scripts/check-providers.mjs [--ping|--no-ping] [--require-keys]

Reports map/model provider config (keys masked). Missing keys → SKIPPED (exit 0)
unless --require-keys. With keys present, --ping (default) hits a cheap endpoint
the server already uses; --no-ping only reports config.

Secrets stay in .env on the operator machine. See docs/provider-check.md.`);
  process.exit(0);
}

const requireKeys = args.has('--require-keys');
const doPing = !args.has('--no-ping'); // default: ping when keys present

loadDotenv({ path: envPath });

function str(key, fallback = '') {
  const value = process.env[key];
  return value === undefined || value === '' ? fallback : value;
}

function maskSecret(value) {
  if (!value) return { present: false, masked: '(empty)' };
  if (value.length <= 4) return { present: true, masked: '****' };
  return { present: true, masked: `…${value.slice(-4)}` };
}

function line(label, value) {
  console.log(`  ${label}: ${value}`);
}

function section(title) {
  console.log(`\n== ${title} ==`);
}

/** Cheap Amap geocode used by AmapMapProvider.geocode (珠海). */
async function pingAmap(baseUrl, apiKey) {
  const base = baseUrl.replace(/\/+$/, '');
  const params = new URLSearchParams({
    address: '珠海市',
    city: '珠海',
    key: apiKey,
  });
  const url = `${base}/v3/geocode/geo?${params}`;
  const started = performance.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const latencyMs = Math.round(performance.now() - started);
  let bodyInfo = '';
  try {
    const json = await res.json();
    bodyInfo = `status=${json.status ?? '?'} info=${json.info ?? '?'} infocode=${json.infocode ?? '?'}`;
  } catch {
    bodyInfo = '(non-JSON body)';
  }
  return { httpStatus: res.status, latencyMs, bodyInfo, ok: res.ok };
}

/**
 * Cheap OpenAI-compatible probe: GET /models (many providers support it).
 * Falls back to a tiny POST /chat/completions if /models is 404.
 */
async function pingLlm(baseUrl, apiKey, model) {
  const base = baseUrl.replace(/\/+$/, '');
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  };
  const started = performance.now();
  let res = await fetch(`${base}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(10000),
  });
  let pathTried = '/models';
  if (res.status === 404 || res.status === 405) {
    pathTried = '/chat/completions';
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: model || 'unknown',
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(15000),
    });
  }
  const latencyMs = Math.round(performance.now() - started);
  return {
    httpStatus: res.status,
    latencyMs,
    pathTried,
    ok: res.ok,
  };
}

let exitCode = 0;

try {
  console.log('AskWay provider check');
  line('cwd / package root', rootDir);
  line('.env file', existsSync(envPath) ? `found (${envPath})` : `missing — using process env only (${envPath})`);
  line('mode', `ping=${doPing ? 'on (when keys present)' : 'off'}; require-keys=${requireKeys}`);

  // —— Map ——
  section('Map provider');
  const mapProvider = str('MAP_PROVIDER', 'local');
  const amapKey = str('AMAP_WEB_KEY', '');
  const amapBase = str('AMAP_WEB_BASE', 'https://restapi.amap.com');
  const amapMasked = maskSecret(amapKey);
  line('MAP_PROVIDER (configured)', mapProvider);
  line('effective kind', mapProvider === 'amap' && amapMasked.present ? 'amap' : 'local (estimate / missing key)');
  line('AMAP_WEB_KEY', amapMasked.present ? `present (masked ${amapMasked.masked})` : 'absent');
  line('AMAP_WEB_BASE', amapBase);

  if (mapProvider === 'amap' && !amapMasked.present) {
    console.log('  SKIPPED: MAP_PROVIDER=amap but AMAP_WEB_KEY empty → server falls back to LocalMapProvider');
    if (requireKeys) {
      console.log('  FAIL (--require-keys): AMAP_WEB_KEY required');
      exitCode = 1;
    }
  } else if (mapProvider !== 'amap') {
    console.log('  SKIPPED: MAP_PROVIDER=local — no live Amap call (local estimate mode)');
  } else if (!doPing) {
    console.log('  SKIPPED live ping (--no-ping); key is present');
  } else {
    try {
      const result = await pingAmap(amapBase, amapKey);
      line('ping', `GET /v3/geocode/geo → HTTP ${result.httpStatus}, ${result.latencyMs}ms, ${result.bodyInfo}`);
      if (!result.ok || !result.bodyInfo.includes('status=1')) {
        console.log('  FAIL: Amap geocode did not succeed (check key permissions / daily quota in console)');
        exitCode = 1;
      } else {
        console.log('  OK: Amap geocode reachable');
      }
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      console.log(`  FAIL: Amap ping error (${msg})`);
      exitCode = 1;
    }
  }

  // —— Model ——
  section('Model provider (OpenAI-compatible)');
  const llmKey = str('LLM_API_KEY', '');
  const llmBase = str('LLM_BASE_URL', '');
  const llmModel = str('LLM_MODEL', '');
  const llmFallback = str('LLM_FALLBACK_MODELS', '');
  const llmMasked = maskSecret(llmKey);
  line('LLM_API_KEY', llmMasked.present ? `present (masked ${llmMasked.masked})` : 'absent');
  line('LLM_BASE_URL', llmBase || '(empty)');
  line('LLM_MODEL', llmModel || '(empty)');
  line('LLM_FALLBACK_MODELS', llmFallback || '(empty)');
  const modelConfigured = llmMasked.present && llmBase !== '';
  line('configured for live calls', modelConfigured ? 'yes' : 'no → RulesEngine fallback');

  if (!modelConfigured) {
    const missing = [
      !llmMasked.present ? 'LLM_API_KEY' : null,
      llmBase === '' ? 'LLM_BASE_URL' : null,
    ].filter(Boolean);
    console.log(`  SKIPPED: missing ${missing.join(', ')} — server uses RulesEngine (RK7)`);
    if (requireKeys) {
      console.log('  FAIL (--require-keys): model key + base URL required');
      exitCode = 1;
    }
  } else if (!doPing) {
    console.log('  SKIPPED live ping (--no-ping); key + base are present');
  } else {
    try {
      const result = await pingLlm(llmBase, llmKey, llmModel);
      line(
        'ping',
        `${result.pathTried} → HTTP ${result.httpStatus}, ${result.latencyMs}ms`
      );
      if (!result.ok) {
        console.log('  FAIL: model endpoint did not return 2xx (check key / model name / quota)');
        exitCode = 1;
      } else {
        console.log('  OK: model endpoint reachable');
      }
    } catch (err) {
      const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      console.log(`  FAIL: model ping error (${msg})`);
      exitCode = 1;
    }
  }

  // —— Budget checklist (human / ops; no invented numbers) ——
  section('Budget & quota checklist (human / ops)');
  console.log('  立项现金预算建议上限约 300 元（PRS / 立项）；具体额度与已用金额需人工核对，本脚本不读取计费 API。');
  console.log('  请在各自控制台核对权限、日/月配额与账单：');
  console.log('  - 高德开放平台控制台 / 应用 Key：https://console.amap.com/');
  console.log('  - 高德产品定价（公开页）：https://lbs.amap.com/upgrade#price');
  console.log('  - 高德流量限制说明：https://lbs.amap.com/api/webservice/guide/tools/flowlevel');
  console.log('  - 模型供应商：打开 LLM_BASE_URL 对应厂商控制台的用量 / 账单页（因供应商而异，不在此臆造 URL）');
  console.log('  - 记录实测：是否 2xx、错误类型（INVALID_USER_KEY / DAILY_QUERY_OVER_LIMIT / 401/429 等）、是否触发本地降级');

  section('Summary');
  line('exit', String(exitCode));
  if (exitCode === 0) {
    console.log('  All automated checks passed or intentionally SKIPPED.');
  } else {
    console.log('  One or more checks FAILED. See sections above.');
  }
} catch (err) {
  console.error('Unexpected error:', err);
  exitCode = 2;
}

process.exit(exitCode);
