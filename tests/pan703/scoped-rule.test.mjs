import test from "node:test";
import assert from "node:assert/strict";
import {
  ScopedRuleRegistry, proposeRule, activateRule, classifyGrant, describeGrantForUi, revokeRule,
  expandRule, convertOnceApprovalToRule, KNOWN_TENANT, KNOWN_OPERATION, KNOWN_PURPOSE,
  CAPABILITY_VERSION, POLICY_OWNER,
} from "../../src/pan703/scoped-rule-v1.mjs";
import { grantStatusView, renderGrantStatusHtml } from "../../src/pan703/grant-status-ui-v1.mjs";

const AGENT = "agent:admin-ai-poc";
function makeRule(over = {}) {
  const proposal = proposeRule({ agent: AGENT, ruleId: "rule-1", limits: { maxQuantity: 5, maxUnitPriceMinor: 200, maxAmountMinor: 1000 }, expiresAtMs: 2000 });
  return activateRule({ proposal, activatedBy: POLICY_OWNER, activatedAtMs: 100, ...over });
}
function action(over = {}) {
  return {
    agent: AGENT, tenant: KNOWN_TENANT, operation: KNOWN_OPERATION, purpose: KNOWN_PURPOSE,
    scope: { provider: "local-offer-draft", entity: "OfferDraftLine", objectClass: "OfferDraftLine" },
    objectClass: "OfferDraftLine", capabilityVersion: CAPABILITY_VERSION,
    quantity: 2, unitPriceMinor: 100, amountMinor: 200, replayKey: "rk-1", atMs: 500, ...over,
  };
}
function registry() { const r = new ScopedRuleRegistry(); r.registerActiveRule(makeRule()); return r; }

test("AC01: covered action allowed, exact limits allowed, +1 denied", () => {
  const r = registry();
  assert.equal(r.checkUse("rule-1", action({ quantity: 5, unitPriceMinor: 200, amountMinor: 1000, replayKey: "a" }), 500).ruleId, "rule-1");
  assert.throws(() => r.checkUse("rule-1", action({ quantity: 6, unitPriceMinor: 100, amountMinor: 600, replayKey: "b" }), 500), /QUANTITY_LIMIT/);
  assert.throws(() => r.checkUse("rule-1", action({ quantity: 1, unitPriceMinor: 201, amountMinor: 201, replayKey: "c" }), 500), /PRICE_LIMIT/);
  assert.throws(() => r.checkUse("rule-1", action({ quantity: 5, unitPriceMinor: 200, amountMinor: 1001, replayKey: "d" }), 500), /AMOUNT_LIMIT|INCONSISTENT/);
});

test("AC01 negatives: foreign tenant/agent, old capability, backdated replay, replay key", () => {
  const r = registry();
  assert.throws(() => r.checkUse("rule-1", action({ tenant: "other" }), 500), /TENANT/);
  assert.throws(() => r.checkUse("rule-1", action({ agent: "agent:other" }), 500), /AGENT/);
  assert.throws(() => r.checkUse("rule-1", action({ capabilityVersion: "capability:local-offer-line/v999" }), 500), /CAPABILITY/);
  assert.throws(() => r.checkUse("rule-1", action({ atMs: 99 }), 500), /REPLAY_OLD/);
  assert.throws(() => r.checkUse("rule-1", action({ expiresAtMs: undefined }), 500), /INVALID/);
});

test("AC02: only policy owner activates/revokes; agent proposal and browser profile are not grants", () => {
  const p = proposeRule({ agent: AGENT, ruleId: "r2", limits: { maxQuantity: 1, maxUnitPriceMinor: 10, maxAmountMinor: 10 }, expiresAtMs: 2000 });
  assert.equal(p.status, "PROPOSED"); assert.equal(p.grant, false);
  assert.throws(() => activateRule({ proposal: p, activatedBy: AGENT, activatedAtMs: 100 }), /POLICY_OWNER/);
  assert.throws(() => activateRule({ proposal: p, activatedBy: "browser-profile:local", activatedAtMs: 100 }), /POLICY_OWNER/);
  assert.throws(() => convertOnceApprovalToRule(), /ONCE_CONVERSION/);
  assert.throws(() => expandRule(), /WIDENING_REQUIRES_NEW_ACTIVATION/);
});

test("AC03: dispatch binds rule version, logs use; revocation during await blocks dispatch", async () => {
  const r = registry(); let dispatched = 0;
  const res = await r.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500, dispatch: async () => { dispatched++; return { status: "PASS" }; } });
  assert.equal(res.status, "PASS"); assert.equal(res.ruleRevision, 1);
  const j = r.getJournal(); assert.equal(j.length, 1); assert.equal(j[0].ruleRevision, 1); assert.equal(j[0].outcome, "ALLOWED");
  await assert.rejects(
    r.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 600, dispatch: async () => ({ status: "PASS" }) }),
    /REPLAY/);

  const r2 = registry(); let dispatched2 = 0;
  await assert.rejects(
    r2.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500,
      barrier: async () => { r2.revoke("rule-1", { revokedBy: POLICY_OWNER, revokedAtMs: 510 }); },
      dispatch: async () => { dispatched2++; return { status: "PASS" }; } }),
    /NOT_ACTIVE/);
  assert.equal(dispatched2, 0);
  assert.throws(() => r2.revoke("rule-1", { revokedBy: AGENT, revokedAtMs: 520 }), /POLICY_OWNER/);
});

test("AC03: UNKNOWN dispatch stays UNKNOWN and is logged as UNKNOWN", async () => {
  const r = registry();
  const res = await r.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500, dispatch: async () => ({ status: "UNKNOWN" }) });
  assert.equal(res.status, "UNKNOWN"); assert.equal(r.getJournal()[0].outcome, "UNKNOWN");
});

test("AC04: UI classification distinguishes once, bounded rule, no grant", () => {
  assert.equal(classifyGrant({ onceApproved: true }), "ONCE_APPROVED");
  assert.equal(classifyGrant({ activeRule: true }), "BOUNDED_RULE");
  assert.equal(classifyGrant({}), "NO_GRANT");
  assert.equal(describeGrantForUi("BOUNDED_RULE"), "Begrenzte Regel");
  assert.equal(describeGrantForUi("NO_GRANT"), "Keine Freigabe");
});

test("expired rule denied", () => {
  const r = registry();
  assert.throws(() => r.checkUse("rule-1", action({ atMs: 2001 }), 2001), /EXPIRED/);
});

test("AC01: amount limit bites independently of quantity/price caps; foreign scope/purpose/operation denied; future action denied", () => {
  // maxAmount 500 < 5*200: qty 3 and price 200 are each within caps, amount 600 is not.
  const p = proposeRule({ agent: AGENT, ruleId: "amt", limits: { maxQuantity: 5, maxUnitPriceMinor: 200, maxAmountMinor: 500 }, expiresAtMs: 2000 });
  const r = new ScopedRuleRegistry();
  r.registerActiveRule(activateRule({ proposal: p, activatedBy: POLICY_OWNER, activatedAtMs: 100 }));
  assert.throws(() => r.checkUse("amt", action({ quantity: 3, unitPriceMinor: 200, amountMinor: 600 }), 500), /AMOUNT_LIMIT/);
  assert.equal(r.checkUse("amt", action({ quantity: 2, unitPriceMinor: 200, amountMinor: 400 }), 500).ruleId, "amt");

  const r2 = registry();
  assert.throws(() => r2.checkUse("rule-1", action({ scope: { provider: "other", entity: "OfferDraftLine", objectClass: "OfferDraftLine" } }), 500), /SCOPE/);
  assert.throws(() => r2.checkUse("rule-1", action({ purpose: "OTHER_PURPOSE" }), 500), /PURPOSE/);
  assert.throws(() => r2.checkUse("rule-1", action({ operation: "OTHER_OPERATION" }), 500), /OPERATION/);
  assert.throws(() => r2.checkUse("rule-1", action({ atMs: 501 }), 500), /IN_FUTURE/);
});

test("AC02: browser profile / owner may not be the bound agent", () => {
  assert.throws(() => proposeRule({ agent: "browser-profile:local", ruleId: "x", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 2000 }), /PROPOSAL_INVALID/);
  assert.throws(() => proposeRule({ agent: POLICY_OWNER, ruleId: "x", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 2000 }), /PROPOSAL_INVALID/);
});

test("AC04: silent registry replacement denied; widening only via superseding owner activation (revision+1)", () => {
  const r = registry();
  const first = r.getRule("rule-1");
  assert.throws(() => r.registerActiveRule(makeRule()), /SUPERSEDES_REQUIRED/);
  // First supersede: cite the stored digest, advance revision 1 -> 2.
  const bad = activateRule({ proposal: proposeRule({ agent: AGENT, ruleId: "rule-1", limits: { maxQuantity: 9, maxUnitPriceMinor: 300, maxAmountMinor: 2700 }, expiresAtMs: 3000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 200, supersedesDigest: first.ruleDigest, supersedesRevision: 1 });
  assert.equal(bad.revision, 2);
  r.registerActiveRule(bad);
  assert.equal(r.getRule("rule-1").revision, 2);
  assert.equal(r.checkUse("rule-1", action({ quantity: 9, unitPriceMinor: 300, amountMinor: 2700, atMs: 500 }), 500).revision, 2);
  // Second supersede must cite revision 2 explicitly.
  const third = activateRule({ proposal: proposeRule({ agent: AGENT, ruleId: "rule-1", limits: { maxQuantity: 10, maxUnitPriceMinor: 300, maxAmountMinor: 3000 }, expiresAtMs: 4000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 300, supersedesDigest: bad.ruleDigest, supersedesRevision: 2 });
  assert.equal(third.revision, 3);
  r.registerActiveRule(third);
  assert.equal(r.getRule("rule-1").revision, 3);
  assert.throws(() => activateRule({ proposal: proposeRule({ agent: AGENT, ruleId: "rule-1", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 4000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 300, supersedesRevision: 3 }), /ACTIVATION_INVALID/);
});

test("checkUse consumes replay key: same key twice denied even without dispatch", () => {
  const r = registry();
  assert.equal(r.checkUse("rule-1", action(), 500).ruleId, "rule-1");
  assert.throws(() => r.checkUse("rule-1", action(), 500), /REPLAY_DENIED/);
  // A fresh key still passes.
  assert.equal(r.checkUse("rule-1", action({ replayKey: "rk-2" }), 500).ruleId, "rule-1");
});

test("superseding rule may not silently change the bound agent", () => {
  const r = registry();
  const first = r.getRule("rule-1");
  const other = activateRule({ proposal: proposeRule({ agent: "agent:other", ruleId: "rule-1", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 3000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 200, supersedesDigest: first.ruleDigest, supersedesRevision: 1 });
  assert.throws(() => r.registerActiveRule(other), /SUPERSEDES_REQUIRED/);
});

test("AC03: denied use is journaled with rule revision/digest; dispatch throw stays UNKNOWN", async () => {
  const r = registry();
  assert.throws(() => r.checkUse("rule-1", action({ tenant: "other" }), 500), /TENANT/);
  const j = r.getJournal();
  assert.equal(j.length, 1);
  assert.equal(j[0].outcome, "DENIED"); assert.equal(j[0].ruleRevision, 1);
  assert.match(j[0].ruleDigest, /^[a-f0-9]{64}$/); assert.match(j[0].actionDigest, /^[a-f0-9]{64}$/);

  const r2 = registry();
  const res = await r2.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500,
    dispatch: async () => { throw new Error("transport lost"); } });
  assert.equal(res.status, "UNKNOWN");
  assert.equal(r2.getJournal()[0].outcome, "UNKNOWN");
});

test("feedback: mutating a returned rule cannot widen stored limits; digest re-checked on use", () => {
  const r2 = new ScopedRuleRegistry();
  const stored = r2.registerActiveRule(makeRule());
  assert.throws(() => { stored.limits.maxQuantity = 999; }, TypeError);
  assert.throws(() => { stored.limits = { maxQuantity: 999, maxUnitPriceMinor: 999, maxAmountMinor: 999999 }; }, TypeError);
  assert.equal(r2.getRule("rule-1").limits.maxQuantity, 5);
  assert.throws(() => r2.checkUse("rule-1", action({ quantity: 999, unitPriceMinor: 1, amountMinor: 999 }), 500), /QUANTITY_LIMIT/);
  // A copy (JSON round-trip) of a stored rule has no owner-activation
  // provenance and is denied at admission, before any digest check:
  const tampered = JSON.parse(JSON.stringify(r2.getRule("rule-1"))); tampered.limits.maxQuantity = 999;
  const r3 = new ScopedRuleRegistry();
  assert.throws(() => r3.registerActiveRule(tampered), /NOT_OWNER_ACTIVATED/);
});

test("feedback: successful checkUse is journaled as ALLOWED with revision/digest", () => {
  const r = registry();
  assert.equal(r.getJournal().length, 0);
  r.checkUse("rule-1", action(), 500);
  const j = r.getJournal();
  assert.equal(j.length, 1);
  assert.equal(j[0].outcome, "ALLOWED"); assert.equal(j[0].ruleRevision, 1);
  assert.match(j[0].ruleDigest, /^[a-f0-9]{64}$/); assert.match(j[0].actionDigest, /^[a-f0-9]{64}$/);
});

test("feedback: dispatch ERROR / missing status is UNKNOWN, never PASS", async () => {
  for (const result of [{ status: "ERROR" }, {}, null]) {
    const r = registry();
    const res = await r.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500, dispatch: async () => result });
    assert.equal(res.status, "UNKNOWN");
    assert.equal(r.getJournal().length, 1); assert.equal(r.getJournal()[0].outcome, "UNKNOWN");
  }
});

test("feedback: revoked rule carries a new digest that verifies; use then denied", () => {
  const active = makeRule();
  const revoked = revokeRule(active, { revokedBy: POLICY_OWNER, revokedAtMs: 600 });
  assert.equal(revoked.status, "REVOKED");
  assert.notEqual(revoked.ruleDigest, active.ruleDigest);
  const r = new ScopedRuleRegistry(); r.registerActiveRule(active);
  const fromRegistry = r.revoke("rule-1", { revokedBy: POLICY_OWNER, revokedAtMs: 600 });
  assert.equal(fromRegistry.status, "REVOKED"); assert.notEqual(fromRegistry.ruleDigest, active.ruleDigest);
  assert.throws(() => r.checkUse("rule-1", action({ atMs: 550 }), 600), /NOT_ACTIVE/);
  assert.throws(() => revokeRule(fromRegistry, { revokedBy: POLICY_OWNER, revokedAtMs: 700 }), /REVOKE_INVALID/);
});

test("feedback AC04: UI renderer distinguishes all three states and shows rule binding", () => {
  const rule = makeRule();
  assert.equal(grantStatusView({ onceApproved: true }).label, "Einmalzustimmung");
  assert.equal(grantStatusView({ activeRule: true, rule }).kind, "BOUNDED_RULE");
  assert.equal(grantStatusView({}).label, "Keine Freigabe");
  const html = renderGrantStatusHtml({ activeRule: true, rule });
  assert.match(html, /data-grant-kind="BOUNDED_RULE"/); assert.match(html, /Begrenzte Regel/);
  assert.match(html, new RegExp(rule.ruleDigest)); assert.match(html, /Revision 1/);
  assert.match(renderGrantStatusHtml({ onceApproved: true }), /Einmalzustimmung/);
  assert.match(renderGrantStatusHtml({}), /Keine Freigabe/);
  assert.match(renderGrantStatusHtml({ activeRule: true, rule: { ...rule, agent: "<x>" } }), /&lt;x&gt;/);
});

test("feedback AC02: hand-built digest-valid rule without activateRule is denied at admission", async () => {
  const { canonicalJson, sha256 } = await import("../../demo/runtime/enforcement-gate.mjs");
  const core = {
    schemaVersion: "pansphaira.scoped-rule/v1", ruleId: "crafted-1", revision: 1,
    agent: AGENT, tenant: KNOWN_TENANT, operation: KNOWN_OPERATION, purpose: KNOWN_PURPOSE,
    scope: { provider: "local-offer-draft", entity: "OfferDraftLine", objectClass: "OfferDraftLine" },
    objectClass: "OfferDraftLine", capabilityVersion: CAPABILITY_VERSION,
    limits: { maxQuantity: 999, maxUnitPriceMinor: 99999, maxAmountMinor: 99999999 },
    expiresAtMs: 2000, status: "ACTIVE", activatedBy: POLICY_OWNER, activatedAtMs: 100, supersedesDigest: null,
  };
  const forged = { ...core, ruleDigest: sha256(canonicalJson(core)) };
  assert.throws(() => new ScopedRuleRegistry().registerActiveRule(forged), /NOT_OWNER_ACTIVATED/);
  // A JSON/spread copy of a genuinely owner-activated rule also loses provenance:
  const issued = makeRule();
  assert.throws(() => new ScopedRuleRegistry().registerActiveRule(JSON.parse(JSON.stringify(issued))), /NOT_OWNER_ACTIVATED/);
  assert.throws(() => new ScopedRuleRegistry().registerActiveRule({ ...issued }), /NOT_OWNER_ACTIVATED/);
  // The issued original still registers and is honoured:
  const r = new ScopedRuleRegistry(); r.registerActiveRule(issued);
  assert.equal(r.checkUse("rule-1", action(), 500).ruleId, "rule-1");
});

test("feedback AC01/AC03: fresh ruleId may not fabricate revision history via foreign supersedesDigest", () => {
  const r = registry(); // "other" is rule-1, revision 1
  const other = r.getRule("rule-1");
  // Fresh ruleId citing the digest of an untouched foreign rule as revision 2:
  const forged = activateRule({
    proposal: proposeRule({ agent: AGENT, ruleId: "fresh-2", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 3000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 200, supersedesDigest: other.ruleDigest, supersedesRevision: 1 });
  assert.equal(forged.revision, 2);
  assert.throws(() => r.registerActiveRule(forged), /SUPERSEDES_REQUIRED/);
  assert.equal(r.getRule("fresh-2"), null);
  assert.equal(r.getRule("rule-1").revision, 1); // foreign rule untouched
  // Fabricated digest, no predecessor at all:
  const fabricated = activateRule({
    proposal: proposeRule({ agent: AGENT, ruleId: "fresh-fake", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 3000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 200, supersedesDigest: "0".repeat(64) });
  assert.throws(() => r.registerActiveRule(fabricated), /SUPERSEDES_REQUIRED/);
  assert.equal(r.getRule("fresh-fake"), null);
  // A legitimate first registration (revision 1, no supersedes) still works:
  const legit = activateRule({
    proposal: proposeRule({ agent: AGENT, ruleId: "fresh-1", limits: { maxQuantity: 1, maxUnitPriceMinor: 1, maxAmountMinor: 1 }, expiresAtMs: 3000 }),
    activatedBy: POLICY_OWNER, activatedAtMs: 200 });
  r.registerActiveRule(legit);
  assert.equal(r.getRule("fresh-1").revision, 1);
});

test("feedback AC03: barrier throw is journaled DENIED and dispatch does not run", async () => {
  const r = registry(); let dispatched = 0;
  await assert.rejects(
    r.authorizeUseAndDispatch({ ruleId: "rule-1", action: action(), now: () => 500,
      barrier: async () => { throw new Error("BARRIER_BLOCKED"); },
      dispatch: async () => { dispatched++; return { status: "PASS" }; } }),
    /BARRIER_BLOCKED/);
  assert.equal(dispatched, 0);
  assert.equal(r.getJournal().length, 1);
  assert.equal(r.getJournal()[0].outcome, "DENIED");
  assert.equal(r.getJournal()[0].code, "BARRIER_BLOCKED");
});
