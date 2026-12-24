import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOwnedSyntheticBusinessOperation} from '../../src/pan442/bound-task-handle.mjs';
import {createOnceApproval, OnceApprovalRegistry, authorizeOfferOnce, gatedLocalOfferProvider} from '../../src/pan694/once-approval-v1.mjs';
import {checkLine, offerAction} from '../../src/pan704/local-offer-line-v1.mjs';

// Product path, not a pan694-only fixture: the typed action comes from the
// real owned operation's AdminAiPoc offerProposal (the same seam pan550/pan562
// attach), and the readback goes through the operation's own readOffer. The
// once-approval + gated provider is the only mutation path used here.
const DENY = () => { throw new Error('ADMIN_ORDER_NOT_ATTACHED'); };
function makeOperation(root) {
  return createOwnedSyntheticBusinessOperation({
    root, now: () => Date.now(), explicitOwnerApproval: true, localOfferDraft: true,
    provider: {readAuthoritativeSnapshot: DENY, mutate: DENY, readback: DENY, reconcile: DENY},
  });
}

test('product path: real offerProposal action, once approval, gated dispatch, operation readback', async () => {
  const base = mkdtempSync(join(tmpdir(), 'pan694-product-'));
  const root = join(base, 'pan453-owned-v2');
  try {
    const runtime = makeOperation(root);
    await runtime.withCurrentOwnerGuard(() => {}, async () => {
      const decision = runtime.offerProposal('c'.repeat(64));
      assert.equal(decision.outcome, 'OWNER_ESCALATION');
      const action = decision.action;
      // No token: the gated provider writes nothing in the product directory.
      const registry = new OnceApprovalRegistry();
      registry.issue(createOnceApproval({approvalId: 'product-1', actor: 'agent:admin-ai-poc', tenant: 'panskys-zoo-demo', action, issuedAtMs: 100, expiresAtMs: 10_000, nonce: '4'.repeat(32)}));
      assert.throws(() => gatedLocalOfferProvider(runtime.dir, registry).mutate(action), /TOKEN_DENIED/);
      assert.ok(!existsSync(join(runtime.dir, 'offer-draft-line-v1.json')));
      const token = authorizeOfferOnce({registry, approvalId: 'product-1', action, actor: 'agent:admin-ai-poc', tenant: 'panskys-zoo-demo', nowMs: 500});
      const result = gatedLocalOfferProvider(runtime.dir, registry).mutate(action, token);
      assert.equal(result.id, 'SYN-OFFER-01/1');
      const line = runtime.readOffer(action);
      checkLine(action, line);
      assert.ok(existsSync(join(runtime.dir, 'offer-draft-line-v1.json')));
      // The same token cannot dispatch a second time.
      assert.throws(() => gatedLocalOfferProvider(runtime.dir, registry).mutate(action, token), /ALREADY_DISPATCHED/);
    });
  } finally { rmSync(base, {recursive: true, force: true}); }
});

test('approver identity check is case-insensitive (feedback probe: Owner:/MODEL:/owner)', () => {
  const action = offerAction('admin-ai:poc:offer:' + 'a'.repeat(40));
  for (const actor of ['Owner:local', 'MODEL:gpt', 'Browser-Profile:x', 'owner', 'model', 'browser-profile', ' OWNER:local', 'owner:local']) {
    assert.throws(() => createOnceApproval({approvalId: 'x', actor, tenant: 'panskys-zoo-demo', action, issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}), /INVALID_DENIED/, actor);
  }
  // A legitimate non-owner-prefix actor still passes.
  assert.doesNotThrow(() => createOnceApproval({approvalId: 'ok', actor: 'agent:admin-ai-poc', tenant: 'panskys-zoo-demo', action, issuedAtMs: 1, expiresAtMs: 2, nonce: '2'.repeat(32)}));
});
