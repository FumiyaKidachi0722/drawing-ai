export const providerModes = ['test', 'openai'] as const;
export type ProviderMode = (typeof providerModes)[number];
/** `invalid` means DRAWING_ANALYZER_PROVIDER holds an unsupported value. */
export type ProviderStatus = ProviderMode | 'invalid';

/** The analyze API and the status API must agree, so both resolve the setting here. */
export function resolveProviderStatus(value: string | undefined): ProviderStatus {
  const provider = value || 'test';
  return provider === 'test' || provider === 'openai' ? provider : 'invalid';
}
