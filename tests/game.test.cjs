const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTypeScript(file, dependencies = {}) {
  const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (name) => dependencies[name] ?? require(name);
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports;
}

test('aim respects calibration, sensitivity, smoothing and bounds', () => {
  const { normalizeAim } = loadTypeScript('src/game/aim.ts');
  const neutral = { beta: 10, gamma: 20 };
  assert.deepEqual(normalizeAim(neutral, neutral, { x: 0, y: 0 }), { x: 0, y: 0 });
  const low = normalizeAim({ beta: 10, gamma: 25 }, neutral, { x: 0, y: 0 }, 1, 0.1);
  const high = normalizeAim({ beta: 10, gamma: 25 }, neutral, { x: 0, y: 0 }, 2, 0.1);
  assert.ok(high.x > low.x);
  const bounded = normalizeAim({ beta: 1000, gamma: -1000 }, neutral, { x: 0, y: 0 }, 2, 1);
  assert.deepEqual(bounded, { x: -1, y: 1 });
});

test('progression unlocks at thresholds and persists record and total', async () => {
  let stored = null;
  const storage = {
    getItem: async () => stored,
    setItem: async (_key, value) => { stored = value; },
  };
  const { levels, levelForScore, loadProgress, saveProgress } = loadTypeScript('src/game/progression.ts', {
    '@react-native-async-storage/async-storage': storage,
  });
  assert.deepEqual(await loadProgress(), { total: 0, record: 0 });
  for (let index = 1; index < levels.length; index++) {
    assert.equal(levelForScore(levels[index].threshold - 1), index - 1);
    assert.equal(levelForScore(levels[index].threshold), index);
  }
  await saveProgress({ total: 360, record: 96 });
  assert.deepEqual(await loadProgress(), { total: 360, record: 96 });
  stored = '{"total":-1,"record":4}';
  assert.deepEqual(await loadProgress(), { total: 0, record: 0 });
  stored = 'null';
  assert.deepEqual(await loadProgress(), { total: 0, record: 0 });
  stored = '{';
  assert.deepEqual(await loadProgress(), { total: 0, record: 0 });
});

test('a failed progress read can be retried without overwriting stored progress', async () => {
  let fails = true;
  const stored = '{"total":360,"record":96}';
  const storage = {
    getItem: async () => {
      if (fails) throw new Error('storage unavailable');
      return stored;
    },
    setItem: async () => { throw new Error('unexpected write'); },
  };
  const { loadProgress } = loadTypeScript('src/game/progression.ts', {
    '@react-native-async-storage/async-storage': storage,
  });
  await assert.rejects(loadProgress(), /storage unavailable/);
  fails = false;
  assert.deepEqual(await loadProgress(), { total: 360, record: 96 });
});
