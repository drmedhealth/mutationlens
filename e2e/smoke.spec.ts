import { expect, test, type Page } from "@playwright/test";

import { MOCK_EXPLANATION, anthropicSse } from "./fixtures/anthropic";
import { mockApis, mockProviders } from "./fixtures/apis";

const TP53 = "/explore?v=TP53%20p.R175H";

async function waitForEvidence(page: Page) {
  await expect(page.getByTestId("clinvar-result")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("gnomad-result")).toBeVisible();
}

test("home page: hero, branding and an example chip that opens the explorer", async ({ page }) => {
  await mockApis(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("See a variant in 3D");
  await expect(page.getByRole("link", { name: /Support/ }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Star on GitHub/ }).first()).toBeVisible();
  await expect(page.getByText("Developed by")).toContainText("Dr. Nilesh Panchal");
  await page
    .getByRole("button", { name: /^TP53 p\.R175H/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/explore\?v=TP53(\+|%20)p\.R175H/);
  await waitForEvidence(page);
});

test("explores TP53 p.R175H with attributed evidence from every source", async ({ page }) => {
  const calls = await mockApis(page);
  await page.goto(TP53);
  await expect(page.getByRole("heading", { name: /TP53\s+p\.R175H/ })).toBeVisible({
    timeout: 20_000,
  });
  await waitForEvidence(page);

  await expect(page.getByTestId("clinvar-result")).toContainText("ClinVar: Pathogenic, 3★");
  await expect(page.getByRole("img", { name: "3 of 4 review stars" })).toBeVisible();
  await expect(page.getByTestId("gnomad-result")).toContainText(/1 in [\d,]+/);
  await expect(page.getByTestId("am-result")).toContainText("0.986");
  await expect(page.getByTestId("uniprot-result")).toContainText("DNA binding");
  await expect(
    page.getByText(/confirm any finding with a certified clinical lab/i).first(),
  ).toBeVisible();

  // The protein map is a keyboard slider.
  const track = page.getByTestId("protein-track");
  await expect(track).toHaveAttribute("aria-valuenow", "175");
  await track.focus();
  await page.keyboard.press("ArrowRight");
  await expect(track).toHaveAttribute("aria-valuenow", "176");
  await expect(track).toHaveAttribute("aria-valuetext", /Residue 176/);
  await page.keyboard.press("v");
  await expect(track).toHaveAttribute("aria-valuenow", "175");

  // Every source answered; nothing fell back.
  const status = page.getByTestId("sources-status");
  await expect(status).not.toContainText("source unavailable");
  expect(calls.some((c) => c.includes("myvariant.info"))).toBe(false);
});

test("the structure works as 3D or as the 2D fallback", async ({ page }) => {
  await mockApis(page);
  await page.goto(TP53);
  await waitForEvidence(page);
  const viewer = page.getByTestId("structure-viewer");
  const flat = page.getByTestId("structure-2d");
  await expect(viewer.or(flat)).toBeVisible({ timeout: 20_000 });
  if (await viewer.isVisible()) {
    // Headless WebGL may or may not start; either the model loads or the 2D fallback takes over.
    await expect(page.getByText("3D structure loaded").or(flat)).toBeAttached({ timeout: 20_000 });
    if (await viewer.isVisible()) {
      await viewer.focus();
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByText("Rotated left")).toBeAttached();
      await page.getByRole("button", { name: "Show the whole protein" }).click();
      await page.getByRole("radio", { name: "2D" }).click();
    }
  }
  await expect(flat).toBeVisible();
  await expect(flat).toHaveAttribute("aria-label", /Residue 175 \(ARG\) is highlighted/);
});

test("reduced motion opens the static 2D structure", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockApis(page);
  await page.goto(TP53);
  await waitForEvidence(page);
  await expect(page.getByTestId("structure-2d")).toBeVisible({ timeout: 20_000 });
});

test("unparseable and unsupported input get a friendly message", async ({ page }) => {
  const calls = await mockApis(page);
  await page.goto("/explore?v=TP53");
  await expect(
    page.getByRole("alert").filter({ hasText: "Add the change after TP53" }),
  ).toBeVisible();
  await page.goto("/explore?v=BRCA1%20deletion%20of%20exons%208-13");
  await expect(
    page.getByRole("alert").filter({ hasText: "small insertions or deletions" }),
  ).toBeVisible();
  // Parse errors never reach the network.
  expect(calls).toEqual([]);

  await page.getByRole("textbox", { name: "Variant" }).fill("R175H");
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await expect(page.getByTestId("parse-error")).toContainText("Which gene?");
});

test("an unknown gene is explained without falling back", async ({ page }) => {
  const calls = await mockApis(page);
  await page.goto("/explore?v=FOO1%20p.R175H");
  await expect(page.getByTestId("resolve-error")).toContainText("doesn't recognise the gene");
  expect(calls.some((c) => c.includes("myvariant"))).toBe(false);
});

test("outages degrade one card at a time with labelled fallbacks", async ({ page }) => {
  await mockApis(page, { down: [/eutils\.ncbi/, /alphafold\.ebi\.ac\.uk\/api/] });
  await page.goto(TP53);
  await expect(page.getByTestId("clinvar-result")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("clinvar-result")).toContainText("Fallback in use");
  await expect(page.getByTestId("card-alphamissense")).toContainText("Source unavailable");
  await expect(page.getByText("Source unavailable: AlphaFold DB", { exact: false })).toBeVisible();
  await expect(page.getByTestId("uniprot-result")).toContainText("DNA binding");
  await expect(page.getByRole("button", { name: "Retry unavailable sources" })).toBeVisible();
});

test("a multi-allelic rsID offers an allele choice kept in the URL", async ({ page }) => {
  await mockApis(page);
  await page.goto("/explore?v=rs28934578");
  const picker = page.getByRole("group", { name: /3 alternate alleles/ });
  await expect(picker).toBeVisible({ timeout: 20_000 });
  await picker.getByText(/17-7675088-C-T/).click();
  await expect(page).toHaveURL(/allele=17-7675088-C-T/);
  await expect(page.getByRole("heading", { name: /TP53\s+p\.R175H/ })).toBeVisible();
});

test("the guided tour walks the page and closes with Escape", async ({ page }) => {
  await mockApis(page);
  await page.goto(TP53);
  await waitForEvidence(page);
  await page.getByTestId("start-tour").click();
  const tour = page.getByRole("dialog", { name: "Type any variant" });
  await expect(tour).toBeVisible();
  await tour.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("dialog", { name: "Or start from an example" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("tour")).toBeHidden();
});

test("a mocked AI explanation cites the facts and passes the check", async ({ page }) => {
  await mockApis(page);
  const ai = await mockProviders(page, anthropicSse(MOCK_EXPLANATION));
  await page.goto("/settings");
  await page.getByLabel(/Anthropic API key/).fill("sk-ant-e2e-not-a-real-key");
  await page.getByRole("button", { name: "Save key" }).click();
  await expect(page.getByText("saved, encrypted")).toBeVisible();

  await page.goto(TP53);
  await waitForEvidence(page);
  await expect(page.getByTestId("ai-facts")).toContainText("ClinVar: Pathogenic");
  const run = page.getByTestId("run-explain");
  await expect(run).toBeEnabled({ timeout: 20_000 });
  await run.click();
  await expect(page.getByTestId("ai-output")).toContainText("DNA binding", { timeout: 15_000 });
  await expect(page.getByTestId("ai-review")).toContainText("Citation check passed");

  const posts = ai.filter((c) => c.startsWith("POST"));
  expect(posts).toHaveLength(1);
  expect(posts[0]).toContain("https://api.anthropic.com/v1/messages");
});

test("methods page lists licences for every source", async ({ page }) => {
  await page.goto("/methods");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Methods");
  await expect(page.getByText(/Predictions CC BY 4\.0/)).toBeVisible();
  await expect(page.getByText("CC0 1.0 (public domain dedication)")).toBeVisible();
});

test("unknown routes show the 404 page", async ({ page }) => {
  const response = await page.goto("/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("frameshift");
});
