import { providerById, type ProviderId } from "@/lib/providers";

export function formatVerifiedDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function connectedSummary(provider: ProviderId, model: string, verifiedAt: string) {
  const label = providerById(provider)?.label ?? provider;
  const date = formatVerifiedDate(verifiedAt);

  if (!date) {
    return `Connected: ${label} · ${model}. Your own key is saved.`;
  }

  return `Connected: ${label} · ${model}. Your own key, last tested ${date}.`;
}
