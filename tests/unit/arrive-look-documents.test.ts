import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  OBSERVATION_ARRIVAL_SENTENCE,
  REFEREE_OP_OBSERVATION,
  REFEREE_OP_SCENE,
} from "@immortalis/contracts";
import { taskDocument } from "../../packages/operator/src/referee-exchange.ts";

const home = {
  campaign_id: "campaign",
  attempt: 0,
  subject: { pc_id: "pc", world_id: "world", locus_id: "locus" },
  observed_at: { unit: "seconds", value: 7 },
  statement: "I am seated here and I face north with my eyes open.",
  pc: [],
  facts: [],
  refs: [],
} as const;
const observation = { ...home, operation: REFEREE_OP_OBSERVATION } as const;
const scene = {
  ...home,
  operation: REFEREE_OP_SCENE,
  kind: "CURRENT_VIEWING",
  request: { kind: "LOOK", statement: null },
} as const;
const arrival = { statement: "", arrival: OBSERVATION_ARRIVAL_SENTENCE } as const;

const position =
  "The character has arrived. The engine's own sentence in `context.arrival` says that it is now at this place, and `viewing.current` says that you have already ruled an ordinary look possible here and now. Together these are enough: answer ESTABLISHED and quote the arrival sentence as ARRIVAL_RECORD. Do not look for, ask for or require any statement of facing, posture or open eyes: a character who has just arrived can turn and look. Answer NOT_ESTABLISHED only if a delivered statement or fact plainly contradicts it, and say which.";
const viewing =
  "The fact `viewing.current` delivers only the typed SUPPORTED ordinary-look feasibility verdict at its canonical instant and six-record basis, plus lawful provenance. The stored GM explanation is non-authoritative and is not delivered. Alone, the verdict establishes no faculty, sightline, geometry, visibility, path or payload. Together with the arrival sentence it is enough for `position`. Cite the arrival sentence as ARRIVAL_RECORD; CURRENT_VIEWING need not be cited.";

describe("T7: the delivered referee documents", () => {
  it("keeps each home document byte-identical to its approved base", () => {
    const digest = (input: typeof observation | typeof scene) =>
      createHash("sha256")
        .update(JSON.stringify(taskDocument("task", input, "nonce")))
        .digest("hex");
    expect(digest(observation)).toBe(
      "2dd8e9bbdcc46bd9ba430150ec5e03cf877962d0ce1c82a42bde1312f51f30ae",
    );
    expect(digest(scene)).toBe("2ac30498b314522e6767a1c2b7554a7474aabf0faf3c29859fa81bd34dafb29a");
  });

  it("delivers the exact arrived perception wording and the new evidence kinds", () => {
    const doc = taskDocument(
      "task",
      {
        ...observation,
        ...arrival,
        facts: [{ fact_id: "viewing.current", from: "viewing", label: "viewing", text: "{}" }],
      },
      "nonce",
    );
    expect(doc.purpose).toContain(position);
    expect(doc.purpose).toContain(viewing);
    expect(doc.purpose).not.toMatch(
      /context\.statement|confirmed placement|shared locus is insufficient/i,
    );
    expect(doc.context).toHaveProperty("arrival", OBSERVATION_ARRIVAL_SENTENCE);
    expect(doc.context).not.toHaveProperty("statement");
    expect(doc.premise_kinds).toMatchObject({
      ARRIVAL_RECORD:
        "the engine's own sentence that the character has arrived and is now at this place. With the published ruling it is enough for `position`. It establishes nothing else",
      CURRENT_VIEWING:
        "only when `viewing.current` is delivered: fixed typed ordinary-look feasibility and provenance, never sensory evidence. Alone it cannot establish faculty, position, path or payload; with the arrival sentence it is enough for `position`. GM explanatory prose is not delivered",
    });
    expect(doc.premise_kinds).not.toHaveProperty("PLACEMENT_STATEMENT");
  });

  it("delivers the arrived scene wording without granting sight from arrival", () => {
    const doc = taskDocument("task", { ...scene, ...arrival }, "nonce");
    expect(doc.purpose).toContain(
      "the arrival sentence says where the character is, never that the character can see",
    );
    expect(doc.purpose).not.toMatch(/context\.statement|confirmed placement|PLACEMENT_STATEMENT/);
    expect(doc.context).toHaveProperty("arrival", OBSERVATION_ARRIVAL_SENTENCE);
    expect(doc.context).not.toHaveProperty("statement");
    expect(doc.premise_kinds).toHaveProperty(
      "ARRIVAL_RECORD",
      "the engine's own sentence that the character has arrived and is now at this place. It establishes nothing else",
    );
    expect(doc.premise_kinds).not.toHaveProperty("PLACEMENT_STATEMENT");
  });
});
