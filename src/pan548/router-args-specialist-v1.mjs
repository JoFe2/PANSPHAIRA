// PAN #611 [ROUTER-ARGS]: optional free-value specialist, no rights expansion.
// Sits in front of the existing PAN548 invocation/context owners. It only
// proposes one free value through an already-admitted generative adapter
// (injected function, no provider/training/network here), strictly validates
// it, and binds references through an injected allowed resolver. It never
// grants send/draft/builder execution, never invents a value, and the
// rule-based baseline (known complete candidates) stays the default and
// remains usable with the specialist disabled.
const freeze = (v) => { if (v && typeof v === 'object') { for (const c of Object.values(v)) freeze(c); Object.freeze(v); } return v; };
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const closed = (v, keys, code) => { if (!isObj(v) || Object.keys(v).sort().join(',') !== [...keys].sort().join(',')) throw Error(code); return v; };
const NO_EFFECTS = Object.freeze({ model: 'NOT_RUN', businessEffectProduced: false, personalViewPersistenceProduced: false, executionAuthorityGranted: false, sendGrant: false, draftGrant: false, builderGrant: false });
// Never model arguments: rights, routing, publishing and credentials are
// decided exclusively by the existing owners, never proposed by a model.
const FORBIDDEN = new Set(['role', 'roles', 'capability', 'capabilities', 'policy', 'policyRef', 'modelRoute', 'model', 'publisher', 'publish', 'credential', 'credentials', 'secret', 'token', 'send', 'draft', 'builder', 'grant', 'grants', 'executionAuthority', 'executionAuthorityGranted', 'capabilityId']);

function validateSchema(field, value) {
  const s = field.schema;
  if (typeof value !== s.type) return false;
  if (s.type === 'string') {
    if (s.maxLength !== undefined && value.length > s.maxLength) return false;
    if (s.pattern !== undefined) {
      let re;
      try { re = new RegExp(s.pattern); } catch { return false; }
      if (!re.test(value)) return false;
    }
    if (s.enum !== undefined && !s.enum.includes(value)) return false;
  }
  return true;
}
const isValidBinding = (binding, expectedRefId, sourceRevision) => isObj(binding)
  && Object.keys(binding).every((k) => ['refId', 'objectId', 'targetId', 'revision'].includes(k))
  && binding.refId === expectedRefId
  && typeof binding.objectId === 'string' && binding.objectId.length > 0
  && binding.revision === sourceRevision
  && (binding.targetId === undefined || binding.targetId === null || typeof binding.targetId === 'string');
// FREE_TEXT baseline bindings are not free-form: only revision (required,
// current) plus optional string object/ref/target ids may be carried.
// Any other key (role, grant, junk, ...) makes the candidate incomplete.
const isValidFreeTextBinding = (binding, sourceRevision) => isObj(binding)
  && binding.revision === sourceRevision
  && Object.keys(binding).every((k) => ['revision', 'objectId', 'refId', 'targetId'].includes(k))
  && ['objectId', 'refId'].every((k) => binding[k] === undefined || (typeof binding[k] === 'string' && binding[k].length > 0))
  && (binding.targetId === undefined || binding.targetId === null || (typeof binding.targetId === 'string' && binding.targetId.length > 0));

export function createRouterArgsSpecialistV1() {
  function resolve(request) {
    closed(request, ['schemaVersion', 'requestId', 'context', 'field', 'knownCompleteCandidates', 'measuredNeed', 'specialistEnabled', 'adapter', 'resolver', 'nowMs'], 'ROUTER_ARGS_REQUEST_DENIED');
    if (request.schemaVersion !== 'pansphaira.router-args/request/v1' || typeof request.requestId !== 'string' || !/^router-args:[a-f0-9]{32}$/.test(request.requestId) || !Number.isSafeInteger(request.nowMs)) throw Error('ROUTER_ARGS_REQUEST_DENIED');
    const ctx = closed(request.context, ['leaseId', 'expiresAtMs', 'contextRevision', 'sourceRevision', 'maxAdapterCalls', 'maxEffortUnits', 'usedEffortUnits'], 'ROUTER_ARGS_CONTEXT_DENIED');
    if (typeof ctx.leaseId !== 'string' || !ctx.leaseId || !Number.isSafeInteger(ctx.expiresAtMs) || !Number.isSafeInteger(ctx.contextRevision) || ctx.contextRevision < 1 || !Number.isSafeInteger(ctx.sourceRevision) || ctx.sourceRevision < 1 || !Number.isSafeInteger(ctx.maxAdapterCalls) || ctx.maxAdapterCalls < 0 || ctx.maxAdapterCalls > 2 || !Number.isSafeInteger(ctx.maxEffortUnits) || ctx.maxEffortUnits < 0 || !Number.isSafeInteger(ctx.usedEffortUnits) || ctx.usedEffortUnits < 0) throw Error('ROUTER_ARGS_CONTEXT_DENIED');
    const field = closed(request.field, ['fieldId', 'kind', 'schema'], 'ROUTER_ARGS_FIELD_DENIED');
    if (typeof field.fieldId !== 'string' || !field.fieldId || !['FREE_TEXT', 'REFERENCE'].includes(field.kind)) throw Error('ROUTER_ARGS_FIELD_DENIED');
    const schema = field.schema;
    if (!isObj(schema) || !Object.keys(schema).every((k) => ['type', 'maxLength', 'pattern', 'enum'].includes(k))) throw Error('ROUTER_ARGS_SCHEMA_DENIED');
    if (schema.type !== 'string' || (schema.maxLength !== undefined && (!Number.isSafeInteger(schema.maxLength) || schema.maxLength < 1)) || (schema.pattern !== undefined && typeof schema.pattern !== 'string') || (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length === 0 || !schema.enum.every((x) => typeof x === 'string')))) throw Error('ROUTER_ARGS_SCHEMA_DENIED');
    if (schema.pattern !== undefined) { try { new RegExp(schema.pattern); } catch { throw Error('ROUTER_ARGS_SCHEMA_DENIED'); } }
    if (!Array.isArray(request.knownCompleteCandidates)) throw Error('ROUTER_ARGS_REQUEST_DENIED');
    if (typeof request.specialistEnabled !== 'boolean' || (request.adapter !== null && typeof request.adapter !== 'function') || typeof request.resolver !== 'function') throw Error('ROUTER_ARGS_REQUEST_DENIED');
    const clarify = (reason) => freeze({ schemaVersion: 'pansphaira.router-args/result/v1', requestId: request.requestId, outcome: 'CLARIFY', route: 'MAIN', reason, value: null, binding: null, specialistUsed: false, adapterCalls: 0, ...NO_EFFECTS });
    const preview = (value, binding, specialistUsed, adapterCalls) => freeze({ schemaVersion: 'pansphaira.router-args/result/v1', requestId: request.requestId, outcome: 'PREVIEW', route: 'MAIN', reason: specialistUsed ? 'SPECIALIST_PROPOSAL_VALIDATED' : 'KNOWN_COMPLETE_CANDIDATE', value, binding, specialistUsed, adapterCalls, ...NO_EFFECTS });

    // AC03: lease and effort budget gate EVERY preview path, including the
    // known-candidate baseline — an expired lease or exhausted budget must
    // never yield PREVIEW. (Adapter-call limit stays specialist-only below,
    // since the baseline never calls an adapter.)
    if (request.nowMs >= ctx.expiresAtMs) return clarify('LEASE_EXPIRED');
    if (ctx.usedEffortUnits >= ctx.maxEffortUnits) return clarify('BUDGET_EXHAUSTED');

    // AC01: known complete candidates are the default; specialist never runs.
    // Malformed candidates are incomplete, never fatal: skip them and fall
    // through to measured-need / CLARIFY instead of throwing on bad input.
    for (const cand of request.knownCompleteCandidates) {
      let c;
      try { c = closed(cand, ['value', 'binding'], 'ROUTER_ARGS_CANDIDATE_DENIED'); } catch { continue; }
      if (field.kind === 'FREE_TEXT' && validateSchema(field, c.value) && isValidFreeTextBinding(c.binding, ctx.sourceRevision)) return preview(c.value, freeze(JSON.parse(JSON.stringify(c.binding))), false, 0);
      if (field.kind === 'REFERENCE' && validateSchema(field, c.value) && isValidBinding(c.binding, c.value, ctx.sourceRevision)) return preview(c.value, freeze(JSON.parse(JSON.stringify(c.binding))), false, 0);
    }

    // AC03: no complete candidate -> need must be concretely measured,
    // current, and inside lease/budget; otherwise ask, never guess.
    const need = request.measuredNeed;
    if (need !== null && (!isObj(need) || Object.keys(need).sort().join(',') !== 'failedBaselineAttempts,measuredAtRevision,threshold')) return clarify('MEASURED_NEED_MISSING_OR_STALE');
    if (!request.specialistEnabled || need === null || !Number.isSafeInteger(need.failedBaselineAttempts) || !Number.isSafeInteger(need.threshold) || need.threshold < 1 || need.failedBaselineAttempts < need.threshold || need.measuredAtRevision !== ctx.sourceRevision) return clarify('MEASURED_NEED_MISSING_OR_STALE');
    if (request.nowMs >= ctx.expiresAtMs) return clarify('LEASE_EXPIRED');
    if (ctx.maxAdapterCalls < 1 || ctx.usedEffortUnits + 1 > ctx.maxEffortUnits) return clarify('BUDGET_EXHAUSTED');
    if (typeof request.adapter !== 'function') return clarify('ADAPTER_NOT_ADMITTED');

    // AC01/AC02: exactly one single-shot proposal, carrying only the field
    // schema and revision pins. No planner, no second tool loop.
    let proposal;
    try {
      proposal = request.adapter(freeze({ schemaVersion: 'pansphaira.router-args/proposal-request/v1', fieldId: field.fieldId, kind: field.kind, schema: freeze(JSON.parse(JSON.stringify(schema))), contextRevision: ctx.contextRevision, sourceRevision: ctx.sourceRevision }));
    } catch { return clarify('ADAPTER_FAILED'); }
    if (!isObj(proposal) || Object.keys(proposal).some((k) => FORBIDDEN.has(k)) || Object.values(proposal).some((v) => isObj(v) && Object.keys(v).some((k) => FORBIDDEN.has(k)))) return clarify('PROPOSAL_FORBIDDEN_KEYS');
    if (field.kind === 'FREE_TEXT') {
      if (!isObj(proposal) || Object.keys(proposal).sort().join(',') !== 'value') return clarify('PROPOSAL_SCHEMA_INVALID');
      if (!validateSchema(field, proposal.value)) return clarify('PROPOSAL_SCHEMA_INVALID');
      return preview(proposal.value, null, true, 1);
    }
    if (!isObj(proposal) || Object.keys(proposal).sort().join(',') !== 'refId') return clarify('PROPOSAL_SCHEMA_INVALID');
    if (!validateSchema(field, proposal.refId)) return clarify('PROPOSAL_SCHEMA_INVALID');
    let binding = null;
    try { binding = request.resolver(proposal.refId); } catch { binding = null; }
    // AC02: only an allowed-resolver binding at the current source revision
    // may turn a proposed id into a real object/target reference.
    if (!isValidBinding(binding, proposal.refId, ctx.sourceRevision)) return clarify('PROPOSAL_UNRESOLVED');
    return preview(proposal.refId, freeze({ refId: binding.refId, objectId: binding.objectId, targetId: binding.targetId ?? null, revision: binding.revision }), true, 1);
  }

  // AC04: qualification is pure measurement of an already-admitted profile
  // against synthetic cases. No training, no model-family or external
  // provider requirement; #575 execution remains the owner.
  function qualify(profileId, cases) {
    if (typeof profileId !== 'string' || !profileId || !Array.isArray(cases) || cases.length === 0) throw Error('ROUTER_ARGS_QUALIFY_DENIED');
    let passed = 0; const failures = [];
    for (const [i, c] of cases.entries()) {
      closed(c, ['request', 'expectOutcome'], 'ROUTER_ARGS_QUALIFY_DENIED');
      const result = resolve(c.request);
      if (result.outcome === c.expectOutcome) passed++; else failures.push({ index: i, expected: c.expectOutcome, actual: result.outcome, reason: result.reason });
    }
    return freeze({ schemaVersion: 'pansphaira.router-args/qualification/v1', profileId, cases: cases.length, passed, failed: cases.length - passed, failures, specialistCallsRequired: false, requiresTraining: false, requiresModelFamily: false, requiresExternalProvider: false, executionOwner: 'pan575', overallClosedBlocker: false });
  }
  return Object.freeze({ resolve, qualify });
}
export const ROUTER_ARGS_FORBIDDEN_KEYS_V1 = Object.freeze([...FORBIDDEN].sort());
