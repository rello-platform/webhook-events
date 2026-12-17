/**
 * Canonical Rello-emitted outbound webhook event-type registry.
 *
 * This is the single source of truth for the set of `event` strings Rello
 * stamps on outbound webhook deliveries (`WebhookDelivery.event`) and that
 * tenants may subscribe to on a `WebhookEndpoint`. It mirrors the zero-drift
 * `@rello-platform/billing-client` `WebhookEventType` pattern: producer and
 * consumers import the SAME union, so a stray event literal cannot compile.
 *
 * Provenance: byte-identical to Rello `src/lib/webhooks/webhook-events.ts`
 * `WEBHOOK_EVENTS` (origin/main `d4a870fe`) — the 28-entry `as const` array.
 * This package becomes that file's upstream; Rello's local const collapses to
 * a thin re-export of this module.
 *
 * Lifecycle partition (Platform-Identifier-Drift-Guards SPEC §3, OQ-1):
 *   - "active"   → emitted by Rello today (21).
 *   - "reserved" → subscribable but NOT emitted by any code path — the
 *     "phantom-7". Retained (a tenant may already subscribe); never deleted.
 *
 * Scope (KEYSPACE-SEED, step A): the canonical set + lifecycle metadata + a
 * runtime guard ONLY. The normalizer (`normalizeWebhookEvent`, step B) and the
 * per-app subscription map (D-K2-gated wave) are intentionally NOT here.
 */

/**
 * The canonical webhook events, in declaration order. This `as const` array is
 * the SOURCE of the `WebhookEvent` union — it stays byte-identical to the set
 * Rello shipped so the migration is behavior-neutral.
 */
export const WEBHOOK_EVENTS = [
  "lead.created",
  "lead.updated",
  "lead.deleted",
  "lead.scored",
  "lead.tag_added",
  "lead.tag_removed",
  "pipeline.stage_changed",
  "task.created",
  "task.completed",
  "journey.enrolled",
  "journey.completed",
  "journey.exited",
  "messaging.sent",
  "messaging.delivered",
  "messaging.failed",
  "messaging.inbound",
  "messaging.bounced",
  "thread.created",
  "thread.archived",
  "agent.created",
  "agent.updated",
  "agent.deactivated",
  "agent.profile_updated",
  "credits.purchase.completed",
  "rello.meeting_booked",
  "rello.meeting_completed",
  "rello.meeting_canceled",
  "rello.meeting_no_show",
  // RATE-ENGINE — the canonical tenant-agnostic market-move broadcast. Rello is
  // the SOLE publisher (AOM "Generic market-move rate.changed broadcast" row,
  // 2026-06-04). Spokes Drumbeat / Home-Scout subscribe via WebhookEndpoint
  // (Milo delivery path TBD — no `milo` key in APP_WEBHOOK_EVENTS, flagged for
  // follow-up). ONE literal — `rate.changed` — shared with the internal signal
  // type `rate.changed` in @rello-platform/signals (v0.12.0).
  "rate.changed",
  // PHONE-DISCONNECTED (CROSS-REPO-WALK-DECISIONS-260609 Q2, v0.5.0) — Rello
  // emits when a Twilio SMS delivery-status callback reports a terminal
  // delivery failure with a disconnected-class ErrorCode (30003/30005/30006).
  // Harvest-Home subscribes (APP_WEBHOOK_EVENTS["harvest-home"]) and routes the
  // event to its ReplacementClaim checkPhoneDisconnected() receiver. ONE
  // literal — `rello.lead_phone_disconnected` — shared with the internal signal
  // type of the same name in @rello-platform/signals (v0.15.0).
  "rello.lead_phone_disconnected",
  // OVEN-REFERRAL-TRACKING-REWARDS (v0.6.0) — Rello forwards the inbound
  // Home Scout referral signal to webhook subscribers when the signal router
  // receives it (`/api/signals/batch` → receiveSignal → forward). The Oven
  // subscribes (APP_WEBHOOK_EVENTS["the-oven"]) and creates a Referral row
  // from it. Delivery `data` = the signal's data verbatim + `leadId` injected
  // (the referred person's Rello Lead.id). ONE literal —
  // `home-scout.referral_submitted` — shared with the internal signal type of
  // the same name in @rello-platform/signals.
  "home-scout.referral_submitted",
  // HOMEOWNER-LIFECYCLE-REHOME P1 (v0.7.0) — Rello emits when a BUY-SIDE
  // (BUYER_REPRESENTED / DUAL_AGENCY) ClosingTransaction's CLOSING_DAY
  // milestone completes (funded/recorded), carrying the NEW property identity.
  // The Oven (HomeownerProfile repoint + value rebaseline), Open House Hub
  // (old SellerListing close), and Harvest Home (hh_market_status advance)
  // subscribe via APP_WEBHOOK_EVENTS. Delivery `data` mirrors the
  // `relloHomePurchasedDataSchema` signal data block ({relloLeadId, tenantId,
  // newPropertyAddress, newPropertyZip, purchasePrice, loanAmount|null,
  // closeDate}) + an `idempotencyKey` for consumer-side replay dedup
  // (consumer idempotency is keyed on closeDate + normalized newPropertyAddress
  // per spec DL2). ONE literal — `rello.home_purchased` — shared with the
  // internal signal type of the same name in @rello-platform/signals (v0.19.0).
  "rello.home_purchased",
  // HOMEOWNER-LIFECYCLE-REHOME "between-homes" / W1 U2b (v0.8.0) — Rello emits
  // when a SELL-SIDE ClosingTransaction's CLOSING_DAY milestone completes
  // (funded/recorded), carrying the SOLD property identity. Symmetric to
  // `rello.home_purchased` (the buy-side close); the two together close the
  // between-homes state in the Oven. ONLY The Oven subscribes — it has the
  // inbound receiver (sets HomeownerProfile.lifecycleStatus = BETWEEN_HOMES,
  // archives + suppresses the value/equity snapshot, idempotent on
  // closeDate + normalized sold address via `lastSoldKey`). Open House Hub
  // EMITS this event on its manual SellerListing→SOLD PATCH (completeness
  // path) rather than consuming it, and Harvest Home has no consumer — so
  // NEITHER subscribes (asymmetric to home_purchased, which Oven/OHH/HH all
  // consume). Delivery `data` mirrors the `relloHomeSoldDataSchema` signal
  // data block ({relloLeadId, tenantId, soldAddress, soldZip, salePrice,
  // closeDate}). ONE literal — `rello.home_sold` — shared with the internal
  // signal type of the same name in @rello-platform/signals (v0.27.0).
  "rello.home_sold",
  // RATES (v0.10.0, Platform KA prompt 1026) — PathfinderPro tells Rello that a
  // tenant's borrower-facing rates changed (a lender's own rate sheet moved:
  // tenant ingest, manual publish, or the platform-library fan-out) through
  // POST /api/v1/rates/refreshed, and Rello enqueues this event to that tenant's
  // subscribed endpoints. Home Scout subscribes: Rate Watch re-prices saved
  // scenarios. Per-tenant (unlike the national-average `rate.changed`). Delivery
  // `data` is { relloTenantId, occurredAt, seq, lenderIds[], effectiveAt } and
  // carries no rates; the receiver reads current rates itself.
  "rates.refreshed",
  // PRODUCT-DELETION (v0.11.0, Platform KA prompt 2753; contract agreed with the
  // PFP Gateway KA 2026-12-03) — Rello is the one clock for deleting a tenant's
  // Customer Data after a PathfinderPro product ends (the 30-day export window,
  // or day 37 of a failed payment). When Rello's ProductDeletion for one of the
  // PathfinderPro products executes, Rello sends this event to PathfinderPro
  // only, on the signed billing envelope its POST /api/webhooks/rello already
  // verifies. `held: true` = a deletion hold is set: record it, delete nothing;
  // Rello sends again (a new envelope, the same productDeletionId) with
  // `held: false` when the deletion executes after the hold lifts. A restore
  // before execution sends nothing. Delivery `data` is
  // `ProductDataDeletionDueData` below. PathfinderPro reports its outcome to
  // Rello's POST /api/v1/pathfinder-pro/product-data-deleted.
  "billing.product_data_deletion_due",
  // RE-6 (v0.12.0, Home Insight KA 1137, 2026-12-17) — a sponsored agent moved
  // from the loan officer's tenant to the agent's own tenant, and one of the
  // agent's own leads was copied there with a new id. Rello sends this from the
  // loan officer's tenant to Home Scout before it removes the original, so Home
  // Scout re-keys what it holds for (oldLeadId, fromTenantId) to (newLeadId,
  // toTenantId): rate alerts, saved listings and searches, sessions. Rello
  // removes the original only after every active Home Scout endpoint of that
  // tenant has taken this delivery. Delivery `data` is `LeadMovedData` below.
  "lead.moved",
] as const;

/** The canonical outbound webhook event type — byte-identical to today's 28. */
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Lifecycle of a canonical webhook event. */
export type WebhookEventLifecycle = "active" | "reserved";

/** Declarative registry row for a canonical webhook event. */
export interface WebhookEventEntry {
  readonly event: WebhookEvent;
  /**
   * "active"  — emitted by a live Rello code path.
   * "reserved" — subscribable but emitted by nothing today (the phantom-7).
   */
  readonly lifecycle: WebhookEventLifecycle;
}

/**
 * Canonical event → declarative entry, keyed by the literal union for
 * `tsc`-time per-key completeness: a missing or stray key is a compile error,
 * so the registry can never silently drift from the union.
 *
 * The 7 `lifecycle: "reserved"` rows are the phantom-7 (allowlisted, never
 * emitted). The other 21 are "active".
 */
export const EXACT_REGISTRY: Record<WebhookEvent, WebhookEventEntry> = {
  "lead.created": { event: "lead.created", lifecycle: "active" },
  "lead.updated": { event: "lead.updated", lifecycle: "active" },
  "lead.deleted": { event: "lead.deleted", lifecycle: "active" },
  "lead.scored": { event: "lead.scored", lifecycle: "reserved" },
  "lead.tag_added": { event: "lead.tag_added", lifecycle: "active" },
  "lead.tag_removed": { event: "lead.tag_removed", lifecycle: "active" },
  "pipeline.stage_changed": {
    event: "pipeline.stage_changed",
    lifecycle: "active",
  },
  "task.created": { event: "task.created", lifecycle: "reserved" },
  "task.completed": { event: "task.completed", lifecycle: "reserved" },
  "journey.enrolled": { event: "journey.enrolled", lifecycle: "active" },
  "journey.completed": { event: "journey.completed", lifecycle: "active" },
  "journey.exited": { event: "journey.exited", lifecycle: "active" },
  "messaging.sent": { event: "messaging.sent", lifecycle: "active" },
  "messaging.delivered": {
    event: "messaging.delivered",
    lifecycle: "reserved",
  },
  "messaging.failed": { event: "messaging.failed", lifecycle: "active" },
  "messaging.inbound": { event: "messaging.inbound", lifecycle: "active" },
  "messaging.bounced": { event: "messaging.bounced", lifecycle: "reserved" },
  "thread.created": { event: "thread.created", lifecycle: "reserved" },
  "thread.archived": { event: "thread.archived", lifecycle: "reserved" },
  "agent.created": { event: "agent.created", lifecycle: "active" },
  "agent.updated": { event: "agent.updated", lifecycle: "active" },
  "agent.deactivated": { event: "agent.deactivated", lifecycle: "active" },
  "agent.profile_updated": {
    event: "agent.profile_updated",
    lifecycle: "active",
  },
  "credits.purchase.completed": {
    event: "credits.purchase.completed",
    lifecycle: "active",
  },
  "rello.meeting_booked": { event: "rello.meeting_booked", lifecycle: "active" },
  "rello.meeting_completed": {
    event: "rello.meeting_completed",
    lifecycle: "active",
  },
  "rello.meeting_canceled": {
    event: "rello.meeting_canceled",
    lifecycle: "active",
  },
  "rello.meeting_no_show": {
    event: "rello.meeting_no_show",
    lifecycle: "active",
  },
  // RATE-ENGINE — Rello-emitted on SIGNIFICANT/CRITICAL rate detection
  // (src/trigger/jobs/rate-data.ts). Active from go-live (Drumbeat / Home-Scout
  // / Milo subscribe via APP_WEBHOOK_EVENTS).
  "rate.changed": { event: "rate.changed", lifecycle: "active" },
  // PHONE-DISCONNECTED (Q2) — Rello-emitted from the Twilio SMS delivery-status
  // webhook on disconnected-class delivery failure. Harvest-Home subscribes.
  "rello.lead_phone_disconnected": {
    event: "rello.lead_phone_disconnected",
    lifecycle: "active",
  },
  // OVEN-REFERRAL-TRACKING-REWARDS — Rello-emitted signal-router forward of
  // the inbound Home Scout referral signal. The Oven subscribes.
  "home-scout.referral_submitted": {
    event: "home-scout.referral_submitted",
    lifecycle: "active",
  },
  // HOMEOWNER-LIFECYCLE-REHOME — Rello-emitted at the funded/recorded BUY-SIDE
  // CLOSING_DAY milestone completion. The Oven / Open House Hub / Harvest Home
  // subscribe.
  "rello.home_purchased": {
    event: "rello.home_purchased",
    lifecycle: "active",
  },
  // HOMEOWNER-LIFECYCLE-REHOME "between-homes" — Rello-emitted at the
  // funded/recorded SELL-SIDE CLOSING_DAY milestone completion (and on OHH's
  // manual SellerListing→SOLD completeness PATCH). ONLY The Oven subscribes.
  "rello.home_sold": {
    event: "rello.home_sold",
    lifecycle: "active",
  },
  // RATES — Rello-emitted per tenant from PathfinderPro's
  // POST /api/v1/rates/refreshed. Home Scout subscribes.
  "rates.refreshed": {
    event: "rates.refreshed",
    lifecycle: "active",
  },
  // PRODUCT-DELETION — Rello-emitted to PathfinderPro only when a ProductDeletion
  // for a PathfinderPro product executes (held, then not held).
  "billing.product_data_deletion_due": {
    event: "billing.product_data_deletion_due",
    lifecycle: "active",
  },
  // RE-6 — Rello-emitted to Home Scout when an agent's own lead is copied to
  // the agent's own tenant, before the original is removed.
  "lead.moved": {
    event: "lead.moved",
    lifecycle: "active",
  },
};

/**
 * Canonical event set for O(1) runtime membership checks. Typed as
 * `ReadonlySet<string>` so callers can test arbitrary raw strings.
 */
export const CANONICAL_WEBHOOK_EVENT_SET: ReadonlySet<string> = new Set(
  WEBHOOK_EVENTS,
);

/** Runtime type guard: is `raw` one of the canonical webhook events? */
export function isCanonicalWebhookEvent(raw: string): raw is WebhookEvent {
  return CANONICAL_WEBHOOK_EVENT_SET.has(raw);
}

/**
 * Deterministic legacy → canonical fold map (Platform-Identifier-Drift-Guards
 * SPEC §3.2, step B). Each KEY is a legacy event string Rello once emitted or a
 * tenant once subscribed to; each VALUE is the canonical Rello-emitted event it
 * folds to — and every value is a member of `WEBHOOK_EVENTS` (the canonical 28),
 * so a fold can never produce a non-canonical result. This doubles as the
 * documented retirement list for the legacy forms.
 *
 * The `contact.*` keys are the MarketIntel inbound-handler set (the recon
 * under-inventoried them): the "lead not contact" platform rule means every
 * `contact.<x>` legacy form folds to its `lead.<x>` / `pipeline.<x>` canonical.
 *
 * INTENTIONALLY NOT FOLDED (not pure 1→1 canonical folds — left for later /
 * D-K2 / D-K3 waves; documented so the omission is a decision, not an oversight):
 *   - `lead.tags_changed`            → a 1→2 split into `lead.tag_added` +
 *                                      `lead.tag_removed` (OQ-2 handler rewrite,
 *                                      not a fold).
 *   - `app.activated`                → `app.<slug>.activated` — slug-dependent,
 *                                      ambiguous without publisher context.
 *   - `journey.step_executed`        → no clean canonical target.
 *   - `journey.enrollment_changed`   → no clean canonical target.
 *   - `harvesthome.lead_scored`      → `harvest-home.lead_scored` is a CROSS-SPOKE
 *                                      namespaced event (PathfinderPro inbound
 *                                      route), NOT in the canonical 28 and
 *                                      D-K2-gated; folding it here would still be
 *                                      rejected by the membership check and would
 *                                      imply cross-spoke namespace registration.
 */
export const WEBHOOK_EVENT_FOLDS: Readonly<Record<string, WebhookEvent>> = {
  "lead.stage_changed": "pipeline.stage_changed",
  "contact.created": "lead.created",
  "contact.updated": "lead.updated",
  "contact.tag_added": "lead.tag_added",
  "contact.tag_removed": "lead.tag_removed",
  "contact.stage_changed": "pipeline.stage_changed",
  "journey.enrollment_created": "journey.enrolled",
  "journey.enrollment_completed": "journey.completed",
};

/**
 * Normalize a raw event string to its canonical webhook event, or `null` if it
 * is neither canonical nor a known legacy fold.
 *
 * Resolution order (deterministic, pure):
 *   1. trim surrounding whitespace;
 *   2. if already canonical (`isCanonicalWebhookEvent`) → return it unchanged;
 *   3. else if it has a legacy fold → return the canonical target (∈ the 28);
 *   4. else → `null` (truly-invalid; callers keep their existing reject path).
 *
 * Apply at boundaries that read a tenant- or wire-supplied event string (e.g.
 * the subscription-create endpoint): fold-if-legacy, then membership-check, so
 * a legacy subscription input stores its canonical form instead of 400ing while
 * genuine garbage still fails.
 */
export function normalizeWebhookEvent(raw: string): WebhookEvent | null {
  const trimmed = raw.trim();
  if (isCanonicalWebhookEvent(trimmed)) {
    return trimmed;
  }
  return WEBHOOK_EVENT_FOLDS[trimmed] ?? null;
}

// ---------------------------------------------------------------------------
// billing.product_data_deletion_due — the delivery body (v0.11.0)
// ---------------------------------------------------------------------------

/** The event literal, typed as a canonical event. */
export const PRODUCT_DATA_DELETION_DUE_EVENT = "billing.product_data_deletion_due" as const satisfies WebhookEvent;

/** The products whose data lives in PathfinderPro: the main plan and its two add-ons. */
export const PRODUCT_DATA_DELETION_PRODUCTS = ["pathfinder-pro", "check-your-rate", "refi-radar"] as const;
export type ProductDataDeletionProduct = (typeof PRODUCT_DATA_DELETION_PRODUCTS)[number];

/**
 * The `data` of a `billing.product_data_deletion_due` delivery. The envelope
 * around it is the billing one: `{ id, type, tenantId, occurredAt, data }`;
 * `id` is new on every send, `productDeletionId` is the same on both sends.
 */
export interface ProductDataDeletionDueData {
  /** Rello's tenant id (PathfinderPro keys its tenants by it). */
  tenantId: string;
  /** The product whose data is due for deletion. */
  product: ProductDataDeletionProduct;
  /** Why: "export_window_end" or "failed_payment_day_37" today. */
  reason: string;
  /** When the deletion became due (ISO 8601). */
  dueAt: string;
  /** Rello's ProductDeletion id: PathfinderPro's idempotency key, and the id it reports back with. */
  productDeletionId: string;
  /** Products the tenant still holds whose data PathfinderPro must keep (empty when none). */
  keepForProducts: string[];
  /** True while a deletion hold is set: record the deletion as held and delete nothing. */
  held: boolean;
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim() !== "";
}

/**
 * The body, or `null` when it is not the agreed shape (an unknown product, a
 * missing or wrong-typed field, an unparseable dueAt). A receiver ignores a
 * `null` with a log and deletes nothing: an unreadable body is never read as
 * "delete everything". Keys outside the shape are dropped.
 */
export function parseProductDataDeletionDueData(raw: unknown): ProductDataDeletionDueData | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!nonEmptyString(r.tenantId) || !nonEmptyString(r.reason) || !nonEmptyString(r.productDeletionId)) return null;
  if (typeof r.product !== "string" || !(PRODUCT_DATA_DELETION_PRODUCTS as readonly string[]).includes(r.product)) return null;
  if (!nonEmptyString(r.dueAt) || Number.isNaN(Date.parse(r.dueAt))) return null;
  if (typeof r.held !== "boolean") return null;
  if (!Array.isArray(r.keepForProducts) || !r.keepForProducts.every(nonEmptyString)) return null;
  return {
    tenantId: r.tenantId,
    product: r.product as ProductDataDeletionProduct,
    reason: r.reason,
    dueAt: r.dueAt,
    productDeletionId: r.productDeletionId,
    keepForProducts: [...(r.keepForProducts as string[])],
    held: r.held,
  };
}

// ---------------------------------------------------------------------------
// lead.moved — the delivery body (v0.12.0, RE-6)
// ---------------------------------------------------------------------------

/** The event literal, typed as a canonical event. */
export const LEAD_MOVED_EVENT = "lead.moved" as const satisfies WebhookEvent;

/**
 * The `data` of a `lead.moved` delivery. Sent on the loan officer's tenant
 * (`fromTenantId`) endpoint. The same person now has a new lead id in another
 * tenant; the old id is removed from Rello after this delivery is taken.
 */
export interface LeadMovedData {
  /** The lead id in the loan officer's tenant, which Rello removes next. */
  oldLeadId: string;
  /** The copy's lead id in the agent's tenant. */
  newLeadId: string;
  /** The loan officer's tenant (where the endpoint is). */
  fromTenantId: string;
  /** The agent's own tenant. */
  toTenantId: string;
  /** Rello's HomeInsightSponsorship id: one move, the receiver's grouping key. */
  sponsorshipId: string;
  /** When the move committed (ISO 8601). */
  movedAt: string;
}

/**
 * The body, or `null` when it is not the agreed shape (a missing, empty or
 * wrong-typed field, an unparseable movedAt, the same tenant or the same lead
 * on both sides). A receiver ignores a `null` with a log and re-keys nothing.
 * Keys outside the shape are dropped.
 */
export function parseLeadMovedData(raw: unknown): LeadMovedData | null {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!nonEmptyString(r.oldLeadId) || !nonEmptyString(r.newLeadId)) return null;
  if (!nonEmptyString(r.fromTenantId) || !nonEmptyString(r.toTenantId) || !nonEmptyString(r.sponsorshipId)) return null;
  if (!nonEmptyString(r.movedAt) || Number.isNaN(Date.parse(r.movedAt))) return null;
  if (r.oldLeadId === r.newLeadId || r.fromTenantId === r.toTenantId) return null;
  return {
    oldLeadId: r.oldLeadId,
    newLeadId: r.newLeadId,
    fromTenantId: r.fromTenantId,
    toTenantId: r.toTenantId,
    sponsorshipId: r.sponsorshipId,
    movedAt: r.movedAt,
  };
}
