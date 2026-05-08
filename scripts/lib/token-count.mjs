let countTokensFn = null;

/**
 * @param {string} text
 * @returns {Promise<number>}
 */
export async function countTokensAsync(text) {
  if (!countTokensFn) {
    try {
      const mod = await import("@anthropic-ai/tokenizer");
      countTokensFn =
        typeof mod.countTokens === "function"
          ? mod.countTokens.bind(mod)
          : null;
    } catch {
      countTokensFn = null;
    }
  }
  if (countTokensFn) return countTokensFn(text);
  return Math.ceil(text.length / 4);
}

/**
 * Sync fallback for contexts without tokenizer (chars / 4).
 * @param {string} text
 */
export function countTokensEstimate(text) {
  return Math.ceil(text.length / 4);
}
