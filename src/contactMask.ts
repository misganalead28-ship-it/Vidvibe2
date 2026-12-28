const MASK_TOKEN = '[በአስተዳደሩ የተደበቀ]';

// Matches emails, URLs, Telegram/WhatsApp links, @handles, and Ethiopian/international phone patterns.
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_RE = /(?:https?:\/\/|www\.)\S+|\b(?:t\.me|wa\.me|telegram\.me|fb\.me|bit\.ly)\/\S+/gi;
const HANDLE_RE = /(^|[\s,(])@[a-zA-Z0-9_]{3,32}\b/g;
// Matches phone numbers with optional +, country code, separators, or 8+ contiguous digits.
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/g;

export function hasDirectContactInfo(text: string): boolean {
  if (!text) return false;
  EMAIL_RE.lastIndex = 0;
  URL_RE.lastIndex = 0;
  HANDLE_RE.lastIndex = 0;
  PHONE_RE.lastIndex = 0;
  if (EMAIL_RE.test(text) || URL_RE.test(text) || HANDLE_RE.test(text)) return true;
  const phoneMatches = text.match(PHONE_RE);
  return !!phoneMatches && phoneMatches.some((m) => m.replace(/\D/g, '').length >= 8);
}

export function maskContactText(text: string): string {
  if (!text) return '';
  return text
    .replace(EMAIL_RE, MASK_TOKEN)
    .replace(URL_RE, MASK_TOKEN)
    .replace(HANDLE_RE, `$1${MASK_TOKEN}`)
    .replace(PHONE_RE, (match) => {
      const digits = match.replace(/\D/g, '');
      return digits.length >= 8 ? MASK_TOKEN : match;
    });
}

export function maskPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 4) return '••••••••••';
  const start = digits.startsWith('251') ? `+251 ${digits.slice(3, 4)}•` : `${digits.slice(0, 2)}••`;
  const end = digits.slice(-2);
  return `${start} •••• ${end}`;
}

export function maskAddress(address: string): string {
  const clean = (address || '').trim();
  if (!clean) return 'በአስተዳደሩ የተያዘ አድራሻ';
  const firstPart = clean.split(/[,፣·/]/)[0]?.trim() || '';
  if (!firstPart || firstPart.length > 18 || hasDirectContactInfo(firstPart)) {
    return 'በአስተዳደሩ የተያዘ አድራሻ';
  }
  return `${firstPart} · ዝርዝሩ በአስተዳደሩ የተደበቀ`;
}

export function makeDealCode(seed?: string): string {
  if (seed && seed.length >= 4) {
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
    }
    return `AW-${1000 + Math.abs(hash)}`;
  }
  return `AW-${Math.floor(1000 + Math.random() * 9000)}`;
}
