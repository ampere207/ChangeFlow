/**
 * The spec §11 happy path, through the UI, one role at a time:
 * Ravi submits a CR → Meera evaluates (accepting the impact analysis) → Vikram approves & issues the
 * ECO → Meera checks out, edits, checks in → Neha approves the review → Sana passes the audit →
 * the CR is CLOSED and shows up in the activity feed and the next-release candidates.
 */
import { test, expect } from "@playwright/test";
import { demoProjectId, signIn } from "./helpers";

test("full change flow: submit → evaluate → approve & ECO → check out/in → review → audit → closed", async ({ page }) => {
  const title = `Explain event reminders in the user manual ${Date.now().toString(36)}`;

  // 1. Ravi (requester) submits a change request about the user manual.
  await signIn(page, "ravi");
  const pid = await demoProjectId(page);
  await page.goto(`/p/${pid}/changes/new`);
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Description").fill("Students don't know they get a reminder 24 hours before an event — document it.");
  await page.getByLabel("Reason / justification").fill("Help-desk questions about reminder emails.");
  await page.getByRole("checkbox").nth(await indexOfSci(page, "SCI-MAN-001")).check();
  await page.getByRole("button", { name: "Submit change request" }).click();
  await expect(page).toHaveURL(/\/changes\/c[a-z0-9]{20,}$/);
  const crUrl = new URL(page.url()).pathname;
  const crKey = (await page.locator("header").getByText(/^CR-\d{3}$/).first().textContent())!.trim();
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: Submitted");

  // 2. Meera (developer) evaluates; the affected list starts from the graph-based impact analysis.
  await signIn(page, "meera");
  await page.goto(`${crUrl}?tab=evaluation`);
  await page.getByRole("button", { name: "Start evaluation" }).last().click(); // the panel button (the header has one too)
  await expect(page.getByRole("button", { name: "Submit change report" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /SCI-MAN-001/ }).or(page.locator("label", { hasText: "SCI-MAN-001" }).getByRole("checkbox"))).toBeChecked();
  await page.getByLabel("Effort (person-days)").fill("1");
  await page.getByLabel("Risk description").fill("Documentation only; low risk.");
  await page.getByLabel("Impact summary").fill("New section in the user manual.");
  await page.getByRole("button", { name: "Submit change report" }).click();
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: Pending decision");

  // 3. Vikram (CCA) approves and issues the ECO: user manual → Meera.
  await signIn(page, "vikram");
  await page.goto(`${crUrl}?tab=decision`);
  const ecoRows = page.locator("section[aria-label='Approve and issue ECO'] li");
  const n = await ecoRows.count();
  for (let i = 0; i < n; i++) {
    const row = ecoRows.nth(i);
    const box = row.getByRole("checkbox");
    const isTarget = (await row.textContent())!.includes("SCI-MAN-001");
    if ((await box.isChecked()) !== isTarget && (await box.isEnabled())) await box.click();
  }
  await page.getByRole("combobox", { name: "Assignee for SCI-MAN-001" }).click();
  await page.getByRole("option", { name: "Meera" }).click();
  await page.getByRole("textbox", { name: "Change description for SCI-MAN-001" }).fill("Add a Reminders section.");
  await page.getByRole("button", { name: "Approve & issue ECO" }).click();
  await expect(page).toHaveURL(/tab=work/);
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: In progress");

  // 4. Meera checks out the user manual, edits the working copy and checks it in.
  await signIn(page, "meera");
  await page.goto(`${crUrl}?tab=work`);
  await page.getByRole("button", { name: "Check out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Check out" }).click();
  await expect(page).toHaveURL(/\/work\/[a-z0-9]+$/);
  const editor = page.locator("textarea");
  await editor.click();
  await editor.press("ControlOrMeta+End");
  await editor.pressSequentially("\n## Reminders\nYou get an email 24 hours before every event you registered for.\n");
  await page.getByRole("button", { name: "Check in" }).first().click();
  await page.getByLabel("Change summary").fill("Document reminder emails");
  await page.getByRole("dialog").getByRole("button", { name: "Check in" }).click();
  await expect(page).toHaveURL(/tab=work/, { timeout: 20_000 }); // after the brief "v1.x → v1.y" confirmation
  await expect(page.getByText("Checked in").first()).toBeVisible();
  await page.goto(crUrl);
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: In review");

  // 5. Neha (reviewer) approves the changed item → the CR moves to audit.
  await signIn(page, "neha");
  await page.goto(`${crUrl}?tab=review`);
  await page.getByRole("button", { name: "Approve SCI-MAN-001" }).click();
  await expect(page.getByText("approved in round 1")).toBeVisible(); // wait for the action before navigating
  await page.goto(crUrl);
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: Audit");

  // 6. Sana (auditor) completes the checklist and passes the audit.
  await signIn(page, "sana");
  await page.goto(`${crUrl}?tab=audit`);
  for (const q of [1, 2, 3, 4, 5, 6]) await page.getByRole("radiogroup", { name: `Answer to question ${q}` }).getByRole("radio", { name: "Yes" }).click();
  await page.getByRole("textbox", { name: "Note for question 6" }).fill("Documentation-only change; nothing else needed updating.");
  const pass = page.getByRole("button", { name: "Pass audit & close" });
  await expect(pass).toBeEnabled();
  await pass.click();
  await expect(stage(page)).toHaveAttribute("aria-label", "Lifecycle: Closed");

  // The CR appears in the activity feed and among the next release's candidates.
  await page.goto(`/p/${pid}/activity`);
  await expect(page.getByText(`passed the audit — ${crKey} is closed`)).toBeVisible();
  await page.goto(`/p/${pid}`);
  await expect(page.locator("section[aria-label='Next release']").getByText(crKey)).toBeVisible();
});

/** The lifecycle stepper; its label names the CR's current status. */
const stage = (page: import("@playwright/test").Page) => page.getByRole("group", { name: /^Lifecycle:/ });

/** Position of an SCI's checkbox in the new-CR form's related-SCI list. */
async function indexOfSci(page: import("@playwright/test").Page, key: string) {
  const labels = await page.locator("ul label").allTextContents();
  const i = labels.findIndex((l) => l.includes(key));
  if (i < 0) throw new Error(`${key} not in the list`);
  return i;
}
