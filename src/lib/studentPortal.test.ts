import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPortalUsername, normalizePortalText } from './studentPortal';

test('portal identity is surname based and school scoped', () => {
  assert.equal(normalizePortalText('Möshí Bakari'), 'moshi-bakari');
  assert.equal(buildPortalUsername('Bakari', '', 'School One', 'Ab12CD'), 'bakari-school-o-ab12cd');
  assert.equal(buildPortalUsername('', 'ADM-123', 'School-One', 'XY789Z'), 'adm-123-school-o-xy789z');
});
