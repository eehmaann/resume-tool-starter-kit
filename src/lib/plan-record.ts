export type PlanMessage = {
  role: "agent" | "person";
  text: string;
  ideas?: { title: string; where: string; make: string; byWhen: string; doneWhen: string }[];
  alreadyHave?: boolean;
};

export type PlanItem = {
  id: string;
  title: string;
  where: string;
  make: string;
  byWhen: string;
  doneWhen: string;
};

export function readMessages(value: unknown): PlanMessage[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const row = item as PlanMessage;
    return row.role === "agent" || row.role === "person" ? [row] : [];
  });
}

export function readItems(value: unknown): PlanItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => {
    if (!item || typeof item !== "object") {
      return [];
    }

    const row = item as PlanItem;
    return typeof row.id === "string" && typeof row.title === "string" ? [row] : [];
  });
}
