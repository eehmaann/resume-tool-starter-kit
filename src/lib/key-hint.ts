export function keyHint(secret: string) {
  const trimmed = secret.trim();

  if (trimmed.length < 8) {
    return null;
  }

  return trimmed.slice(-4);
}
