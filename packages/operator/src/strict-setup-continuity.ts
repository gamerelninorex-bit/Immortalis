export interface SetupContinuityContext {
  readonly campaignId: string;
  readonly setupId: string;
  readonly hostTupleHash: string;
  readonly operation:
    | { readonly phase: "START" }
    | { readonly phase: "SCOPE" | "SCENE" | "ACTOR"; readonly taskId: string };
}

/** Trusted custody seam. The dormant default has no source of continuity evidence. */
export interface SetupContinuityPort {
  prove(context: SetupContinuityContext, signal: AbortSignal): Promise<"proved" | "unproven">;
}

export const UnavailableSetupContinuity: SetupContinuityPort = Object.freeze({
  prove: async () => "unproven" as const,
});

export type SetupSendGate = (
  phase: "SCOPE" | "SCENE" | "ACTOR",
  taskId: string,
) => Promise<boolean>;

export async function continuityProved(
  port: SetupContinuityPort,
  context: SetupContinuityContext,
  timeoutMs: number,
): Promise<boolean> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"unproven">((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve("unproven");
    }, timeoutMs);
  });
  try {
    const verdict = await Promise.race([port.prove(context, controller.signal), deadline]);
    return !controller.signal.aborted && verdict === "proved";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
