import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { demoProjectId, signIn } from "./helpers";

/** WCAG 2.x A/AA checks (spec §8) on the landing page and every main screen, in both themes. */
const PAGES = ["", "/items", "/graph", "/changes", "/changes/new", "/baselines", "/audits", "/activity", "/reports", "/settings"];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function violations(page: Page) {
  await page.waitForLoadState("load");
  await page.waitForTimeout(800); // let entrance animations settle
  const r = await new AxeBuilder({ page }).withTags(TAGS).exclude("nextjs-portal").analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.length}× ${v.help} — e.g. ${v.nodes[0]?.target.join(" ")}`);
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    });

    test("landing page", async ({ page }) => {
      await page.goto("/");
      const v = await violations(page);
      expect(v, v.join("\n")).toEqual([]);
    });

    for (const path of PAGES) {
      test(`project page ${path || "/ (dashboard)"}`, async ({ page }) => {
        await signIn(page, "asha");
        await page.goto(`/p/${await demoProjectId(page)}${path}`);
        const v = await violations(page);
        expect(v, v.join("\n")).toEqual([]);
      });
    }
  });
}
