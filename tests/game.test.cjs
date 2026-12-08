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
  const inverted = normalizeAim({ beta: 15, gamma: 25 }, neutral, { x: 0, y: 0 }, 1, 1, 0.035, true, true);
  assert.ok(inverted.x < 0 && inverted.y < 0);
  assert.deepEqual(normalizeAim({ beta: 11, gamma: 21 }, neutral, { x: 0, y: 0 }, 1, 1, 0.1), { x: 0, y: 0 });
});

test('stream produces coherent movement and classifies toilet and floor impacts', () => {
  const { coherentNoise, classifyImpact, sampleStream, defaultStreamConfig } = loadTypeScript('src/game/streamPhysics.ts');
  assert.ok(Math.abs(coherentNoise(1.5) - coherentNoise(1.501)) < 0.02);
  assert.equal(classifyImpact(0, -2, 1).surface, 'water');
  assert.equal(classifyImpact(0.3, -2, 1, 0.62).surface, 'water');
  assert.ok(classifyImpact(0.3, -2, 1, 0.62).targetQuality < 1);
  assert.equal(classifyImpact(0.4, -2, 1).surface, 'rim');
  assert.equal(classifyImpact(0.53, -2, 1).surface, 'seat');
  assert.equal(classifyImpact(0.64, -2, 1).surface, 'exterior');
  assert.equal(classifyImpact(0.75, -2, 1).surface, 'base');
  assert.equal(classifyImpact(0.9, -2, 1).surface, 'floor');
  assert.ok(classifyImpact(0.9, -2, 1).speed > classifyImpact(0.9, -2, 0).speed);
  assert.ok(classifyImpact(0.9, -2, 1).particles > classifyImpact(0.9, -2, 0).particles);
  assert.equal(sampleStream(0, 0, { x: 0, y: 0 }, 62, defaultStreamConfig).intensity, 0);
  assert.ok(sampleStream(1, 1, { x: 0, y: 0 }, 62, defaultStreamConfig).intensity > 0);
});

test('score rewards actual water impacts and penalizes dirt and early stops', () => {
  const { classifyImpact } = loadTypeScript('src/game/streamPhysics.ts');
  const { newGameStats, recordImpact, calculateResult } = loadTypeScript('src/game/score.ts');
  const clean = newGameStats();
  const dirty = newGameStats();
  for (let index = 0; index < 10; index++) {
    recordImpact(clean, classifyImpact(0, -2, 1), 100);
    recordImpact(dirty, classifyImpact(index < 5 ? 0 : 0.9, -2, 1), 100);
  }
  const cleanResult = calculateResult(clean, 5, 62);
  const dirtyResult = calculateResult(dirty, 5, 62);
  assert.equal(cleanResult.score, 100);
  assert.equal(cleanResult.evaluation, 'PERFECT AIM');
  assert.ok(dirtyResult.score < cleanResult.score);
  assert.ok(dirtyResult.cleanliness < 100);
  assert.ok(calculateResult(clean, 1, 62).score < cleanResult.score);
  assert.equal(calculateResult(newGameStats(), 0, 62).score, 0);
});

test('particles and stains stay bounded and stains remain after stopping', () => {
  const THREE = require('three');
  const physics = loadTypeScript('src/game/streamPhysics.ts');
  const { StreamEffects } = loadTypeScript('src/game/StreamEffects.ts', { './streamPhysics': physics });
  const scene = new THREE.Scene();
  const effects = new StreamEffects(scene);
  effects.start(1);
  for (let frame = 1; frame <= 2400; frame++) effects.update(frame * 16, 0.016, { x: 1, y: 0 }, 62, 1);
  assert.equal(effects.stains.count, 80);
  assert.ok(effects.drops.count <= 48);
  effects.stop(38401);
  effects.update(38500, 0.016, { x: 1, y: 0 }, 62, 1);
  assert.equal(effects.stains.count, 80);
  effects.clear();
  assert.equal(effects.stains.count, 0);
  assert.equal(effects.drops.count, 0);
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
