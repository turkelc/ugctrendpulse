import { describe, expect, it } from "vitest";
import { topicKey, usTopicKeys } from "../../supabase/functions/_shared/us-topics";

describe("US topic eligibility", () => {
  it("includes US topics and shared US/TR topics but excludes TR-only topics", () => {
    const eligible = usTopicKeys([
      { topic: "NBA", country_code: "US" },
      { topic: "NBA", country_code: "TR" },
      { topic: "  Wrapped  ", country_code: "us" },
      { topic: "galatasaray", country_code: "TR" },
    ]);

    expect([...eligible]).toEqual(["nba", "wrapped"]);
    expect(eligible.has("galatasaray")).toBe(false);
  });

  it("uses the same trimmed, case-insensitive key for list rows and candidates", () => {
    expect(topicKey("  NBA ")).toBe("nba");
    expect(usTopicKeys([{ topic: " NBA ", country_code: "US" }]).has(topicKey("nba"))).toBe(true);
  });
});
