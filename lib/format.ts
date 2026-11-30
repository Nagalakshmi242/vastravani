export function formatINR(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(rupees);
}

/**
 * Parses a decimal INR string/number (e.g. "1299.50") into integer paise.
 * Returns null if invalid, negative, or more than 2 decimal places.
 */
export function rupeesToPaise(input: string | number): number | null {
  const raw = typeof input === "number" ? String(input) : input.trim();
  if (!raw || !/^\d+(\.\d{1,2})?$/.test(raw)) {
    return null;
  }
  const [whole, frac = ""] = raw.split(".");
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return null;
  }
  return paise;
}

export function paiseToRupeesInput(paise: number): string {
  if (!Number.isFinite(paise) || paise < 0) return "0";
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

