import { z } from "zod";
import { Id, Version } from "./ids.ts";
import { OWNER_POPULATION } from "./population.ts";
import { CanonicalTimeSchema, SourceFactRefSchema } from "./temporal.ts";
import { EntityId, Text } from "./world-foundation.ts";

/**
 * FORCE-1a — Population's register of Explicit Non-Baseline Commitments: which named units of one ledger are claimed, and by what.
 *
 * Governing sources (exact pins live in the owner registry and spec/f027/spec-lock.json):
 *   WS-001 Population, Labor & Migration (Draft 3)  §28 Explicit Non-Baseline Commitments, one layer tag per claim
 *   F-017 Whole-Engine Dependency Graph v0.3        PC-01 (Population registers before the consuming owner commits), PCB-01
 *   FORCE-1a brief, revision 2                      T2, T3, T8, H1, H2, H5
 *
 * The register says only that a NAMED unit is not claimed twice (H1). It holds no labour supply, baseline load, reserve, count of
 * available people, duration or cost, and there is no field in which one could be stated.
 */
export const FACET_POPULATION_COMMITMENT = "population_commitment";

/** One register per ledger. */
export const populationCommitmentKey = (ledgerId: string): string =>
  `population/${ledgerId}/commitments`;

/** WS-001 §28: every material claim carries exactly one layer tag; this register holds only the explicit ones. */
export const COMMITMENT_LAYER = "COMMITMENT";

const sortedUnique = (xs: readonly string[]): boolean =>
  xs.every((x, i) => i === 0 || (xs[i - 1] as string) < x);

/** The exact named units of a claim or a formation: sorted, each once. */
export const UnitIdsSchema = z
  .array(EntityId)
  .refine(sortedUnique, "unit ids must be sorted, each named once");

/**
 * T8/H2: the GM's explicit ruling that these people assemble. It is recorded with the claim, never implied by a player's wish. The
 * authority is the existing adjudication permission; publication stays with the archivist.
 */
export const AssemblyRulingSchema = z.strictObject({
  statement: Text,
  authority: z.strictObject({
    role: z.literal("role.gm"),
    permission: z.literal("permission.rule.adjudicate"),
  }),
});
export type AssemblyRuling = z.infer<typeof AssemblyRulingSchema>;

export const PopulationCommitmentSchema = z.strictObject({
  layer: z.literal(COMMITMENT_LAYER),
  /** the formation the units are claimed for */
  formation_id: EntityId,
  unit_ids: UnitIdsSchema.min(1, "a commitment claims at least one unit"),
  ruling: AssemblyRulingSchema,
  /** the commit group that registered this claim: the register's own provenance names only its latest writer */
  registered_by: Id,
  /** the Population evidence the claim was judged on */
  basis: z.strictObject({
    ledger_version: Version.min(2),
    close_version: Version.min(1),
    registered_at: CanonicalTimeSchema,
    /** the registers of pending consequences examined for these units (PCB-01) */
    consequence_sources: z
      .array(SourceFactRefSchema)
      .refine(
        (s) => sortedUnique(s.map((x) => x.fact_key)),
        "consequence sources must be sorted by fact key, each named once",
      ),
  }),
});
export type PopulationCommitment = z.infer<typeof PopulationCommitmentSchema>;

export const PopulationCommitmentRegisterSchema = z
  .strictObject({
    ledger_id: EntityId,
    /** the claims in force now; a released claim leaves the register and stays in the journal */
    commitments: z.array(PopulationCommitmentSchema),
    committer: z.strictObject({
      owner: z.literal(OWNER_POPULATION),
      facet: z.literal(FACET_POPULATION_COMMITMENT),
    }),
  })
  .superRefine((r, ctx) => {
    const bad = (message: string) =>
      ctx.addIssue({ code: "custom", message, path: ["commitments"] });
    if (!sortedUnique(r.commitments.map((c) => c.formation_id)))
      bad("commitments must be sorted by formation, one for each");
    const units = r.commitments.flatMap((c) => c.unit_ids);
    if (new Set(units).size !== units.length) bad("a unit is in at most one commitment");
  });
export type PopulationCommitmentRegister = z.infer<typeof PopulationCommitmentRegisterSchema>;
