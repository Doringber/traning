const FILLERS = ["um", "uh", "erm", "ah", "like", "you know", "basically", "actually", "literally", "sort of", "kind of"];

export function countFillers(text: string): { count: number; words: string[] } {
  const found: string[] = [];
  const lower = ` ${text.toLowerCase()} `;
  for (const f of FILLERS) {
    const re = new RegExp(`\\b${f.replace(" ", "\\s+")}\\b`, "g");
    const matches = lower.match(re);
    if (matches) found.push(...matches.map((m) => m.trim()));
  }
  return { count: found.length, words: found };
}

export function wordCount(text: string): number {
  return (text.match(/[A-Za-z0-9']+/g) || []).length;
}
