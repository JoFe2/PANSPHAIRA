// REC-SIM M1 (#717): one isolated, explicitly labelled SIMULATION scenario
// on the EXISTING product path. The scenario runs the real shared draft
// handler the browser editor uses (module-view-editor-v1 apply() ->
// reduceWorkspaceModuleViewV1 from packages/contracts) against its OWN
// in-memory state and a replacement adapter. It never receives live
// credentials, never calls a live adapter, and never writes live state.
//
// The editor explicitly has NO autosave (module-view-editor-v1.ts boundary
// text), so this slice does not invent one: it exercises the real local
// draft-reduce handler and reports it by that name. Takeover to live is a
// NEW proposal only, re-bound to a fresh live readback (revision + role);
// a simulation receipt grants no authority and cannot apply anything.
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../dist/packages/contracts/src/canonical-json.js';
import {
  defaultWorkspaceModuleViewV1, invoiceOnlyViewFieldsV1, reduceWorkspaceModuleViewV1, validateWorkspaceModuleViewV1,
} from '../../dist/packages/contracts/src/workspace-module-view-v1.js';

export const REC_SIM_MODE_V1 = 'SIMULATION';
export const REC_SIM_SCHEMA_V1 = 'pansphaira.rec-sim/simulation/v1';
export const REC_SIM_SCENARIO_ID_V1 = 'rec-sim:module-view-draft/v1';
export const REC_SIM_PROPOSAL_SCHEMA_V1 = 'pansphaira.rec-sim/live-proposal/v1';

const closedKeys = (value, keys, code) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(code);
  if (Object.keys(value).sort().join('|') !== [...keys].sort().join('|')) throw new Error(code);
  return value;
};
const digest = (value) => 'sha256:' + createHash('sha256').update(canonicalJson(value), 'utf8').digest('hex');

// Deep, descriptor-based snapshot of a plain JSON-shaped value. Accessor,
// non-enumerable, symbol-keyed, cyclic and non-plain values are rejected
// without invoking any getter, so the recorded operation can never alias
// (or be retroactively mutated through) the caller-side object. Only
// called after the real reducer has accepted the operation, so a rejected
// operation is never recorded.
const snapshotValue = (value, seen = new Set()) => {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object' || seen.has(value)) throw new Error('REC_SIM_OPERATION_DENIED');
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      if (Object.getPrototypeOf(value) !== Array.prototype) throw new Error('REC_SIM_OPERATION_DENIED');
      const descriptors = Object.getOwnPropertyDescriptors(value);
      const keys = Reflect.ownKeys(descriptors);
      if (keys.length !== value.length + 1) throw new Error('REC_SIM_OPERATION_DENIED');
      for (const key of keys) {
        const d = descriptors[key];
        if (!d || !('value' in d)) throw new Error('REC_SIM_OPERATION_DENIED');
        if (key === 'length') { if (d.enumerable) throw new Error('REC_SIM_OPERATION_DENIED'); }
        else if (!d.enumerable || Number(key) >= value.length) throw new Error('REC_SIM_OPERATION_DENIED');
      }
      return Object.freeze(value.map((item) => snapshotValue(item, seen)));
    }
    if (Object.getPrototypeOf(value) !== Object.prototype) throw new Error('REC_SIM_OPERATION_DENIED');
    const descriptors = Object.getOwnPropertyDescriptors(value);
    const copy = {};
    for (const key of Reflect.ownKeys(descriptors)) {
      const d = descriptors[key];
      if (typeof key !== 'string' || !d.enumerable || !('value' in d)) throw new Error('REC_SIM_OPERATION_DENIED');
      copy[key] = snapshotValue(d.value, seen);
    }
    return Object.freeze(copy);
  } finally {
    seen.delete(value);
  }
};

export function createRecSimScenarioV1(options) {
  // Closed options: a caller cannot smuggle credentials, a mode override or
  // a live write function into the scenario. liveAdapter is optional.
  if (!options || typeof options !== 'object' || Array.isArray(options)
    || !Object.hasOwn(options, 'fields')
    || Object.keys(options).some(k => !['fields', 'liveAdapter'].includes(k))) throw new Error('REC_SIM_OPTIONS_DENIED');
  const { fields, liveAdapter = null } = options;
  if (!Array.isArray(fields) || !fields.length) throw new Error('REC_SIM_FIELDS_DENIED');
  if (liveAdapter !== null && (typeof liveAdapter !== 'object' || Array.isArray(liveAdapter))) throw new Error('REC_SIM_LIVE_HANDLE_DENIED');
  // Own the catalog: deep-copy and freeze the caller's field catalog so a
  // later caller-side mutation (unit, fieldId, push/splice, ...) cannot
  // change or break this scenario — M1-1 requires its own state. The one
  // exception is the shared, already deeply frozen invoiceOnly constant,
  // whose identity the contracts use to select the invoice-only view;
  // it cannot be mutated, so it is safe to keep by reference.
  let catalog;
  if (fields === invoiceOnlyViewFieldsV1) {
    catalog = fields;
  } else {
    try { catalog = snapshotValue(fields); } catch { throw new Error('REC_SIM_FIELDS_DENIED'); }
  }
  const initial = defaultWorkspaceModuleViewV1(catalog);
  let state = initial;
  const operations = [];
  let closed = false;
  const assertOpenSimulation = () => {
    if (closed) throw new Error('REC_SIM_CLOSED');
    // Re-checked on every call: the mode is a fixed constant, never a
    // caller-supplied flag that a later call could flip to LIVE.
    if (REC_SIM_MODE_V1 !== 'SIMULATION') throw new Error('REC_SIM_MODE_DENIED');
  };
  const scenario = Object.freeze({
    schemaVersion: REC_SIM_SCHEMA_V1,
    mode: REC_SIM_MODE_V1,
    scenarioId: REC_SIM_SCENARIO_ID_V1,
    // Replacement adapter: pure in-memory, no credentials, no I/O. It is
    // the only store this scenario can write.
    readState() {
      assertOpenSimulation();
      return validateWorkspaceModuleViewV1(state, catalog);
    },
    // The real handler: exactly the reduce call module-view-editor-v1
    // apply() makes for a local draft operation.
    applyDraftOperation(operation) {
      assertOpenSimulation();
      const delta = { schemaVersion: 'pansphaira.workspace-module-view/delta/v1', operations: [operation] };
      const next = reduceWorkspaceModuleViewV1(state, delta, catalog);
      // Record only after the real handler accepted the operation, as a
      // deep frozen snapshot: later caller mutation of nested arrays or
      // objects (e.g. binding.fieldIds / binding.unit) must not rewrite
      // what was actually simulated or what a proposal later carries.
      const recorded = snapshotValue(operation);
      state = next;
      operations.push(recorded);
      return Object.freeze({
        schemaVersion: REC_SIM_SCHEMA_V1, mode: REC_SIM_MODE_V1, scenarioId: REC_SIM_SCENARIO_ID_V1,
        handler: 'reduceWorkspaceModuleViewV1', operationKind: recorded.kind, instanceId: recorded.instanceId,
        viewDigest: digest(next), authorityGranted: false, liveRequests: 0, liveMutations: 0,
      });
    },
    // Direct live-adapter access from a simulation is refused by
    // construction: the handle is never invoked, only fenced.
    liveAdapter() { assertOpenSimulation(); throw new Error('REC_SIM_LIVE_ACCESS_DENIED'); },
    // Takeover: a NEW proposal against a caller-supplied FRESH live
    // readback. Re-validates mode, role and revision here; grants nothing.
    createLiveProposal(liveReadback, role) {
      assertOpenSimulation();
      closedKeys(liveReadback, ['revision', 'view'], 'REC_SIM_LIVE_READBACK_DENIED');
      if (!['reader', 'reviewer'].includes(role)) throw new Error('REC_SIM_ROLE_DENIED');
      if (!Number.isSafeInteger(liveReadback.revision) || liveReadback.revision < 0) throw new Error('REC_SIM_LIVE_READBACK_DENIED');
      validateWorkspaceModuleViewV1(liveReadback.view, catalog);
      if (!operations.length) throw new Error('REC_SIM_NO_SIMULATED_OPERATIONS');
      // Fresh deep copies of the recorded snapshots, so the proposal and
      // its digest are computed over exactly the operations that were
      // simulated — never over a caller-mutable or shared reference.
      const proposalOperations = Object.freeze(operations.map((o) => snapshotValue(o)));
      return Object.freeze({
        schemaVersion: REC_SIM_PROPOSAL_SCHEMA_V1, mode: 'LIVE_PROPOSAL', source: REC_SIM_SCENARIO_ID_V1,
        sourceMode: REC_SIM_MODE_V1, basedOnLiveRevision: liveReadback.revision, role,
        operations: proposalOperations,
        proposalDigest: digest({ revision: liveReadback.revision, operations: proposalOperations }),
        authorityGranted: false, requiresSeparateConfirmation: true,
        simulationReceiptGrantsAuthority: false,
      });
    },
    close() { if (!closed) { closed = true; state = null; } },
  });
  return scenario;
}
