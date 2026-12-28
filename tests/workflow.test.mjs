// Проверки границ использования SITE_DEPLOY_TOKEN в workflow публикации.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

const workflow = readFileSync(
    new URL('../.github/workflows/ci.yml', import.meta.url),
    'utf8',
).replaceAll('\r\n', '\n');

function jobSteps(job) {
    const start = workflow.indexOf(`\n  ${job}:\n`);
    assert.notEqual(start, -1, `no job ${job}`);
    const rest = workflow.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    const body = next < 0 ? rest : rest.slice(0, next + 1);
    return body.split('\n      - ').slice(1);
}

describe('deploy workflow', () => {
    const steps = jobSteps('deploy-site');

    it('runs checks on main and uses the expected site path', () => {
        assert.match(workflow, /branches: \[main\]/);
        assert.match(workflow, /- run: npm run lint/);
        assert.match(workflow, /- run: npm test/);
        assert.match(workflow, /SITE_FOLDER: pages\/sa2027/);
        assert.match(workflow, /upload-artifact@/);
    });

    it('does not persist credentials in either checkout', () => {
        const checkouts = steps.filter((step) =>
            /uses: actions\/checkout@/.test(step),
        );
        assert.equal(checkouts.length, 2);
        for (const checkout of checkouts) {
            assert.match(checkout, /\n[ ]+persist-credentials: false\n?/);
        }
    });

    it('exposes the site token only to checkout and push', () => {
        const withToken = steps.filter((step) =>
            step.includes('secrets.SITE_DEPLOY_TOKEN'),
        );
        assert.equal(withToken.length, 2);
        assert.match(withToken[0], /Check out the site repo/);
        assert.match(withToken[1], /push origin/);
        for (const step of steps) {
            if (/npm ci|release\.mjs/.test(step)) {
                assert.doesNotMatch(
                    step,
                    /secrets\.SITE_DEPLOY_TOKEN|\bSITE_TOKEN\b/,
                );
            }
        }
    });
});
