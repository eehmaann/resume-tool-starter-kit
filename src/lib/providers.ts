export const providers = [
  {
    id: "anthropic",
    label: "Anthropic",
    hasSearch: true,
    keyUrl: "https://console.anthropic.com/settings/keys",
  },
  {
    id: "openai",
    label: "OpenAI",
    hasSearch: true,
    keyUrl: "https://platform.openai.com/api-keys",
  },
  {
    id: "google",
    label: "Google",
    hasSearch: true,
    keyUrl: "https://aistudio.google.com/apikey",
  },
  {
    id: "mistral",
    label: "Mistral",
    hasSearch: false,
    keyUrl: "https://console.mistral.ai/api-keys",
  },
  {
    id: "openai-compatible",
    label: "OpenAI-compatible",
    hasSearch: false,
    keyUrl: null,
  },
] as const;

export type ProviderId = (typeof providers)[number]["id"];

export const searchServices = [
  { id: "tavily", label: "Tavily" },
  { id: "brave", label: "Brave" },
] as const;

export type SearchServiceId = (typeof searchServices)[number]["id"];

export function providerById(id: string) {
  return providers.find((provider) => provider.id === id) ?? null;
}

export function isProviderId(id: string): id is ProviderId {
  return providers.some((provider) => provider.id === id);
}
