import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood investors and sharing', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.28 Find Investors searches names without exposing email', async ({ page }) => {
        await page.goto('/investors');
        await page.getByLabel('User name').fill('Shmo');
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByText('Joe Shmo')).toBeVisible();
        const result = await page.request.get('/api/investors?query=Shmo');
        expect(result.status()).toBe(200);
        expect(JSON.stringify(await result.json())).not.toContain('@');
    });

    test('2.29 View Leaderboard ranks public and private investors', async ({ page }) => {
        await page.goto('/investors');
        await expect(page.getByRole('heading', { name: 'Find Investors' })).toBeVisible();
        const table = page.getByRole('table');
        await expect(table.getByRole('columnheader', { name: 'Rank' })).toBeVisible();
        await expect(table.getByRole('link', { name: /Joe Shmo/ })).toBeVisible();
        const response = await page.request.get('/api/investors?sort=return_desc');
        expect(response.status()).toBe(200);
        const result = await response.json();
        expect(result.items.length).toBeGreaterThan(0);
        expect(result.items[0].rank).toBe(1);
        expect(result.items.every((investor: { rank: number }, index: number) =>
            index === 0 || investor.rank > 0)).toBe(true);
    });

    test('2.30 View Investor Profile hides private portfolio holdings', async ({ page }) => {
        await login(page);
        const privacy = await page.request.patch('/api/users/me', { data: { sharePortfolio: false } });
        expect(privacy.status()).toBe(200);
        await page.request.post('/api/auth/logout');
        await login(page, JANE.email, JANE.password);
        const search = await page.request.get('/api/investors?query=Joe');
        const joe = (await search.json()).items.find((investor: { userName: string }) => investor.userName === 'Joe Shmo');
        expect(joe).toBeTruthy();
        await page.goto(`/investors/${joe.id}`);
        await expect(page).toHaveURL(/\/investors\/.+$/);
        await expect(page.getByRole('heading', { name: 'Investor Profile' })).toBeVisible();
        await expect(page.getByText('Private', { exact: true })).toBeVisible();
        await expect(page.getByText('This investor keeps their portfolio private.')).toBeVisible();
        await expect(page.getByRole('region', { name: 'Public Lists' })).toBeVisible();
    });

    test('2.31 Share Portfolio toggles public and private visibility', async ({ page }) => {
        await login(page);
        await page.goto('/account');
        await page.getByLabel('Share my portfolio').uncheck();
        await page.getByRole('button', { name: 'Complete' }).click();
        const privateMe = await page.request.get('/api/users/me');
        expect(privateMe.status()).toBe(200);
        expect((await privateMe.json()).sharePortfolio).toBe(false);
        await page.request.post('/api/auth/logout');
        await login(page, JANE.email, JANE.password);
        const search = await page.request.get('/api/investors?query=Joe');
        const joe = (await search.json()).items.find((investor: { userName: string }) => investor.userName === 'Joe Shmo');
        expect(joe).toBeTruthy();
        await page.goto(`/investors/${joe.id}`);
        await expect(page.getByText('Private', { exact: true })).toBeVisible();
        await expect(page.getByText('This investor keeps their portfolio private.')).toBeVisible();
    });
});
