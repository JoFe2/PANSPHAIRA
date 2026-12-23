import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRecSimScenarioV1, REC_SIM_MODE_V1, REC_SIM_SCENARIO_ID_V1,
} from '../../src/rec-sim/simulation-v1.mjs';

const fields = [
  { fieldId: 'erv.invoice.amountMinor', source: 'ERV_NATIVE', type: 'NUMBER', unit: 'CURRENCY_MINOR' },
  { fieldId: 'erv.invoice.currency', source: 'ERV_NATIVE', type: 'STRING', unit: 'ISO4217' },
  { fieldId: 'erv.invoice.liabilityStatus', source: 'ERV_NATIVE', type: 'STRING', unit: 'LIABILITY_STATE' },
  { fieldId: 'erv.human.reviewState', source: 'HUMAN_NATIVE', type: 'STRING', unit: 'REVIEW_STATE' },
];

// Instrumented stand-in for a live adapter: every entry point counts and
// would mutate live state. The simulation must never reach it.
function liveAdapterFixture() {
  const live = { calls: 0, revision: 7, view: null };
  return {
    live,
    adapter: {
      read() { live.calls++; return { revision: live.revision, view: live.view }; },
      write() { live.calls++; live.revision++; },
      execute() { live.calls++; live.revision++; },
    },
  };
}

test('M1-1 scenario is explicitly SIMULATION with its own state; no credentials/mode override accepted', () => {
  const { adapter, live } = liveAdapterFixture();
  const sim = createRecSimScenarioV1({ fields, liveAdapter: adapter });
  assert.equal(sim.mode, 'SIMULATION');
  assert.equal(sim.mode, REC_SIM_MODE_V1);
  assert.equal(sim.scenarioId, REC_SIM_SCENARIO_ID_V1);
  assert.equal(sim.readState().instances.length, 3);
  assert.equal(live.calls, 0);
  // Mode/credential smuggling is closed at construction.
  assert.throws(() => createRecSimScenarioV1({ fields, liveAdapter: adapter, mode: 'LIVE' }), /REC_SIM_OPTIONS_DENIED/);
  assert.throws(() => createRecSimScenarioV1({ fields, credentials: 'x' }), /REC_SIM_OPTIONS_DENIED/);
  assert.throws(() => createRecSimScenarioV1({ fields: [], liveAdapter: adapter }), /REC_SIM_FIELDS_DENIED/);
  sim.close();
  assert.throws(() => sim.readState(), /REC_SIM_CLOSED/);
});

test('M1-2 real draft handler runs in simulation: zero live requests/mutations, live state byte-identical', () => {
  const { adapter, live } = liveAdapterFixture();
  live.view = sim0View();
  const before = JSON.stringify(live);
  const sim = createRecSimScenarioV1({ fields, liveAdapter: adapter });
  const receipt = sim.applyDraftOperation({ kind: 'RESIZE', instanceId: 'native-review', size: 'large' });
  assert.equal(receipt.mode, 'SIMULATION');
  assert.equal(receipt.handler, 'reduceWorkspaceModuleViewV1');
  assert.equal(receipt.authorityGranted, false);
  assert.equal(receipt.liveRequests, 0);
  assert.equal(receipt.liveMutations, 0);
  assert.equal(sim.readState().instances.find(i => i.instanceId === 'native-review').size, 'large');
  // The shared reducer still enforces its closed guards inside simulation.
  assert.throws(() => sim.applyDraftOperation({ kind: 'SHOW', instanceId: 'invoice-value', visible: false }), /VIEW_MANDATORY_DENIED/);
  assert.throws(() => sim.applyDraftOperation({ kind: 'RESIZE', instanceId: 'no-such', size: 'large' }), /VIEW_/);
  assert.equal(live.calls, 0);
  assert.equal(JSON.stringify(live), before);
  sim.close();
  function sim0View() {
    const s = createRecSimScenarioV1({ fields });
    const v = s.readState(); s.close(); return v;
  }
});

test('Negative: direct live-adapter access from simulation is denied and never invoked', () => {
  const { adapter, live } = liveAdapterFixture();
  const sim = createRecSimScenarioV1({ fields, liveAdapter: adapter });
  assert.throws(() => sim.liveAdapter(), /REC_SIM_LIVE_ACCESS_DENIED/);
  assert.throws(() => sim.liveAdapter(), /REC_SIM_LIVE_ACCESS_DENIED/);
  assert.equal(live.calls, 0);
  sim.close();
});

test('M1-2/M1-3 recorded operation is a deep snapshot: caller mutation after apply cannot change the proposal', () => {
  const { adapter, live } = liveAdapterFixture();
  const sim = createRecSimScenarioV1({ fields, liveAdapter: adapter });
  const op = {
    kind: 'BIND', instanceId: 'invoice-value',
    binding: { fieldIds: ['erv.invoice.amountMinor'], unit: 'CURRENCY_MINOR' },
  };
  sim.applyDraftOperation(op);
  const liveReadback = { revision: live.revision, view: sim.readState() };
  const before = sim.createLiveProposal(liveReadback, 'reviewer');
  // Mutate only the caller-side object, exactly as in the RETURN probe.
  op.binding.fieldIds.push('erv.human.reviewState');
  op.binding.unit = 'HACKED';
  op.kind = 'SHOW';
  const after = sim.createLiveProposal(liveReadback, 'reviewer');
  assert.deepEqual(after.operations, [{
    kind: 'BIND', instanceId: 'invoice-value',
    binding: { fieldIds: ['erv.invoice.amountMinor'], unit: 'CURRENCY_MINOR' },
  }]);
  assert.equal(after.proposalDigest, before.proposalDigest);
  assert.deepEqual(after.operations, before.operations);
  assert.equal(Object.isFrozen(after.operations), true);
  assert.equal(Object.isFrozen(after.operations[0]), true);
  assert.equal(Object.isFrozen(after.operations[0].binding), true);
  assert.equal(Object.isFrozen(after.operations[0].binding.fieldIds), true);
  assert.throws(() => { after.operations[0].binding.fieldIds.push('erv.human.reviewState'); }, TypeError);
  assert.equal(live.calls, 0);
  sim.close();
});

test('M1-3 takeover creates a NEW proposal against current revision/role; receipt grants no authority', () => {
  const { adapter, live } = liveAdapterFixture();
  const sim = createRecSimScenarioV1({ fields, liveAdapter: adapter });
  const liveReadback = { revision: live.revision, view: sim.readState() };
  assert.throws(() => sim.createLiveProposal(liveReadback, 'reviewer'), /REC_SIM_NO_SIMULATED_OPERATIONS/);
  sim.applyDraftOperation({ kind: 'MOVE', instanceId: 'native-review', position: 0 });
  const proposal = sim.createLiveProposal(liveReadback, 'reviewer');
  assert.equal(proposal.mode, 'LIVE_PROPOSAL');
  assert.equal(proposal.sourceMode, 'SIMULATION');
  assert.equal(proposal.basedOnLiveRevision, 7);
  assert.equal(proposal.role, 'reviewer');
  assert.equal(proposal.authorityGranted, false);
  assert.equal(proposal.simulationReceiptGrantsAuthority, false);
  assert.equal(proposal.requiresSeparateConfirmation, true);
  assert.equal(proposal.operations.length, 1);
  assert.match(proposal.proposalDigest, /^sha256:[a-f0-9]{64}$/);
  // Tampered role / malformed readback / unknown live fields are denied.
  assert.throws(() => sim.createLiveProposal(liveReadback, 'admin'), /REC_SIM_ROLE_DENIED/);
  assert.throws(() => sim.createLiveProposal({ revision: '7', view: liveReadback.view }, 'reviewer'), /REC_SIM_LIVE_READBACK_DENIED/);
  assert.throws(() => sim.createLiveProposal({ ...liveReadback, mode: 'LIVE' }, 'reviewer'), /REC_SIM_LIVE_READBACK_DENIED/);
  assert.equal(live.calls, 0);
  assert.equal(live.revision, 7);
  sim.close();
});

test('M1-1 caller mutation of the field catalog after construction cannot change or break the scenario', () => {
  // Local copy: the shared module-level `fields` must stay pristine.
  const callerFields = fields.map((f) => ({ ...f }));
  const sim = createRecSimScenarioV1({ fields: callerFields });
  assert.equal(sim.readState().instances.length, 3);
  // Exactly the RETURN probe: mutate the caller-side catalog only.
  callerFields[0].unit = 'REVIEW_STATE';
  callerFields[0].fieldId = 'erv.hacked';
  callerFields.push({ fieldId: 'erv.extra', source: 'ERV_NATIVE', type: 'STRING', unit: 'COUNT' });
  callerFields.splice(1, 1);
  // Own state survives: reads, the real handler and proposal validation
  // all run against the frozen catalog snapshot taken at construction.
  assert.equal(sim.readState().instances.length, 3);
  const receipt = sim.applyDraftOperation({ kind: 'RESIZE', instanceId: 'native-review', size: 'large' });
  assert.equal(receipt.operationKind, 'RESIZE');
  assert.equal(sim.readState().instances.find(i => i.instanceId === 'native-review').size, 'large');
  const proposal = sim.createLiveProposal({ revision: 3, view: sim.readState() }, 'reader');
  assert.equal(proposal.basedOnLiveRevision, 3);
  assert.equal(proposal.authorityGranted, false);
  sim.close();
});
