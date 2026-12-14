import { describe, expect, it } from "vitest";
import { formatIndianMobile, isOtpCode, normalizeIndianMobile } from "@/lib/phone";

describe("normalizeIndianMobile", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["98765 43210", "+919876543210"],
    ["+91 98765-43210", "+919876543210"],
    ["919876543210", "+919876543210"],
    ["09876543210", "+919876543210"],
    ["6000000000", "+916000000000"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeIndianMobile(input)).toBe(expected);
  });

  it.each(["", "12345", "5876543210", "98765432101", "+1 415 555 0100", "abcdefghij"])(
    "rejects %j",
    (input) => {
      expect(normalizeIndianMobile(input)).toBeNull();
    },
  );
});

describe("formatIndianMobile", () => {
  it("groups as 5 + 5", () => {
    expect(formatIndianMobile("+919876543210")).toBe("+91 98765 43210");
  });
});

describe("isOtpCode", () => {
  it("needs exactly 6 digits", () => {
    expect(isOtpCode("123456")).toBe(true);
    expect(isOtpCode(" 123456 ")).toBe(true);
    expect(isOtpCode("12345")).toBe(false);
    expect(isOtpCode("12a456")).toBe(false);
  });
});
