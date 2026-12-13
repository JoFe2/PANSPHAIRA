import {isSourceOffer,isSourceChannel} from '../pan548/ks321-source-confirmation-v1.mjs';
import {isNativeWorkspaceContextProjectionV1 as isPairedProjection,nativeWorkspaceContextRequestConnectionV1 as pairedRequestConnection} from '../pan548/native-context-projection-v2.mjs';
import {isNativeWorkspaceDisplaySessionV1} from '../pan597/native-display-session-v1.mjs';
import {createNativeRestrictedDisplayIngressV1} from '../pan597/native-display-ingress-v1.mjs';
import {isNativeWorkspaceAdministrationV1}from '../pan550/native-administration.mjs';
import {isNativeWorkspaceKnowledgeV1} from '../pan547/native-knowledge.mjs';
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { constants, closeSync, fstatSync, lstatSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { createServer as createHttpsServer } from "node:https";
import { isProxy } from 'node:util/types';
import Ajv2020 from "ajv/dist/2020.js";
import { buildPocGuidedDemoSetupPlanV1, expectedPocGuidedDemoTemplatesV1, verifyPocEarlyAdminStatusV1 } from "../../dist/packages/contracts/src/index.js";
import { PocEarlyAdminCoordinatorV1, createPocEarlyAdminDashboardServerV1 } from "../../dist/packages/setup-coordinator/src/index.js";
import { canonicalJson } from "../../dist/packages/contracts/src/canonical-json.js";
import {isBrowserProfileStoreV1} from '../pan543/profile-store.mjs';
import {validateWorkspaceAppearanceReadV1,validateWorkspaceAppearanceWriteV1} from '../../dist/packages/contracts/src/browser-profile-v1.js';
import { validateBrowserProfileReadV1, validateBrowserProfileWriteV1 } from "../../dist/packages/contracts/src/browser-profile-v1.js";
import { runtimeIdentityDigestV1, validateRuntimeIdentityV1 } from "../pan526/runtime-contract.mjs";
import { validateBrowserErvReadV1 } from "../../dist/packages/contracts/src/browser-erv-read-v1.js";
import { validateWorkspaceNotificationsFeedV1, validateWorkspaceNotificationSelectorV1, validateWorkspaceNotificationPreferencesV1, validateWorkspaceNotificationPreferencesWriteV1 } from "../../dist/packages/contracts/src/workspace-notifications-v1.js";
import { validateWorkspaceAnalysisReadV1, verifyWorkspaceAnalysisReadResultV1 } from "../../dist/packages/contracts/src/workspace-analysis-v1.js";
import { isNativeWorkspaceContextSelectionV1 } from "../pan548/native-context-selection.mjs";
import { isNativeWorkspaceDataCatalogV1 } from "../pan546/native-data-catalog.mjs";
import { isNativeWorkspaceViewOwnerV1 } from "../pan546/native-view-owner.mjs";
import { isNativeWorkspaceErvHumanV1 } from "../pan546/native-human-workspace.mjs";
import {isNativeWorkspaceInvoiceNavigationV1} from '../pan546/native-invoice-navigation.mjs';
import {validateWorkspaceNavigationInputV1,validateWorkspaceNavigationResultV1} from '../../dist/packages/contracts/src/workspace-invoice-navigation-v1.js';
import {isNativeModelConnectionV1} from '../pan565/native-model-connection.mjs';
import {validateModelConnectionReadbackV1} from '../../dist/packages/contracts/src/workspace-model-connection-v1.js';

// Optional ingress only; the existing local installer/HTTP profile is unchanged.
export function validateHostedOriginV1(value) {
  if (typeof value !== "string" || !/^https:\/\/[a-z0-9.-]+(?::[1-9][0-9]{0,4})?$/.test(value)) {
    throw new Error("HOSTED_ORIGIN_DENIED");
  }
  let url;
  try { url = new URL(value); } catch { throw new Error("HOSTED_ORIGIN_DENIED"); }
  if (url.origin !== value || url.protocol !== "https:" || url.username || url.password
    || url.hostname.endsWith(".") || !/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(url.hostname)
    || (url.port && (Number(url.port) < 1 || Number(url.port) > 65535))) {
    throw new Error("HOSTED_ORIGIN_DENIED");
  }
  return value;
}

const audience = "pansphaira-hosted-origin-v1";
const cookieName = "__Host-pan527-session";
const hash = (value) => createHash("sha256").update(value).digest("hex");
let routeBindingValidator;
const ownedProductIngresses = new WeakMap();
const ownedRestrictedDisplayFactoriesV1 = new WeakMap();
const ownedSessionRevocations = new WeakMap();
// Additive first-possession seam: only a real existing session owner can expose
// it, and its atomic state shares that owner's authenticated session envelope.
const ownedFirstPossessionFactories = new WeakMap();
export function createProtectedFirstPossessionV1(sessions, options) {
  const factory = ownedFirstPossessionFactories.get(sessions);
  if (!factory) throw new Error('HOSTED_BOOTSTRAP_OWNER_DENIED');
  return factory(options);
}
// Code-owner composition marker; a serialized role/binding or copied facade
// is not a protected session owner. Read-only counterpart adapters stay read-only.
export function isProtectedSessionAdapterV1(adapter, tenantId) {
  return typeof tenantId === "string" && ownedSessionRevocations.has(adapter)
    && adapter.binding.tenantId === tenantId && typeof adapter.authorizeMutation === "function";
}
export function validateProtectedRouteBindingV1(value) {
  exactData(value, ["schemaVersion", "componentId", "entrypointPath", "sourceCommit", "sourceTree", "entrypointSha256", "runtime", "instanceId", "tenantId", "generation"], "HOSTED_ROUTE_BINDING_DENIED");
  exactData(value.runtime, ["name", "version"], "HOSTED_ROUTE_BINDING_DENIED");
  if (!routeBindingValidator) {
    const ajv = new Ajv2020({ strict: true, coerceTypes: false, removeAdditional: false, useDefaults: false });
    ajv.addSchema(JSON.parse(readFileSync(new URL("../../contracts/runtime-portability/portable-runtime-v1.schema.json", import.meta.url), "utf8")));
    routeBindingValidator = ajv.compile(JSON.parse(readFileSync(new URL("../../contracts/hosted-origin-session/protected-route-binding-v1.schema.json", import.meta.url), "utf8")));
  }
  if (!routeBindingValidator(value)) throw new Error("HOSTED_ROUTE_BINDING_DENIED");
  const copy = JSON.parse(canonicalJson(value)); Object.freeze(copy.runtime); return Object.freeze(copy);
}
function exactData(value, keys, code) {
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) throw new Error(code);
  const ds = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(ds).some((key) => typeof key !== "string")
    || JSON.stringify(Object.keys(ds).sort()) !== JSON.stringify([...keys].sort())
    || Object.values(ds).some((d) => d.get || d.set || !d.enumerable)) throw new Error(code);
}
function privateBytes(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || (stat.mode & 0o777) !== 0o600 || stat.nlink !== 1
      || stat.uid !== process.getuid() || stat.size > 262144) throw new Error("HOSTED_AUTH_UNAVAILABLE");
    return readFileSync(fd);
  } finally { closeSync(fd); }
}
function privateRoot(path) {
  if (typeof path !== "string" || !isAbsolute(path) || resolve(path) !== path || realpathSync(path) !== path) throw new Error("HOSTED_STATE_ROOT_DENIED");
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o777) !== 0o700 || stat.uid !== process.getuid()) throw new Error("HOSTED_STATE_ROOT_DENIED");
  return path;
}
// Existing owner-private file primitive, exposed only for code-owned opaque
// credential resolution. No write/store API and no HTTP Secret endpoint.
export function readProtectedOwnerSecretFileV1(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || resolve(path) !== path) throw Error('HOSTED_AUTH_UNAVAILABLE');
  privateRoot(dirname(path));
  return privateBytes(path);
}
function atomicPrivate(path, value) {
  const tmp = path + "." + randomBytes(12).toString("hex");
  try {
    writeFileSync(tmp, canonicalJson(value) + "\n", { flag: "wx", mode: 0o600 });
    renameSync(tmp, path);
  } finally { try { unlinkSync(tmp); } catch (error) { if (error.code !== "ENOENT") throw error; } }
}
function denyHeaderAuthority(headers) {
  if (!headers || typeof headers !== "object" || Object.getPrototypeOf(headers) !== Object.prototype) throw new Error("HOSTED_HEADER_AUTHORITY_DENIED");
  const ds = Object.getOwnPropertyDescriptors(headers);
  for (const key of Reflect.ownKeys(ds)) {
    if (typeof key !== "string" || ds[key].get || ds[key].set || !ds[key].enumerable
      || /^(?:authorization|proxy-authorization|forwarded|x-forwarded-.+|x-(?:tenant.*|role.*|user.*|authenticated.*|authority.*|identity.*|instance.*|generation.*|api-key|token))$/i.test(key)) {
      throw new Error("HOSTED_HEADER_AUTHORITY_DENIED");
    }
  }
}

// Owner-local constructor and issuance only. No HTTP route can mint a session.
// A runtime identity/role/receipt itself is not execution authorization.
export function createProtectedSessionAdapterV1(options) {
  if (!options || Object.getOwnPropertyDescriptor(options, "optIn")?.value !== true) throw new Error("HOSTED_OPT_IN_REQUIRED");
  exactData(options, ["optIn", "origin", "identity", "stateRoot"], "HOSTED_SESSION_OPTIONS_DENIED");
  const origin = validateHostedOriginV1(options.origin);
  const identity = validateRuntimeIdentityV1(options.identity);
  if (identity.componentId !== "pansphaira-local-demo") throw new Error("HOSTED_RUNTIME_BINDING_DENIED");
  const binding = Object.freeze({ audience, origin, instanceId: identity.instanceId, tenantId: identity.tenantId, generation: identity.generation, identityDigest: runtimeIdentityDigestV1(identity) });
  return createOwnerSessionStoreV1(origin, identity, privateRoot(options.stateRoot), binding, cookieName, false);
}

// Explicit protected-route process binding, NOT an added portable-runtime enum
// or an agent alias. The KS owner binds its native product handler separately.
// This profile exposes only authenticated CSRF-protected read-operation checks;
// it cannot authorize a product mutation, arbitrary route or external source.
export function createProtectedRouteSessionAdapterV1(options) {
  if (!options || Object.getOwnPropertyDescriptor(options, "optIn")?.value !== true) throw new Error("HOSTED_OPT_IN_REQUIRED");
  exactData(options, ["optIn", "origin", "routeBinding", "stateRoot"], "HOSTED_SESSION_OPTIONS_DENIED");
  const origin = validateHostedOriginV1(options.origin);
  const identity = validateProtectedRouteBindingV1(options.routeBinding);
  const binding = Object.freeze({ audience: "kaleidosphere-protected-control-origin-v1", origin, componentId: identity.componentId, instanceId: identity.instanceId, tenantId: identity.tenantId, generation: identity.generation, protectedRouteDigest: hash(canonicalJson(identity)) });
  return createOwnerSessionStoreV1(origin, identity, privateRoot(options.stateRoot), binding, "__Host-ks293-session", true);
}

function createOwnerSessionStoreV1(origin, identity, root, binding, cookieName, readOnlyRoute) {
  const keyPath = join(root, "session-auth.key"); const storePath = join(root, "sessions.json");
  try { const fd = openSync(keyPath, "wx", 0o600); try { writeFileSync(fd, randomBytes(32).toString("hex") + "\n"); } finally { closeSync(fd); } }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  function key() {
    privateRoot(root); const value = privateBytes(keyPath).toString("utf8").trim();
    if (!/^[a-f0-9]{64}$/.test(value)) throw new Error("HOSTED_AUTH_UNAVAILABLE");
    return Buffer.from(value, "hex");
  }
  function envelope(payload) { return { payload, mac: createHmac("sha256", key()).update(canonicalJson(payload)).digest("hex") }; }
  try {
    const fd = openSync(storePath, "wx", 0o600);
    try { writeFileSync(fd, canonicalJson(envelope({ schemaVersion: "pansphaira.hosted-session/store/v1", sessions: {} })) + "\n"); }
    finally { closeSync(fd); }
  } catch (error) { if (error.code !== "EEXIST") throw error; }
  function load() {
    try {
      const item = JSON.parse(privateBytes(storePath).toString("utf8"));
      exactData(item, ["payload", "mac"], "HOSTED_AUTH_UNAVAILABLE");
      exactData(item.payload, ["schemaVersion", "sessions", ...(Object.hasOwn(item.payload, "firstPossession") ? ["firstPossession"] : []), ...(Object.hasOwn(item.payload, "initialization") ? ["initialization"] : []), ...(Object.hasOwn(item.payload, "resumeProof") ? ["resumeProof"] : [])], "HOSTED_AUTH_UNAVAILABLE");
      if (item.payload.schemaVersion !== "pansphaira.hosted-session/store/v1" || !/^[a-f0-9]{64}$/.test(item.mac)) throw new Error("HOSTED_AUTH_UNAVAILABLE");
      const actual = createHmac("sha256", key()).update(canonicalJson(item.payload)).digest();
      if (!timingSafeEqual(actual, Buffer.from(item.mac, "hex")) || !item.payload.sessions
        || Object.getPrototypeOf(item.payload.sessions) !== Object.prototype || Object.keys(item.payload.sessions).length > 256) throw new Error("HOSTED_AUTH_UNAVAILABLE");
      if (Object.hasOwn(item.payload, "initialization")) {
        const mark = item.payload.initialization;
        exactData(mark, ["schemaVersion", "binding", "subjectId", "initializedAtMs"], "HOSTED_AUTH_UNAVAILABLE");
        if (mark.schemaVersion !== "pansphaira.hosted-session/initialization/v1"
          || typeof mark.subjectId !== "string" || !/^[a-z0-9][a-z0-9:_-]{0,79}$/.test(mark.subjectId)
          || !Number.isSafeInteger(mark.initializedAtMs) || mark.initializedAtMs < 1
          || canonicalJson(mark.binding) !== canonicalJson(binding)) throw new Error("HOSTED_AUTH_UNAVAILABLE");
      }
      return item.payload;
    } catch { throw new Error("HOSTED_AUTH_UNAVAILABLE"); }
  }
  load();
  function issueOwnerSession(principal) {
    exactData(principal, ["subjectId", "role", "expiresAtMs"], "HOSTED_PRINCIPAL_DENIED");
    const now = Date.now();
    if (typeof principal.subjectId !== "string" || !/^[a-z0-9][a-z0-9:_-]{0,79}$/.test(principal.subjectId)
      || !["reader", "reviewer"].includes(principal.role) || !Number.isSafeInteger(principal.expiresAtMs)
      || principal.expiresAtMs <= now || principal.expiresAtMs > now + 1800000) throw new Error("HOSTED_PRINCIPAL_DENIED");
    privateRoot(root); const lockPath = join(root, "session-write.lock"); const fd = openSync(lockPath, "wx", 0o600);
    try {
      const payload = load(); for (const [digest, row] of Object.entries(payload.sessions)) if (row.expiresAtMs <= now) delete payload.sessions[digest];
      if (Object.keys(payload.sessions).length >= 256) throw new Error("HOSTED_SESSION_CAPACITY_DENIED");
      const token = randomBytes(32).toString("hex");
      const csrf = readOnlyRoute ? randomBytes(32).toString("hex") : createHmac("sha256", key()).update("workspace-csrf-v1:" + token).digest("hex");
      payload.sessions[hash(token)] = { binding, ...principal, issuedAtMs: now, csrfDigest: hash(csrf) };
      // Any real owner fallback issuance initializes permanently too; logout
      // and expired-session pruning must never reopen first possession.
      if (!readOnlyRoute) payload.initialization ??= { schemaVersion: "pansphaira.hosted-session/initialization/v1", binding, subjectId: principal.subjectId, initializedAtMs: now };
      atomicPrivate(storePath, envelope(payload));
      const cookieHeader = cookieName + "=" + token;
      return Object.freeze({ cookieHeader, csrf, setCookie: cookieHeader + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + Math.max(1, Math.floor((principal.expiresAtMs - now) / 1000)) });
    } finally { closeSync(fd); unlinkSync(lockPath); }
  }
  function authenticate(headers) {
    denyHeaderAuthority(headers);
    const cookie = headers.cookie;
    if (typeof cookie !== "string" || cookie.length > 4096) throw new Error("HOSTED_SESSION_DENIED");
    const pairs = cookie.split(";").map((v) => v.trim()).filter((v) => v.startsWith(cookieName + "="));
    if (pairs.length !== 1 || !new RegExp("^" + cookieName + "=[a-f0-9]{64}$").test(pairs[0])) throw new Error("HOSTED_SESSION_DENIED");
    const token = pairs[0].slice(cookieName.length + 1); const payload = load(); const row = payload.sessions[hash(token)];
    if (!row) throw new Error("HOSTED_SESSION_DENIED");
    exactData(row, ["binding", "subjectId", "role", "expiresAtMs", "issuedAtMs", "csrfDigest"], "HOSTED_SESSION_DENIED");
    if (canonicalJson(row.binding) !== canonicalJson(binding) || !["reader", "reviewer"].includes(row.role)
      || !Number.isSafeInteger(row.expiresAtMs) || !Number.isSafeInteger(row.issuedAtMs)
      || row.issuedAtMs > Date.now() || row.expiresAtMs <= Date.now() || row.expiresAtMs > row.issuedAtMs + 1800000
      || !/^[a-f0-9]{64}$/.test(row.csrfDigest)) throw new Error("HOSTED_SESSION_DENIED");
    return Object.freeze({ tenantId: identity.tenantId, subjectId: row.subjectId, role: row.role, instanceId: identity.instanceId, generation: identity.generation, ...(readOnlyRoute ? { componentId: identity.componentId } : {}) });
  }
  function responseCookie(headers) {
    authenticate(headers);
    const pair = headers.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith(cookieName + "="));
    const row = load().sessions[hash(pair.slice(cookieName.length + 1))];
    const remaining = Math.floor((row.expiresAtMs - Date.now()) / 1000);
    if (remaining < 1) throw new Error("HOSTED_SESSION_DENIED");
    return pair + "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + remaining;
  }
  function authorizeCsrf(headers) {
    const principal = authenticate(headers);
    if (!readOnlyRoute && principal.role !== "reviewer") throw new Error("HOSTED_ROLE_DENIED");
    if (headers.origin !== origin) throw new Error("HOSTED_CSRF_DENIED");
    const csrf = headers["x-pan527-csrf"];
    if (typeof csrf !== "string" || !/^[a-f0-9]{64}$/.test(csrf)) throw new Error("HOSTED_CSRF_DENIED");
    const pair = headers.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith(cookieName + "="));
    const row = load().sessions[hash(pair.slice(cookieName.length + 1))];
    if (!row || !timingSafeEqual(Buffer.from(row.csrfDigest, "hex"), Buffer.from(hash(csrf), "hex"))) throw new Error("HOSTED_CSRF_DENIED");
    return principal;
  }
  // Recover only the proof actually issued for this authenticated session.
  // Historical random proofs still authorize normally, but cannot be recovered:
  // return null rather than rotating/adopting them or weakening authorizeCsrf.
  function workspaceMutationCsrf(headers) {
    const principal = authenticate(headers);
    if (readOnlyRoute || principal.role !== "reviewer" || headers.origin !== origin) return null;
    const pair = headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
    const token = pair.slice(cookieName.length + 1), row = load().sessions[hash(token)];
    const csrf = createHmac("sha256", key()).update("workspace-csrf-v1:" + token).digest("hex");
    return row && timingSafeEqual(Buffer.from(row.csrfDigest, "hex"), Buffer.from(hash(csrf), "hex")) ? csrf : null;
  }
  function logoutAuthenticatedSession(headers) {
    authenticate(headers);
    if (headers.origin !== origin) throw new Error("HOSTED_CSRF_DENIED");
    const pair = headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
    privateRoot(root); const lockPath = join(root, "session-write.lock"); const fd = openSync(lockPath, "wx", 0o600);
    try {
      const principal = authenticate(headers);
      const payload = load();
      // Migrate a genuinely authenticated pre-extension legacy session in the
      // same atomic revocation, before removing the last persisted session.
      payload.initialization ??= { schemaVersion: "pansphaira.hosted-session/initialization/v1", binding, subjectId: principal.subjectId, initializedAtMs: Date.now() };
      delete payload.sessions[hash(pair.slice(cookieName.length + 1))];
      atomicPrivate(storePath, envelope(payload));
    } finally { closeSync(fd); unlinkSync(lockPath); }
  }
  function createFirstPossession(options) {
    const code = 'HOSTED_BOOTSTRAP_OWNER_DENIED';
    exactData(options, ['optIn', 'subjectId', 'proofTtlMs', 'sessionTtlMs'], code);
    if (readOnlyRoute || options.optIn !== true || typeof options.subjectId !== 'string'
      || !/^[a-z0-9][a-z0-9:_-]{0,79}$/.test(options.subjectId)
      || !Number.isSafeInteger(options.proofTtlMs) || options.proofTtlMs < 1 || options.proofTtlMs > 60000
      || !Number.isSafeInteger(options.sessionTtlMs) || options.sessionTtlMs < 1 || options.sessionTtlMs > 1800000) throw new Error(code);
    const owner = Object.freeze({ ...options });
    function current(payload) {
      if (!Object.hasOwn(payload, 'firstPossession')) return null;
      const row = payload.firstPossession;
      exactData(row, ['schemaVersion', 'binding', 'subjectId', 'state', 'proofDigest', 'issuedAtMs', 'expiresAtMs', 'initializedAtMs'], 'HOSTED_AUTH_UNAVAILABLE');
      if (row.schemaVersion !== 'pansphaira.hosted-session/first-possession/v1'
        || !['PROOF_PENDING', 'INITIALIZED'].includes(row.state)
        || typeof row.subjectId !== 'string' || !/^[a-z0-9][a-z0-9:_-]{0,79}$/.test(row.subjectId)
        || !/^[a-f0-9]{64}$/.test(row.proofDigest)
        || !Number.isSafeInteger(row.issuedAtMs) || !Number.isSafeInteger(row.expiresAtMs)
        || row.expiresAtMs <= row.issuedAtMs || row.expiresAtMs > row.issuedAtMs + 60000
        || (row.state === 'PROOF_PENDING' ? row.initializedAtMs !== null
          : !Number.isSafeInteger(row.initializedAtMs) || row.initializedAtMs < row.issuedAtMs || row.initializedAtMs >= row.expiresAtMs)) throw new Error('HOSTED_AUTH_UNAVAILABLE');
      if (canonicalJson(row.binding) !== canonicalJson(binding)) throw new Error('HOSTED_BOOTSTRAP_INSTANCE_DENIED');
      if (row.subjectId !== owner.subjectId) throw new Error(code);
      return row;
    }
    function locked(fn) {
      privateRoot(root); let fd;
      const lockPath = join(root, 'session-write.lock');
      try { fd = openSync(lockPath, 'wx', 0o600); }
      catch (error) { if (error.code === 'EEXIST') throw new Error('HOSTED_BOOTSTRAP_BUSY'); throw error; }
      try { return fn(load()); } finally { closeSync(fd); unlinkSync(lockPath); }
    }
    function read() {
      const payload = load(), row = current(payload);
      if (!row) return Object.freeze({ schemaVersion: 'pansphaira.hosted-session/first-possession-read/v1', state: payload.initialization || Object.keys(payload.sessions).length ? 'INITIALIZED' : 'UNINITIALIZED', binding, initializedAtMs: payload.initialization?.initializedAtMs ?? null });
      return Object.freeze({ schemaVersion: 'pansphaira.hosted-session/first-possession-read/v1', state: payload.initialization ? 'INITIALIZED' : row.state === 'PROOF_PENDING' && row.expiresAtMs <= Date.now() ? 'PROOF_EXPIRED' : row.state, binding, subjectId: row.subjectId, expiresAtMs: row.expiresAtMs, initializedAtMs: payload.initialization?.initializedAtMs ?? row.initializedAtMs });
    }
    function issue() {
      return locked(payload => {
        const row = current(payload), now = Date.now();
        if (row?.state === 'INITIALIZED' || payload.initialization || Object.keys(payload.sessions).length) throw new Error('HOSTED_BOOTSTRAP_ALREADY_INITIALIZED');
        if (row && row.expiresAtMs > now) throw new Error('HOSTED_BOOTSTRAP_PROOF_PENDING');
        const proof = randomBytes(32).toString('hex');
        payload.firstPossession = { schemaVersion: 'pansphaira.hosted-session/first-possession/v1', binding, subjectId: owner.subjectId, state: 'PROOF_PENDING', proofDigest: hash(proof), issuedAtMs: now, expiresAtMs: now + owner.proofTtlMs, initializedAtMs: null };
        atomicPrivate(storePath, envelope(payload));
        // Private owner return only; never a URL, persisted raw proof or public read.
        return Object.freeze({ proof, instanceId: binding.instanceId, identityDigest: binding.identityDigest, expiresAtMs: payload.firstPossession.expiresAtMs });
      });
    }
    function redeem(headers, body) {
      denyHeaderAuthority(headers);
      if (headers.origin !== origin) throw new Error('HOSTED_BOOTSTRAP_ORIGIN_DENIED');
      exactData(body, ['proof', 'instanceId', 'identityDigest'], 'HOSTED_BOOTSTRAP_SCHEMA_DENIED');
      if (body.instanceId !== binding.instanceId || body.identityDigest !== binding.identityDigest) throw new Error('HOSTED_BOOTSTRAP_INSTANCE_DENIED');
      if (typeof body.proof !== 'string' || !/^[a-f0-9]{64}$/.test(body.proof)) throw new Error('HOSTED_BOOTSTRAP_PROOF_DENIED');
      return locked(payload => {
        const row = current(payload), now = Date.now();
        if (row?.state === 'INITIALIZED' || payload.initialization || Object.keys(payload.sessions).length) throw new Error('HOSTED_BOOTSTRAP_ALREADY_INITIALIZED');
        if (!row || row.issuedAtMs > now || row.expiresAtMs <= now) throw new Error('HOSTED_BOOTSTRAP_PROOF_EXPIRED');
        if (!timingSafeEqual(Buffer.from(row.proofDigest, 'hex'), Buffer.from(hash(body.proof), 'hex'))) throw new Error('HOSTED_BOOTSTRAP_PROOF_DENIED');
        const token = randomBytes(32).toString('hex');
        const csrf = createHmac('sha256', key()).update('workspace-csrf-v1:' + token).digest('hex');
        const expiresAtMs = now + owner.sessionTtlMs;
        payload.sessions[hash(token)] = { binding, subjectId: owner.subjectId, role: 'reviewer', expiresAtMs, issuedAtMs: now, csrfDigest: hash(csrf) };
        payload.firstPossession = { ...row, state: 'INITIALIZED', initializedAtMs: now };
        payload.initialization = { schemaVersion: 'pansphaira.hosted-session/initialization/v1', binding, subjectId: owner.subjectId, initializedAtMs: now };
        // One existing authenticated store write: no separate token consume,
        // initialized marker or second session ledger can race this exchange.
        atomicPrivate(storePath, envelope(payload));
        const cookieHeader = cookieName + '=' + token;
        return Object.freeze({ cookieHeader, csrf, setCookie: cookieHeader + '; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=' + Math.max(1, Math.floor(owner.sessionTtlMs / 1000)) });
      });
    }
    function initialized(payload) {
      const mark = payload.initialization;
      if (!mark) throw new Error('HOSTED_BOOTSTRAP_RESUME_NOT_INITIALIZED');
      if (mark.subjectId !== owner.subjectId || canonicalJson(mark.binding) !== canonicalJson(binding)) throw new Error('HOSTED_BOOTSTRAP_OWNER_DENIED');
      return mark;
    }
    function resumeRow(payload) {
      if (!Object.hasOwn(payload, 'resumeProof')) return null;
      const row=payload.resumeProof;
      exactData(row,['schemaVersion','binding','subjectId','state','proofDigest','issuedAtMs','expiresAtMs','consumedAtMs'],'HOSTED_AUTH_UNAVAILABLE');
      if(row.schemaVersion!=='pansphaira.hosted-session/resume-proof/v1'||!['PENDING','USED'].includes(row.state)
        ||typeof row.subjectId!=='string'||!/^[a-f0-9]{64}$/.test(row.proofDigest)
        ||!Number.isSafeInteger(row.issuedAtMs)||!Number.isSafeInteger(row.expiresAtMs)
        ||row.expiresAtMs<=row.issuedAtMs||row.expiresAtMs>row.issuedAtMs+60000
        ||(row.state==='PENDING'?row.consumedAtMs!==null:!Number.isSafeInteger(row.consumedAtMs)||row.consumedAtMs<row.issuedAtMs||row.consumedAtMs>=row.expiresAtMs))throw new Error('HOSTED_AUTH_UNAVAILABLE');
      if(row.subjectId!==owner.subjectId||canonicalJson(row.binding)!==canonicalJson(binding))throw new Error('HOSTED_BOOTSTRAP_OWNER_DENIED');
      return row;
    }
    function issueResume() {
      return locked(payload=>{
        initialized(payload);const prior=resumeRow(payload),now=Date.now();
        if(prior?.state==='PENDING'&&prior.expiresAtMs>now)throw new Error('HOSTED_BOOTSTRAP_PROOF_PENDING');
        const proof=randomBytes(32).toString('hex');
        payload.resumeProof={schemaVersion:'pansphaira.hosted-session/resume-proof/v1',binding,subjectId:owner.subjectId,state:'PENDING',proofDigest:hash(proof),issuedAtMs:now,expiresAtMs:now+owner.proofTtlMs,consumedAtMs:null};
        atomicPrivate(storePath,envelope(payload));
        return Object.freeze({proof,instanceId:binding.instanceId,identityDigest:binding.identityDigest,expiresAtMs:payload.resumeProof.expiresAtMs});
      });
    }
    function redeemResume(headers,body) {
      denyHeaderAuthority(headers);if(headers.origin!==origin)throw new Error('HOSTED_BOOTSTRAP_ORIGIN_DENIED');
      exactData(body,['proof','instanceId','identityDigest'],'HOSTED_BOOTSTRAP_SCHEMA_DENIED');
      if(body.instanceId!==binding.instanceId||body.identityDigest!==binding.identityDigest)throw new Error('HOSTED_BOOTSTRAP_INSTANCE_DENIED');
      if(typeof body.proof!=='string'||!/^[a-f0-9]{64}$/.test(body.proof))throw new Error('HOSTED_BOOTSTRAP_PROOF_DENIED');
      return locked(payload=>{
        initialized(payload);const row=resumeRow(payload),now=Date.now();
        if(row?.state==='USED')throw new Error('HOSTED_BOOTSTRAP_RESUME_CONSUMED');
        if(!row||row.issuedAtMs>now||row.expiresAtMs<=now)throw new Error('HOSTED_BOOTSTRAP_PROOF_EXPIRED');
        if(!timingSafeEqual(Buffer.from(row.proofDigest,'hex'),Buffer.from(hash(body.proof),'hex')))throw new Error('HOSTED_BOOTSTRAP_PROOF_DENIED');
        for(const[digest,session]of Object.entries(payload.sessions))if(session.expiresAtMs<=now)delete payload.sessions[digest];
        if(Object.keys(payload.sessions).length>=256)throw new Error('HOSTED_SESSION_CAPACITY_DENIED');
        const token=randomBytes(32).toString('hex'),csrf=createHmac('sha256',key()).update('workspace-csrf-v1:'+token).digest('hex');
        payload.sessions[hash(token)]={binding,subjectId:owner.subjectId,role:'reviewer',expiresAtMs:now+owner.sessionTtlMs,issuedAtMs:now,csrfDigest:hash(csrf)};
        payload.resumeProof={...row,state:'USED',consumedAtMs:now};
        atomicPrivate(storePath,envelope(payload));
        const cookieHeader=cookieName+'='+token;
        return Object.freeze({cookieHeader,csrf,setCookie:cookieHeader+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+Math.max(1,Math.floor(owner.sessionTtlMs/1000))});
      });
    }
    function retainInitializedOwner() {
      return locked(payload=>{
        if(!payload.initialization){payload.initialization={schemaVersion:'pansphaira.hosted-session/initialization/v1',binding,subjectId:owner.subjectId,initializedAtMs:Date.now()};atomicPrivate(storePath,envelope(payload));}
        return read();
      });
    }
    current(load()); return Object.freeze({ read, issue, redeem, issueResume, redeemResume, retainInitializedOwner });
  }
  // Owner-local witness only: no bearer credential, cross-origin grant or
  // persisted link. Both ends require a current CSRF-authorized H02 read.
  function receiverWitnessMethods() {
    const witnesses = new WeakMap();
    function current(headers) {
      if (!headers || isProxy(headers) || !['cookie', 'origin', 'x-pan527-csrf'].every(k => Object.hasOwn(headers, k))) throw Error('HOSTED_RECEIVER_SESSION_DENIED');
      const principal = authorizeCsrf(headers);
      const pair = headers.cookie.split(';').map(v => v.trim()).find(v => v.startsWith(cookieName + '='));
      return { principal, digest: hash(pair) };
    }
    return {
      attestReceiverSession(headers) {
        const { digest } = current(headers), witness = Object.freeze(Object.create(null));
        witnesses.set(witness, digest);
        return witness;
      },
      verifyReceiverSession(headers, witness) {
        const { principal, digest } = current(headers);
        if (witnesses.get(witness) !== digest) throw Error('HOSTED_RECEIVER_SESSION_DENIED');
        return principal;
      },
    };
  }
  const adapter = Object.freeze({ origin, binding, issueOwnerSession, authenticate, responseCookie, ...(readOnlyRoute ? { authorizeReadOperation: authorizeCsrf, ...receiverWitnessMethods() } : { authorizeMutation: authorizeCsrf, workspaceMutationCsrf }) });
  ownedSessionRevocations.set(adapter, logoutAuthenticatedSession);
  if (!readOnlyRoute) ownedFirstPossessionFactories.set(adapter, createFirstPossession);
  return adapter;
}

import {isNativeWorkspaceAgentRunV1} from '../pan548/native-agent-run.mjs';
import {isNativeWorkspaceSurfacesV2}from'../pan597/native-surfaces-v2.mjs';
import {isNativeWorkspaceInvocationsV1}from'../pan548/native-model-free-invocations-v1.mjs';
import {isNativeWorkspaceContextProjectionV1,nativeWorkspaceContextRequestConnectionV1} from '../pan548/native-context-projection-v1.mjs';
import {isNativeWorkspaceReadonlyEventProjectionV1} from '../pan548/native-readonly-event-projection-v1.mjs';
import {isNativeWorkspaceMailLocalV1} from '../pan548/native-mail-local-v1.mjs';
import {isNativeWorkspaceRulesVerticalV1} from '../pan548/native-rules-vertical-v1.mjs';
export function mountProtectedWorkspaceMailLocalV1(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script'],'MAILLOCAL_MOUNT_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceMailLocalV1||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan548-native-mail-local/v1'||!isNativeWorkspaceMailLocalV1(options.owner,product.sessions,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('MAILLOCAL_MOUNT_DENIED');
 const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceMailLocalV1=attachment;return Object.freeze({close(){if(product.workspaceMailLocalV1===attachment)delete product.workspaceMailLocalV1;attachment.owner.close();}});
}
export function mountProtectedWorkspaceReadonlyEventsV1(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script'],'EVENT_SOURCE_MOUNT_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceReadonlyEventsV1||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan548-native-readonly-events/v1'||!isNativeWorkspaceReadonlyEventProjectionV1(options.owner,product.sessions,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('EVENT_SOURCE_MOUNT_DENIED');
 const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceReadonlyEventsV1=attachment;return Object.freeze({close(){if(product.workspaceReadonlyEventsV1===attachment)delete product.workspaceReadonlyEventsV1;attachment.owner.close();}});
}
export function mountProtectedWorkspaceContextProjectionV1(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script',...(Object.hasOwn(options??{},'pairedSource')?['pairedSource']:[]),...(Object.hasOwn(options??{},'rulesVertical')?['rulesVertical']:[])],'CONTEXT_PROJECTION_MOUNT_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||!product.workspaceModuleViews||product.workspaceContextProjectionV1||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan548-native-context-projection/v1'||!(options.pairedSource?isPairedProjection:isNativeWorkspaceContextProjectionV1)(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('CONTEXT_PROJECTION_MOUNT_DENIED');
 if(Object.hasOwn(options,'rulesVertical')&&!isNativeWorkspaceRulesVerticalV1(options.rulesVertical,product.sessions,product.workspaceContextSelection,options.owner))throw Error('RULES_VERTICAL_MOUNT_DENIED');
 if(Object.hasOwn(options,'pairedSource')&&!isSourceChannel(options.pairedSource,product.sessions,options.owner,product.workspaceContextSelection))throw Error('KS321_COMPOSITION_DENIED');
 const attachment=Object.freeze({owner:options.owner,pairedSource:options.pairedSource,script:options.script,rulesVertical:options.rulesVertical??null,requestConnection:(options.pairedSource?pairedRequestConnection:nativeWorkspaceContextRequestConnectionV1)(options.owner,product.sessions.binding)});product.workspaceContextProjectionV1=attachment;return Object.freeze({close(){if(product.workspaceContextProjectionV1===attachment)delete product.workspaceContextProjectionV1;attachment.rulesVertical?.close();attachment.owner.close();}});
}
export function mountProtectedWorkspaceInvocationsV1(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script'],'INVOCATION_MOUNT_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||!product.workspaceModuleViews||!product.workspaceSurfacesV2||product.workspaceInvocationsV1||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan548-model-free-invocations/v1'||!isNativeWorkspaceInvocationsV1(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('INVOCATION_MOUNT_DENIED');
 const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceInvocationsV1=attachment;return Object.freeze({close(){if(product.workspaceInvocationsV1===attachment)delete product.workspaceInvocationsV1;attachment.owner.close();}});
}
export function mountProtectedWorkspaceSurfacesV2(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script'],'SURFACE_MOUNT_DENIED');
 const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceSurfacesV2||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan597-native-surfaces/v2'||!isNativeWorkspaceSurfacesV2(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('SURFACE_MOUNT_DENIED');
 const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceSurfacesV2=attachment;
 return Object.freeze({close(){if(product.workspaceSurfacesV2===attachment)delete product.workspaceSurfacesV2;attachment.owner.close();}});
}
// Branded code-owner transport/lifecycle observation, never an HTTP installer.
// Native fault qualification observes the actual owned TLS response, not fake data.
export function nativeWorkspaceDisplayTransportConnectionV1(gateway,options){
 exactData(options,['tenantId','origin','identityDigest'],'DISPLAY_TRANSPORT_OWNER_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId),display=product?.workspaceDisplayV1;
 if(!display||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||!isNativeWorkspaceDisplaySessionV1(display.owner,product.sessions,product.workspaceSurfacesV2.owner))throw Error('DISPLAY_TRANSPORT_OWNER_DENIED');
 return Object.freeze({server:display.ingress.server});
}
export function mountProtectedWorkspaceDisplayV1(gateway,options){
 exactData(options,['optIn','tenantId','origin','identityDigest','owner'],'DISPLAY_MOUNT_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId),factory=ownedRestrictedDisplayFactoriesV1.get(gateway);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceSurfacesV2||product.workspaceDisplayV1||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||!factory||!isNativeWorkspaceDisplaySessionV1(options.owner,product.sessions,product.workspaceSurfacesV2.owner))throw Error('DISPLAY_MOUNT_DENIED');
 const ingress=factory(options.owner),attachment=Object.freeze({owner:options.owner,ingress});product.workspaceDisplayV1=attachment;
 return Object.freeze({close(){if(product.workspaceDisplayV1===attachment)delete product.workspaceDisplayV1;ingress.close();options.owner.close();}});
}
export function mountProtectedModelConnectionV1(gateway,options){
  exactData(options,['optIn','tenantId','origin','identityDigest','owner','script'],'MODEL_CONNECTION_OWNER_DENIED');
  const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if(options.optIn!==true||!product?.workspaceDocument||product.workspaceModelConnection||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||!isNativeModelConnectionV1(options.owner,product.sessions.binding)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('MODEL_CONNECTION_OWNER_DENIED');
  const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceModelConnection=attachment;
  return Object.freeze({close(){if(product.workspaceModelConnection===attachment)delete product.workspaceModelConnection;attachment.owner.close();}});
}
export function mountProtectedWorkspaceInvoiceNavigationV1(gateway,options){
  exactData(options,['optIn','tenantId','origin','identityDigest','adapterVersion','owner','script'],'NAV_NATIVE_OWNER_DENIED');
  const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceInvoiceNavigation||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=='pan546-native-invoice-navigation/v1'||!isNativeWorkspaceInvoiceNavigationV1(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script,'utf8')>131072)throw Error('NAV_NATIVE_OWNER_DENIED');
  const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceInvoiceNavigation=attachment;
  return Object.freeze({close(){if(product.workspaceInvoiceNavigation===attachment)delete product.workspaceInvoiceNavigation;attachment.owner.close();}});
}
import {createVoiceCaptureV1} from '../pan548/native-voice-ptt.mjs';
export function mountProtectedWorkspaceAgentRunV1(gateway,options){
  exactData(options,["optIn","tenantId","origin","identityDigest","adapterVersion","owner","script",...(Object.hasOwn(options,"voicePtt")?["voicePtt"]:[])],"AGENT_NATIVE_OWNER_DENIED");
  const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceModuleViews||!product.workspaceContextSelection||product.workspaceAgentRun||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||options.adapterVersion!=="pan548-native-agent-run/v1"||!isNativeWorkspaceAgentRunV1(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=="string"||!options.script.length||Buffer.byteLength(options.script,"utf8")>131072)throw Error("AGENT_NATIVE_OWNER_DENIED");
  const voice=options.voicePtt?createVoiceCaptureV1(options.voicePtt,product.sessions,product.workspaceContextSelection):null;
  const attachment=Object.freeze({owner:options.owner,script:options.script,voice});product.workspaceAgentRun=attachment;return Object.freeze({close(){if(product.workspaceAgentRun===attachment)delete product.workspaceAgentRun;attachment.owner.close();}});
}
export function mountProtectedWorkspaceErvHumanV1(gateway,options) {
  exactData(options,["optIn","tenantId","origin","identityDigest","owner","script"],"HUMAN_WORKSPACE_OWNER_DENIED");
  const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceErvHuman||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||!isNativeWorkspaceErvHumanV1(options.owner,product.sessions.binding)||typeof options.script!=="string"||!options.script.length||Buffer.byteLength(options.script,"utf8")>131072)throw Error("HUMAN_WORKSPACE_OWNER_DENIED");
  const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceErvHuman=attachment;return Object.freeze({close(){if(product.workspaceErvHuman===attachment)product.workspaceErvHuman=null;attachment.owner.close();}});
}
function reply(response, status, code) {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  response.end(JSON.stringify({ error: code }));
}

// Code-owner mounting only: same actual ingress, tenant store and mandatory
// transport guards. No HTTP installer, caller role or second product ledger.
export function mountProtectedGuidedDocumentV1(gateway, options) {
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "html", "script", "style", "journey"], "HOSTED_GUIDED_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product || product.guidedDocument
    || options.identityDigest !== product.sessions.binding.identityDigest || options.origin !== product.sessions.origin
    || [options.html, options.script, options.style].some(value => typeof value !== "string" || Buffer.byteLength(value) > 32768)
    || typeof options.journey?.command !== "function" || typeof options.journey?.readback !== "function"
    || canonicalJson(options.journey.readback().binding) !== canonicalJson({ tenantId: product.sessions.binding.tenantId, instanceId: product.sessions.binding.instanceId, generation: product.sessions.binding.generation })) throw new Error("HOSTED_GUIDED_OWNER_DENIED");
  const document = Object.freeze({ html: options.html, script: options.script, style: options.style, journey: options.journey });
  product.guidedDocument = document;
  return Object.freeze({ close() { if (product.guidedDocument === document) delete product.guidedDocument; } });
}

export function protectedGuidedOwnerContextV1(gateway, options) {
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin"], "HOSTED_GUIDED_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product || product.sessions.origin !== options.origin || product.sessions.binding.identityDigest !== options.identityDigest) throw new Error("HOSTED_GUIDED_OWNER_DENIED");
  return Object.freeze({ identity: product.identity, productRoot: product.productRoot });
}

const administrationSources=new WeakMap();
export function isProtectedWorkspaceAdministrationSourceV1(source,binding){const b=administrationSources.get(source);return !!b&&b.identityDigest===binding.identityDigest&&b.tenantId===binding.tenantId;}
// Private actual product coordinator only. No HTTP role/profile grants, second
// setup store, synthetic replacement receipt or controller around the engine.
export function createProtectedWorkspaceAdministrationSourceV1(gateway,options){
 exactData(options,['optIn','tenantId','identityDigest','origin'],'ADMIN_SOURCE_OWNER_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||product.sessions.origin!==options.origin||product.sessions.binding.identityDigest!==options.identityDigest)throw Error('ADMIN_SOURCE_OWNER_DENIED');const workspace=product.workspaceDocument;let closed=false;
 function scope(principal){if(closed||product.workspaceDocument!==workspace)throw Error('ADMIN_ATTACHMENT_RETIRED');const b=product.sessions.binding;if(!principal||principal.role!=='reviewer'||principal.tenantId!==b.tenantId||principal.instanceId!==b.instanceId||principal.generation!==b.generation)throw Error('ADMIN_ROLE_DENIED');}
 const source=Object.freeze({read(principal){scope(principal);const actual=verifyPocEarlyAdminStatusV1(JSON.parse(readFileSync(join(product.productRoot,product.setupPlan.storage.ownedStateRoot,'dashboard-status.json'),'utf8')));if(actual.statusDigest!==product.coordinator.status().statusDigest)throw Error('ADMIN_SOURCE_STALE');return actual;},command(principal,operation){scope(principal);const status=product.coordinator.status();if(operation==='RUN_SYNTHETIC_SETUP'){if(status.progress.completedStages!==1)throw Error('ADMIN_SOURCE_STALE');return product.coordinator.runSyntheticSetup();}if(operation==='RESUME')return product.coordinator.resume();throw Error('ADMIN_SCHEMA_DENIED');},close(){closed=true;administrationSources.delete(source);}});administrationSources.set(source,product.sessions.binding);return source;
}
export function mountProtectedWorkspaceAdministrationV1(gateway,options){
 exactData(options,['optIn','tenantId','identityDigest','origin','owner','script'],'ADMIN_SOURCE_OWNER_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceAdministration||product.sessions.origin!==options.origin||product.sessions.binding.identityDigest!==options.identityDigest||!isNativeWorkspaceAdministrationV1(options.owner,product.sessions.binding)||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072)throw Error('ADMIN_SOURCE_OWNER_DENIED');const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceAdministration=attachment;return Object.freeze({close(){if(product.workspaceAdministration===attachment){delete product.workspaceAdministration;attachment.owner.close();}}});
}

export function protectedWorkspaceSetupStatusV1(gateway, options) {
  exactData(options, ["tenantId", "identityDigest", "origin"], "CONTEXT_NATIVE_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (!product?.workspaceDocument || product.sessions.origin !== options.origin || product.sessions.binding.identityDigest !== options.identityDigest) throw new Error("CONTEXT_NATIVE_OWNER_DENIED");
  return product.coordinator.status();
}

// Optional shared browser document on the same protected ingress. These assets
// and the bounded reader are process-owner code, never HTTP plugin installation.
export function mountProtectedWorkspaceDocumentV1(gateway, options) {
  const keys = ["optIn", "tenantId", "identityDigest", "origin", "html", "script", "style", "readErv"];
  const profile = Object.getOwnPropertyDescriptor(options ?? {}, "profilesV1")?.value;
  const appearance=Object.getOwnPropertyDescriptor(options??{},'appearanceV1')?.value;
  exactData(options,[...keys,...(profile===undefined?[]:['profilesV1']),...(appearance===undefined?[]:['appearanceV1'])],'HOSTED_WORKSPACE_OWNER_DENIED');
  if (profile !== undefined) {
    exactData(profile, ["schemaVersion", "read", "write"], "HOSTED_WORKSPACE_OWNER_DENIED");
    if (profile.schemaVersion !== "pansphaira.workspace-profile-adapter/v1" || typeof profile.read !== "function" || typeof profile.write !== "function") throw new Error("HOSTED_WORKSPACE_OWNER_DENIED");
  }
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product || product.workspaceDocument
    || options.identityDigest !== product.sessions.binding.identityDigest || options.origin !== product.sessions.origin
    || [options.html, options.script, options.style].some(x => typeof x !== "string" || Buffer.byteLength(x) > 131072)
    || typeof options.readErv !== "function") throw new Error("HOSTED_WORKSPACE_OWNER_DENIED");
  if(appearance!==undefined){exactData(appearance,['schemaVersion','store','script','style'],'APPEARANCE_OWNER_DENIED');if(appearance.schemaVersion!=='pansphaira.workspace-appearance-adapter/v1'||!isBrowserProfileStoreV1(appearance.store,product.productRoot)||typeof appearance.script!=='string'||!appearance.script.length||Buffer.byteLength(appearance.script)>131072||typeof appearance.style!=='string'||!appearance.style.length||Buffer.byteLength(appearance.style)>131072)throw Error('APPEARANCE_OWNER_DENIED');}
  const document = Object.freeze({ html: options.html, script: options.script, style: options.style, readErv: options.readErv, profilesV1: profile,appearanceV1:appearance });
  product.workspaceDocument = document;
  return Object.freeze({ close() { if (product.workspaceDocument === document) delete product.workspaceDocument; } });
}

// Versioned additive owner contract. Personal drafts use the authenticated
// session plus same-origin/context proof, never the governed execution writer.
import {isNativeConfigurationApplicationV1} from '../pan528/configuration-application.mjs';
import {validateConfigurationApplicationRequestV1,validateConfigurationApplicationReadbackV1} from '../../dist/packages/contracts/src/configuration-application-v1.js';
export function mountProtectedConfigurationApplicationV1(gateway,options){
 exactData(options,['optIn','tenantId','identityDigest','origin','source'],'APPLICATION_OWNER_DENIED');const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);if(options.optIn!==true||!product?.workspaceConfiguration||!product.workspaceContextSelection||product.configurationApplication||options.identityDigest!==product.sessions.binding.identityDigest||options.origin!==product.sessions.origin||!isNativeConfigurationApplicationV1(options.source,product.sessions.binding))throw Error('APPLICATION_OWNER_DENIED');const source=options.source;product.configurationApplication=source;return Object.freeze({close(){if(product.configurationApplication===source)delete product.configurationApplication;}});
}
export function mountProtectedWorkspaceConfigurationV1(gateway, options) {
  const transferDescriptor=Object.getOwnPropertyDescriptor(options??{},'transfer');
  const goalDescriptor=Object.getOwnPropertyDescriptor(options??{},'goals');
  const proposalDescriptor=Object.getOwnPropertyDescriptor(options??{},'proposal');
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "adapterVersion", "read", "save",...(transferDescriptor?['transfer','script']:[]),...(goalDescriptor?['goals']:[]),...(proposalDescriptor?['proposal']:[])], "HOSTED_CONFIGURATION_OWNER_DENIED");
  if(transferDescriptor&&(typeof options.transfer!=='function'||typeof options.script!=='string'||!options.script.length||Buffer.byteLength(options.script)>131072))throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');
  if(goalDescriptor&&typeof goalDescriptor.value!=='function')throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');
  // Original #567: additive proposal-only onboarding handler on the SAME
  // session+CSRF bound configuration attachment; (principal, headers, command)
  // -> proposal readback. No new route family, registry or authority.
  if(proposalDescriptor&&typeof proposalDescriptor.value!=='function')throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product || product.workspaceConfiguration
    || options.identityDigest !== product.sessions.binding.identityDigest || options.origin !== product.sessions.origin
    || options.adapterVersion !== "pan441-pan529/v1" || typeof options.read !== "function" || typeof options.save !== "function") throw new Error("HOSTED_CONFIGURATION_OWNER_DENIED");
  const attachment = Object.freeze({ read: options.read, save: options.save,...(transferDescriptor?{transfer:options.transfer,script:options.script}:{}),...(goalDescriptor?{goals:goalDescriptor.value}:{}),...(proposalDescriptor?{proposal:proposalDescriptor.value}:{}) });
  product.workspaceConfiguration = attachment;
  return Object.freeze({ close() { if (product.workspaceConfiguration === attachment) delete product.workspaceConfiguration; } });
}

// Closed code-owner attachment. Never an HTTP plugin/publisher/decision registry.
export function mountProtectedWorkspaceNotificationsV1(gateway, options) {
  const methods = ["feed", "open", "markRead", "reconcileRead", "savePreferences"];
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "adapterVersion", ...methods], "HOSTED_NOTIFICATIONS_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product?.workspaceDocument || product.workspaceNotifications
    || options.identityDigest !== product.sessions.binding.identityDigest || options.origin !== product.sessions.origin
    || options.adapterVersion !== "pan542-native-notifications/v1" || methods.some(k => typeof options[k] !== "function")) throw new Error("HOSTED_NOTIFICATIONS_OWNER_DENIED");
  const attachment = Object.freeze(Object.fromEntries(methods.map(k => [k, options[k]])));
  product.workspaceNotifications = attachment;
  return Object.freeze({ close() { if (product.workspaceNotifications === attachment) delete product.workspaceNotifications; } });
}

// Closed code-owner native result attachment. No query/plugin/transport writer.
export function mountProtectedWorkspaceAnalysisV1(gateway, options) {
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "adapterVersion", "read"], "HOSTED_ANALYSIS_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product?.workspaceDocument || product.workspaceAnalysis
    || options.identityDigest !== product.sessions.binding.identityDigest || options.origin !== product.sessions.origin
    || options.adapterVersion !== "pan520-stock-analysis/v1" || typeof options.read !== "function") throw new Error("HOSTED_ANALYSIS_OWNER_DENIED");
  const attachment = Object.freeze({ read: options.read }); product.workspaceAnalysis = attachment;
  return Object.freeze({ close() { if (product.workspaceAnalysis === attachment) delete product.workspaceAnalysis; } });
}

// Closed existing native product handlers, not a general-purpose reverse proxy.
// Optional additive native context attachment on this same protected ingress.
export function mountProtectedWorkspaceContextSelectionV1(gateway, options) {
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "adapterVersion", "owner"], "CONTEXT_NATIVE_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product?.workspaceDocument || product.workspaceContextSelection
    || options.origin !== product.sessions.origin || options.identityDigest !== product.sessions.binding.identityDigest
    || options.adapterVersion !== "pan548-native-context-selection/v1" || !isNativeWorkspaceContextSelectionV1(options.owner, product.sessions.binding)) throw new Error("CONTEXT_NATIVE_OWNER_DENIED");
  const owner = options.owner; product.workspaceContextSelection = owner;
  return Object.freeze({ close() { if (product.workspaceContextSelection === owner) delete product.workspaceContextSelection; owner.close(); } });
}

// Additive closed personal module-view/read catalog on this SAME native ingress.
// No route installer, free URL/query, business writer or replacement context.
export function mountProtectedWorkspaceModuleViewsV1(gateway, options) {
  const scriptDescriptor=options&&Object.getOwnPropertyDescriptor(options,"script");
  exactData(options, ["optIn", "tenantId", "identityDigest", "origin", "adapterVersion", "dataCatalog", "viewOwner",...(scriptDescriptor?["script"]:[])], "VIEW_NATIVE_OWNER_DENIED");
  if(scriptDescriptor&&(typeof scriptDescriptor.value!=="string"||!scriptDescriptor.value.length||Buffer.byteLength(scriptDescriptor.value)>131072))throw Error("VIEW_NATIVE_OWNER_DENIED");
  const product = ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if (options.optIn !== true || !product?.workspaceDocument || !product.workspaceContextSelection || product.workspaceModuleViews || options.origin !== product.sessions.origin || options.identityDigest !== product.sessions.binding.identityDigest || options.adapterVersion !== "pan546-native-personal-view/v1" || !isNativeWorkspaceDataCatalogV1(options.dataCatalog, product.sessions.binding, product.workspaceContextSelection) || !isNativeWorkspaceViewOwnerV1(options.viewOwner, product.sessions.binding, product.workspaceContextSelection)) throw new Error("VIEW_NATIVE_OWNER_DENIED");
  const attachment = Object.freeze({ dataCatalog: options.dataCatalog, viewOwner: options.viewOwner,script:scriptDescriptor?.value??null });
  product.workspaceModuleViews = attachment;
  return Object.freeze({ close() { if (product.workspaceModuleViews === attachment) delete product.workspaceModuleViews; } });
}

export function mountProtectedWorkspaceKnowledgeV1(gateway,options){
 exactData(options,['optIn','tenantId','identityDigest','origin','owner','script'],'KNOWLEDGE_NATIVE_OWNER_DENIED');
 const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
 if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceContextSelection||product.workspaceKnowledge||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest||!isNativeWorkspaceKnowledgeV1(options.owner,product.sessions.binding,product.workspaceContextSelection)||typeof options.script!=='string'||Buffer.byteLength(options.script)>131072)throw Error('KNOWLEDGE_NATIVE_OWNER_DENIED');
 const attachment=Object.freeze({owner:options.owner,script:options.script});product.workspaceKnowledge=attachment;
 return Object.freeze({close(){if(product.workspaceKnowledge===attachment)delete product.workspaceKnowledge;options.owner.close();}});
}

import {validateWorkspaceBootstrapClaimV1,validateWorkspaceBootstrapReadV1,validateWorkspaceBootstrapClaimResultV1} from '../../dist/packages/contracts/src/workspace-bootstrap-v1.js';
// Explicit code-owner attachment on the existing protected product/session
// ingress. Public routes can exchange a grant but can never issue one.
export function mountProtectedWorkspaceBootstrapV1(gateway,options) {
  exactData(options,['optIn','tenantId','origin','identityDigest','subjectId','proofTtlMs','sessionTtlMs','html','script','style'],'HOSTED_BOOTSTRAP_OWNER_DENIED');
  const product=ownedProductIngresses.get(gateway)?.get(options.tenantId);
  if(options.optIn!==true||!product?.workspaceDocument||!product.workspaceAdministration||!product.workspaceContextSelection||product.workspaceBootstrap
    ||options.origin!==product.sessions.origin||options.identityDigest!==product.sessions.binding.identityDigest
    ||[options.html,options.script,options.style].some(value=>typeof value!=='string'||!value.length||Buffer.byteLength(value)>131072))throw new Error('HOSTED_BOOTSTRAP_OWNER_DENIED');
  const owner=createProtectedFirstPossessionV1(product.sessions,{optIn:true,subjectId:options.subjectId,proofTtlMs:options.proofTtlMs,sessionTtlMs:options.sessionTtlMs});
  // Actual persisted existing setup progress is another authoritative legacy
  // initialization observation, not a user/profile field or new identity store.
  if(product.coordinator.status().progress.completedStages>1)owner.retainInitializedOwner();
  const attachment=Object.freeze({owner,html:options.html,script:options.script,style:options.style});product.workspaceBootstrap=attachment;
  const check=()=>{if(product.workspaceBootstrap!==attachment)throw new Error('HOSTED_BOOTSTRAP_ATTACHMENT_RETIRED');};
  return Object.freeze({issueFirst(){check();return owner.issue();},issueResume(){check();return owner.issueResume();},read(){check();return owner.read();},close(){if(product.workspaceBootstrap===attachment)delete product.workspaceBootstrap;}});
}

// This optional local test ingress neither implements OIDC nor creates a portal.
export function createOptionalHttpsProductIngressV1(options) {
  if (!options || Object.getOwnPropertyDescriptor(options, "optIn")?.value !== true) throw new Error("HOSTED_OPT_IN_REQUIRED");
  exactData(options, ["optIn", "origin", "tls", "tenants"], "HOSTED_INGRESS_OPTIONS_DENIED");
  const origin = validateHostedOriginV1(options.origin); const url = new URL(origin);
  exactData(options.tls, ["keyPath", "certPath"], "HOSTED_TLS_OPTIONS_DENIED");
  const key = privateBytes(options.tls.keyPath); const cert = privateBytes(options.tls.certPath);
  if (!Array.isArray(options.tenants) || Object.getPrototypeOf(options.tenants) !== Array.prototype
    || options.tenants.length < 1 || options.tenants.length > 8) throw new Error("HOSTED_TENANTS_DENIED");
  const tenantSpecs = options.tenants.map((spec) => {
    exactData(spec, ["identity", "stateRoot", "productRoot"], "HOSTED_TENANTS_DENIED");
    const identity = validateRuntimeIdentityV1(spec.identity);
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(identity.tenantId)) throw new Error("HOSTED_TENANTS_DENIED");
    return { identity, stateRoot: privateRoot(spec.stateRoot), productRoot: privateRoot(spec.productRoot) };
  });
  const roots = tenantSpecs.flatMap((spec) => [spec.stateRoot, spec.productRoot]);
  if (new Set(tenantSpecs.map((spec) => spec.identity.tenantId)).size !== tenantSpecs.length
    || roots.some((root, i) => roots.some((other, j) => i !== j && (root === other || root.startsWith(other + "/"))))) throw new Error("HOSTED_TENANTS_DENIED");
  const products = new Map();
  const server = createHttpsServer({ key, cert, minVersion: "TLSv1.3", maxHeaderSize: 8192 }, async (request, response) => {
    response.setHeader("cache-control", "no-store"); response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("referrer-policy", "no-referrer"); response.setHeader("strict-transport-security", "max-age=86400");
    response.setHeader("content-security-policy", "default-src 'none'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    try {
      const addr = server.address();
      if (!request.socket.encrypted || !addr || addr.address !== "127.0.0.1" || request.socket.remoteAddress !== "127.0.0.1"
        || request.socket.localPort !== Number(url.port || 443)) return reply(response, 403, "HOSTED_LOOPBACK_BOUNDARY_DENIED");
      if (request.headers.host !== url.host) return reply(response, 421, "HOSTED_HOST_DENIED");
      denyHeaderAuthority(request.headers);
      for (const name of ["host", "origin", "cookie", "content-length", "content-type"]) {
        if (request.rawHeaders.filter((_, i) => i % 2 === 0 && request.rawHeaders[i].toLowerCase() === name).length > 1) return reply(response, 403, "HOSTED_DUPLICATE_HEADER_DENIED");
      }
      if ((request.headers.origin !== undefined && request.headers.origin !== origin)
        || (request.headers["sec-fetch-site"] !== undefined && !["same-origin", "none"].includes(request.headers["sec-fetch-site"]))) return reply(response, 403, "HOSTED_ORIGIN_DENIED");
      const rawPath = (request.url ?? "").split("?")[0];
      if ((request.url ?? "").includes("?") && !/\/workspace\/erv$/.test(rawPath)) return reply(response, 404, "HOSTED_ROUTE_DENIED");
      const bootstrapMatch=/^\/t\/([a-z0-9][a-z0-9-]{0,63})\/bootstrap(?:\/(app\.js|style\.css|status|claim|resume))?$/.exec(rawPath);
      if(bootstrapMatch) {
        const product=products.get(bootstrapMatch[1]),attachment=product?.workspaceBootstrap,suffix=bootstrapMatch[2]??'';
        if(!attachment||!['GET','POST'].includes(request.method)||((request.method==='POST')!==['claim','resume'].includes(suffix)))return reply(response,404,'HOSTED_ROUTE_DENIED');
        const check=()=>{if(product.workspaceBootstrap!==attachment||!product.workspaceDocument||!product.workspaceAdministration||!product.workspaceContextSelection)throw new Error('HOSTED_BOOTSTRAP_ATTACHMENT_RETIRED');};check();
        const b=product.sessions.binding,binding={origin:b.origin,tenantId:b.tenantId,instanceId:b.instanceId,generation:b.generation,identityDigest:b.identityDigest},workspacePath='/t/'+b.tenantId+'/workspace';
        if(request.method==='GET') {
          if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');
          if(suffix==='status'){
            const state=attachment.owner.read();let sessionState='NOT_AUTHENTICATED';
            if(request.headers.cookie!==undefined){try{product.sessions.authenticate(request.headers);sessionState='CURRENT';}catch(error){if(error.message!=='HOSTED_SESSION_DENIED')throw error;}}
            const result=validateWorkspaceBootstrapReadV1({schemaVersion:'pansphaira.workspace-bootstrap/read/v1',binding,state:state.state,sessionState,initializedAtMs:state.initializedAtMs??null,workspacePath});
            check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
          }
          response.setHeader('content-security-policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
          response.writeHead(200,{'content-type':suffix==='app.js'?'text/javascript; charset=utf-8':suffix==='style.css'?'text/css; charset=utf-8':'text/html; charset=utf-8'});response.end(suffix==='app.js'?attachment.script:suffix==='style.css'?attachment.style:attachment.html);return;
        }
        if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');
        if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
        const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>2048)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}
        let input;try{input=validateWorkspaceBootstrapClaimV1(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{return reply(response,400,'BOOTSTRAP_CONTRACT_DENIED');}
        check();if(input.purpose!==(suffix==='claim'?'FIRST_OWNER':'RESUME'))return reply(response,400,'BOOTSTRAP_CONTRACT_DENIED');
        const native={proof:input.proof,instanceId:input.instanceId,identityDigest:input.identityDigest};
        const issued=suffix==='claim'?attachment.owner.redeem(request.headers,native):attachment.owner.redeemResume(request.headers,native);
        check();product.sessions.authenticate({cookie:issued.cookieHeader});
        const result=validateWorkspaceBootstrapClaimResultV1({schemaVersion:'pansphaira.workspace-bootstrap/claim-result/v1',outcome:'SESSION_BOUND',purpose:input.purpose,binding,workspacePath});
        response.setHeader('set-cookie',issued.setCookie);response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
      }
      const match = /^\/t\/([a-z0-9][a-z0-9-]{0,63})(\/api\/(?:status|effective-rights|ask)|\/guided(?:\/app\.js|\/style\.css|\/status|\/command)?|\/workspace(?:\/mail-local\/(?:app\.js|source|confirm-source|prepare|draft|current|confirm-draft|confirm-delete|delete)|\/readonly-events\/(?:app\.js|snapshot|delta)|\/context-projection\/(?:ks-invitation|ks-confirm|app\.js|snapshot|prepare|rules|request|result|reconcile|proof|audit|correction|revoke|session|read)|\/invocations\/(?:app\.js|resolve|admit|execute|read)|\/surfaces\/(?:app\.js|register|list|catalog|state|accept|events|load|before-dom|ack|read|revoke|browser-pair-v1|labels-v1|display-session-v1)|\/app\.js|\/style\.css|\/context|\/knowledge\/(?:app\.js|read)|\/administration\/(?:app\.js|read|approval)|\/model-connection(?:\/(?:app\.js|select|probe|consent|reconcile))?|\/context-selection(?:\/(?:tab|verify|retire|surface-return-v1))?|\/module-view(?:\/(?:app\.js|catalog|data|preview|undo-preview|confirm|cancel))?|\/invoice-navigation\/(?:app\.js|search|request|read|ack)|\/agent-run\/(?:app\.js|plan|start|read|voice)|\/erv-human\/(?:app\.js|read|decide|reconcile)|\/erv|\/logout|\/profile|\/appearance(?:\/(?:app\.js|style\.css))?|\/configuration-application|\/configuration-transfer|\/configuration-goals|\/configuration-proposal|\/configuration-editor\/app\.js|\/configuration|\/analysis|\/notifications(?:\/(?:open|read|reconcile|preferences))?)?)?$/.exec(rawPath);
      if (!match || !["GET", "POST"].includes(request.method)
        || (match[2]?.startsWith('/workspace/model-connection') && (request.method==='POST') !== ['/workspace/model-connection/select','/workspace/model-connection/probe','/workspace/model-connection/consent','/workspace/model-connection/reconcile'].includes(match[2]))
        || (!match[2]?.startsWith('/workspace/model-connection') && !["/workspace/profile", "/workspace/appearance", "/workspace/configuration", "/workspace/configuration-transfer", "/workspace/configuration-goals", "/workspace/context-selection"].includes(match[2]) && (request.method === "POST") !== ["/workspace/mail-local/source", "/workspace/mail-local/confirm-source", "/workspace/mail-local/prepare", "/workspace/mail-local/draft", "/workspace/mail-local/current", "/workspace/mail-local/confirm-draft", "/workspace/mail-local/confirm-delete", "/workspace/mail-local/delete", "/workspace/readonly-events/snapshot", "/workspace/readonly-events/delta", "/workspace/context-projection/ks-invitation","/workspace/context-projection/ks-confirm","/workspace/context-projection/snapshot", "/workspace/context-projection/prepare", "/workspace/context-projection/rules", "/workspace/context-projection/request", "/workspace/context-projection/result", "/workspace/context-projection/reconcile", "/workspace/context-projection/proof", "/workspace/context-projection/audit", "/workspace/context-projection/correction", "/workspace/context-projection/revoke", "/workspace/context-projection/session", "/workspace/context-projection/read", "/workspace/invocations/resolve", "/workspace/invocations/admit", "/workspace/invocations/execute", "/workspace/invocations/read", "/workspace/configuration-application", "/workspace/configuration-proposal", "/workspace/administration/read", "/workspace/administration/approval", "/workspace/knowledge/read", "/api/ask", "/guided/command", "/workspace/logout", "/workspace/analysis", "/workspace/notifications/open", "/workspace/notifications/read", "/workspace/notifications/reconcile", "/workspace/notifications/preferences", "/workspace/surfaces/register", "/workspace/surfaces/list", "/workspace/surfaces/catalog", "/workspace/surfaces/state", "/workspace/surfaces/accept", "/workspace/surfaces/events", "/workspace/surfaces/load", "/workspace/surfaces/before-dom", "/workspace/surfaces/ack", "/workspace/surfaces/read", "/workspace/surfaces/revoke", "/workspace/surfaces/browser-pair-v1", "/workspace/surfaces/display-session-v1","/workspace/surfaces/labels-v1", "/workspace/context-selection/surface-return-v1", "/workspace/context-selection/tab", "/workspace/context-selection/verify", "/workspace/context-selection/retire", "/workspace/module-view/catalog", "/workspace/module-view/data", "/workspace/module-view/preview", "/workspace/module-view/undo-preview", "/workspace/module-view/confirm", "/workspace/module-view/cancel", "/workspace/invoice-navigation/search", "/workspace/invoice-navigation/request", "/workspace/invoice-navigation/read", "/workspace/invoice-navigation/ack", "/workspace/agent-run/plan", "/workspace/agent-run/start", "/workspace/agent-run/voice", "/workspace/erv-human/read", "/workspace/erv-human/decide", "/workspace/erv-human/reconcile"].includes(match[2]))) return reply(response, 404, "HOSTED_ROUTE_DENIED");
      const product = products.get(match[1]); if (!product) return reply(response, 401, "HOSTED_SESSION_DENIED");
      try { product.sessions.authenticate(request.headers); }
      catch(error) {
        if(error.message==='HOSTED_SESSION_DENIED'&&product.workspaceBootstrap&&request.method==='GET'&&match[2]==='/workspace'&&request.headers.accept?.includes('text/html')){
          response.writeHead(303,{location:'/t/'+match[1]+'/bootstrap'});response.end();return;
        }
        throw error;
      }
      if (match[2]?.startsWith("/workspace")) {
        if (!product.workspaceDocument) return reply(response, 404, "HOSTED_ROUTE_DENIED");
        if(match[2]?.startsWith('/workspace/mail-local/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceMailLocalV1;if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceMailLocalV1)throw Error('MAILLOCAL_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/mail-local/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');const operation=match[2].slice('/workspace/mail-local/'.length);if(['prepare','delete'].includes(operation))product.sessions.authorizeMutation(request.headers);if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}check();
          const method={source:'readSource','confirm-source':'confirmSource',prepare:'prepareLocal',draft:'readDraft',current:'readCurrentDraft','confirm-draft':'confirmDraft','confirm-delete':'confirmDeleteReference',delete:'deleteDraft'}[operation];if(!method)return reply(response,404,'HOSTED_ROUTE_DENIED');let result=attachment.owner[method](request.headers,body);if(operation==='source'||operation==='current')result={...result,mutationCsrf:product.sessions.workspaceMutationCsrf(request.headers)};check();response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/readonly-events/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceReadonlyEventsV1;if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceReadonlyEventsV1)throw Error('EVENT_SOURCE_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/readonly-events/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}check();
          const op=match[2].slice('/workspace/readonly-events/'.length);if(!['snapshot','delta'].includes(op))return reply(response,404,'HOSTED_ROUTE_DENIED');const result=attachment.owner[op](request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/context-projection/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceContextProjectionV1;if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceContextProjectionV1)throw Error('CONTEXT_PROJECTION_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/context-projection/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(!['snapshot','proof','audit','read'].some(v=>match[2]===('/workspace/context-projection/'+v)))product.sessions.authorizeMutation(request.headers);if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const operation=match[2].slice('/workspace/context-projection/'.length),chunks=[];let bytes=0;const limit=operation==='request'?131072:8192;for await(const chunk of request){bytes+=chunk.length;if(bytes>limit)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}const actualRequestBytes=Buffer.concat(chunks);check();let result;
          if(operation==='request')result=attachment.requestConnection.acceptRequestBytes(request.headers,actualRequestBytes);
          else{let body;try{body=JSON.parse(actualRequestBytes.toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}const method={snapshot:'snapshot',prepare:'prepare',rules:'prepare',result:'checkResult',reconcile:'reconcile',proof:'resolveProof',audit:'audit',correction:'correct',revoke:'revoke',session:'providerSwitch',read:'checkpoint'}[operation];if(operation==='ks-invitation'||operation==='ks-confirm'){const offer=attachment.pairedSource?.get();if(!isSourceOffer(offer,product.sessions,attachment.owner,context))return reply(response,404,'HOSTED_ROUTE_DENIED');if(operation==='ks-invitation'){exactData(body,['eventId'],'KS321_SELECTION_DENIED');result=await offer.describe(request.headers);if(result.eventId!==body.eventId)throw Error('KS321_SELECTION_DENIED');}else result=await offer.confirm(request.headers,body);}else if(!method)return reply(response,404,'HOSTED_ROUTE_DENIED');else if(operation==='rules'){if(!attachment.rulesVertical)return reply(response,404,'HOSTED_ROUTE_DENIED');result=attachment.rulesVertical.prepare(request.headers,body);}else result=attachment.owner[method](request.headers,body);if(operation==='snapshot')result={...result,mutationCsrf:product.sessions.workspaceMutationCsrf(request.headers)};}
          check();response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/invocations/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceInvocationsV1;if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceInvocationsV1)throw Error('INVOCATION_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/invocations/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}check();const operation=match[2].slice('/workspace/invocations/'.length),result=attachment.owner[operation](request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/surfaces/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceSurfacesV2;
          if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceSurfacesV2)throw Error('SURFACE_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/surfaces/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}check();
          const suffix=match[2].slice('/workspace/surfaces/'.length);if(suffix==='display-session-v1'){const display=product.workspaceDisplayV1;if(!display)return reply(response,404,'HOSTED_ROUTE_DENIED');await display.ingress.ready;check();const result=display.owner.command(request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify({...result,displayOrigin:display.ingress.origin()})+'\n');return;}const operation=suffix==='before-dom'?'beforeCommit':suffix==='ack'?'acknowledge':suffix==='browser-pair-v1'?'browserPairingV1':suffix==='labels-v1'?'labelsV1':suffix;const result=attachment.owner[operation](request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/knowledge/')){
          const workspace=product.workspaceDocument,contextOwner=product.workspaceContextSelection,attachment=product.workspaceKnowledge;
          if(!attachment||!contextOwner)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||attachment!==product.workspaceKnowledge||contextOwner!==product.workspaceContextSelection)throw Error('KNOWLEDGE_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/knowledge/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}
          check();const result=attachment.owner.call(request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/model-connection')){
          const workspace=product.workspaceDocument,attachment=product.workspaceModelConnection;
          if(!attachment)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||attachment!==product.workspaceModelConnection)throw Error('MODEL_CONNECTION_STALE_DENIED');};
          check();if(match[2]==='/workspace/model-connection/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          let result;if(request.method==='GET'){
            if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');result=attachment.owner.read(request.headers);
          }else{
            if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
            const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}
            check();const operation=match[2].slice('/workspace/model-connection/'.length);result=await attachment.owner[operation](request.headers,body);
          }
          check();const target=validateModelConnectionReadbackV1(result);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(target)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/invoice-navigation/')){
          const workspace=product.workspaceDocument,contextOwner=product.workspaceContextSelection,attachment=product.workspaceInvoiceNavigation;
          if(!attachment||!contextOwner)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||contextOwner!==product.workspaceContextSelection||attachment!==product.workspaceInvoiceNavigation)throw Error('NAV_ATTACHMENT_RETIRED');};
          check();if(match[2]==='/workspace/invoice-navigation/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');
          if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}
          check();const operation=match[2].slice('/workspace/invoice-navigation/'.length).toUpperCase(),input=validateWorkspaceNavigationInputV1(operation,body);
          const result=attachment.owner[operation==='ACK'?'acknowledge':operation.toLowerCase()](request.headers,input);check();
          const value=validateWorkspaceNavigationResultV1(operation,result);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(value)+'\n');return;
        }
        if(match[2]?.startsWith('/workspace/administration/')){
          const workspace=product.workspaceDocument,context=product.workspaceContextSelection,attachment=product.workspaceAdministration;if(!attachment||!context)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||context!==product.workspaceContextSelection||attachment!==product.workspaceAdministration)throw Error('ADMIN_ATTACHMENT_RETIRED');};check();
          if(match[2]==='/workspace/administration/app.js'){if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;}
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
          const chunks=[];let bytes=0;for await(const part of request){bytes+=part.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(part);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}check();const result=match[2]==="/workspace/administration/approval"?await attachment.owner.approval(request.headers,body):attachment.owner.call(request.headers,body);check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]?.startsWith("/workspace/agent-run/")){
          const workspace=product.workspaceDocument,contextOwner=product.workspaceContextSelection,attachment=product.workspaceAgentRun;
          if(!attachment||!contextOwner)return reply(response,404,"HOSTED_ROUTE_DENIED");
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||contextOwner!==product.workspaceContextSelection||attachment!==product.workspaceAgentRun)throw Error("AGENT_ATTACHMENT_RETIRED");};
          check();if(match[2]==="/workspace/agent-run/app.js"){response.writeHead(200,{"content-type":"text/javascript; charset=utf-8"});response.end(attachment.script);return;}
          let result;if(request.method==="GET"){
            if(request.headers["content-length"]!==undefined&&request.headers["content-length"]!=="0"||request.headers["transfer-encoding"]!==undefined)return reply(response,400,"HOSTED_BODY_DENIED");
            result=attachment.owner.read(request.headers,{schemaVersion:"pansphaira.workspace-agent/read/v1",context:{schemaVersion:"pansphaira.workspace-context/verify/v1",tabId:request.headers["x-pan548-tab-id"],contextHandle:request.headers["x-pan546-context"]},runId:request.headers["x-pan548-run"]});
          }else{
            if(request.headers.origin!==origin)return reply(response,403,"HOSTED_CSRF_DENIED");if(request.headers["content-type"]!=="application/json"||request.headers["content-encoding"]!==undefined)return reply(response,400,"HOSTED_BODY_DENIED");
            const voiceRoute=match[2]==='/workspace/agent-run/voice';if(voiceRoute&&!attachment.voice)return reply(response,404,'HOSTED_ROUTE_DENIED');
            const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>(voiceRoute?428000:4096))return reply(response,413,"HOSTED_BODY_DENIED");chunks.push(chunk);}let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(response,400,"HOSTED_BODY_DENIED");}
            check();result=voiceRoute?await attachment.voice(request.headers,body,check):match[2]==="/workspace/agent-run/plan"?attachment.owner.plan(request.headers,body):await attachment.owner.start(request.headers,body);
          }
          check();response.writeHead(200,{"content-type":"application/json; charset=utf-8"});response.end(JSON.stringify(result)+"\n");return;
        }
        if (match[2]?.startsWith("/workspace/erv-human/")) {
          const workspace=product.workspaceDocument,attachment=product.workspaceErvHuman;
          if(!attachment)return reply(response,404,"HOSTED_ROUTE_DENIED");
          if(match[2]==="/workspace/erv-human/app.js"){product.sessions.authenticate(request.headers);response.writeHead(200,{"content-type":"text/javascript; charset=utf-8"});response.end(attachment.script);return;}
          const check=()=>{product.sessions.authenticate(request.headers);if(workspace!==product.workspaceDocument||attachment!==product.workspaceErvHuman)throw Error("HUMAN_WORKSPACE_ATTACHMENT_RETIRED");if(request.headers.origin!==origin)throw Error("HOSTED_CSRF_DENIED");};
          check();if(request.headers["content-type"]!=="application/json"||request.headers["content-encoding"]!==undefined)return reply(response,400,"HOSTED_BODY_DENIED");
          const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,"HOSTED_BODY_DENIED");chunks.push(chunk);}
          let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(response,400,"HOSTED_BODY_DENIED");}
          check();const result=attachment.owner.call(request.headers,match[2].slice("/workspace/erv-human/".length),body);check();response.writeHead(200,{"content-type":"application/json; charset=utf-8"});response.end(JSON.stringify(result)+"\n");return;
        }
        if (match[2]?.startsWith("/workspace/module-view")) {
          const workspace = product.workspaceDocument, contextOwner = product.workspaceContextSelection, attachment = product.workspaceModuleViews;
          if (!attachment || !contextOwner) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          const check = () => { product.sessions.authenticate(request.headers); if (workspace !== product.workspaceDocument || attachment !== product.workspaceModuleViews || contextOwner !== product.workspaceContextSelection) throw new Error("VIEW_ATTACHMENT_RETIRED"); };
          check(); let result;
          if (request.method === "GET") {
            if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            if(match[2]==="/workspace/module-view/app.js"){if(attachment.script===null)return reply(response,404,"HOSTED_ROUTE_DENIED");check();response.writeHead(200,{"content-type":"text/javascript; charset=utf-8"});response.end(attachment.script);return;}
            result = attachment.viewOwner.read(request.headers, { schemaVersion: "pansphaira.workspace-context/verify/v1", tabId: request.headers["x-pan548-tab-id"], contextHandle: request.headers["x-pan546-context"] });
          } else {
            if (request.headers.origin !== origin) return reply(response, 403, "HOSTED_CSRF_DENIED");
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 8192) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
            check(); const suffix = match[2].slice("/workspace/module-view".length);
            result = suffix === "/catalog" ? attachment.dataCatalog.metadata(request.headers, body) : suffix === "/data" ? attachment.dataCatalog.read(request.headers, body) : attachment.viewOwner[suffix === "/undo-preview" ? "previewUndo" : suffix === "/confirm" ? "confirm" : suffix === "/cancel" ? "cancel" : "preview"](request.headers, body);
          }
          check(); response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        if (match[2]?.startsWith("/workspace/context-selection")) {
          const workspace = product.workspaceDocument, owner = product.workspaceContextSelection;
          if (!owner) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          const check = () => { product.sessions.authenticate(request.headers); if (workspace !== product.workspaceDocument || owner !== product.workspaceContextSelection) throw new Error("CONTEXT_ATTACHMENT_RETIRED"); };
          check(); let result;
          if (request.method === "GET") {
            if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            result = owner.snapshot(request.headers);
          } else {
            if (request.headers.origin !== origin) return reply(response, 403, "HOSTED_CSRF_DENIED");
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 4096) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
            check(); const suffix = match[2].slice("/workspace/context-selection".length);
            if(suffix==='/surface-return-v1'){if(!product.workspaceSurfacesV2)return reply(response,404,'HOSTED_ROUTE_DENIED');exactData(body,[],'SURFACE_RETURN_INPUT_DENIED');result=owner.returnSurfaceContextToV1(request.headers);}else result = owner[suffix === "/tab" ? "bootstrap" : suffix === "/verify" ? "verify" : suffix === "/retire" ? "retire" : "claim"](request.headers, body);
          }
          check(); response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        if (match[2] === "/workspace/analysis") {
          const workspace = product.workspaceDocument, adapter = product.workspaceAnalysis; if (!adapter) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          const checkAnalysisContext = () => {
            if (product.workspaceDocument !== workspace || product.workspaceAnalysis !== adapter) throw new Error("ANALYSIS_ATTACHMENT_RETIRED_DENIED");
            product.sessions.authenticate(request.headers);
            const pair = request.headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
            if (request.headers["x-pan549-context"] !== "session:" + hash(pair)) throw new Error("HOSTED_SESSION_DENIED");
            if (request.headers.origin !== origin) throw new Error("HOSTED_CSRF_DENIED");
          };
          checkAnalysisContext();
          if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
          const chunks = []; let bytes = 0;
          for await (const chunk of request) { bytes += chunk.length; if (bytes > 4096) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
          let selector; try { selector = validateWorkspaceAnalysisReadV1(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
          catch { return reply(response, 400, "ANALYSIS_READ_REQUEST_DENIED"); }
          checkAnalysisContext(); const value = await adapter.read(request.headers, selector); checkAnalysisContext();
          const b = product.sessions.binding;
          const result = await verifyWorkspaceAnalysisReadResultV1(value, { origin: b.origin, tenantId: b.tenantId, instanceId: b.instanceId, generation: b.generation, identityDigest: b.identityDigest }, selector);
          checkAnalysisContext();
          // Read-only POST supplies a bounded selector, not an effect. Never renew
          // cookies here: delayed results cannot resurrect a retired session.
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        if (match[2]?.startsWith("/workspace/notifications")) {
          const adapter = product.workspaceNotifications;
          if (!adapter) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          const checkNotificationContext = () => {
            const principal = product.sessions.authenticate(request.headers);
            const pair = request.headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
            if (request.headers["x-pan544-context"] !== "session:" + hash(pair)) throw new Error("HOSTED_SESSION_DENIED");
            if (request.method === "POST" && request.headers.origin !== origin) throw new Error("HOSTED_CSRF_DENIED");
            return principal;
          };
          const principal = checkNotificationContext(); let result;
          if (request.method === "GET") {
            if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            result = validateWorkspaceNotificationsFeedV1(adapter.feed(request.headers), principal.tenantId);
          } else {
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 8192) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
            checkNotificationContext();
            if (match[2] === "/workspace/notifications/preferences") {
              result = validateWorkspaceNotificationPreferencesV1(adapter.savePreferences(request.headers, validateWorkspaceNotificationPreferencesWriteV1(body)));
            } else {
              const op = match[2] === "/workspace/notifications/open" ? "open" : match[2] === "/workspace/notifications/read" ? "mark-read" : "reconcile-read";
              const command = validateWorkspaceNotificationSelectorV1(body, op);
              result = adapter[op === "open" ? "open" : op === "mark-read" ? "markRead" : "reconcileRead"](request.headers, command);
              if (op === "open") {
                exactData(result, ["schemaVersion", "outcome", "eventId", "eventRevision", "target", "invoice", "taskIdentityDigest", "taskState", "executionAuthorityGranted"], "NOTIFICATION_CONTRACT_DENIED");
                exactData(result.target, ["pluginId", "routeId", "params"], "NOTIFICATION_CONTRACT_DENIED"); exactData(result.target.params, ["objectId", "revision"], "NOTIFICATION_CONTRACT_DENIED");
                const invoice = validateBrowserErvReadV1(result.invoice);
                if (result.schemaVersion !== "pansphaira.workspace-notifications/open-readback/v1" || result.outcome !== "TARGET_READ_CONFIRMED" || result.target.pluginId !== "pan.erv" || result.target.routeId !== "pan.erv.route" || invoice.tenantId !== principal.tenantId || invoice.invoiceId !== result.target.params.objectId || invoice.revision !== result.target.params.revision || result.taskState !== "PENDING_LOCAL_EVIDENCE_APPROVAL" || !/^[a-f0-9]{64}$/.test(result.taskIdentityDigest)) throw new Error("NOTIFICATION_CONTRACT_DENIED");
              } else {
                exactData(result, ["schemaVersion", "outcome", "eventId", "eventRevision", "read", "newTaskEffect", "executionAuthorityGranted"], "NOTIFICATION_CONTRACT_DENIED");
                const reconciliation = op === "reconcile-read";
                if (result.schemaVersion !== "pansphaira.workspace-notifications/" + (reconciliation ? "read-reconciliation" : "mark-readback") + "/v1" || !(reconciliation ? ["READ_CONFIRMED", "NOT_RECORDED"] : ["READ_CONFIRMED", "ALREADY_READ_CONFIRMED"]).includes(result.outcome) || result.read !== (result.outcome !== "NOT_RECORDED") || result.newTaskEffect !== false) throw new Error("NOTIFICATION_CONTRACT_DENIED");
              }
              if (result.eventId !== command.eventId || result.eventRevision !== command.eventRevision || result.executionAuthorityGranted !== false) throw new Error("NOTIFICATION_CONTRACT_DENIED");
            }
          }
          checkNotificationContext();
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        if(match[2]==='/workspace/configuration-editor/app.js'){
          const attachment=product.workspaceConfiguration;if(!attachment?.script)return reply(response,404,'HOSTED_ROUTE_DENIED');if(request.method!=='GET')return reply(response,405,'HOSTED_ROUTE_DENIED');if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');product.sessions.authenticate(request.headers);response.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});response.end(attachment.script);return;
        }
        if(match[2]==='/workspace/configuration-transfer'){
          const attachment=product.workspaceConfiguration;if(!attachment?.transfer)return reply(response,404,'HOSTED_ROUTE_DENIED');let command=null;
          const authenticate=()=>{const principal=product.sessions.authenticate(request.headers);if(attachment!==product.workspaceConfiguration)throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');if(request.method==='POST'){const pair=request.headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='));if(request.headers.origin!==origin||request.headers['x-pan563-context']!=='session:'+hash(pair))throw Error('HOSTED_CSRF_DENIED');}return principal;};authenticate();
          if(request.method==='POST'){if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}try{command=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}}
          else if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');
          if(request.method==='POST'&&command===null)return reply(response,400,'CONFIGURATION_TRANSFER_COMMAND_DENIED');const result=attachment.transfer(authenticate(),command);authenticate();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]==='/workspace/configuration-application'){
          const workspace=product.workspaceDocument,contextOwner=product.workspaceContextSelection,source=product.configurationApplication;if(!source||!contextOwner)return reply(response,404,'HOSTED_ROUTE_DENIED');
          if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}let input;try{input=validateConfigurationApplicationRequestV1(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{return reply(response,400,'APPLICATION_SCHEMA_DENIED');}
          const principal=product.sessions.authenticate(request.headers);const check=()=>{const actual=product.sessions.authenticate(request.headers);if(actual.role!=='reviewer'||actual.subjectId!==principal.subjectId||workspace!==product.workspaceDocument||source!==product.configurationApplication||contextOwner!==product.workspaceContextSelection)throw Error('APPLICATION_PRINCIPAL_DENIED');const c=contextOwner.verify(request.headers,input.context);if(input.operation==='READ'&&c.moduleId==='pan.erv')return;if(c.moduleId!=='pan.configuration'||c.primaryObject!==null)throw Error('APPLICATION_CONTEXT_DENIED');};check();const context=contextOwner.verify(request.headers,input.context);if(!['READ','PREPARE','RECONCILE'].includes(input.operation))product.sessions.authorizeMutation(request.headers);const value=await source.call(principal,input,context,check);check();const result=validateConfigurationApplicationReadbackV1({...value,mutationCsrf:product.sessions.workspaceMutationCsrf(request.headers)});response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        if(match[2]==='/workspace/configuration-goals'){
          const attachment=product.workspaceConfiguration;if(!attachment?.goals)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const authenticate=()=>{const principal=product.sessions.authenticate(request.headers);if(attachment!==product.workspaceConfiguration)throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');if(request.method==='POST'){const pair=request.headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='));if(request.headers.origin!==origin||request.headers['x-pan563-context']!=='session:'+hash(pair))throw Error('HOSTED_CSRF_DENIED');}return principal;};authenticate();let command=null;
          if(request.method==='POST'){if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}try{command=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}if(command===null)return reply(response,400,'CONFIGURATION_GOAL_SCHEMA_DENIED');}
          else if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');
          const result=attachment.goals(authenticate(),command);authenticate();if(result?.schemaVersion!=='pansphaira.agent-configuration/goal-readback/v1'||result.activationAuthorized!==false)return reply(response,503,'HOSTED_CONFIGURATION_READBACK_DENIED');response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(result)+'\n');return;
        }
        // Original #567: proposal-only onboarding on the SAME configuration
        // attachment, session and CSRF context. POST-only: propose asks for one
        // bounded closed proposal (the draft is never touched), confirm applies
        // the explicitly accepted subset as a versioned answers delta through
        // the existing draft store CAS. Errors retain the same draft.
        if(match[2]==='/workspace/configuration-proposal'){
          const attachment=product.workspaceConfiguration;if(!attachment?.proposal)return reply(response,404,'HOSTED_ROUTE_DENIED');
          const authenticate=()=>{const principal=product.sessions.authenticate(request.headers);if(attachment!==product.workspaceConfiguration)throw Error('HOSTED_CONFIGURATION_OWNER_DENIED');const pair=request.headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='));if(request.headers.origin!==origin||request.headers['x-pan563-context']!=='session:'+hash(pair))throw Error('HOSTED_CSRF_DENIED');return principal;};authenticate();
          if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}
          let command;try{command=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return reply(response,400,'HOSTED_BODY_DENIED');}if(command===null||typeof command!=='object')return reply(response,400,'PROPOSAL_REQUEST_DENIED');
          const result=await attachment.proposal(authenticate(),{...request.headers,'x-pan565-session':'session:'+hash(request.headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'=')))},command);authenticate();
          if(result?.schemaVersion!=='pansphaira.agent-configuration/proposal-readback/v1'||result.activationAuthorized!==false||result.draftRetained!==true)return reply(response,503,'HOSTED_CONFIGURATION_READBACK_DENIED');
          response.writeHead(200,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});response.end(JSON.stringify(result)+'\n');return;
        }
        if (match[2] === "/workspace/configuration") {
          if (!product.workspaceConfiguration) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          const authenticateDraftWrite = () => {
            const principal = product.sessions.authenticate(request.headers);
            const pair = request.headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
            if (request.headers.origin !== origin || request.headers["x-pan563-context"] !== "session:" + hash(pair)) throw new Error("HOSTED_CSRF_DENIED");
            return principal;
          };
          let result;
          if (request.method === "POST") {
            authenticateDraftWrite();
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 8192) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
            result = product.workspaceConfiguration.save(body, authenticateDraftWrite());
          } else {
            if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            result = product.workspaceConfiguration.read(product.sessions.authenticate(request.headers));
          }
          product.sessions.authenticate(request.headers);
          if (result?.schemaVersion !== "pansphaira.agent-configuration/readback/v1" || result.activationAuthorized !== false) return reply(response, 503, "HOSTED_CONFIGURATION_READBACK_DENIED");
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        if(match[2]==='/workspace/appearance'||match[2]==='/workspace/appearance/app.js'||match[2]==='/workspace/appearance/style.css'){
          const workspace=product.workspaceDocument,adapter=workspace.appearanceV1;if(!adapter)return reply(response,404,'HOSTED_ROUTE_DENIED');
          if(request.url.includes('?'))return reply(response,404,'HOSTED_ROUTE_DENIED');
          const check=()=>{const principal=product.sessions.authenticate(request.headers);if(product.workspaceDocument!==workspace||workspace.appearanceV1!==adapter)throw Error('APPEARANCE_SESSION_DENIED');return principal;};check();
          if(match[2]!=='/workspace/appearance'){if(request.method!=='GET')return reply(response,404,'HOSTED_ROUTE_DENIED');if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');const css=match[2].endsWith('style.css');response.writeHead(200,{'content-type':(css?'text/css':'text/javascript')+'; charset=utf-8'});response.end(css?adapter.style:adapter.script);return;}
          const sessionPair=request.headers.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'=')),expected=request.headers['x-pan543-session'];
          if((request.method==='POST'||expected!==undefined)&&expected!=='session:'+hash(sessionPair))return reply(response,401,'HOSTED_SESSION_DENIED');
          let result;
          if(request.method==='POST'){
            if(request.headers.origin!==origin)return reply(response,403,'HOSTED_CSRF_DENIED');if(request.headers['content-type']!=='application/json'||request.headers['content-encoding']!==undefined)return reply(response,400,'HOSTED_BODY_DENIED');
            const chunks=[];let bytes=0;for await(const chunk of request){bytes+=chunk.length;if(bytes>8192)return reply(response,413,'HOSTED_BODY_DENIED');chunks.push(chunk);}
            let command;try{command=validateWorkspaceAppearanceWriteV1(JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{return reply(response,400,'APPEARANCE_SCHEMA_DENIED');}
            const principal=check();result=adapter.store.writeAppearance(principal,command,()=>{const fresh=check();return ['tenantId','subjectId','instanceId','generation'].every(k=>fresh[k]===principal[k]);});
          }else{if(request.headers['transfer-encoding']!==undefined||request.headers['content-length']!==undefined&&request.headers['content-length']!=='0')return reply(response,400,'HOSTED_BODY_DENIED');result=adapter.store.readAppearance(check());}
          check();response.writeHead(200,{'content-type':'application/json; charset=utf-8'});response.end(JSON.stringify(validateWorkspaceAppearanceReadV1(result))+'\n');return;
        }
        if (match[2] === "/workspace/profile") {
          const adapter = product.workspaceDocument.profilesV1;
          if (!adapter) return reply(response, 404, "HOSTED_ROUTE_DENIED");
          let result;
          const sessionPair = request.headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
          const expectedSession = request.headers["x-pan543-session"];
          if ((request.method === "POST" || expectedSession !== undefined) && expectedSession !== "session:" + hash(sessionPair)) return reply(response, 401, "HOSTED_SESSION_DENIED");
          if (request.method === "POST") {
            // Personal presentation is not reviewer-only business mutation.
            // Strict origin + JSON/no encoding is the existing own-session guard.
            if (request.headers.origin !== origin) return reply(response, 403, "HOSTED_CSRF_DENIED");
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 8192) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let command;
            try { command = validateBrowserProfileWriteV1(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch { return reply(response, 400, "PROFILE_SCHEMA_DENIED"); }
            const principal = product.sessions.authenticate(request.headers);
            result = adapter.write(command, principal);
          } else {
            if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            result = adapter.read(product.sessions.authenticate(request.headers));
          }
          // Contract is synchronous: identity is checked immediately before CAS.
          product.sessions.authenticate(request.headers);
          const target = validateBrowserProfileReadV1(result);
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(target) + "\n"); return;
        }
        if ((request.headers["content-length"] !== undefined && request.headers["content-length"] !== "0") || request.headers["transfer-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
        if (match[2] === "/workspace/logout") {
          ownedSessionRevocations.get(product.sessions)(request.headers);
          response.setHeader("set-cookie", cookieName + "=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify({ outcome: "LOGGED_OUT" }) + "\n"); return;
        }
        // JSON reads do not re-emit a session cookie: a delayed retired read
        // must not overwrite a replacement session's HttpOnly cookie.
        if (match[2] === "/workspace/context") {
          const pair = request.headers.cookie.split(";").map(v => v.trim()).find(v => v.startsWith(cookieName + "="));
          const context = { schemaVersion: "pansphaira.browser-context/v1", tenantId: product.sessions.binding.tenantId, sessionId: "session:" + hash(pair), objectId: null, revision: 1 };
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(context) + "\n"); return;
        }
        if (match[2] === "/workspace/erv") {
          const params = new URL(request.url, origin).searchParams;
          if ([...params.keys()].some(k => !["objectId", "revision"].includes(k)) || params.getAll("objectId").length > 1 || params.getAll("revision").length > 1) return reply(response, 400, "HOSTED_WORKSPACE_QUERY_DENIED");
          const revision = params.get("revision");
          if (revision !== null && !/^[1-9][0-9]{0,8}$/.test(revision)) return reply(response, 400, "HOSTED_WORKSPACE_QUERY_DENIED");
          const principal = product.sessions.authenticate(request.headers);
          const result = await product.workspaceDocument.readErv({ objectId: params.get("objectId") ?? "AP-PAN516-MATCHED-01", expectedRevision: revision === null ? null : Number(revision) }, principal);
          product.sessions.authenticate(request.headers);
          if (!result || result.schemaVersion !== "pansphaira.browser-erv-read/v1" || result.tenantId !== principal.tenantId || result.readOnly !== true || result.bookingAuthorityGranted !== false || result.paymentOrderAuthorized !== false) return reply(response, 503, "HOSTED_WORKSPACE_READBACK_DENIED");
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        response.setHeader("set-cookie", product.sessions.responseCookie(request.headers));
        const restrictedFrameOrigin=product.workspaceDisplayV1?await product.workspaceDisplayV1.ingress.ready:null;
        response.setHeader("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"+(restrictedFrameOrigin?'; frame-src '+restrictedFrameOrigin:''));
        const key = match[2] === "/workspace/app.js" ? "script" : match[2] === "/workspace/style.css" ? "style" : "html";
        const type = key === "script" ? "text/javascript" : key === "style" ? "text/css" : "text/html";
        response.writeHead(200, { "content-type": type + "; charset=utf-8" }); response.end(product.workspaceDocument[key]); return;
      }
      if (match[2]?.startsWith("/guided")) {
        if (!product.guidedDocument) return reply(response, 404, "HOSTED_ROUTE_DENIED");
        response.setHeader("set-cookie", product.sessions.responseCookie(request.headers));
        if (match[2] === "/guided/status" || match[2] === "/guided/command") {
          let result;
          if (request.method === "POST") {
            product.sessions.authorizeMutation(request.headers);
            if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
            const chunks = []; let bytes = 0;
            for await (const chunk of request) { bytes += chunk.length; if (bytes > 4096) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
            const principal = product.sessions.authorizeMutation(request.headers);
            result = await product.guidedDocument.journey.command(body, principal);
          } else result = product.guidedDocument.journey.readback();
          response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(result) + "\n"); return;
        }
        response.setHeader("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
        const key = match[2] === "/guided/app.js" ? "script" : match[2] === "/guided/style.css" ? "style" : "html";
        const type = key === "script" ? "text/javascript" : key === "style" ? "text/css" : "text/html";
        response.writeHead(200, { "content-type": type + "; charset=utf-8" }); response.end(product.guidedDocument[key]); return;
      }
      if (!match[2]) {
        response.setHeader("set-cookie", product.sessions.responseCookie(request.headers));
        response.writeHead(303, { location: "/t/" + match[1] + "/api/status" }); response.end();
        return;
      }
      if (request.method === "POST") {
        product.sessions.authorizeMutation(request.headers);
        if (request.headers["content-type"] !== "application/json" || request.headers["content-encoding"] !== undefined) return reply(response, 400, "HOSTED_BODY_DENIED");
        const chunks = []; let bytes = 0;
        for await (const chunk of request) { bytes += chunk.length; if (bytes > 4096) return reply(response, 413, "HOSTED_BODY_DENIED"); chunks.push(chunk); }
        let body;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); exactData(body, ["question"], "HOSTED_BODY_DENIED"); }
        catch { return reply(response, 400, "HOSTED_BODY_DENIED"); }
        if (typeof body.question !== "string" || body.question.length < 1 || Buffer.byteLength(body.question) > 2048) return reply(response, 400, "HOSTED_BODY_DENIED");
        product.sessions.authorizeMutation(request.headers);
        response.setHeader("set-cookie", product.sessions.responseCookie(request.headers));
        const answer = product.coordinator.ask(body.question);
        response.writeHead(200, { "content-type": "application/json; charset=utf-8" }); response.end(JSON.stringify(answer) + "\n");
        return;
      }
      response.setHeader("set-cookie", product.sessions.responseCookie(request.headers));
      request.url = match[2];
      await product.handler(request, response);
    } catch (error) {
      if (response.headersSent) { response.destroy(); return; }
      const code = error instanceof Error ? error.message : "HOSTED_AUTH_UNAVAILABLE";
      if(code.startsWith('MAILLOCAL_')){const status=code.includes('CAPACITY')?429:code.includes('EXPIRED')||code.includes('DELETED')?410:code.includes('STALE')||code.includes('UNCONFIRMED')||code.includes('CONFLICT')||code.includes('RETIRED')?409:code.includes('CONTEXT_SCOPE')||code.includes('READ_GRANT_DENIED')||code.includes('DRAFT_SCOPE')?403:400;return reply(response,status,code);}
      if(code==='CONTEXT_PRIVACY_REVOKED'&&request.url?.includes('/workspace/mail-local/'))return reply(response,403,code);
      if(['ADMIN_SCHEMA_DENIED','ADMIN_SOURCE_OWNER_DENIED'].includes(code))return reply(response,400,code);
      if(['ADMIN_SOURCE_STALE','ADMIN_ATTACHMENT_RETIRED'].includes(code))return reply(response,409,code);
      if(['ADMIN_ROLE_DENIED','ADMIN_CONTEXT_DENIED'].includes(code))return reply(response,403,code);
      if(['KNOWLEDGE_SCHEMA_DENIED','KNOWLEDGE_SELECTOR_DENIED'].includes(code))return reply(response,400,code);
      if(['KNOWLEDGE_GENERATION_STALE','KNOWLEDGE_CONTEXT_STALE','KNOWLEDGE_ATTACHMENT_RETIRED'].includes(code))return reply(response,409,code);
      if(['KNOWLEDGE_CONTEXT_DENIED','KNOWLEDGE_SOURCE_RIGHTS_DENIED'].includes(code))return reply(response,403,code);
      if(['UI_TASK_SCOPE_DENIED','UI_TASK_READER_OWNER_DENIED'].includes(code))return reply(response,403,code);
      if(['UI_TASK_READER_INPUT_DENIED','UI_TASK_ID_DENIED'].includes(code))return reply(response,400,code);
      if(['UI_TASK_READER_EPOCH_STALE','UI_TASK_OWNER_REPLACED','UI_TASK_OWNER_CLOSED','UI_TASK_READER_CLOSED','UI_TASK_BUDGET_CUSTODY_DENIED','UI_TASK_BUDGET_TASK_STATE_CONFLICT','UI_TASK_BUDGET_BINDING_DENIED','UI_TASK_BUDGET_TASK_BYTES_DENIED','UI_TASK_BUDGET_TASK_SCHEMA_DENIED','UI_TASK_BUDGET_EPOCH_DENIED'].includes(code))return reply(response,409,code);
      if(code==='RESOURCE_BUDGET_EXHAUSTED_DENIED')return reply(response,429,code);
      if(code.startsWith('SURFACE_')){
        const status=code.includes('SCOPE')||code.includes('PROOF')||['SURFACE_TARGET_DENIED','SURFACE_RECONNECT_DENIED'].includes(code)?403:code==='SURFACE_TARGET_UNKNOWN'?404:code.includes('CAPACITY')||code.includes('BACKPRESSURE')||code.includes('BUDGET')?429:code.includes('STALE')||code.includes('CONFLICT')||code.includes('RETIRED')||code.includes('UNCONFIRMED')||['SURFACE_RECONNECT_REQUIRED','SURFACE_OWNER_CLOSED'].includes(code)?409:400;
        return reply(response,status,code);
      }
      if(code.startsWith('INVOCATION_')){const status=code.includes('EXPIRED')||code.includes('DEADLINE')?410:code.includes('CAPACITY')?429:code.includes('STALE')||code.includes('ATTEMPT')||code.includes('ALREADY')?409:code.includes('SCOPE')||code.includes('ADMISSION_REQUIRED')||code.includes('CAPABILITY')?403:400;return reply(response,status,code);}
      if(code.startsWith('MODEL_CONNECTION_')){const status=['MODEL_CONNECTION_SCOPE_DENIED','MODEL_CONNECTION_PRODUCT_CONSENT_DENIED'].includes(code)?403:['MODEL_CONNECTION_REVISION_CONFLICT','MODEL_CONNECTION_STALE_DENIED','MODEL_CONNECTION_BUSY','MODEL_CONNECTION_UNKNOWN_USAGE_RETAINED','MODEL_CONNECTION_OWNER_CLOSED'].includes(code)?409:['MODEL_CONNECTION_CAPACITY_DENIED','MODEL_CONNECTION_LIMIT_DENIED'].includes(code)?429:400;return reply(response,status,code);}
      if (["HOSTED_HEADER_AUTHORITY_DENIED", "HOSTED_ROLE_DENIED", "HOSTED_CSRF_DENIED", "GUIDED_BOUND_PRINCIPAL_DENIED"].includes(code)) reply(response, 403, code);
      else if (["NOTIFICATION_NATIVE_ROLE_DENIED", "ERV_HUMAN_NATIVE_ROLE_REQUIRED_DENIED", "ERV_HUMAN_NATIVE_ROLE_DENIED", "HUMAN_WORKSPACE_SCOPE_DENIED", "NOTIFICATION_ORIGIN_DENIED", "ERV_HUMAN_STOP_OR_REVOKE_DENIED"].includes(code)) reply(response, 403, code);
      else if (["ERV_HUMAN_PROPOSAL_REVISION_DENIED", "ERV_HUMAN_ALREADY_DECIDED_RECONCILE_REQUIRED", "ERV_HUMAN_TASK_FENCED_RECONCILE_REQUIRED", "ERV_HUMAN_TRANSITION_DENIED", "ERV_HUMAN_SEPARATE_REVIEW_REQUIRED_DENIED", "ERV_HUMAN_NATIVE_UNRESOLVED_APPROVAL_DENIED", "HUMAN_WORKSPACE_ATTACHMENT_RETIRED"].includes(code)) reply(response,409,code);
      else if (["HUMAN_WORKSPACE_COMMAND_DENIED", "ERV_HUMAN_COMMAND_SHAPE_DENIED", "ERV_HUMAN_RECONCILIATION_REQUEST_DENIED", "ERV_HUMAN_UNSUPPORTED_ACTION_DENIED"].includes(code)) reply(response,400,code);
      else if (["NOTIFICATION_OBSOLETE_TARGET_DENIED", "NOTIFICATION_PLUGIN_UNAVAILABLE_DENIED", "NOTIFICATION_PREFERENCES_REVISION_DENIED"].includes(code)) reply(response, 409, code);
      else if (code === "NOTIFICATION_EVENT_EXPIRED_DENIED") reply(response, 410, code);
      else if (code === "NOTIFICATION_CONTRACT_DENIED" || /^(NOTIFICATION_(OPEN|READ|EVENT_SELECTOR|PREFERENCES_SHAPE|READ_RECONCILIATION|ROUTE_PARAM))/.test(code)) reply(response, 400, code);
      else if (code === "CONFIGURATION_GOAL_BINDING_CHANGED") reply(response, 409, code);
      else if (code === "CONFIGURATION_REVISION_CONFLICT") reply(response, 409, code);
      else if (code === "CONFIGURATION_OWNERSHIP_DENIED") reply(response, 403, code);
      else if (code.startsWith("CONFIGURATION_") && !["CONFIGURATION_STORE_CLOSED", "CONFIGURATION_POLICY_CHANGED_REJECT_REQUIRES_RECONFIRMATION"].includes(code)) reply(response, 400, code);
      else if (code === "CONFIGURATION_POLICY_CHANGED_REJECT_REQUIRES_RECONFIRMATION") reply(response, 409, code);
      else if (code === "GUIDED_COMMAND_DENIED") reply(response, 400, code);
      else if (["GUIDED_RETRY_CONFLICT_DENIED", "GUIDED_STARTER_NOT_IDLE_DENIED", "GUIDED_OUTCOME_UNKNOWN_RETAINED", "GUIDED_OWNER_CLOSED"].includes(code)) reply(response, 409, code);
      else if (['HOSTED_BOOTSTRAP_ALREADY_INITIALIZED','HOSTED_BOOTSTRAP_PROOF_PENDING','HOSTED_BOOTSTRAP_BUSY','HOSTED_BOOTSTRAP_RESUME_CONSUMED','HOSTED_BOOTSTRAP_ATTACHMENT_RETIRED'].includes(code)) reply(response,409,code);
      else if (code==='HOSTED_BOOTSTRAP_PROOF_EXPIRED') reply(response,410,code);
      else if (['HOSTED_BOOTSTRAP_OWNER_DENIED','HOSTED_BOOTSTRAP_ORIGIN_DENIED','HOSTED_BOOTSTRAP_INSTANCE_DENIED','HOSTED_BOOTSTRAP_PROOF_DENIED','HOSTED_BOOTSTRAP_RESUME_NOT_INITIALIZED'].includes(code)) reply(response,403,code);
      else if (code==='HOSTED_BOOTSTRAP_SCHEMA_DENIED'||code==='BOOTSTRAP_CONTRACT_DENIED') reply(response,400,code);
      else if(['APPLICATION_PRINCIPAL_DENIED','APPLICATION_CONTEXT_DENIED','APPLICATION_OWNER_DENIED'].includes(code))reply(response,403,code);
      else if(['APPLICATION_SCHEMA_DENIED','APPLICATION_CONFIRMATION_DENIED','APPLICATION_OPERATION_DENIED','APPLICATION_READBACK_DENIED'].includes(code))reply(response,400,code);
      else if(/^APPLICATION_/.test(code))reply(response,409,code);
      else if (code === "HOSTED_SESSION_DENIED") reply(response, 401, code);
      else if (["PROFILE_SCHEMA_DENIED", "PROFILE_CONTRIBUTION_DENIED"].includes(code)) reply(response, 400, code);
      else if(code==='APPEARANCE_SCHEMA_DENIED')reply(response,400,code);
      else if(code==='APPEARANCE_REVISION_CONFLICT')reply(response,409,code);
      else if(code==='APPEARANCE_SESSION_DENIED')reply(response,401,code);
      else if (code === "PROFILE_REVISION_CONFLICT") reply(response, 409, code);
      else if (code === "ERV_OBJECT_REVISION_STALE") reply(response, 409, code);
      else if (["VIEW_REVISION_CONFLICT", "VIEW_CANDIDATE_STALE", "VIEW_CANDIDATE_MODIFIED_DENIED", "VIEW_ATTACHMENT_RETIRED", "DATA_NATIVE_REVISION_STALE", "DATA_NATIVE_SOURCE_CONFLICT"].includes(code)) reply(response, 409, code);
      else if (code === "VIEW_CANDIDATE_EXPIRED_OR_CONSUMED") reply(response, 410, code);
      else if (["DATA_FIELD_DENIED", "DATA_NATIVE_OBJECT_REQUIRED", "VIEW_NATIVE_CONTEXT_DENIED"].includes(code)) reply(response, 403, code);
      else if (/^(?:VIEW_(?:SCHEMA|CATALOG|BINDING|UNIT|MANDATORY|INSTANCE|POSITION|CONFIRMATION|CANDIDATE_COMMAND|PREVIEW_COMMAND|UNDO_REVISION)|DATA_QUERY(?:_BUDGET)?)_DENIED$/.test(code)) reply(response, 400, code);
      else if (["ANALYSIS_NATIVE_REVISION_STALE", "ANALYSIS_RESULT_REVISION_STALE", "ANALYSIS_RESULT_CUTOFF_STALE", "ANALYSIS_ATTACHMENT_RETIRED_DENIED"].includes(code)) reply(response, 409, code);
      else if (["ANALYSIS_OBJECT_BINDING_DENIED", "ANALYSIS_ORIGIN_OR_ROLE_DENIED", "ANALYSIS_NATIVE_BINDING_DRIFT_DENIED"].includes(code)) reply(response, 403, code);
      else if (["ANALYSIS_RESULT_CONTRACT_DENIED", "ANALYSIS_READ_REQUEST_DENIED"].includes(code)) reply(response, 400, code);
      else if (["ERV_TENANT_BINDING_DENIED", "ERV_OBJECT_BINDING_DENIED"].includes(code)) reply(response, 403, code);
      else if(['NAV_INPUT_DENIED','NAV_QUERY_DENIED','NAV_HANDLE_DENIED','NAV_RENDER_RECEIPT_DENIED'].includes(code))reply(response,400,code);
      else if(['NAV_OWNER_CLOSED','NAV_ATTACHMENT_RETIRED','NAV_TARGET_STALE_DENIED','NAV_TARGET_CONSUMED_DENIED','NAV_REQUEST_CONSUMED_DENIED','NAV_READ_ALREADY_CONSUMED_DENIED','NAV_READ_RECEIPT_DENIED','NAV_RENDER_BINDING_DENIED'].includes(code))reply(response,409,code);
      else if(['NAV_TARGET_UNKNOWN_DENIED','NAV_REQUEST_UNKNOWN_DENIED'].includes(code))reply(response,404,code);
      else if(code==='NAV_NATIVE_ROUTE_DENIED')reply(response,403,code);
      else if(['NAV_TARGET_CAPACITY_DENIED','NAV_REQUEST_CAPACITY_DENIED'].includes(code))reply(response,429,code);
      else if(['ADMIN_APPROVAL_ROLE_DENIED'].includes(code))reply(response,403,code);
      else if(['ADMIN_APPROVAL_SOURCE_STALE','ADMIN_APPROVAL_NO_RETRY','ADMIN_APPROVAL_RECOVERY_DENIED','ADMIN_APPROVAL_PERSISTENCE_STALE','ADMIN_APPROVAL_BUSY','APPROVAL_SNAPSHOT_STALE_DENIED','OWNER_DECISION_ALREADY_FINAL_DENIED','AUTHORITY_LEASE_EXPIRED_DENIED'].includes(code))reply(response,409,code);
      else if (code === 'AGENT_INPUT_DENIED') reply(response,400,code);
      else if (code === 'AGENT_CONTEXT_DENIED' || code === 'AGENT_REAL_ROUTE_NOT_BOUND_DENIED') reply(response,403,code);
      else if (['AGENT_PLAN_STALE_DENIED','AGENT_PLAN_UNKNOWN_DENIED','AGENT_PLAN_CONSUMED_DENIED','AGENT_SELECTION_CLARIFY_REQUIRED','AGENT_ATTACHMENT_RETIRED','AGENT_OWNER_CLOSED'].includes(code)) reply(response,409,code);
      else if (code === 'AGENT_RUN_UNKNOWN_DENIED') reply(response,404,code);
      else if (code === 'VOICE_CAPTURE_DENIED') reply(response,403,code);
      else if (code === 'AGENT_STORE_CAPACITY_DENIED' || code === 'AGENT_PLAN_CAPACITY_DENIED') reply(response,429,code);
      else if (["CONTEXT_NATIVE_RIGHTS_DENIED", "CONTEXT_NATIVE_VIEW_DENIED", "CONTEXT_NATIVE_OBJECT_DENIED", "CONTEXT_NATIVE_SELECTION_DENIED", "CONTEXT_TAB_DENIED"].includes(code)) reply(response, 403, code);
      else if (["CONTEXT_REVISION_STALE", "CONTEXT_ATTACHMENT_RETIRED", "CONTEXT_TAB_CAPACITY_DENIED"].includes(code)) reply(response, 409, code);
      else if (code === "CONTEXT_LEASE_EXPIRED") reply(response, 410, code);
      else if (/^CONTEXT_(?:CLAIM|VERIFY|READBACK|SNAPSHOT|TAB_BOOTSTRAP)_DENIED$/.test(code)) reply(response, 400, code);
      else if (/^CONTEXT_(?:CHECKPOINT|PROJECTION|PRIVACY|OWNER|PROOF|JOURNAL|STREAM|EVENT|TARGET_PROOF|CORRECTION|PROVIDER_SWITCH)_[A-Z_]+$/.test(code)) {
        const status=code.includes('LEASE_EXPIRED')?410:code.includes('BUDGET')||code.includes('CAPACITY')?429:code.includes('SCOPE')||code.includes('SIGNATURE')?403:code.includes('STALE')||code.includes('CONFLICT')||code.includes('REVOKED')||code.includes('INVALIDATED')?409:400;reply(response,status,code);
      }
      else if(/^RULES_VERTICAL_[A-Z_]+$/.test(code)){const status=code.includes('SCOPE')||code.includes('OWNER')||code.includes('PROOF')?403:code.includes('CLOSED')||code.includes('CONFLICT')?409:400;reply(response,status,code);}
      else if(/^EVENT_SOURCE_/.test(code)){const status=code.includes('RESYNC')||code.includes('RETIRED')||code.includes('CLOSED')?409:code.includes('CAPACITY')?429:code.includes('SIGNATURE')||code.includes('OWNER')||code.includes('SCOPE')?403:400;reply(response,status,code);}
      else if(/^DISPLAY_/.test(code))reply(response,403,code);
      else reply(response, 503, "HOSTED_AUTH_UNAVAILABLE");
    }
  });
  const showcase = JSON.parse(readFileSync(new URL("../../examples/poc-release/showcase-v1.json", import.meta.url), "utf8"));
  const plan = buildPocGuidedDemoSetupPlanV1(showcase, expectedPocGuidedDemoTemplatesV1(), { templateId: "quick-tour" });
  for (const spec of tenantSpecs) {
    const sessions = createProtectedSessionAdapterV1({ optIn: true, origin, identity: spec.identity, stateRoot: spec.stateRoot });
    const coordinator = new PocEarlyAdminCoordinatorV1(plan, spec.productRoot, { resume: true });
    const nativeServer = createPocEarlyAdminDashboardServerV1(coordinator);
    products.set(spec.identity.tenantId, { sessions, coordinator, setupPlan: plan, identity: spec.identity, productRoot: spec.productRoot, handler: nativeServer.listeners("request")[0] });
  }
  server.maxHeadersCount = 32; server.requestTimeout = 5000; server.headersTimeout = 5000; server.keepAliveTimeout = 1000;
  server.on("upgrade", (_request, socket) => socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"));
  for (const event of ["checkContinue", "checkExpectation"]) server.on(event, (_request, response) => reply(response, 417, "HOSTED_EXPECTATION_DENIED"));
  const gateway = Object.freeze({ server, sessionAdapter(tenantId) { const product = products.get(tenantId); if (!product) throw new Error("HOSTED_TENANT_DENIED"); return product.sessions; } });
  ownedProductIngresses.set(gateway, products);ownedRestrictedDisplayFactoriesV1.set(gateway,owner=>createNativeRestrictedDisplayIngressV1({key,cert,sourceOrigin:origin,owner}));server.on('close',()=>{for(const product of products.values())product.workspaceDisplayV1?.ingress.close();});return gateway;
}
