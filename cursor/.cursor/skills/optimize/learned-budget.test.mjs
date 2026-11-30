import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyBudget, parseLearned, planBudget } from './learned-budget.mjs';

const rule = (id, extra = 4, m = '') => [`### ${id} — title`, ...Array.from({ length: extra }, (_, i) => `- **Line ${i}**: x`), ...(m ? [`- **Meta**: ${m}`] : [])].join('\n');
const doc = rules => `# Learned rules\n\n## Rules\n\n${rules.join('\n\n')}\n\n## Scoped files\n\n_None yet._\n\n---\nBudget: ≤ 40 lines.\n`;

test('parse keeps each rule with its lines and scope', () => {
  const { rules } = parseLearned(doc([rule('L-news-001'), rule('L-workflow-002', 2)]));
  assert.deepEqual(rules.map(item => [item.id, item.scope, item.lines.length]), [['L-news-001', 'news', 5], ['L-workflow-002', 'workflow', 3]]);
  assert.throws(() => parseLearned('# x\n'), /## Rules/);
});

test('under budget nothing moves', () => {
  const plan = planBudget(doc([rule('L-a-001')]), 40);
  assert.equal(plan.moved.length, 0);
  assert.equal(plan.keptLines, 5);
});

test('over budget the largest scope moves to its scoped file and is listed', () => {
  const text = doc([rule('L-news-001'), rule('L-news-002'), rule('L-workflow-003', 2)]);
  const plan = planBudget(text, 6);
  assert.deepEqual(plan.moved.map(item => [item.scope, item.ids]), [['news', ['L-news-001', 'L-news-002']]]);
  assert.equal(plan.keptLines, 3);
  const result = applyBudget(text, plan);
  assert.match(result.learned, /### L-workflow-003/);
  assert.doesNotMatch(result.learned, /### L-news-001/);
  assert.match(result.learned, /- \[`techniques\/learned\/news\.md`\]\(techniques\/learned\/news\.md\) — \*\*trigger\*\*: news \(L-news-001, L-news-002\)\./);
  assert.doesNotMatch(result.learned, /_None yet\._/);
  assert.match(result.learned, /---\nBudget/);
  assert.match(result.files['techniques/learned/news.md'], /### L-news-001 — title[\s\S]*### L-news-002 — title/);
});

test('moving again appends only new rules and keeps one index entry', () => {
  const text = doc([rule('L-news-001'), rule('L-news-004')]);
  const plan = planBudget(text, 2);
  const previous = '# Learned rules — news\n\n### L-news-001 — title\n- old\n';
  const result = applyBudget(text, plan, () => previous);
  assert.equal(result.files['techniques/learned/news.md'].match(/### L-news-001/g).length, 1);
  assert.match(result.files['techniques/learned/news.md'], /### L-news-004/);
  assert.match(result.learned, /_No rule learned yet\._/);
  assert.equal(result.learned.match(/learned\/news\.md`\]/g).length, 1);
});

test('least severe then oldest rules move first and critical rules stay', () => {
  const text = doc([rule('L-a-001', 2, 'severity=critical | first=2026-01-01'), rule('L-b-002', 2, 'severity=major | first=2026-02-01'),
    rule('L-c-003', 2, 'severity=minor | first=2026-05-01'), rule('L-d-004', 2, 'severity=major | first=2026-03-01')]);
  const plan = planBudget(text, 8);
  assert.deepEqual(plan.moved.flatMap(item => item.ids), ['L-b-002', 'L-c-003']);
  assert.deepEqual(plan.kept.map(item => item.id), ['L-a-001', 'L-d-004']);
  assert.ok(planBudget(text, 1).kept.some(item => item.id === 'L-a-001'));
});
