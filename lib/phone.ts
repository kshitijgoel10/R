// Indian mobile numbers only for the pilot. Accepts what people type:
// "98765 43210", "+91 98765-43210", "098765 43210", "919876543210".
// Returns E.164 ("+919876543210") or null.
export function normalizeIndianMobile(input: string): string | null {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

// "+919876543210" -> "+91 98765 43210"
export function formatIndianMobile(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}

export function isOtpCode(input: string): boolean {
  return /^\d{6}$/.test(input.trim());
}
