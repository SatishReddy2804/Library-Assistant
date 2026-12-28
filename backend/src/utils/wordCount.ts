export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function enforceMaxWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) {
    return text.trim();
  }
  const sliced = words.slice(0, maxWords).join(' ');
  return sliced.endsWith('.') || sliced.endsWith('!') || sliced.endsWith('?')
    ? sliced
    : `${sliced.replace(/[,;:\-]+$/, '')}.`;
}
