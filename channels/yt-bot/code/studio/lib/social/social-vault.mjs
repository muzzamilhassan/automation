
const V2 = 'v2';

/** True when a stored token is in the row-bound v2 format. */
export function isV2Token(enc) {
  return typeof enc === 'string' && enc.startsWith(V2 + '.') && enc.split('.').length === 4;
}

