export interface ContextDocument {
  id: string;
  text: string;
  /** Host permission check is required even for public material. */
  allowed: (identity: { userId: string; projectId: string }) => boolean | Promise<boolean>;
}
/** Search only deliberately supplied documents. No filesystem or repository access from user input. */
export function projectContext(documents: ContextDocument[]) {
  return async (identity: { userId: string; projectId: string }, query: string, signal: AbortSignal) => {
    const terms = [...new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? [])];
    const candidates: { id: string; text: string; score: number }[] = [];
    for (const document of documents) {
      signal.throwIfAborted();
      if (!await document.allowed(identity)) continue;
      const sections = document.text.match(/[\s\S]{1,2400}/g) ?? [];
      for (const text of sections) {
        const lower = text.toLowerCase();
        candidates.push({ id: document.id, text, score: terms.reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0) });
      }
    }
    return candidates.sort((a, b) => b.score - a.score).slice(0, 6).map(d => `[${d.id}]\n${d.text}`).join("\n\n").slice(0, 24000);
  };
}
