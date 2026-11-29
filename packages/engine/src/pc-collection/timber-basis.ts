import {
  CANON_WRITE_AUTHORITY,
  ORIGINAL_ACTIVATION,
  OWNER_PC_EXISTENCE,
  OWNER_ROLE_REGISTRY,
  PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY,
  PLAYER_CHARACTER_BINDING_KEY,
  PcCollectionCycleAttestationSchema,
  PcCollectionMechanismSchema,
  PlayerCharacterBindingSchema,
  REFEREE_DECISION_BASIS,
  REFEREE_SECRECY,
  pcCollectionAttestationKey,
  type CommitGroup,
  type OwnerFact,
  type PcCapabilityBasis,
} from "@immortalis/contracts";
import { canonicalEqual } from "../hash.ts";
import { PC_CAPABILITY_RULE } from "../owners/registry.ts";

type Facts = Pick<ReadonlyMap<string, OwnerFact>, "get">;

export const timberBasisPublication = (pcId: string) => ({
  group_id: `pc-timber-basis-group:${pcId}`,
  intent_id: `pc-timber-basis-intent:${pcId}`,
  cause: `pc-timber-basis-cause:${pcId}`,
  basis: REFEREE_DECISION_BASIS,
  secrecy: REFEREE_SECRECY,
});

/** The classification lives at the exact owner-attested mechanism, not in another caller-supplied claim list. */
export function qualifiedTimberBasis(facts: Facts, pcId: string, attestationKey: string) {
  const fact = facts.get(attestationKey);
  const attestation = PcCollectionCycleAttestationSchema.safeParse(fact?.value);
  const bindingFact = facts.get(PLAYER_CHARACTER_BINDING_KEY);
  const binding = PlayerCharacterBindingSchema.safeParse(bindingFact?.value);
  if (
    fact?.owner !== OWNER_PC_EXISTENCE ||
    fact.version !== 1 ||
    !attestation.success ||
    attestation.data.pc_id !== pcId ||
    !attestation.data.timber_handling ||
    bindingFact?.owner !== OWNER_ROLE_REGISTRY ||
    !binding.success ||
    binding.data.active_pc.entity_id !== pcId ||
    binding.data.transition.type !== ORIGINAL_ACTIVATION
  )
    return undefined;
  const a = attestation.data;
  const mechanismFact = facts.get(a.mechanism.fact_key);
  const mechanism = PcCollectionMechanismSchema.safeParse(mechanismFact?.value);
  const contract = facts.get(a.contract.fact_key);
  if (
    mechanismFact?.version !== a.mechanism.version ||
    contract?.version !== a.contract.version ||
    !mechanism.success ||
    mechanism.data.pc_id !== pcId ||
    pcCollectionAttestationKey(pcId, mechanism.data.mechanism_id) !== fact.key ||
    !canonicalEqual(mechanism.data.authored_from.contract, a.contract)
  )
    return undefined;
  const { faculty, limitation } = attestation.data.timber_handling;
  return {
    pc_id: pcId,
    capability_id: "timber-handling",
    marker: null,
    establishment: {
      method: PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY,
      contract: a.contract,
      claims: [faculty, limitation],
      timber_qualification: {
        attestation: { fact_key: fact.key, version: fact.version },
        binding: { fact_key: PLAYER_CHARACTER_BINDING_KEY, version: bindingFact.version },
      },
    },
  } satisfies PcCapabilityBasis;
}

export function timberBasisViolation(group: CommitGroup, basis: PcCapabilityBasis, facts: Facts) {
  const e = basis.establishment;
  if (e.method !== PC_ESTABLISHMENT_ACCEPTED_GENERATION_HISTORY) return null;
  if (basis.capability_id !== "timber-handling" && !e.timber_qualification) return null;
  const exact =
    e.timber_qualification &&
    qualifiedTimberBasis(facts, basis.pc_id, e.timber_qualification.attestation.fact_key);
  const ids = timberBasisPublication(basis.pc_id);
  const [write] = group.writes;
  const prerequisites = e.timber_qualification
    ? [
        e.contract.fact_key,
        e.timber_qualification.attestation.fact_key,
        PLAYER_CHARACTER_BINDING_KEY,
      ].map((key) => facts.get(key))
    : [];
  if (
    !exact ||
    !canonicalEqual(exact, basis) ||
    group.writes.length !== 1 ||
    write?.expected_version !== 0 ||
    group.group_id !== ids.group_id ||
    group.intent_id !== ids.intent_id ||
    group.cause !== ids.cause ||
    write?.basis !== ids.basis ||
    write.secrecy !== ids.secrecy ||
    write.unit !== null ||
    !canonicalEqual(group.authority, CANON_WRITE_AUTHORITY) ||
    !canonicalEqual(group.rule, PC_CAPABILITY_RULE) ||
    !prerequisites.every((f) => f !== undefined) ||
    !canonicalEqual(
      group.reads,
      prerequisites.map((f) => ({ key: f!.key, version: f!.version })),
    ) ||
    !canonicalEqual(group.depends_on, [
      ...new Set(prerequisites.map((f) => f!.provenance.group_id)),
    ])
  )
    return "the timber-handling basis requires the original PC's exact retained GM cycle qualification";
  return null;
}
