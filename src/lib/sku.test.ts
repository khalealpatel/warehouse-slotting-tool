import { describe, expect, it } from "vitest";
import { MAX_SLOT_SIZE_CU_FT, MAX_SLOT_WEIGHT_LB, bulkReason, needsBulk } from "./sku";

describe("bulk routing rules", () => {
  it("keeps a normal carton in the pick slots", () => {
    expect(bulkReason({ size: 2, weight: 10 })).toBeNull();
    expect(needsBulk({ size: 2, weight: 10 })).toBe(false);
  });

  it("allows exactly the slot limits", () => {
    expect(needsBulk({ size: MAX_SLOT_SIZE_CU_FT, weight: MAX_SLOT_WEIGHT_LB })).toBe(false);
  });

  it("routes oversize items to bulk", () => {
    expect(bulkReason({ size: 12.01, weight: 10 })).toBe("oversize");
  });

  it("routes overweight items to bulk even when they are small", () => {
    expect(bulkReason({ size: 1, weight: 50.5 })).toBe("overweight");
  });

  it("names both reasons when both apply", () => {
    expect(bulkReason({ size: 40, weight: 300 })).toBe("oversize+overweight");
  });
});
