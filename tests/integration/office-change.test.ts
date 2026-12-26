// OFFICE-1 (brief revision 2): an office that can change hands. Acceptance cases 1, 4 (command half), 7, 8, 9 (in part), 11, 13, 14.
import { describe, expect, it } from "vitest";
import {
  gipInstrumentKey,
  gipOfficeAuthorityLocusKey,
  gipOfficeHolderChangeKey,
  gipScopeBindingKey,
  type OfficeHolderChange,
} from "@immortalis/contracts";
import { DiplomacyAdapter, GipAdapter, readExternalRecognition } from "@immortalis/engine";
import { officeActId } from "@immortalis/operator";
import { RECOGNITION_A, diplomacyPublication, externalRecognition } from "@immortalis/testkit";
import {
  BINDING_ID,
  INSTITUTION_ID,
  INSTRUMENT_ID,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  HOLDER_REF,
  officeDoc,
  openOrdinary,
} from "../support/initial-timed-governance.ts";
import { runShipped } from "../support/locality.ts";
import {
  NEXT_HOLDER,
  THIRD_HOLDER,
  appoint,
  changed,
  journalOf,
  officeCampaign,
  passSunset,
  replace,
  runChange,
  status,
  vacate,
  writeAct,
} from "../support/office-change.ts";

const OFFICE_KEY = gipOfficeAuthorityLocusKey(INSTITUTION_ID, OFFICE_ID);
const publication = (n: string) => ({
  group_id: `later-${n}`,
  intent_id: `later-intent-${n}`,
  cause: "later-cause",
  basis: "operator-stipulated-opening",
  secrecy: "operator-session-only",
});
/** A second rule under the same binding, with no sunset: it takes the plain establishment route. */
const lastingRule = (rule: unknown) => {
  const lasting: Record<string, unknown> = {
    ...(rule as Record<string, unknown>),
    instrument_id: "instrument-second",
  };
  delete lasting["sunset_condition"];
  return lasting;
};
const facts = async (dir: string) => {
  const c = await openOrdinary(dir);
  try {
    expect(c.verify()).toEqual([]);
    return new Map(c.store.listFacts().map((f) => [f.key, f] as const));
  } finally {
    await c.close();
  }
};

describe("case 1: the shipped journey, establishment to a third holder, across the rule's sunset", () => {
  it("vacates, appoints, passes the sunset, replaces and reopens; the office keeps its powers and rules", async () => {
    const dirs = await officeCampaign();
    const before = await facts(dirs.campaignDir);
    const established = before.get(OFFICE_KEY)!;

    const vacated = await changed(dirs, vacate());
    expect(vacated.shown).toContain("VACATE: office");
    expect(vacated.shown).toContain('removal_rule: "Removable by the moot."');
    expect(vacated.shown).toContain("your ruling as GM");
    expect(vacated.shown).not.toContain("sealed freight");
    const appointed = await changed(dirs, appoint());
    expect(appointed.shown).toContain("NO existence record for that exact name");
    await passSunset(dirs);
    await changed(dirs, replace());

    const after = await facts(dirs.campaignDir);
    const office = after.get(OFFICE_KEY)!;
    expect(office.version).toBe(4);
    expect(office.value).toEqual({ ...officeDoc(), holder_ref: THIRD_HOLDER });
    expect({ ...(office.value as object), holder_ref: HOLDER_REF }).toEqual(established.value);
    // the binding and the rule are untouched by any change; the rule's own sunset ran as it would have
    const bindingKey = gipScopeBindingKey(INSTITUTION_ID, OFFICE_ID, BINDING_ID);
    expect(after.get(bindingKey)).toEqual(before.get(bindingKey));
    const rule = after.get(gipInstrumentKey(INSTRUMENT_ID))!;
    expect(rule.value).toEqual({
      ...(before.get(gipInstrumentKey(INSTRUMENT_ID))!.value as object),
      lifecycle_status: "expired",
    });
    const acts = [2, 3, 4].map(
      (n) =>
        after.get(gipOfficeHolderChangeKey(INSTITUTION_ID, OFFICE_ID, n))!
          .value as OfficeHolderChange,
    );
    expect(acts.map((a) => a.act)).toEqual(["VACATE", "APPOINT", "REPLACE"]);
    expect(acts[0]!.previous).toEqual({ holder_ref: HOLDER_REF });
    expect(acts[1]!.previous).toEqual({ vacant: true });
    expect(acts[2]!.previous).toEqual({ holder_ref: NEXT_HOLDER });
    expect(acts[0]!.rules_relied_on).toEqual([
      { rule: "removal_rule", text: "Removable by the moot." },
    ]);

    const report = await status(dirs);
    expect(report.status).toBe("OFFICE_REPORT");
    const lines = report.details.join("\n");
    expect(lines).toContain(`as established: holder reference "${HOLDER_REF}"`);
    expect(lines).toMatch(/1\. at canonical time 100 .*VACATE: vacant/);
    expect(lines).toMatch(new RegExp(`2\\. at canonical time 100 .*APPOINT: .*${NEXT_HOLDER}`));
    expect(lines).toMatch(new RegExp(`3\\. at canonical time 260 .*REPLACE: .*${THIRD_HOLDER}`));
    expect(lines).toContain("ruled lawful under the moot's own order (REPLACE)");
  });

  it("runs as the shipped binary, and office-status writes nothing", async () => {
    const dirs = await officeCampaign();
    const common = [
      "--campaign",
      dirs.campaignDir,
      "--campaign-id",
      LOCALITY_CAMPAIGN,
      "--operator-dir",
      dirs.operatorDir,
    ];
    const run = await runShipped(
      ["change-office", ...common, "--office-file", writeAct(replace())],
      ["confirm"],
    );
    expect(run.code, run.stdout + run.stderr).toBe(0);
    expect(run.stdout).toContain("STATUS OFFICE_CHANGED");
    const bytes = journalOf(dirs);
    const read = await runShipped(
      ["office-status", ...common, "--institution", INSTITUTION_ID, "--office", OFFICE_ID],
      [],
    );
    expect(read.code, read.stdout + read.stderr).toBe(0);
    expect(read.stdout).toContain(`now: holder reference "${THIRD_HOLDER}"`);
    expect(journalOf(dirs).equals(bytes)).toBe(true);
    expect((await status(dirs, INSTITUTION_ID, "office-nobody")).status).toBe("OFFICE_NOT_HELD");
  });
});

describe("cases 7 and 8: one file is one act for good", () => {
  it("declining writes nothing; the same file again, and after two later changes, records nothing", async () => {
    const dirs = await officeCampaign();
    const file = writeAct(replace());
    const bytes = journalOf(dirs);
    expect((await runChange(dirs, file, ["decline"])).result.status).toBe("DECLINED");
    expect((await runChange(dirs, file, ["eof"])).result.status).toBe("DECLINED");
    expect(journalOf(dirs).equals(bytes)).toBe(true);

    const first = await runChange(dirs, file);
    expect(first.result.status).toBe("OFFICE_CHANGED");
    const once = journalOf(dirs);
    const again = await runChange(dirs, file, []);
    expect(again.result.status).toBe("OFFICE_CHANGED");
    expect(again.result.details[0]).toContain("this file was used before");
    expect(again.terminal.asked()).toBe(0);
    expect(journalOf(dirs).equals(once)).toBe(true);

    await changed(dirs, vacate());
    await changed(dirs, appoint());
    const later = journalOf(dirs);
    const reused = await runChange(dirs, file, []);
    expect(reused.result.details[0]).toContain("this file was used before");
    expect(reused.result.details.join("\n")).toContain(`now: holder reference "${NEXT_HOLDER}"`);
    expect(journalOf(dirs).equals(later)).toBe(true);
  });

  it("the identity is the campaign and the act: another statement is another act", () => {
    const one = replace() as never;
    expect(officeActId("a", one)).toBe(officeActId("a", { ...(one as object) } as never));
    expect(officeActId("a", one)).not.toBe(officeActId("b", one));
    expect(officeActId("a", one)).not.toBe(
      officeActId("a", { ...(one as object), statement: "another occasion" } as never),
    );
  });

  it("refuses a file that others can write, or that states a time or a vacant holder", async () => {
    const dirs = await officeCampaign();
    const bytes = journalOf(dirs);
    for (const file of [
      writeAct(replace(), 0o620),
      writeAct(replace(THIRD_HOLDER, { at: { unit: "tick", value: 1 } })),
      writeAct(vacate({ holder_ref: THIRD_HOLDER })),
      writeAct(replace(THIRD_HOLDER, { relies_on: ["removal_rule", "removal_rule"] })),
    ]) {
      const run = await runChange(dirs, file, []);
      expect(run.result.status).toBe("OFFICE_FILE_REFUSED");
    }
    expect(journalOf(dirs).equals(bytes)).toBe(true);
    // no rule cited is lawful since OFFICE-2a: the change stands on the GM's ruling
    await changed(dirs, replace(THIRD_HOLDER, { relies_on: [] }));
  });
});

describe("cases 4, 11 and 13: what is refused, and what an old request meets", () => {
  it("refuses each command-reachable case with its own reason and a byte-identical journal", async () => {
    const dirs = await officeCampaign();
    const bytes = journalOf(dirs);
    const refused = async (doc: ReturnType<typeof vacate>, reason: string) => {
      const run = await runChange(dirs, writeAct(doc), []);
      expect([run.result.status, run.result.code]).toEqual(["OFFICE_REFUSED", reason]);
      expect(journalOf(dirs).equals(bytes), reason).toBe(true);
    };
    await refused(appoint(), "OFFICE_NOT_VACANT");
    await refused(replace(HOLDER_REF), "SAME_HOLDER");
    await refused(replace("pc-ashfall-1"), "PLAYER_CHARACTER_HOLDER");
    await refused(vacate({ office_id: "office-nobody" }), "OFFICE_NOT_ESTABLISHED");
    await changed(dirs, vacate());
    const vacantBytes = journalOf(dirs);
    for (const [doc, reason] of [
      [vacate({ statement: "again" }), "OFFICE_VACANT"],
      [replace(), "OFFICE_VACANT"],
    ] as const) {
      const run = await runChange(dirs, writeAct(doc), []);
      expect(run.result.code).toBe(reason);
      expect(journalOf(dirs).equals(vacantBytes)).toBe(true);
    }
  });

  it("an old binding or rule request sent again after a change is a conflict and writes nothing", async () => {
    const dirs = await officeCampaign();
    const c = await openOrdinary(dirs.campaignDir);
    const gip = new GipAdapter(c.store);
    const binding = c.store.getFact(gipScopeBindingKey(INSTITUTION_ID, OFFICE_ID, BINDING_ID))!;
    const lasting = lastingRule(c.store.getFact(gipInstrumentKey(INSTRUMENT_ID))!.value);
    const request = { ...publication("lasting"), instrument: lasting };
    expect((await gip.establishGovernanceInstrument(request)).ok).toBe(true);
    const original = c.store.committedGroup(binding.provenance.intent_id)!;
    await c.close();
    await changed(dirs, replace());
    const bytes = journalOf(dirs);
    const d = await openOrdinary(dirs.campaignDir);
    const again = new GipAdapter(d.store);
    for (const result of [
      await again.establishScopeBinding({
        group_id: original.group_id,
        intent_id: original.intent_id,
        cause: original.cause,
        basis: original.writes[0]!.basis,
        secrecy: original.writes[0]!.secrecy,
        scope_binding: binding.value,
      }),
      await again.establishGovernanceInstrument(request),
    ])
      expect(result.ok ? "OK" : result.error.code, JSON.stringify(result)).toBe("INTENT_CONFLICT");
    await d.close();
    expect(journalOf(dirs).equals(bytes)).toBe(true);
  });

  it("a Diplomacy recognition that names the office reports it as no longer current", async () => {
    const dirs = await officeCampaign();
    const c = await openOrdinary(dirs.campaignDir);
    const named = await new DiplomacyAdapter(c.store).establishExternalRecognition({
      ...diplomacyPublication(1),
      recognition: externalRecognition(RECOGNITION_A, { dependency_refs: [OFFICE_KEY] }),
    });
    expect(named.ok, JSON.stringify(named)).toBe(true);
    expect(readExternalRecognition(c.store, RECOGNITION_A)!.dependencies).toEqual({
      current: true,
      invalidated: [],
    });
    await c.close();
    await changed(dirs, replace());
    const d = await openOrdinary(dirs.campaignDir);
    expect(readExternalRecognition(d.store, RECOGNITION_A)!.dependencies).toEqual({
      current: false,
      invalidated: [OFFICE_KEY],
    });
    expect(d.verify()).toEqual([]);
    await d.close();
  });

  it("a new binding or rule under a vacant office is refused (D8)", async () => {
    const dirs = await officeCampaign();
    await changed(dirs, vacate());
    const bytes = journalOf(dirs);
    const c = await openOrdinary(dirs.campaignDir);
    const gip = new GipAdapter(c.store);
    const rule = c.store.getFact(gipInstrumentKey(INSTRUMENT_ID))!.value as object;
    const binding = await gip.establishScopeBinding({
      ...publication("binding"),
      scope_binding: {
        ...(c.store.getFact(gipScopeBindingKey(INSTITUTION_ID, OFFICE_ID, BINDING_ID))!
          .value as object),
        scope_binding_id: "scope-second",
      },
    });
    const lasting = await gip.establishGovernanceInstrument({
      ...publication("rule"),
      instrument: lastingRule(rule),
    });
    const sunsetting = await gip.establishSunsetInstrument({
      ...publication("sunset-rule"),
      instrument: { ...rule, instrument_id: "instrument-third" },
    });
    for (const r of [binding, lasting, sunsetting]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(JSON.stringify(r.error)).toContain("OFFICE_VACANT");
    }
    await c.close();
    expect(journalOf(dirs).equals(bytes)).toBe(true);
  });
});
