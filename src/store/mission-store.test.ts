import { describe, expect, it } from "vitest";
import { validateSendForm, createSwapPreview } from "@/lib/mission";

describe("mission helpers", () => {
  it("requires the mission send amount", () => {
    expect(
      validateSendForm({
        recipient: "0x1111111111111111111111111111111111111111",
        token: "LEARN",
        amount: "20"
      })
    ).toBe("This mission sends exactly 25 LEARN.");
  });

  it("accepts Alice address and 25 LEARN", () => {
    expect(
      validateSendForm({
        recipient: "0x1111111111111111111111111111111111111111",
        token: "LEARN",
        amount: "25"
      })
    ).toBeNull();
  });

  it("creates a deterministic mock swap quote", () => {
    expect(createSwapPreview("25")).toMatchObject({
      inputAmount: "25",
      outputAmount: "0.00200",
      rate: "1 LEARN = 0.00008 ETH"
    });
  });
});
