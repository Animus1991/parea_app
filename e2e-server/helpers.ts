import { expect, type Page } from '@playwright/test';

/** Sign in as the demo guest (Alex, u1) — same as e2e/a11y-helpers. */
export async function enterDemoGuest(page: Page) {
  await page.goto('/login', { timeout: 120_000 });
  await page.getByRole('button', { name: /Explore as guest|Εξερεύνηση ως επισκέπτης/i }).click();
  await expect(page).toHaveURL('/');
  await expect(page.locator('#main-content')).toBeVisible();
}

/** What the app persisted on this device (zustand, key nakamas-store-v1). */
export async function persistedState<T = Record<string, unknown>>(page: Page): Promise<T> {
  return page.evaluate(() => {
    const raw = localStorage.getItem('nakamas-store-v1');
    return (raw ? JSON.parse(raw).state : {}) as never;
  });
}

/** Another person's device, for API calls in demo mode (server honours it outside production). */
export const asDemoUser = (id: string) => ({ 'X-Demo-User': id });
