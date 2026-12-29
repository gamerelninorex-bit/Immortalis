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
  "Position is already settled by the game master's viewing ruling. No quotation or additional placement statement is needed.";
const viewing =
  "The game master's recorded ruling settles the character's position, facing and open eyes for this look. Do not ask for proof or repeat that judgment. This premise can be used only for position.";

describe("T7: the delivered referee documents", () => {
  it("pins the home documents that deliver the approved viewing ruling", () => {
    const digest = (input: typeof observation | typeof scene) =>
      createHash("sha256")
        .update(JSON.stringify(taskDocument("task", input, "nonce")))
        .digest("hex");
    expect(digest(observation)).toBe(
      "352780657b354961cadb9ce6d0a0ae0aecfe3d88f2c72629aebf8644f6971dfb",
    );
    expect(digest(scene)).toBe("a39603c8edc5649b725b49405f29b8c0e29ca1451f57ec0c886b78fdc5ac1e61");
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
    expect(doc.response_shape).toMatchObject({ position: { premises: [] } });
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
        "only when viewing.current is delivered: the game master's ruling settles position for this look. It establishes no faculty, path or appearance.",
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
