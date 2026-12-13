// Infrastructure smoke test: proves Vitest runs and that the "@/" path alias
// resolves through tsconfig.json. Real domain tests arrive in Phase 2.
import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

describe("cn (via @/ alias)", () => {
  it("merges conflicting Tailwind classes, last one wins", () => {
    expect(cn("px-2 text-sm", "px-4")).toBe("text-sm px-4");
  });

  it("drops falsy values", () => {
    expect(cn("font-medium", false && "hidden", undefined)).toBe("font-medium");
  });
});
