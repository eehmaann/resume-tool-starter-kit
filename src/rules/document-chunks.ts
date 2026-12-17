export function documentChunks(text: string, size = 24_000) {
  const source = text.trim();

  if (!source) {
    return [];
  }

  if (source.length <= size) {
    return [source];
  }

  const chunks: string[] = [];
  let current = "";

  for (const part of source.split(/\n+/)) {
    const piece = part.trim();

    if (!piece) {
      continue;
    }

    if (piece.length > size) {
      if (current) {
        chunks.push(current);
        current = "";
      }

      for (let index = 0; index < piece.length; index += size) {
        chunks.push(piece.slice(index, index + size));
      }

      continue;
    }

    const next = current ? `${current}\n${piece}` : piece;

    if (next.length > size) {
      chunks.push(current);
      current = piece;
    } else {
      current = next;
    }
  }

  if (current) {
    chunks.push(current);
  }

  return chunks;
}
