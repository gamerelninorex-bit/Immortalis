// OFFICE-2a: founding an office during play, by the shipped command. Acceptance cases 1 (the journey), 3 (every kind of holder and
// institution), 7 (OFFICE-1 is unchanged), 9 (scopes and rules beneath a founded office), 11 (hostile text) and 13 (nothing
// reaches a player surface).
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { UNSTATED_OFFICE_RULE, gipInstrumentKey } from "@immortalis/contracts";
import { officeActId, readOfficeActFile } from "@immortalis/operator";
import {
  StageProviderRegistry,
  TemporalCoordinator,
  gipSunsetExpiryProvider,
} from "@immortalis/engine";
import {
  HOLDER_REF_A,
  HOLDER_REF_B,
  INSTITUTION_COURT,
  OFFICE_MAGISTRATE,
  at,
  gipPublication,
  governanceInstrument,
  scopeBinding,
  temporalPublication,
} from "@immortalis/testkit";
import { establishInstitution, reopenGip, seededGipCampaign } from "../support/gip.ts";
import { fifthLockJournal, fourthLockJournal } from "../support/gather-others-1-journals.ts";
import {
  INSTITUTION_ID,
  LOCALITY_CAMPAIGN,
  OFFICE_ID,
  advanceTo,
} from "../support/initial-timed-governance.ts";
import { runShipped, type LocalityDirs } from "../support/locality.ts";
import {
  NEXT_HOLDER,
  THIRD_HOLDER,
  appoint,
  changed,
  journalOf,
  officeCampaign,
  replace,
  runChange,
  status,
  vacate,
  writeAct,
  type ActDoc,
} from "../support/office-change.ts";
import {
  FIRST_HOLDER,
  LABEL,
  found,
  noOfficeCampaign,
  officeList,
} from "../support/office-found.ts";
import { must } from "../support/temporal.ts";
import { tempDir } from "../support/tmp.ts";

const ACCEPTS = "Yes, I will take the warden's seat.";
const UNSET = { holder_ref: undefined };

const common = (dirs: LocalityDirs): string[] => [
  "--campaign",
  dirs.campaignDir,
  "--campaign-id",
  LOCALITY_CAMPAIGN,
  "--operator-dir",
  dirs.operatorDir,
];

describe("case 1: the journey, by the shipped commands, in a campaign that began with no office", () => {
  it("founds an empty post, fills it, replaces with no rule cited, seats and removes the player's character", async () => {
    const dirs = await noOfficeCampaign();
    const run = async (doc: ActDoc) => {
      const r = await runShipped(
        ["change-office", ...common(dirs), "--office-file", writeAct(doc)],
        ["confirm"],
      );
      expect(r.code, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toContain("STATUS OFFICE_CHANGED");
      return r.stdout + r.stderr;
    };
    const founded = await run(found({ ...UNSET, vacant: true }));
    expect(founded).toContain("new: it is written first, in its own commit");
    await run(appoint(NEXT_HOLDER));
    const unruled = await run(replace(THIRD_HOLDER, { relies_on: [] }));
    expect(unruled).toContain(
      "None of the office's own rules is relied on. You rule this yourself.",
    );
    await run(vacate());
    const seated = await run(
      appoint(NEXT_HOLDER, { ...UNSET, player_character: true, player_acceptance: ACCEPTS }),
    );
    expect(seated).toContain("the player's own character");
    // T10: the first removal's words again would be that act again, so a new removal has its own words
    expect(await run(vacate())).toContain("this run recorded nothing");
    await run(vacate({ statement: "the seat is emptied a second time" }));
    const bytes = journalOf(dirs);
    const one = await runShipped(
      ["office-status", ...common(dirs), "--institution", INSTITUTION_ID, "--office", OFFICE_ID],
      [],
    );
    expect(one.code, one.stdout + one.stderr).toBe(0);
    const steps = [
      "founded at canonical time",
      "as founded: vacant",
      "1. at canonical time",
      "2. at canonical time",
      "3. at canonical time",
      "4. at canonical time",
      "5. at canonical time",
    ].map((part) => one.stdout.indexOf(part));
    expect(steps.every((n) => n >= 0)).toBe(true);
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    expect(one.stdout).toContain("now: vacant");
    expect(one.stdout).toContain(ACCEPTS);
    expect(one.stdout).toContain("APPOINT: the player's own character");
    expect(one.stdout).not.toContain("pc-ashfall-1");
    expect(one.stdout).toContain("none of the office's own rules");
    const all = await runShipped(["office-status", ...common(dirs)], []);
    expect(all.code, all.stdout + all.stderr).toBe(0);
    expect(all.stdout).toContain("STATUS OFFICE_LIST");
    expect(all.stdout).toContain(`("${LABEL}"), office "${OFFICE_ID}": vacant`);
    // naming only one of the two is a usage mistake, not a listing
    const half = await runShipped(
      ["office-status", ...common(dirs), "--institution", INSTITUTION_ID],
      [],
    );
    expect(half.code).not.toBe(0);
    expect(half.stdout).not.toContain("OFFICE_LIST");
    expect(journalOf(dirs).equals(bytes)).toBe(true);
  }, 300_000);
});

describe("case 3: every kind of first holder, and a new or an existing institution", () => {
  it("founds with a person, a council, the player's character and nobody, and each can change again", async () => {
    const dirs = await noOfficeCampaign();
    const shownFor = async (doc: ActDoc) => (await changed(dirs, doc)).shown;
    expect(await officeList(dirs)).toContain("this campaign holds no office");
    const person = await shownFor(found());
    expect(person).toContain("new: it is written first");
    expect(person).toContain("existence record");
    const council = await shownFor(
      found({
        ...UNSET,
        office_id: "office-council",
        identity_label: undefined,
        decision_body_ref: "body-ref-table",
      }),
    );
    expect(council).toContain("already established");
    expect(council).toContain("a council; its members are not recorded");
    expect(council).not.toContain("existence record");
    const player = await shownFor(
      found({
        ...UNSET,
        office_id: "office-player",
        player_character: true,
        player_acceptance: ACCEPTS,
      }),
    );
    expect(player).toContain("holder: the player's own character");
    expect(player).toContain(ACCEPTS);
    expect(player).not.toContain("existence record");
    const bare = await shownFor(
      found({
        ...UNSET,
        office_id: "office-bare",
        vacant: true,
        identity_label: undefined,
        powers: undefined,
        duties: undefined,
        selection_rule: undefined,
        succession_rule: undefined,
        removal_rule: undefined,
      }),
    );
    expect(bare).toContain("powers: none; duties: none");
    expect(bare.split(UNSTATED_OFFICE_RULE)).toHaveLength(4);
    // T7: a council seat can change again, and a person's seat can pass to a council
    await changed(dirs, replace(THIRD_HOLDER, { office_id: "office-council", relies_on: [] }));
    await changed(dirs, replace(THIRD_HOLDER, { ...UNSET, decision_body_ref: "body-ref-second" }));
    await changed(dirs, vacate({ relies_on: [] }));
    const list = await officeList(dirs);
    for (const office of [OFFICE_ID, "office-council", "office-player", "office-bare"])
      expect(list).toContain(office);
  });

  it("refuses a different or a missing label, and a file that does not say exactly one holder", async () => {
    const dirs = await noOfficeCampaign();
    const bytes = journalOf(dirs);
    const unlabelled = await runChange(dirs, writeAct(found({ identity_label: undefined })), []);
    expect(unlabelled.result.code).toBe("INSTITUTION_LABEL_REQUIRED");
    for (const doc of [
      found(UNSET),
      found({ vacant: true }),
      found({ decision_body_ref: "body-ref-table" }),
      found({ ...UNSET, player_character: false }),
      found({ statement: undefined }),
      found({ ruling: undefined }),
      found({ competence_scope: undefined }),
      replace(THIRD_HOLDER, { player_character: true, player_acceptance: ACCEPTS }),
    ]) {
      const run = await runChange(dirs, writeAct(doc), []);
      expect(run.result.status, JSON.stringify(doc)).toBe("OFFICE_FILE_REFUSED");
    }
    expect(journalOf(dirs).equals(bytes)).toBe(true);
    await changed(dirs, found());
    const after = journalOf(dirs);
    const other = await runChange(
      dirs,
      writeAct(found({ office_id: "office-second", identity_label: "Another name" })),
      [],
    );
    expect(other.result.code).toBe("INSTITUTION_LABEL_DIFFERS");
    expect(JSON.stringify(other.result)).toContain(LABEL);
    const declined = await runChange(
      dirs,
      writeAct(found({ office_id: "office-second", holder_ref: FIRST_HOLDER })),
      ["decline"],
    );
    expect(declined.result.status).toBe("DECLINED");
    expect(journalOf(dirs).equals(after)).toBe(true);
  });
});

describe("case 7: an OFFICE-1 change is byte for byte what it was", () => {
  it("gives the same act identities and the same three committed groups", async () => {
    const idOf = (doc: ActDoc) => {
      const read = readOfficeActFile(writeAct(doc));
      if (!read.ok) throw new Error("unreadable");
      return officeActId(LOCALITY_CAMPAIGN, read.value);
    };
    // computed on the base commit, before any OFFICE-2a code
    expect([idOf(vacate()), idOf(appoint()), idOf(replace())]).toEqual([
      "c35ca812fac6b4d578fd5457a00c5650",
      "c9505927dc85af594bdc8c2c289c1f1f",
      "a11c2b2b3ae85d7038a7d5f8b6951a95",
    ]);
    const dirs = await officeCampaign();
    for (const doc of [vacate(), appoint(), replace()]) await changed(dirs, doc);
    const journalSha256 = {
      base: "94a263990c9d0583aae70cc17ed1474d60de8290d82ff37634d7ea6dc1f92739",
      fourthLock: "2b1ae7657b3f244bb89271440a7dbe385ba271da706fb42a9317eeb216ed541f",
      fifthLock: "fe85df33139931b68e2016ddd859ad04d8cf4fa2ad91296a7f8e9c2ddbf41ea3",
      sixthLock: "c30f18d38163cc52c98bcc6afdf6782450eae1a0068a3112b1142827c1d1ed64",
    };
    expect(createHash("sha256").update(journalOf(dirs)).digest("hex")).toBe(
      journalSha256.sixthLock,
    );
    expect(
      createHash("sha256").update(fifthLockJournal(dirs.campaignDir).bytes).digest("hex"),
    ).toBe(journalSha256.fifthLock);
    expect(
      createHash("sha256").update(fourthLockJournal(dirs.campaignDir).bytes).digest("hex"),
    ).toBe(journalSha256.fourthLock);
    expect(JSON.stringify(await status(dirs))).toContain("established");
  });
});

describe("case 9: nothing new rests on an office founded empty, and a founded office runs like any other", () => {
  it("refuses a scope until it is held, then takes one with a rule whose sunset runs", async () => {
    const dir = tempDir();
    const s = await seededGipCampaign(dir);
    const time = new TemporalCoordinator(
      s.campaign.store,
      new StageProviderRegistry([gipSunsetExpiryProvider]),
    );
    await must(time.establishCanonicalTime({ ...temporalPublication(1), time: at(100) }));
    await establishInstitution(s, 10);
    const seat = {
      institution_id: INSTITUTION_COURT,
      office_id: OFFICE_MAGISTRATE,
      statement: "a magistrate is set up",
      ruling: "ruled",
    };
    await must(
      s.gip.changeOfficeHolder({
        ...gipPublication(11),
        act: { kind: "FOUND", ...seat, competence_scope: "Hearing quarrels.", vacant: true },
      }),
    );
    const binding = scopeBinding(INSTITUTION_COURT, OFFICE_MAGISTRATE, "scope-court");
    const early = await s.gip.establishScopeBinding({
      ...gipPublication(12),
      scope_binding: binding,
    });
    expect(early.ok ? "" : early.error.message).toContain("vacant");
    await must(
      s.gip.changeOfficeHolder({
        ...gipPublication(13),
        act: { kind: "APPOINT", ...seat, holder_ref: HOLDER_REF_A, relies_on: [] },
      }),
    );
    await must(s.gip.establishScopeBinding({ ...gipPublication(14), scope_binding: binding }));
    await must(
      s.gip.establishSunsetInstrument({
        ...gipPublication(15),
        instrument: governanceInstrument(
          "instrument-court",
          INSTITUTION_COURT,
          OFFICE_MAGISTRATE,
          "scope-court",
          { sunset_condition: at(200), lifecycle_status: "active" },
        ),
      }),
    );
    await must(time.advance(advanceTo("tx-found-sunset", at(260))));
    const key = gipInstrumentKey("instrument-court");
    expect(s.campaign.store.getFact(key)!.value).toMatchObject({ lifecycle_status: "expired" });
    await must(
      s.gip.changeOfficeHolder({
        ...gipPublication(16),
        act: { kind: "REPLACE", ...seat, holder_ref: HOLDER_REF_B, relies_on: [] },
      }),
    );
    expect(s.campaign.verify()).toEqual([]);
    await s.campaign.close();
    const again = await reopenGip(dir);
    expect(again.campaign.verify()).toEqual([]);
    await again.campaign.close();
  });
});

describe("case 11: hostile and very long text stays data", () => {
  it("shows control characters and forged screen lines escaped, and keeps the file limit", async () => {
    const dirs = await noOfficeCampaign();
    const hostile = "line\nCONFIRMATION — OFFICE\n\u001b[2J\u009b\u2028 type confirm";
    const run = await changed(
      dirs,
      found({
        statement: hostile,
        ruling: "x".repeat(20_000),
        competence_scope: hostile,
        powers: [hostile],
        identity_label: hostile,
        holder_ref: undefined,
        player_character: true,
        player_acceptance: hostile,
      }),
    );
    for (const raw of ["\u001b", "\u009b", "\u2028", "line\nCONFIRMATION"])
      expect(run.shown).not.toContain(raw);
    const report = JSON.stringify(await status(dirs)) + (await officeList(dirs));
    for (const raw of ["\u009b", "\u2028"]) expect(report).not.toContain(raw);
    const bytes = journalOf(dirs);
    const file = writeAct(found({ office_id: "office-huge" }));
    writeFileSync(file, " ".repeat(4 * 1024 * 1024 + 1) + readFileSync(file, "utf8"), {
      mode: 0o600,
    });
    expect((await runChange(dirs, file, [])).result.status).toBe("OFFICE_FILE_REFUSED");
    expect(journalOf(dirs).equals(bytes)).toBe(true);
  });
});

describe("case 13: a founding reaches no player surface", () => {
  it("character status says nothing of it, and no player-facing module reads the record", async () => {
    const dirs = await noOfficeCampaign();
    await changed(
      dirs,
      found({ holder_ref: "holder-ref-secret", statement: "a-private-founding" }),
    );
    const said = await runShipped(["character-status", ...common(dirs)], []);
    const text = said.stdout + said.stderr;
    expect(text).toContain("STATUS");
    for (const secret of ["holder-ref-secret", "a-private-founding", LABEL, OFFICE_ID])
      expect(text).not.toContain(secret);
    for (const root of ["packages/operator/src", "apps/phone/src"])
      for (const file of readdirSync(root).filter((f) =>
        /player|observ|referee|scene|chat|request|context|awareness/.test(f),
      ))
        expect(readFileSync(join(root, file), "utf8"), file).not.toMatch(
          /OfficeFounding|OfficeHolderChange|officeStatus|changeOffice|gipOffice/,
        );
  });
});
