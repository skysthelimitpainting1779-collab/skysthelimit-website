import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const rootUrl = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, rootUrl), 'utf8');
const exists = (path) => existsSync(new URL(path, rootUrl));

function workflowNames() {
  return readdirSync(new URL('.github/workflows/', rootUrl))
    .filter((name) => /\.ya?ml$/i.test(name))
    .sort();
}

function workflowText() {
  return workflowNames()
    .map((name) => `# ${name}\n${read(`.github/workflows/${name}`)}`)
    .join('\n');
}

test('README npm run commands reference scripts defined in package.json', () => {
  const readme = read('README.md');
  const scripts = JSON.parse(read('package.json')).scripts ?? {};
  const referencedScripts = [
    ...new Set(
      [...readme.matchAll(/\bnpm\s+run\s+([A-Za-z0-9._:-]+)/g)].map(
        ([, scriptName]) => scriptName,
      ),
    ),
  ].sort();
  const missingScripts = referencedScripts.filter(
    (scriptName) => !Object.hasOwn(scripts, scriptName),
  );

  assert.deepEqual(
    missingScripts,
    [],
    `README.md references npm scripts missing from package.json: ${missingScripts.join(', ')}`,
  );
});

test('README command parser preserves dotted npm script names', () => {
  const references = [
    ...'npm run release.notes -- --dry-run'.matchAll(/\bnpm\s+run\s+([A-Za-z0-9._:-]+)/g),
  ].map(([, scriptName]) => scriptName);

  assert.deepEqual(references, ['release.notes']);
});

test('repository has exactly the three Vercel-native workflows', () => {
  assert.deepEqual(workflowNames(), [
    'ci.yml',
    'deployment-verification.yml',
    'security.yml',
  ]);
});

test('GitHub Actions validates and verifies but never deploys or rebuilds Vercel', () => {
  const workflows = workflowText();

  assert.doesNotMatch(workflows, /\bvercel\s+(?:build|deploy|promote|alias|domains?)\b/i);
  assert.doesNotMatch(workflows, /\bnpm\s+run\s+build\b/);
  assert.doesNotMatch(workflows, /\bVERCEL_TOKEN\b/);
});

test('CI owns repository standards, typechecking, and tests', () => {
  const ci = read('.github/workflows/ci.yml');

  assert.match(ci, /pull_request:/);
  assert.match(ci, /push:/);
  assert.match(ci, /node-version-file:\s*['"]?\.nvmrc/);
  assert.match(ci, /npm ci/);
  assert.match(ci, /npm run ci:contract/);
  assert.match(ci, /node scripts\/enforce-git\.js/);
  assert.match(ci, /npm run lint:ci/);
  assert.match(ci, /npm run lint:md/);
  assert.match(ci, /npm ci --ignore-scripts/);
  assert.match(ci, /npm test/);
});

test('security workflow consolidates CodeQL, dependency review, and npm audit', () => {
  const security = read('.github/workflows/security.yml');

  assert.match(security, /github\/codeql-action\/init@/);
  assert.match(security, /github\/codeql-action\/analyze@/);
  assert.match(security, /actions\/dependency-review-action@/);
  assert.match(security, /fail-on-severity:\s*moderate/);
  assert.match(security, /npm ci --ignore-scripts/);
  assert.match(security, /node scripts\/locked-dependency-audit\.mjs/);
  assert.match(read('scripts/locked-dependency-audit.mjs'), /audit-level=high/);
  assert.match(security, /schedule:/);
});

test('deployment verification consumes Vercel events and runs route smoke only', () => {
  const verification = read('.github/workflows/deployment-verification.yml');

  assert.match(verification, /repository_dispatch:/);
  assert.match(verification, /vercel\.deployment\.promoted/);
  assert.doesNotMatch(verification, /vercel\.deployment\.success/);
  assert.match(verification, /deployment_status:/);
  assert.match(verification, /github\.event\.deployment\.environment\s*==\s*'Production'/);
  assert.match(verification, /site_url='https:\/\/www\.skysthelimitpaintingllc\.com'/);
  assert.doesNotMatch(verification, /github\.event\.client_payload\.url/);
  assert.doesNotMatch(verification, /github\.event\.deployment_status\.(?:target_url|environment_url)/);
  assert.match(verification, /VERCEL_AUTOMATION_BYPASS_SECRET/);
  assert.match(verification, /npm run smoke:site/);
  assert.match(verification, /https:\/\/www\.skysthelimitpaintingllc\.com/);
});

test('Vercel Git integration owns main deployment and the release marker is gone', () => {
  const config = JSON.parse(read('vercel.json'));

  assert.equal(config.installCommand, 'npm ci');
  assert.deepEqual(config.git?.deploymentEnabled, { '*': false, '**/*': false, main: true });
  const ignoreCommand = String(config.ignoreCommand ?? '');
  // Lock the deny-all semantics: exact `= main` equality test (not `!=`),
  // exit 1 in the proceed branch before `else`, exit 0 in the skip branch before `fi`,
  // and an empty-ref guard so CLI/API production deploys are not silently canceled.
  assert.match(ignoreCommand, /\[\s*"\$VERCEL_GIT_COMMIT_REF"\s*=\s*main\s*\]/);
  assert.match(ignoreCommand, /-z "\$VERCEL_GIT_COMMIT_REF"/);
  assert.match(ignoreCommand, /exit 1;\s*else/);
  assert.match(ignoreCommand, /exit 0;\s*fi/);
  assert.equal(exists('.github/production-release.json'), false);
});
