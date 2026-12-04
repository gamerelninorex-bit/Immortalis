import { expect, it } from "vitest";
import {
  CanonicalCampaign,
  StageProviderRegistry,
  TemporalCoordinator,
  buildOpenGroup,
  buildSealGroup,
  factKind,
} from "@immortalis/engine";
import { T0, stopAtBoundaryRequest } from "@immortalis/testkit";
import {
  healthCommitHeld,
  healthProjectionOf,
} from "../../packages/engine/src/temporal/health-guard.ts";
import { copyPackage, foreignGroup, forgeAppend, manifestOf, must, TARGET } from "./b2-support.ts";
import {
  openRehearsal,
  rehearsal,
  rehearsalCustody,
  rehearsalGroup,
} from "../support/health-g-rehearsal/fixture.ts";

it("R4-G5 synthetic prefix holds advance and raw OPEN, survives a checkpoint, and closes only with the matched second receipt", async () => {
  const { store, custody, marker, proof, dir } = await rehearsal();
  const coordinator = new TemporalCoordinator(store, new StageProviderRegistry());
  const attempted = stopAtBoundaryRequest("health-rehearsal", {
    requested: { target: TARGET, condition: null },
  });
  const open = buildOpenGroup({ get: (key) => store.getFact(key) }, marker.x);
  if (!open.ok) throw new Error(JSON.stringify(open.error));
  const evidence = rehearsalGroup("evidence", T0);
  await must(store.commit(evidence));
  const state = store.canonicalState!();
  const pending = healthProjectionOf(state);
  expect(pending?.size).toBe(1);
  const heldHead = store.head();
  expect(await coordinator.advance(attempted)).toMatchObject({
    ok: false,
    error: { code: "ENROLLMENT_PENDING" },
  });
  const held = {
    ok: false,
    error: {
      code: "PREREQUISITE_MISSING",
      message: expect.stringContaining("condition enrollment"),
    },
  };
  expect(await custody.open(proof)).toMatchObject(held);
  expect(await store.commit(open.value)).toMatchObject(held);
  expect(store.head()).toEqual(heldHead);
  const nextCheckpoint = manifestOf(dir).head.checkpoint.revision + 128;
  for (let n = store.head().revision; n < nextCheckpoint; n++)
    await must(store.commit(foreignGroup(8000 + n)));
  const head = store.head();
  await store.close();
  expect(manifestOf(dir).head.checkpoint.revision).toBe(nextCheckpoint);
  expect(await CanonicalCampaign.open(dir)).toMatchObject({ ok: false });
  const forged = copyPackage(dir);
  forgeAppend(forged, [open.value]);
  expect(await openRehearsal(forged, true)).toMatchObject({
    ok: false,
    error: { code: "REPLAY_MISMATCH", message: expect.stringContaining("PREREQUISITE_MISSING") },
  });
  const reopened = await must(openRehearsal(dir));
  expect(reopened.head()).toEqual(head);
  expect(healthProjectionOf(reopened.canonicalState!())).toEqual(pending);
  expect(await reopened.commit(open.value)).toMatchObject(held);
  const admit = rehearsalGroup("admission", T0, [evidence.group_id]);
  await must(reopened.commit(admit));
  expect(await reopened.commit(open.value)).toMatchObject(held);
  const index = rehearsalGroup("indexed", T0, [admit.group_id, evidence.group_id]);
  await must(reopened.commit(index));
  expect(healthProjectionOf(reopened.canonicalState!())?.size).toBe(0);
  await reopened.close();
  const strict = await must(openRehearsal(dir, true));
  expect(healthProjectionOf(strict.canonicalState!())?.size).toBe(0);
  const resumed = rehearsalCustody(strict);
  await must(resumed.open(proof));
  const seal = buildSealGroup(
    { get: (key) => strict.getFact(key) },
    marker.x,
    factKind("temporal_state").rule,
    strict.canonicalState!(),
  );
  if (!seal.ok) throw new Error(JSON.stringify(seal.error));
  expect(healthCommitHeld(pending ?? null, seal.value, strict.canonicalState!())).toBe(true);
  await must(resumed.sealOwn(marker.x));
  await strict.close();
});
