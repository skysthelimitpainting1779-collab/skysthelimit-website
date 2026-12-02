import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Existing documented exception: braces is unmaintained and has no fixed release.
const acceptedResidual = 'GHSA-vfj7-8cjw-p6xm';

export function evaluateAudit(report, exitCode) {
  const counts = report?.metadata?.vulnerabilities;
  if (report?.error || !counts || !Number.isInteger(counts.high) || !Number.isInteger(counts.critical) || counts.high < 0 || counts.critical < 0 ||
      !report.vulnerabilities || Array.isArray(report.vulnerabilities) ||
      typeof report.vulnerabilities !== 'object' || ![0, 1].includes(exitCode)) {
    throw new Error('npm audit did not return a usable dependency report.');
  }

  const blockers = new Map();
  let documentedResidualFound = false;
  const dependencies = report.vulnerabilities;
  for (const severity of ['high', 'critical']) {
    const actual = Object.values(dependencies).filter((entry) => entry?.severity === severity).length;
    if (counts[severity] !== actual) throw new Error('Audit severity counts do not match the report.');
  }

  function advisoriesFor(name, path = new Set()) {
    if (path.has(name)) return [];
    const via = dependencies[name]?.via;
    if (!Array.isArray(via) || !via.length) throw new Error('Missing advisory details for ' + name + '.');
    const branch = new Set(path).add(name);
    return via.flatMap((advisory) => {
      if (typeof advisory === 'string') return advisoriesFor(advisory, branch);
      if (advisory && typeof advisory.url === 'string' && advisory.url.length) return [advisory];
      throw new Error('Malformed advisory details for ' + name + '.');
    });
  }
  for (const [name, dependency] of Object.entries(dependencies)) {
    if (!['high', 'critical'].includes(dependency.severity)) continue;
    const advisories = advisoriesFor(name);
    if (!advisories.length) throw new Error('No advisory details for ' + name + '.');
    for (const advisory of advisories) {
      const id = String(advisory.url).match(/GHSA-[a-z0-9-]+/i)?.[0] ?? advisory.url;
      if (id === acceptedResidual) documentedResidualFound = true;
      else blockers.set(id, advisory.title ?? name);
    }
  }

  if (blockers.size === 0 && !documentedResidualFound &&
      (exitCode !== 0 || counts.high + counts.critical > 0)) {
    throw new Error('npm audit reported a failure without identifiable advisories.');
  }
  return { blockers, documentedResidualFound };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const result = spawnSync('npm', ['audit', '--audit-level=high', '--json'], {
      shell: process.platform === 'win32',
      encoding: 'utf8',
      maxBuffer: 128 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    const { blockers, documentedResidualFound } = evaluateAudit(JSON.parse(result.stdout), result.status);
    if (blockers.size) {
      console.error('Failing high/critical advisories:');
      for (const [id, title] of blockers) console.error(' - ' + id + ': ' + title);
      process.exitCode = 1;
    } else {
      console.log(documentedResidualFound ? 'Only the documented braces residual remains.' : 'Dependency audit passed.');
    }
  } catch (error) {
    console.error('Dependency audit failed: ' + error.message);
    process.exitCode = 1;
  }
}
