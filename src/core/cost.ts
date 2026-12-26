export type CostEstimateInput = {
  inputCharacters: number;
  outputCharacters: number;
  targetLanguages?: number;
  charactersPerToken?: number;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
};

export type CostEstimate = {
  inputTokens: number;
  outputTokens: number;
  totalUsd: number;
};

export function estimateTranslationCost(input: CostEstimateInput): CostEstimate {
  const languages = input.targetLanguages ?? 1;
  const charactersPerToken = input.charactersPerToken ?? 4;
  const inputTokens = Math.ceil((input.inputCharacters * languages) / charactersPerToken);
  const outputTokens = Math.ceil((input.outputCharacters * languages) / charactersPerToken);
  const totalUsd = (inputTokens / 1_000_000) * input.inputUsdPerMillionTokens
    + (outputTokens / 1_000_000) * input.outputUsdPerMillionTokens;
  return { inputTokens, outputTokens, totalUsd };
}
