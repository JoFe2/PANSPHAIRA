// REC-04 / PAN #703 UI surface (first slice): renders the three grant
// states distinctly by consuming classifyGrant/describeGrantForUi. Server-side
// HTML generation only -- no browser readback is claimed by this module.
// A bounded rule additionally shows its binding (revision, digest, limits,
// expiry) so a widening is visibly a different, separately activated rule.
import { classifyGrant, describeGrantForUi } from "./scoped-rule-v1.mjs";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function grantStatusView({ onceApproved = false, activeRule = false, rule = null } = {}) {
  const kind = classifyGrant({ onceApproved, activeRule });
  let detail;
  if (kind === "BOUNDED_RULE") {
    detail = "Begrenzte, widerrufbare Regel: wiederkehrende gleichartige Aktionen nur innerhalb der gebundenen Grenzen und bis Ablauf oder Widerruf.";
    if (rule) {
      detail += ` Regel ${rule.ruleId} Revision ${rule.revision}, Agent ${rule.agent}, Tenant ${rule.tenant}, Operation ${rule.operation}, Ablauf ${rule.expiresAtMs}, Digest ${rule.ruleDigest}.`;
      if (rule.limits) detail += ` Grenzen: Menge ${rule.limits.maxQuantity}, Einzelpreis ${rule.limits.maxUnitPriceMinor}, Betrag ${rule.limits.maxAmountMinor}.`;
    }
  } else if (kind === "ONCE_APPROVED") {
    detail = "Nur diese eine Aktion ist freigegeben. Keine wiederverwendbare Regel; eine Wiederholung braucht eine neue Freigabe oder eine separate Regel-Aktivierung.";
  } else {
    detail = "Keine Freigabe. Es darf keine Wirkung ausgelöst werden.";
  }
  return { kind, label: describeGrantForUi(kind), detail };
}

export function renderGrantStatusHtml(input) {
  const view = grantStatusView(input);
  return `<section data-grant-kind="${escapeHtml(view.kind)}" aria-label="Freigabestatus: ${escapeHtml(view.label)}"><h2>${escapeHtml(view.label)}</h2><p>${escapeHtml(view.detail)}</p></section>`;
}
