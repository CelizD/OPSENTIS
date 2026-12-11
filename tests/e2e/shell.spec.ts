import { test, expect } from "@playwright/test";
test("sandbox shell, navigation and unknown route", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Centro de operaciones" }),
  ).toBeVisible();
  await expect(
    page.getByText("SANDBOX · Datos sintéticos · Sin conexiones reales"),
  ).toBeVisible();
  await page.getByRole("link", { name: "projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inventario CMDB" }),
  ).toBeVisible();
  const res = await page.goto("/not-a-section");
  expect(res?.status()).toBe(404);
});
