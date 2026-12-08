import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood markets and trending', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.7 View Market Overview shows the latest close date and market sections', async ({ page }) => {
        await page.goto('/markets');
        await expect(page.getByRole('heading', { name: 'Markets' })).toBeVisible();
        await expect(page.getByText(/Closing prices for/i).first()).toBeVisible();
        await expect(page.getByRole('region', { name: 'Find Stocks' })).toBeVisible();
        await expect(page.locator('span').filter({ hasText: /^S&P 500$/ })).toBeVisible();
        await expect(page.locator('span').filter({ hasText: /^Dow 30$/ })).toBeVisible();
        await expect(page.locator('span').filter({ hasText: /^NASDAQ$/ })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Sectors today' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Top gainers (S&P 500)' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Top losers (S&P 500)' })).toBeVisible();
        await expect(page.getByRole('heading', { name: 'Most active' })).toBeVisible();
    });

    test('2.8 Find Stocks combines filters correctly', async ({ page }) => {
        await page.goto('/markets');
        const finder = page.getByRole('region', { name: 'Find Stocks' });
        await finder.getByPlaceholder('Symbol or name').fill('AAPL');
        await finder.locator('select').nth(1).selectOption('SP500');
        await finder.locator('select').nth(3).selectOption('stock');
        await finder.getByPlaceholder('Max $').fill('300');
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        await expect(finder.getByRole('link', { name: 'AAPL' })).toBeVisible();
        await expect(finder.getByText(/AAPL|Apple/).first()).toBeVisible();
        await expect(page).toHaveURL(/query=AAPL/);
        const response = await page.request.get('/api/stocks?query=AAPL&index=SP500&type=stock&maxPrice=300');
        expect(response.status()).toBe(200);
        const pageData = await response.json();
        expect(pageData.total).toBeGreaterThanOrEqual(1);
        expect(pageData.items.every((stock: { symbol: string }) => stock.symbol === 'AAPL')).toBe(true);
    });

    test('2.9 Sort Stocks updates results by the selected sort', async ({ page }) => {
        await page.goto('/markets');
        await page.getByRole('region', { name: 'Find Stocks' }).getByLabel('Sort').selectOption('price_desc');
        await expect(page).toHaveURL(/sort=price_desc/);
        const response = await page.request.get('/api/stocks?sort=price_desc&pageSize=100');
        expect(response.status()).toBe(200);
        const result = await response.json();
        const priced = result.items
            .map((stock: { price: number | null }) => stock.price)
            .filter((price: number | null): price is number => price !== null);
        expect(priced).toEqual([...priced].sort((a, b) => b - a));
    });

    test('2.10 Research Stock shows its available fundamentals', async ({ page }) => {
        await page.goto('/stocks/AAPL');
        await expect(page).toHaveURL(/\/stocks\/AAPL$/);
        await expect(page.getByRole('heading', { name: /AAPL|Apple/i })).toBeVisible();
        const fundamentals = page.getByRole('region', { name: /Fundamentals/ });
        await expect(fundamentals).toContainText('Revenue');
        await expect(fundamentals).toContainText('Net income');
        await expect(fundamentals).toContainText('EPS');
    });

    test('2.22 View Trending Stocks ranks live published opinions and explains the score', async ({ page }) => {
        await page.goto('/trending');
        await expect(page.getByRole('heading', { name: 'Trending Stocks' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'How the score works' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Top 25 Stocks' })).toBeVisible();
        const table = page.getByRole('region', { name: 'Top 25 Stocks' }).getByRole('table');
        await expect(table.getByRole('columnheader', { name: 'Score' })).toBeVisible();
        await expect(table.getByRole('row').first()).toBeVisible();
        const response = await page.request.get('/api/trending');
        expect(response.status()).toBe(200);
        expect((await response.json()).items.length).toBeGreaterThan(0);
    });
});
