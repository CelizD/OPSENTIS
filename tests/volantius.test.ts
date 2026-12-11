import { describe, expect, it } from "vitest";
import {
  findVolantiusTemplate,
  volantiusTemplates,
} from "../packages/contracts/src/volantius.js";

describe("Volantius planning templates", () => {
  it("contains exactly the approved projects and immutable unknown operational state", () => {
    expect(volantiusTemplates.map((t) => t.name)).toEqual([
      "QSS",
      "TAVORA",
      "VINCLEA",
      "BARBETHEUS",
      "AULENTIS",
      "KERN",
    ]);
    expect(new Set(volantiusTemplates.map((t) => t.key)).size).toBe(6);
    for (const t of volantiusTemplates) {
      expect(t).toMatchObject({
        ownership: "unverified",
        credentials: "unverified",
        connection: "not_connected",
        health: "unknown",
        metrics: null,
      });
      expect(Object.isFrozen(t)).toBe(true);
      expect(Object.keys(t).sort()).toEqual([
        "category",
        "connection",
        "credentials",
        "health",
        "key",
        "metrics",
        "name",
        "ownership",
      ]);
    }
    expect(Object.isFrozen(volantiusTemplates)).toBe(true);
  });
  it("rejects unknown keys, URLs and non-string inputs", () => {
    for (const value of [
      "__proto__",
      "https://example.invalid",
      "QSS",
      null,
      {},
      ["qss"],
    ])
      expect(findVolantiusTemplate(value)).toBeUndefined();
    expect(findVolantiusTemplate("qss")?.name).toBe("QSS");
  });
});
