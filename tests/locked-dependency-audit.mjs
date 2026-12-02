import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAudit } from '../scripts/locked-dependency-audit.mjs';

function report(vulnerabilities = {}, high = 0, critical = 0) {
  return { vulnerabilities, metadata: { vulnerabilities: { high, critical } } };
}
function entry(id, severity = 'high') {
  return { name: 'dependency', severity, via: [{ url: 'https://github.com/advisories/' + id, title: 'test advisory' }] };
}
test('dependency gate accepts a complete report with no high or critical finding', () => {
  assert.equal(evaluateAudit(report(), 0).blockers.size, 0);
});
test('dependency gate retains only the documented exception and still blocks another finding', () => {
  const result = evaluateAudit(report({ braces: entry('GHSA-vfj7-8cjw-p6xm'), other: entry('GHSA-aaaa-bbbb-cccc') }, 2), 1);
  assert.equal(result.documentedResidualFound, true);
  assert.deepEqual([...result.blockers.keys()], ['GHSA-aaaa-bbbb-cccc']);
});
test('dependency gate blocks critical findings', () => {
  const id = 'GHSA-aaaa-bbbb-cccc';
  const result = evaluateAudit(report({ criticalPackage: entry(id, 'critical') }, 0, 1), 1);
  assert.deepEqual([...result.blockers.keys()], [id]);
});
test('dependency gate rejects inconsistent, incomplete, and registry-error reports', () => {
  for (const pair of [[{}, 1], [{ ...report(), error: { message: 'registry unavailable' } }, 1], [report(), null], [report({}, 1), 1]]) {
    assert.throws(() => evaluateAudit(...pair));
  }
});
test('dependency gate follows transitive findings and refuses an unexplained high finding', () => {
  const indirect = { severity: 'high', via: ['leaf'] };
  const residual = entry('GHSA-vfj7-8cjw-p6xm');
  assert.equal(evaluateAudit(report({ leaf: residual, indirect }, 2), 1).blockers.size, 0);
  assert.throws(() => evaluateAudit(report({ leaf: residual, indirect: { ...indirect, via: ['missing'] } }, 2), 1));
});
test('documented exception never masks count drift or a broken edge', () => {
  const residual = entry('GHSA-vfj7-8cjw-p6xm');
  assert.throws(() => evaluateAudit(report({ braces: residual }, 2), 1), /counts do not match/);
  assert.throws(() => evaluateAudit(report({}, -1), 1), /usable dependency report/);
  assert.throws(() => evaluateAudit(report({ braces: { ...residual, via: [...residual.via, 'missing'] } }, 1), 1), /Missing advisory/);
  assert.throws(() => evaluateAudit(report({ braces: { ...residual, via: [...residual.via, {}] } }, 1), 1), /Malformed advisory/);
});
