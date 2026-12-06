export interface NormalizedContactPhone {
  display: string;
  copyValue: string;
  telHref: string;
  whatsappHref: string | null;
}

function formatIndianDisplay(tenDigits: string): string {
  return `+91 ${tenDigits.slice(0, 5)} ${tenDigits.slice(5)}`;
}

/**
 * Normalizes a stored phone string into safe tel:, WhatsApp, display, and copy values.
 * Never fabricates a phone number or assumes a country code when the format is ambiguous.
 */
export function normalizeContactPhone(
  raw?: string | null
): NormalizedContactPhone | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;

  const startsWithPlus = trimmed.startsWith("+");

  // Explicit international E.164 format (+<country><number>)
  if (startsWithPlus && digits.length >= 10 && digits.length <= 15) {
    const e164 = digits;
    const isIndianE164 = e164.length === 12 && e164.startsWith("91");
    return {
      display: isIndianE164 ? formatIndianDisplay(e164.slice(2)) : `+${e164}`,
      copyValue: `+${e164}`,
      telHref: `tel:+${e164}`,
      whatsappHref: `https://wa.me/${e164}`,
    };
  }

  // 12-digit Indian mobile with 91 prefix
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    const local = digits.slice(2);
    return {
      display: formatIndianDisplay(local),
      copyValue: `+91 ${local}`,
      telHref: `tel:+${digits}`,
      whatsappHref: `https://wa.me/${digits}`,
    };
  }

  // 11-digit Indian mobile with leading trunk 0 (e.g. 08136921285)
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
    const local = digits.slice(1);
    const e164 = `91${local}`;
    return {
      display: formatIndianDisplay(local),
      copyValue: `+91 ${local}`,
      telHref: `tel:+${e164}`,
      whatsappHref: `https://wa.me/${e164}`,
    };
  }

  // Standard 10-digit Indian mobile number starting with 6-9
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    const e164 = `91${digits}`;
    return {
      display: formatIndianDisplay(digits),
      copyValue: `+91 ${digits}`,
      telHref: `tel:+${e164}`,
      whatsappHref: `https://wa.me/${e164}`,
    };
  }

  // Other valid numeric phone strings: allow tel: and copy without fabricating a country code for WhatsApp
  return {
    display: trimmed,
    copyValue: trimmed,
    telHref: `tel:${digits}`,
    whatsappHref: null,
  };
}
