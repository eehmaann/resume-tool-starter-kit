import { describe, expect, it } from "vitest";
import { acceptPortfolioBullet, bestPortfolioPassage, portfolioParagraphs } from "@/rules/portfolio-gaps";

const portfolio = [
  "The case study covers a consumer shopping app with no administration tools.",
  "Architected the bulk tool onboarding feature for Software Risk Manager, built on a central configuration model with RBAC and branch-level overrides that supports 130+ security tools.",
].join("\n\n");

describe("portfolio gaps", () => {
  it("finds the paragraph that shares the missing must-have", () => {
    const paragraphs = portfolioParagraphs(portfolio);
    expect(bestPortfolioPassage("Bulk tool onboarding for security tools", paragraphs)).toContain("130+");
  });

  it("keeps a bullet whose numbers are in the portfolio quote", () => {
    const quote = "supports 130+ security tools";
    expect(acceptPortfolioBullet("Designed onboarding for 130+ security tools.", quote, portfolio)).toContain("130+");
    expect(acceptPortfolioBullet("Designed onboarding for 400 tools.", quote, portfolio)).toBe("");
  });
});
