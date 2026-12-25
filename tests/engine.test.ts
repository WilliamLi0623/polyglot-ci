import { describe, expect, it } from 'vitest';
import { createPlan } from '../src/core/engine.js';

describe('createPlan', () => {
  it('combines Markdown segmentation with incremental actions', () => {
    const plan = createPlan('# Install\n\nRun `npm install`.', 'README.md');

    expect(plan.sourcePath).toBe('README.md');
    expect(plan.segments).toHaveLength(2);
    expect(plan.actions.every((action) => action.action === 'translate')).toBe(true);
    expect(plan.actions.map((action) => action.reason)).toEqual(['new-segment', 'new-segment']);
  });
});
