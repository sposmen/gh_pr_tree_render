import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguage, translate } from '../assets/src/i18n/core.mjs';
import { messages } from '../assets/src/i18n/messages.mjs';

test('saved language takes precedence; browser locales use supported language in order', () => {
  assert.equal(detectLanguage('en', ['es-CO']), 'en');
  assert.equal(detectLanguage('es', ['en-US']), 'es');
  assert.equal(detectLanguage(null, ['es-CO', 'en-US']), 'es');
  assert.equal(detectLanguage(null, ['fr-FR', 'ES-es', 'en']), 'es');
  assert.equal(detectLanguage('invalid', ['en-GB', 'es']), 'en');
  assert.equal(detectLanguage(null, ['fr', 'de']), 'en');
  assert.equal(detectLanguage(null), 'en');
});

test('every source phrase has consistent English and Spanish translations', () => {
  const seen = new Set();
  for (const [en, es] of messages) {
    assert.ok(en.trim() && es.trim());
    assert.ok(!seen.has(en), `Duplicate English key: ${en}`);
    assert.ok(!seen.has(es), `Duplicate Spanish key: ${es}`);
    seen.add(en); seen.add(es);
    for (const key of [en, es]) {
      assert.equal(translate('en', key), en);
      assert.equal(translate('es', key), es);
    }
    const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    assert.deepEqual(placeholders(en), placeholders(es));
  }
});

test('interpolation preserves values and falls back safely', () => {
  assert.equal(translate('es', '{count} matching PRs', { count: 3 }), '3 PR coincidentes');
  assert.equal(translate('en', 'Approved by @{login}', { login: 'alice' }), 'Approved by @alice');
  assert.equal(translate('es', 'Approved by @{login}', { login: '$&{count}' }), 'Aprobado por @$&{count}');
  assert.equal(translate('fr', 'Inicio'), 'Home');
  assert.equal(translate('es', 'unknown key'), 'unknown key');
});

test('filter syntax and route examples remain unchanged across languages', () => {
  for (const language of ['en', 'es']) {
    assert.ok(translate(language, 'Spaces = AND. Use OR for alternatives: author:ana OR label:bug.').includes('author:ana OR label:bug'));
    assert.ok(translate(language, 'Quote values with spaces: label:"needs review".').includes('label:"needs review"'));
  }
});
