import { describe, expect, it } from 'vitest';
import { createPlan } from '../src/core/engine.js';
import { formatPlanResult, parsePlanArguments } from '../src/cli.js';

describe('formatPlanResult', () => {
  it('emits machine-readable plan JSON without translation text duplication', () => {
    const plan = createPlan('# Install\n\nRun `npm install`.', 'README.md');

    const parsed = JSON.parse(formatPlanResult(plan, 'ja')) as {
      language: string;
      sourcePath: string;
      actions: unknown[];
      segments: Array<{ id: string; source: string }>;
    };

    expect(parsed.language).toBe('ja');
    expect(parsed.sourcePath).toBe('README.md');
    expect(parsed.actions).toHaveLength(2);
    expect(parsed.segments[1]?.source).toContain('__POLYGLOT_TOKEN_001__');
  });

  it('treats an option immediately after plan as an option instead of a source path', () => {
    expect(parsePlanArguments(['plan', '--config', '.i18n.yml'])).toEqual({
      command: 'plan',
      sourcePath: undefined,
      options: ['--config', '.i18n.yml'],
    });
  });
});
