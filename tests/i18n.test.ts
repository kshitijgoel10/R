import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import { t } from "@/lib/i18n";

function keys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("messages", () => {
  it("has the same keys in Hindi and English", () => {
    expect(keys(hi).sort()).toEqual(keys(en).sort());
  });

  it("fills placeholders", () => {
    expect(t("en", "home", "signedInAs", { phone: "+91 98765 43210" })).toBe(
      "Logged in as +91 98765 43210",
    );
  });
});
