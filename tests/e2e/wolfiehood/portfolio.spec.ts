import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood portfolio and trading', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.11 Buy or Sell Stock fills a whole-share trade atomically', async ({ page }) => {
        await login(page);
        await page.goto('/stocks/KO');
        await page.getByRole('button', { name: 'Trade' }).click();
        await page.locator('#trade-shares').fill('10');
        await expect(page.getByText(/Estimated total:/)).toContainText('$712.50');
        await page.getByRole('button', { name: 'Place Order' }).click();
        await expect(page).toHaveURL(/\/portfolio$/);
        await expect(page.getByText(/KO/i).first()).toBeVisible();
        const portfolio = await page.request.get('/api/portfolio');
        const tradePage = await page.request.get('/api/portfolio/trades');
        expect(portfolio.status()).toBe(200);
        expect(tradePage.status()).toBe(200);
        const account = await portfolio.json();
        expect(account.cash).toBe(97287.5);
        expect(account.positions).toContainEqual(expect.objectContaining({ symbol: 'KO', shares: 10 }));
        expect((await tradePage.json()).items).toContainEqual(expect.objectContaining({ side: 'buy', symbol: 'KO', shares: 10 }));
    });

    test('2.12 View Portfolio shows cash, holdings and trade history', async ({ page }) => {
        await login(page);
        await page.goto('/portfolio');
        await expect(page.getByRole('heading', { name: 'My Portfolio' })).toBeVisible();
        await expect(page.getByText(/\$|simulated|Cash/i).first()).toBeVisible();
        await expect(page.getByText(/AAPL/i).first()).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Trade history' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Trade history' }).getByRole('link', { name: 'AAPL' })).toBeVisible();
        const tradePage = await page.request.get('/api/portfolio/trades');
        expect(tradePage.status()).toBe(200);
        expect((await tradePage.json()).items).toContainEqual(expect.objectContaining({ symbol: 'AAPL', side: 'buy', shares: 10 }));
    });

    test('2.13 Start Portfolio Over restores cash and removes trades', async ({ page }) => {
        await login(page);
        await page.goto('/portfolio');
        await page.getByRole('button', { name: 'Start over', exact: true }).click();
        await page.locator('#confirm-accept-button').click();
        await expect(page.getByText(/No positions|No trades/i).first()).toBeVisible();
        const portfolio = await page.request.get('/api/portfolio');
        expect(portfolio.status()).toBe(200);
        const account = await portfolio.json();
        expect(account.cash).toBe(100000);
        expect(account.positions).toEqual([]);
        const trades = await page.request.get('/api/portfolio/trades');
        expect((await trades.json()).total).toBe(0);
    });
});
