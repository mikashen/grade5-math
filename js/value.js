// 精確數值模型。整數/小數/分數一律以 BigInt 分數表示, 比較用精確相等, 無浮點容差。
function gcd(a, b) {
  a = a < 0n ? -a : a; b = b < 0n ? -b : b;
  while (b) { const t = b; b = a % b; a = t; }
  return a || 1n;
}

export function makeFraction(num, den) {
  if (den === 0n) throw new Error('den0');
  if (den < 0n) { num = -num; den = -den; }
  const g = gcd(num, den);
  return { kind: 'fraction', num: num / g, den: den / g };
}

export function fromInt(n) { return makeFraction(BigInt(n), 1n); }

// '123' | '12.34' | '3/8' -> Value。非法字串回 null。
export function fromString(text) {
  const t = String(text).trim();
  const slash = t.indexOf('/');
  if (slash >= 0) {
    const n = fromString(t.slice(0, slash));
    const d = fromString(t.slice(slash + 1));
    if (!n || !d || d.num === 0n) return null;
    if (d.den !== 1n) return null; // 分母的分子必須是整數
    return makeFraction(n.num * d.den, n.den * d.num);
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const dot = t.indexOf('.');
  if (dot < 0) return makeFraction(BigInt(t), 1n);
  const intPart = t.slice(0, dot) || '0';
  const fracPart = t.slice(dot + 1);
  const num = BigInt(intPart + fracPart);
  const den = 10n ** BigInt(fracPart.length);
  return makeFraction(num, den);
}

export function equals(a, b) { return a.num === b.num && a.den === b.den; }

export function isZero(v) { return v.num === 0n; }
export function isNegative(v) { return v.num < 0n; }

export function toDisplay(v) {
  if (v.den === 1n) return v.num.toString();
  const neg = v.num < 0n;
  const n = neg ? -v.num : v.num;
  const whole = n / v.den, rem = n % v.den;
  const sign = neg ? '-' : '';
  if (whole === 0n && rem === 0n) return '0';
  if (whole === 0n) return `${sign}${rem}/${v.den}`;
  if (rem === 0n) return `${sign}${whole}`;
  return `${sign}${whole} ${rem}/${v.den}`;
}

// 有限小數表示(驗收報告與除不盡時回 null)
export function toDecimalString(v, maxPlaces = 6) {
  let d = v.den, k = 0n;
  while (d % 2n === 0n) { d /= 2n; k++; }
  while (d % 5n === 0n) { d /= 5n; k++; }
  if (d !== 1n) return null;
  const scale = 10n ** k;
  const scaled = v.num * (scale / v.den);
  const s = (scaled < 0n ? -scaled : scaled).toString().padStart(Number(k) + 1, '0');
  const sign = v.num < 0n ? '-' : '';
  return k === 0n ? sign + s : sign + s.slice(0, s.length - Number(k)) + '.' + s.slice(s.length - Number(k));
}
