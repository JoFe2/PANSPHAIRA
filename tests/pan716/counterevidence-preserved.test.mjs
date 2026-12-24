import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
test('716 M1-3 PAN454 counterevidence is preserved, not relabelled as isolation',()=>{
 const doc=readFileSync('docs/architecture/pan454-journey-mediation-evidence-v1.md','utf8');
 assert.match(doc,/BOUNDED_FALSIFICATION_OF_COMPLETE_INTRA_CONTAINER_MEDIATION/);
 assert.match(doc,/implemented isolation capability: false/);
 assert.match(doc,/falsify complete intra-container mediation/);
 const own=readFileSync('docs/architecture/pan716-dispatch-path-boundary-v1.md','utf8');
 assert.match(own,/BOUNDED_FALSIFICATION_OF_COMPLETE_INTRA_CONTAINER_MEDIATION/);
 assert.match(own,/NOT tested/);
 assert.match(own,/Cross-tenant/);
});
