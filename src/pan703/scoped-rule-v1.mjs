// REC-04 first slice (PAN #703): ONE scoped, revocable rule for ONE known
// operation. Reuses the existing owner identity / canonical-digest helpers;
// it is not a new approval engine. No general grant forms, no wildcard
// capabilities, no silent widening, no automatic once->rule conversion.
import { canonicalJson, sha256 } from "../../demo/runtime/enforcement-gate.mjs";

export const SCOPED_RULE_SCHEMA = "pansphaira.scoped-rule/v1";
export const POLICY_OWNER = "owner:local-demo";
export const KNOWN_OPERATION = "CREATE_LOCAL_SYNTHETIC_OFFER_LINE";
export const KNOWN_TENANT = "panskys-zoo-demo";
export const KNOWN_OBJECT_CLASS = "OfferDraftLine";
export const KNOWN_PROVIDER = "local-offer-draft";
export const KNOWN_PURPOSE = "CREATE_LOCAL_SYNTHETIC_OFFER_LINE";
export const CAPABILITY_VERSION = "capability:local-offer-line/v1";

const RULE_KEYS = [
  "schemaVersion", "ruleId", "revision", "agent", "tenant", "operation",
  "purpose", "scope", "objectClass", "capabilityVersion", "limits",
  "expiresAtMs", "status", "activatedBy", "activatedAtMs", "supersedesDigest",
];
const SCOPE_KEYS = ["provider", "entity", "objectClass"];
const LIMIT_KEYS = ["maxQuantity", "maxUnitPriceMinor", "maxAmountMinor"];
const ACTION_KEYS = ["agent", "tenant", "operation", "purpose", "scope", "objectClass", "capabilityVersion", "quantity", "unitPriceMinor", "amountMinor", "replayKey", "atMs"];

function exactKeys(value, expected, code) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || canonicalJson(Object.keys(value).sort()) !== canonicalJson([...expected].sort()))
    throw new Error(code);
}
function isInt(v) { return Number.isSafeInteger(v); }
function digest(core) { return sha256(canonicalJson(core)); }
function cloneJson(value) { return JSON.parse(JSON.stringify(value)); }
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
function frozenClone(value) { return deepFreeze(cloneJson(value)); }
// Owner-activation provenance: an unkeyed digest is computable by anyone, so
// digest+activatedBy-string alone cannot prove owner activation. activateRule
// marks the exact object it returns in this module-private WeakSet; only that
// object (not a JSON/spread copy, not a hand-built rule) may be registered.
// The stored copy is a frozen clone, so provenance is needed only at admission.
const OWNER_ACTIVATED_RULES = new WeakSet();
// Only a plain agent identity may be bound. The policy owner and browser
// profiles are never agents: neither is a grant, and neither may be bound
// as the acting party of a rule.
function isAgentIdentity(v) {
  return typeof v === "string" && v.length >= 1
    && !v.startsWith("owner:") && !v.startsWith("browser-profile:");
}

function validateLimits(limits) {
  exactKeys(limits, LIMIT_KEYS, "SCOPED_RULE_LIMITS_INVALID_DENIED");
  for (const k of LIMIT_KEYS) if (!isInt(limits[k]) || limits[k] < 1) throw new Error("SCOPED_RULE_LIMITS_INVALID_DENIED");
}
function validateScope(scope) {
  exactKeys(scope, SCOPE_KEYS, "SCOPED_RULE_SCOPE_INVALID_DENIED");
  if (scope.provider !== KNOWN_PROVIDER || scope.entity !== KNOWN_OBJECT_CLASS || scope.objectClass !== KNOWN_OBJECT_CLASS)
    throw new Error("SCOPED_RULE_SCOPE_INVALID_DENIED");
}
function validateBinding(rule) {
  exactKeys(rule, RULE_KEYS, "SCOPED_RULE_INVALID_DENIED");
  if (rule.schemaVersion !== SCOPED_RULE_SCHEMA || rule.tenant !== KNOWN_TENANT
    || rule.operation !== KNOWN_OPERATION || rule.purpose !== KNOWN_PURPOSE
    || rule.objectClass !== KNOWN_OBJECT_CLASS || rule.capabilityVersion !== CAPABILITY_VERSION
    || typeof rule.agent !== "string" || !isAgentIdentity(rule.agent)
    || typeof rule.ruleId !== "string" || rule.ruleId.length < 1
    || !isInt(rule.revision) || rule.revision < 1
    || rule.status !== "ACTIVE" || rule.activatedBy !== POLICY_OWNER
    || !isInt(rule.activatedAtMs) || rule.activatedAtMs < 0
    || !isInt(rule.expiresAtMs) || rule.expiresAtMs <= rule.activatedAtMs
    || !(rule.supersedesDigest === null || /^[a-f0-9]{64}$/.test(rule.supersedesDigest)))
    throw new Error("SCOPED_RULE_INVALID_DENIED");
  validateScope(rule.scope); validateLimits(rule.limits);
}

// Agent-supplied draft only. Never active, never a grant.
export function proposeRule(input) {
  exactKeys(input, ["agent", "ruleId", "limits", "expiresAtMs"], "SCOPED_RULE_PROPOSAL_INVALID_DENIED");
  if (!isAgentIdentity(input.agent)
    || typeof input.ruleId !== "string" || input.ruleId.length < 1 || !isInt(input.expiresAtMs) || input.expiresAtMs < 0)
    throw new Error("SCOPED_RULE_PROPOSAL_INVALID_DENIED");
  validateLimits(input.limits);
  return { status: "PROPOSED", proposedBy: input.agent, ruleId: input.ruleId, limits: { ...input.limits }, expiresAtMs: input.expiresAtMs, grant: false };
}

// Only the existing policy owner activates. Returns a digest-bound active rule.
// A superseding (wider / changed) rule must cite the digest of the rule it
// replaces and advance exactly one revision; supersedesRevision is the
// replaced rule's revision (omitted only for the first supersede, revision 2).
export function activateRule({ proposal, activatedBy, activatedAtMs, supersedesDigest = null, supersedesRevision = null }) {
  if (activatedBy !== POLICY_OWNER) throw new Error("SCOPED_RULE_ACTIVATION_REQUIRES_POLICY_OWNER_DENIED");
  if (!proposal || proposal.status !== "PROPOSED" || proposal.grant !== false || typeof proposal.proposedBy !== "string")
    throw new Error("SCOPED_RULE_ACTIVATION_REQUIRES_PROPOSAL_DENIED");
  if (!isInt(activatedAtMs) || activatedAtMs < 0 || proposal.expiresAtMs <= activatedAtMs
    || !(supersedesDigest === null || /^[a-f0-9]{64}$/.test(supersedesDigest))
    || !(supersedesRevision === null || (isInt(supersedesRevision) && supersedesRevision >= 1))
    || (supersedesDigest === null && supersedesRevision !== null)
    || (supersedesDigest !== null && supersedesRevision !== null && supersedesRevision < 1))
    throw new Error("SCOPED_RULE_ACTIVATION_INVALID_DENIED");
  const core = {
    schemaVersion: SCOPED_RULE_SCHEMA, ruleId: proposal.ruleId,
    revision: supersedesDigest === null ? 1 : (supersedesRevision === null ? 2 : supersedesRevision + 1),
    agent: proposal.proposedBy, tenant: KNOWN_TENANT, operation: KNOWN_OPERATION,
    purpose: KNOWN_PURPOSE, scope: { provider: KNOWN_PROVIDER, entity: KNOWN_OBJECT_CLASS, objectClass: KNOWN_OBJECT_CLASS },
    objectClass: KNOWN_OBJECT_CLASS, capabilityVersion: CAPABILITY_VERSION,
    limits: { ...proposal.limits }, expiresAtMs: proposal.expiresAtMs, status: "ACTIVE",
    activatedBy, activatedAtMs, supersedesDigest,
  };
  validateBinding(core);
  const issued = { ...core, ruleDigest: digest(core) };
  deepFreeze(issued);
  OWNER_ACTIVATED_RULES.add(issued);
  return issued;
}

export function revokeRule(rule, { revokedBy, revokedAtMs }) {
  if (revokedBy !== POLICY_OWNER) throw new Error("SCOPED_RULE_REVOKE_REQUIRES_POLICY_OWNER_DENIED");
  if (!rule || rule.status !== "ACTIVE" || !isInt(revokedAtMs) || revokedAtMs < 0) throw new Error("SCOPED_RULE_REVOKE_INVALID_DENIED");
  // Verify digest by recomputing over the rule without ruleDigest.
  const { ruleDigest, ...core } = rule;
  if (ruleDigest !== digest(core)) throw new Error("SCOPED_RULE_DIGEST_MISMATCH_DENIED");
  // The revoked rule gets a NEW digest over the revoked core (including the
  // revocation binding); keeping the ACTIVE digest would no longer verify.
  const revokedCore = { ...core, status: "REVOKED", revokedBy, revokedAtMs };
  return frozenClone({ ...revokedCore, ruleDigest: digest(revokedCore) });
}

// Widening is never applied in place: it needs a fresh owner activation.
export function expandRule() { throw new Error("SCOPED_RULE_WIDENING_REQUIRES_NEW_ACTIVATION_DENIED"); }
export function convertOnceApprovalToRule() { throw new Error("SCOPED_RULE_ONCE_CONVERSION_DENIED"); }

export function classifyGrant({ onceApproved = false, activeRule = false } = {}) {
  if (activeRule) return "BOUNDED_RULE";
  if (onceApproved) return "ONCE_APPROVED";
  return "NO_GRANT";
}
export function describeGrantForUi(grant) {
  return { ONCE_APPROVED: "Einmalzustimmung", BOUNDED_RULE: "Begrenzte Regel", NO_GRANT: "Keine Freigabe" }[grant] ?? "Keine Freigabe";
}

function validateAction(action) {
  exactKeys(action, ACTION_KEYS, "SCOPED_RULE_ACTION_INVALID_DENIED");
  if (typeof action.replayKey !== "string" || action.replayKey.length < 1 || !isInt(action.atMs) || action.atMs < 0
    || !isInt(action.quantity) || action.quantity < 1 || !isInt(action.unitPriceMinor) || action.unitPriceMinor < 1
    || !isInt(action.amountMinor) || action.amountMinor < 1)
    throw new Error("SCOPED_RULE_ACTION_INVALID_DENIED");
}

export class ScopedRuleRegistry {
  constructor() { this.rules = new Map(); this.journal = []; this.seenReplayKeys = new Set(); }
  registerActiveRule(rule) {
    // Admission requires provenance, not just a self-computed digest: only an
    // object returned by activateRule (policy-owner activation) may enter.
    // A hand-built rule with activatedBy:"owner:local-demo" and a valid
    // unkeyed digest, or a JSON/spread copy of an issued rule, is denied.
    if (!rule || typeof rule !== "object" || !OWNER_ACTIVATED_RULES.has(rule))
      throw new Error("SCOPED_RULE_NOT_OWNER_ACTIVATED_DENIED");
    const { ruleDigest, ...core } = rule;
    if (rule?.status !== "ACTIVE" || ruleDigest !== digest(core)) throw new Error("SCOPED_RULE_DIGEST_MISMATCH_DENIED");
    validateBinding(core);
    // No silent replacement: an existing ruleId may only be replaced by a
    // superseding revision that cites the stored digest and advances by one.
    const existing = this.rules.get(rule.ruleId);
    if (existing) {
      if (rule.supersedesDigest !== existing.ruleDigest || rule.revision !== existing.revision + 1
        || rule.agent !== existing.agent)
        throw new Error("SCOPED_RULE_SUPERSEDES_REQUIRED_DENIED");
    } else if (rule.supersedesDigest !== null || rule.revision !== 1) {
      // A first registration for a ruleId has no predecessor: it must be
      // revision 1 with no supersedes claim. Citing any digest (e.g. a
      // foreign rule's) would fabricate a revision history.
      throw new Error("SCOPED_RULE_SUPERSEDES_REQUIRED_DENIED");
    }
    const stored = frozenClone(rule);
    this.rules.set(rule.ruleId, stored);
    return frozenClone(stored);
  }
  getRule(ruleId) { const rule = this.rules.get(ruleId); return rule ? frozenClone(rule) : null; }
  revoke(ruleId, opts) {
    const current = this.getRule(ruleId);
    if (!current) throw new Error("SCOPED_RULE_NOT_FOUND");
    const revoked = revokeRule(current, opts);
    this.rules.set(ruleId, frozenClone(revoked));
    return frozenClone(revoked);
  }
  checkUse(ruleId, action, nowMs, { consumeReplay = true } = {}) {
    return this._checkUse(ruleId, action, nowMs, consumeReplay, true);
  }
  _checkUse(ruleId, action, nowMs, consumeReplay, logSuccess = false) {
    const rule = this.getRule(ruleId);
    if (!rule) throw new Error("SCOPED_RULE_NOT_FOUND");
    validateAction(action);
    const deny = (code) => { this._log(rule, action, nowMs, "DENIED", code); throw new Error(code); };
    // Re-verify the stored binding on every use: a rule whose digest no
    // longer matches its core (e.g. a mutated limit) is never honoured.
    const { ruleDigest, ...core } = rule;
    if (ruleDigest !== digest(core)) deny("SCOPED_RULE_DIGEST_MISMATCH_DENIED");
    try {
      if (rule.status === "ACTIVE") validateBinding(core);
      else if (rule.status === "REVOKED") {
        exactKeys(rule, [...RULE_KEYS, "revokedBy", "revokedAtMs", "ruleDigest"], "SCOPED_RULE_INVALID_DENIED");
        if (rule.revokedBy !== POLICY_OWNER || !isInt(rule.revokedAtMs) || rule.revokedAtMs < 0)
          throw new Error("SCOPED_RULE_INVALID_DENIED");
      } else throw new Error("SCOPED_RULE_INVALID_DENIED");
    } catch (e) { if (e.message === "SCOPED_RULE_INVALID_DENIED") deny("SCOPED_RULE_INVALID_DENIED"); throw e; }
    if (rule.status !== "ACTIVE") deny("SCOPED_RULE_NOT_ACTIVE_DENIED");
    if (nowMs > rule.expiresAtMs || action.atMs > rule.expiresAtMs) deny("SCOPED_RULE_EXPIRED_DENIED");
    if (action.atMs < rule.activatedAtMs) deny("SCOPED_RULE_REPLAY_OLD_STATE_DENIED");
    if (action.atMs > nowMs) deny("SCOPED_RULE_ACTION_IN_FUTURE_DENIED");
    if (action.agent !== rule.agent) deny("SCOPED_RULE_AGENT_MISMATCH_DENIED");
    if (action.tenant !== rule.tenant) deny("SCOPED_RULE_TENANT_MISMATCH_DENIED");
    if (action.operation !== rule.operation) deny("SCOPED_RULE_OPERATION_MISMATCH_DENIED");
    if (action.purpose !== rule.purpose) deny("SCOPED_RULE_PURPOSE_MISMATCH_DENIED");
    if (action.objectClass !== rule.objectClass || canonicalJson(action.scope) !== canonicalJson(rule.scope))
      deny("SCOPED_RULE_SCOPE_MISMATCH_DENIED");
    if (action.capabilityVersion !== rule.capabilityVersion) deny("SCOPED_RULE_CAPABILITY_VERSION_MISMATCH_DENIED");
    if (action.quantity > rule.limits.maxQuantity) deny("SCOPED_RULE_QUANTITY_LIMIT_EXCEEDED_DENIED");
    if (action.unitPriceMinor > rule.limits.maxUnitPriceMinor) deny("SCOPED_RULE_PRICE_LIMIT_EXCEEDED_DENIED");
    if (action.amountMinor > rule.limits.maxAmountMinor) deny("SCOPED_RULE_AMOUNT_LIMIT_EXCEEDED_DENIED");
    if (action.amountMinor !== action.quantity * action.unitPriceMinor) deny("SCOPED_RULE_AMOUNT_INCONSISTENT_DENIED");
    if (this.seenReplayKeys.has(action.replayKey)) deny("SCOPED_RULE_REPLAY_DENIED");
    if (consumeReplay) this.seenReplayKeys.add(action.replayKey);
    if (logSuccess) this._log(rule, action, nowMs, "ALLOWED", null);
    return rule;
  }
  _log(rule, action, nowMs, outcome, code = null) {
    this.journal.push(Object.freeze({
      ruleId: rule.ruleId, ruleRevision: rule.revision, ruleDigest: rule.ruleDigest,
      actionDigest: digest(action), outcome, code, actor: action.agent, atMs: nowMs,
    }));
  }
  // Re-check immediately before dispatch; a revocation during the awaited
  // barrier blocks the effect. A dispatch that reports UNKNOWN stays UNKNOWN.
  async authorizeUseAndDispatch({ ruleId, action, now, dispatch, barrier = null }) {
    const nowMs = now();
    const rule = this._checkUse(ruleId, action, nowMs, false);
    if (barrier) {
      try { await barrier(); }
      catch (e) { this._log(rule, action, now(), "DENIED", e?.message ?? "BARRIER_DENIED"); throw e; }
    }
    // Second, authoritative re-check after any await.
    const rechecked = this._checkUse(ruleId, action, now(), false);
    if (this.seenReplayKeys.has(action.replayKey)) throw new Error("SCOPED_RULE_REPLAY_DENIED");
    this.seenReplayKeys.add(action.replayKey);
    let result;
    try { result = await dispatch(action); }
    catch (e) { this._log(rechecked, action, now(), "UNKNOWN", e?.message ?? "DISPATCH_UNKNOWN"); return { status: "UNKNOWN", ruleRevision: rechecked.revision, ruleDigest: rechecked.ruleDigest }; }
    // Only an explicit PASS is a pass. UNKNOWN, ERROR, missing or any other
    // status leaves the effect uncertain: report and journal UNKNOWN, never PASS.
    if (result?.status !== "PASS") {
      this._log(rechecked, action, now(), "UNKNOWN", typeof result?.status === "string" ? `DISPATCH_${result.status}_UNKNOWN` : "DISPATCH_UNKNOWN");
      return { status: "UNKNOWN", ruleRevision: rechecked.revision, ruleDigest: rechecked.ruleDigest };
    }
    this._log(rechecked, action, now(), "ALLOWED", null);
    return { status: "PASS", ruleRevision: rechecked.revision, ruleDigest: rechecked.ruleDigest, result };
  }
  getJournal() { return [...this.journal]; }
}
