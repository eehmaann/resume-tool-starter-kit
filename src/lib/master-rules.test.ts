import { describe, expect, it } from "vitest";
import { deleteMasterChoice, formatJobDates, groupJobsByCompany } from "./master-rules";

describe("deleteMasterChoice", () => {
  it("deletes a resume that is not the default", () => {
    expect(deleteMasterChoice(false, 2)).toBe("delete");
  });

  it("asks for another default before deleting the default", () => {
    expect(deleteMasterChoice(true, 1)).toBe("choose-another");
  });

  it("clears the only master resume instead of deleting it", () => {
    expect(deleteMasterChoice(true, 0)).toBe("clear-only");
  });
});

describe("groupJobsByCompany", () => {
  it("groups titles at the same company and keeps position order", () => {
    const groups = groupJobsByCompany([
      { company: "Northgate Bank", title: "Staff", position: 2 },
      { company: "Fernway Health", title: "Lead", position: 0 },
      { company: "fernway health", title: "Consultant", position: 1 },
    ]);

    expect(groups.map((group) => group.label)).toEqual(["Fernway Health", "Northgate Bank"]);
    expect(groups[0].jobs.map((job) => job.title)).toEqual(["Lead", "Consultant"]);
  });
});

describe("formatJobDates", () => {
  it("shows the current role as today", () => {
    expect(formatJobDates("2022-03-01", null, true)).toBe("Mar 2022 – Today");
  });
});
