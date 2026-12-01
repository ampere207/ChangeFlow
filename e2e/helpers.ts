import { expect, type Page } from "@playwright/test";

export type DemoUser = "asha" | "ravi" | "meera" | "karthik" | "neha" | "vikram" | "sana";

export async function signIn(page: Page, user: DemoUser) {
  // Leave the current page first: an in-flight request could otherwise re-set the previous
  // user's (rolling) session cookie after we clear it.
  await page.goto("about:blank");
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(`${user}@changeflow.dev`);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/projects$/);
}

/** Id of the CampusConnect project, read from the projects page. */
export async function demoProjectId(page: Page) {
  const href = await page.getByRole("link", { name: /CampusConnect/ }).first().getAttribute("href");
  return href!.split("/")[2]!;
}
