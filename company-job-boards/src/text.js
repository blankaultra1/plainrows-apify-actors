// Small text helpers: HTML -> plain text, contact redaction.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•' };

export function decodeEntities(s) {
    return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
        if (code[0] === '#') {
            const n = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10);
            return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        }
        return ENTITIES[code.toLowerCase()] ?? m;
    });
}

export function htmlToText(html) {
    if (!html) return null;
    const text = decodeEntities(
        String(html)
            .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
            .replace(/<li[^>]*>/gi, '\n- ')
            .replace(/<\/(p|div|h[1-6]|ul|ol|tr|table|section)>|<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, ''),
    );
    return text
        .replace(/[ \t ]+/g, ' ')
        .replace(/ *\n */g, '\n')
        .replace(/\n{2,}- /g, '\n- ')
        .replace(/\n{3,}/g, '\n\n')
        .trim() || null;
}

/** Job posts sometimes carry a recruiter's email or phone. Mask them unless the user opts out. */
export function redactContacts(text) {
    if (!text) return text;
    return text
        .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g, '[email removed]')
        .replace(/(?<![\w$.,-])(\+?\d[\d ().-]{8,}\d)(?![\w%-])/g, (m) => (m.replace(/\D/g, '').length >= 10 ? '[phone removed]' : m));
}

export const clean = (s) => (s == null ? null : String(s).replace(/\s+/g, ' ').trim() || null);

export function toIso(value) {
    if (value == null || value === '') return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
