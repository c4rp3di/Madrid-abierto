const decode = payload => {
  if (typeof payload === 'string') return payload;
  if (payload instanceof ArrayBuffer) return new TextDecoder('utf-8').decode(payload);
  if (ArrayBuffer.isView(payload)) {
    return new TextDecoder('utf-8').decode(
      new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength),
    );
  }
  throw new TypeError('El cuerpo WCS debe ser texto o bytes');
};

/** Extrae la parte application/asc de una respuesta multipart/related del WCS IGN. */
export function extractWcsAsciiGrid(payload, contentType = '') {
  const text = decode(payload);
  if (/^\s*ncols\s+/i.test(text)) return text.trim();

  const boundaryMatch = /boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!boundaryMatch) throw new TypeError('Respuesta WCS multipart sin boundary');
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const marker = '--' + boundary;
  const parts = text.split(marker);

  for (const rawPart of parts) {
    const part = rawPart.replace(/^\r?\n/, '');
    if (!part || part.startsWith('--')) continue;
    const separator = part.indexOf('\r\n\r\n');
    const altSeparator = part.indexOf('\n\n');
    const index = separator >= 0 ? separator : altSeparator;
    if (index < 0) continue;
    const headerText = part.slice(0, index);
    if (!/content-type\s*:\s*application\/asc\b/i.test(headerText)) continue;
    const body = part.slice(index + (separator >= 0 ? 4 : 2))
      .replace(/\r?\n$/, '')
      .trim();
    if (!/^ncols\s+/i.test(body)) throw new TypeError('La parte application/asc no contiene una cabecera ESRI ASC');
    return body;
  }
  throw new Error('El multipart WCS no contiene una parte application/asc');
}
