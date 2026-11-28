/** Mirrors the backend Identity policy (Program.cs): 8+ characters, upper-case, lower-case and a digit. */
export const passwordOk = (pw: string) => pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);

/** A strong random password from the browser's crypto RNG (14 characters, always satisfies the policy). */
export const generatePassword = () => {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnpqrstuvwxyz", digits = "23456789", symbols = "#$%&*+-=?@";
  const all = upper + lower + digits + symbols;
  const rnd = (n: number) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  const pick = (set: string) => set[rnd(set.length)];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) { const j = rnd(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
};
