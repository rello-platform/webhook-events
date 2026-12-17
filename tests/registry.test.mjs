import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  WEBHOOK_EVENTS,
  EXACT_REGISTRY,
  CANONICAL_WEBHOOK_EVENT_SET,
  isCanonicalWebhookEvent,
  WEBHOOK_EVENT_FOLDS,
  normalizeWebhookEvent,
  PRODUCT_DATA_DELETION_DUE_EVENT,
  PRODUCT_DATA_DELETION_PRODUCTS,
  parseProductDataDeletionDueData,
  LEAD_MOVED_EVENT,
  parseLeadMovedData,
} from "../dist/index.js";

// The canonical set = the original 28 (verbatim from Rello webhook-events.ts @
// d4a870fe) + RATE-ENGINE `rate.changed` + PHONE-DISCONNECTED + OVEN-REFERRAL +
// REHOME `home_purchased` (buy-side) + REHOME `home_sold` (sell-side) +
// RATES `rates.refreshed` (a tenant's own rates changed) +
// PRODUCT-DELETION `billing.product_data_deletion_due` (Rello tells PathfinderPro to delete) +
// RE-6 `lead.moved` (a lead copied to another tenant before its original is removed) = 36.
const EXPECTED_36 = [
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
  // RATE-ENGINE (+1): the canonical tenant-agnostic market-move broadcast.
  "rate.changed",
  // PHONE-DISCONNECTED (+1, v0.5.0): Twilio delivery-failure disconnected-class
  // emit (Q2). Harvest-Home subscribes.
  "rello.lead_phone_disconnected",
  // OVEN-REFERRAL (+1, v0.6.0): signal-router forward of the inbound Home Scout
  // referral signal. The Oven subscribes.
  "home-scout.referral_submitted",
  // HOMEOWNER-LIFECYCLE-REHOME (+1, v0.7.0): buy-side funded/recorded close
  // carrying the new property identity. Oven / OHH / Harvest-Home subscribe.
  "rello.home_purchased",
  // HOMEOWNER-LIFECYCLE-REHOME "between-homes" (+1, v0.8.0): sell-side
  // funded/recorded close carrying the sold property identity. ONLY The Oven
  // subscribes (it has the receiver; OHH emits, HH has no consumer).
  "rello.home_sold",
  // RATES (+1, v0.10.0, Platform KA prompt 1026): PathfinderPro reports a
  // tenant's borrower-facing rates changed; Rello fans it out. Home Scout
  // subscribes (Rate Watch re-prices saved scenarios).
  "rates.refreshed",
  // PRODUCT-DELETION (+1, v0.11.0, Platform KA prompt 2753): Rello tells
  // PathfinderPro a product deletion reached its data (held or delete now).
  "billing.product_data_deletion_due",
  // RE-6 (+1, v0.12.0, Home Insight KA 1137): a sponsored agent's own lead was
  // copied into the agent's own tenant; the original is removed after delivery.
  "lead.moved",
];

// The phantom-7 — allowlisted but never emitted (SPEC OQ-1).
const EXPECTED_RESERVED = [
  "lead.scored",
  "task.created",
  "task.completed",
  "messaging.delivered",
  "messaging.bounced",
  "thread.created",
  "thread.archived",
];

describe("WEBHOOK_EVENTS — canonical 36, byte-identical & ordered", () => {
  it("is exactly the 36 events in declaration order", () => {
    assert.deepEqual([...WEBHOOK_EVENTS], EXPECTED_36);
  });
  it("has no duplicates", () => {
    assert.equal(new Set(WEBHOOK_EVENTS).size, WEBHOOK_EVENTS.length);
  });
});

describe("EXACT_REGISTRY — per-key completeness & lifecycle partition", () => {
  it("has exactly one row per canonical event (no missing, no stray)", () => {
    assert.deepEqual(Object.keys(EXACT_REGISTRY).sort(), [...EXPECTED_36].sort());
  });
  it("each row's `event` matches its key", () => {
    for (const [key, entry] of Object.entries(EXACT_REGISTRY)) {
      assert.equal(entry.event, key, `row ${key} self-reference mismatch`);
    }
  });
  it("lifecycle is always 'active' or 'reserved'", () => {
    for (const entry of Object.values(EXACT_REGISTRY)) {
      assert.ok(
        entry.lifecycle === "active" || entry.lifecycle === "reserved",
        `bad lifecycle ${entry.lifecycle} for ${entry.event}`,
      );
    }
  });
  it("the 7 reserved rows are exactly the phantom-7", () => {
    const reserved = Object.values(EXACT_REGISTRY)
      .filter((e) => e.lifecycle === "reserved")
      .map((e) => e.event)
      .sort();
    assert.deepEqual(reserved, [...EXPECTED_RESERVED].sort());
  });
  it("partitions 29 active / 7 reserved", () => {
    const active = Object.values(EXACT_REGISTRY).filter(
      (e) => e.lifecycle === "active",
    );
    const reserved = Object.values(EXACT_REGISTRY).filter(
      (e) => e.lifecycle === "reserved",
    );
    assert.equal(active.length, 29);
    assert.equal(reserved.length, 7);
  });
});

describe("rello.home_sold — REHOME between-homes registration (v0.8.0)", () => {
  it("is registered in the canonical union + runtime set", () => {
    assert.ok(
      WEBHOOK_EVENTS.includes("rello.home_sold"),
      "rello.home_sold missing from WEBHOOK_EVENTS",
    );
    assert.equal(isCanonicalWebhookEvent("rello.home_sold"), true);
    assert.ok(CANONICAL_WEBHOOK_EVENT_SET.has("rello.home_sold"));
  });
  it("has an EXACT_REGISTRY row with lifecycle 'active' (Rello-emitted)", () => {
    const entry = EXACT_REGISTRY["rello.home_sold"];
    assert.ok(entry, "no EXACT_REGISTRY row for rello.home_sold");
    assert.equal(entry.event, "rello.home_sold");
    assert.equal(entry.lifecycle, "active");
  });
  it("is symmetric to its buy-side twin rello.home_purchased", () => {
    assert.ok(WEBHOOK_EVENTS.includes("rello.home_purchased"));
    assert.equal(
      EXACT_REGISTRY["rello.home_sold"].lifecycle,
      EXACT_REGISTRY["rello.home_purchased"].lifecycle,
    );
  });
  it("normalizes to itself (canonical, not a legacy fold)", () => {
    assert.equal(normalizeWebhookEvent("rello.home_sold"), "rello.home_sold");
    assert.equal(
      normalizeWebhookEvent("  rello.home_sold  "),
      "rello.home_sold",
    );
  });
});

describe("CANONICAL_WEBHOOK_EVENT_SET + isCanonicalWebhookEvent", () => {
  it("set mirrors the union exactly", () => {
    assert.equal(CANONICAL_WEBHOOK_EVENT_SET.size, 36);
    for (const e of EXPECTED_36) {
      assert.ok(CANONICAL_WEBHOOK_EVENT_SET.has(e), `set missing ${e}`);
    }
  });
  it("guard accepts every canonical event (incl. reserved)", () => {
    for (const e of EXPECTED_36) {
      assert.equal(isCanonicalWebhookEvent(e), true, `guard rejected ${e}`);
    }
  });
  it("guard rejects non-canonical / legacy spoke forms", () => {
    assert.equal(isCanonicalWebhookEvent("lead.stage_changed"), false);
    assert.equal(isCanonicalWebhookEvent("email.sent"), false);
    assert.equal(isCanonicalWebhookEvent("contact.updated"), false);
    assert.equal(isCanonicalWebhookEvent(""), false);
    assert.equal(isCanonicalWebhookEvent("LEAD.CREATED"), false);
  });
});

describe("normalizeWebhookEvent — deterministic legacy → canonical folds", () => {
  // The 8 D-K2-independent folds (every target ∈ the canonical 28).
  const EXPECTED_FOLDS = {
    "lead.stage_changed": "pipeline.stage_changed",
    "contact.created": "lead.created",
    "contact.updated": "lead.updated",
    "contact.tag_added": "lead.tag_added",
    "contact.tag_removed": "lead.tag_removed",
    "contact.stage_changed": "pipeline.stage_changed",
    "journey.enrollment_created": "journey.enrolled",
    "journey.enrollment_completed": "journey.completed",
  };

  // Not pure 1→1 canonical folds — must return null (later / D-K2 / D-K3 waves).
  const EXCLUDED_NON_FOLDS = [
    "lead.tags_changed",
    "app.activated",
    "journey.step_executed",
    "journey.enrollment_changed",
    "harvesthome.lead_scored",
  ];

  it("fold map has exactly the 8 expected pairs", () => {
    assert.deepEqual(
      Object.keys(WEBHOOK_EVENT_FOLDS).sort(),
      Object.keys(EXPECTED_FOLDS).sort(),
    );
  });

  it("EVERY fold target is a member of the canonical 28", () => {
    for (const target of Object.values(WEBHOOK_EVENT_FOLDS)) {
      assert.ok(
        CANONICAL_WEBHOOK_EVENT_SET.has(target),
        `fold target ${target} is NOT canonical`,
      );
    }
  });

  it("each legacy input folds to its canonical target", () => {
    for (const [legacy, canonical] of Object.entries(EXPECTED_FOLDS)) {
      assert.equal(
        normalizeWebhookEvent(legacy),
        canonical,
        `${legacy} should fold to ${canonical}`,
      );
    }
  });

  it("a canonical input normalizes to itself (incl. reserved)", () => {
    for (const e of EXPECTED_36) {
      assert.equal(normalizeWebhookEvent(e), e, `${e} should be unchanged`);
    }
  });

  it("trims surrounding whitespace before resolving", () => {
    assert.equal(normalizeWebhookEvent("  lead.created  "), "lead.created");
    assert.equal(
      normalizeWebhookEvent(" contact.updated "),
      "lead.updated",
    );
  });

  it("returns null for the EXCLUDED non-folds (left for later waves)", () => {
    for (const e of EXCLUDED_NON_FOLDS) {
      assert.equal(normalizeWebhookEvent(e), null, `${e} must NOT fold`);
    }
  });

  it("returns null for true garbage / unknown events", () => {
    assert.equal(normalizeWebhookEvent("totally.bogus"), null);
    assert.equal(normalizeWebhookEvent(""), null);
    assert.equal(normalizeWebhookEvent("LEAD.CREATED"), null);
    assert.equal(normalizeWebhookEvent("contact"), null);
  });
});

describe("rates.refreshed — a tenant's rates changed (v0.10.0, Platform KA prompt 1026)", () => {
  it("is a canonical event", () => {
    assert.ok(WEBHOOK_EVENTS.includes("rates.refreshed"), "rates.refreshed missing from WEBHOOK_EVENTS");
    assert.equal(isCanonicalWebhookEvent("rates.refreshed"), true);
    assert.ok(CANONICAL_WEBHOOK_EVENT_SET.has("rates.refreshed"));
  });
  it("has an EXACT_REGISTRY row with lifecycle 'active' (Rello-emitted)", () => {
    const entry = EXACT_REGISTRY["rates.refreshed"];
    assert.ok(entry, "no EXACT_REGISTRY row for rates.refreshed");
    assert.equal(entry.event, "rates.refreshed");
    assert.equal(entry.lifecycle, "active");
  });
  it("normalizes to itself and is distinct from rate.changed", () => {
    assert.equal(normalizeWebhookEvent("rates.refreshed"), "rates.refreshed");
    assert.notEqual(normalizeWebhookEvent("rates.refreshed"), "rate.changed");
  });
});

describe("billing.product_data_deletion_due — Rello tells PathfinderPro to delete (v0.11.0, Platform KA prompt 2753)", () => {
  const good = {
    tenantId: "tenant_1",
    product: "pathfinder-pro",
    reason: "export_window_end",
    dueAt: "2026-12-31T00:00:00.000Z",
    productDeletionId: "pd_1",
    keepForProducts: [],
    held: false,
  };

  it("is a canonical, active event, and the exported constant is its literal", () => {
    assert.equal(PRODUCT_DATA_DELETION_DUE_EVENT, "billing.product_data_deletion_due");
    assert.equal(isCanonicalWebhookEvent("billing.product_data_deletion_due"), true);
    assert.ok(CANONICAL_WEBHOOK_EVENT_SET.has("billing.product_data_deletion_due"));
    const entry = EXACT_REGISTRY["billing.product_data_deletion_due"];
    assert.ok(entry, "no EXACT_REGISTRY row");
    assert.equal(entry.event, "billing.product_data_deletion_due");
    assert.equal(entry.lifecycle, "active");
    assert.equal(normalizeWebhookEvent("billing.product_data_deletion_due"), "billing.product_data_deletion_due");
  });

  it("names exactly the three PathfinderPro products", () => {
    assert.deepEqual([...PRODUCT_DATA_DELETION_PRODUCTS], ["pathfinder-pro", "check-your-rate", "refi-radar"]);
  });

  it("parses the agreed body, held true and false, and keeps keepForProducts", () => {
    assert.deepEqual(parseProductDataDeletionDueData(good), good);
    const held = { ...good, product: "check-your-rate", held: true, keepForProducts: ["pathfinder-pro"] };
    assert.deepEqual(parseProductDataDeletionDueData(held), held);
  });

  it("drops keys outside the body (the result is the agreed shape only)", () => {
    assert.deepEqual(parseProductDataDeletionDueData({ ...good, extra: "x" }), good);
  });

  it("refuses an unknown product, a missing or wrong-typed field, or a non-object (never read as delete-everything)", () => {
    const bad = [
      null,
      undefined,
      "x",
      [],
      { ...good, product: "rello" },
      { ...good, product: undefined },
      { ...good, tenantId: "" },
      { ...good, tenantId: 1 },
      { ...good, productDeletionId: "" },
      { ...good, reason: "" },
      { ...good, dueAt: "not a date" },
      { ...good, dueAt: undefined },
      { ...good, held: "false" },
      { ...good, held: undefined },
      { ...good, keepForProducts: "pathfinder-pro" },
      { ...good, keepForProducts: [1] },
      { ...good, keepForProducts: [""] },
    ];
    for (const b of bad) assert.equal(parseProductDataDeletionDueData(b), null, `accepted ${JSON.stringify(b)}`);
  });
});

describe("lead.moved — a lead copied into another tenant before its original is removed (v0.12.0, RE-6, Home Insight KA 1137)", () => {
  const good = {
    oldLeadId: "lead_old",
    newLeadId: "lead_new",
    fromTenantId: "tenant_lo",
    toTenantId: "tenant_agent",
    sponsorshipId: "sp_1",
    movedAt: "2026-12-17T05:00:00.000Z",
  };

  it("is a canonical, active event, and the exported constant is its literal", () => {
    assert.equal(LEAD_MOVED_EVENT, "lead.moved");
    assert.equal(isCanonicalWebhookEvent("lead.moved"), true);
    assert.ok(CANONICAL_WEBHOOK_EVENT_SET.has("lead.moved"));
    const entry = EXACT_REGISTRY["lead.moved"];
    assert.ok(entry, "no EXACT_REGISTRY row");
    assert.equal(entry.event, "lead.moved");
    assert.equal(entry.lifecycle, "active");
    assert.equal(normalizeWebhookEvent("lead.moved"), "lead.moved");
  });

  it("parses the agreed body and drops keys outside it", () => {
    assert.deepEqual(parseLeadMovedData(good), good);
    assert.deepEqual(parseLeadMovedData({ ...good, extra: "x" }), good);
  });

  it("refuses a missing, empty or wrong-typed field, the same tenant twice, the same lead twice, or a non-object", () => {
    const bad = [
      null,
      undefined,
      "x",
      [],
      { ...good, oldLeadId: "" },
      { ...good, oldLeadId: 1 },
      { ...good, newLeadId: undefined },
      { ...good, fromTenantId: "" },
      { ...good, toTenantId: undefined },
      { ...good, sponsorshipId: "" },
      { ...good, movedAt: "not a date" },
      { ...good, movedAt: undefined },
      { ...good, toTenantId: good.fromTenantId },
      { ...good, newLeadId: good.oldLeadId },
    ];
    for (const b of bad) assert.equal(parseLeadMovedData(b), null, JSON.stringify(b));
  });
});
