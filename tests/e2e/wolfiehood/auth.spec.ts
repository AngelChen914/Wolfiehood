import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood authentication and navigation', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.1 Create Account validates input and creates a $100,000 account', async ({ page }) => {
        await page.goto('/register');
        await expect(page.getByRole('button', { name: 'Create Account' })).toBeDisabled();
        await page.getByLabel('Email').fill('new@wolfiehood.test');
        await page.getByLabel('User name').fill('New Investor');
        await page.getByLabel('Password', { exact: true }).fill('password316');
        await page.getByLabel('Confirm Password').fill('password316');
        await expect(page.getByRole('button', { name: 'Create Account' })).toBeEnabled();
        await page.getByRole('button', { name: 'Create Account' }).click();
        await expect(page).toHaveURL(/\/login$/);

        await login(page, 'new@wolfiehood.test', 'password316');
        const me = await page.request.get('/api/users/me');
        expect(me.status()).toBe(200);
        expect((await me.json()).userName).toBe('New Investor');
    });

    test('2.2 Login to Account forwards the user to Portfolio', async ({ page }) => {
        await page.goto('/login');
        await page.getByLabel('Email').fill(JOE.email);
        await page.getByLabel('Password').fill(JOE.password);
        await page.getByRole('button', { name: 'Log In' }).click();
        await expect(page).toHaveURL(/\/portfolio$/);
        await expect(page.getByRole('heading', { name: 'My Portfolio' })).toBeVisible();
    });

    test('2.3 Edit Account changes username and returns to the previous screen', async ({ page }) => {
        await login(page);
        await page.goto('/lists');
        await page.getByRole('button', { name: `Account menu for ${JOE.email}` }).click();
        await page.getByRole('menuitem', { name: 'Edit Account' }).click();
        await page.getByRole('region', { name: 'Edit Account' }).getByLabel('User name').fill('Joseph Shmo');
        await page.getByRole('button', { name: 'Complete' }).click();
        await expect(page).toHaveURL(/\/lists$/);
        expect((await (await page.request.get('/api/users/me')).json()).userName).toBe('Joseph Shmo');
    });

    test('2.4 Logout returns to Welcome and blocks browser Back', async ({ page }) => {
        await login(page);
        await page.goto('/portfolio');
        await page.getByRole('button', { name: `Account menu for ${JOE.email}` }).click();
        await page.getByRole('menuitem', { name: 'Log Out' }).click();
        await expect(page).toHaveURL(/\/$/);
        await page.goBack();
        await expect(page).not.toHaveURL(/\/portfolio$/);
    });

    test('2.5 Use Site as Guest hides account-only actions', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('link', { name: 'Continue as Guest' }).click();
        await expect(page).toHaveURL(/\/markets$/);
        await expect(page.getByRole('heading', { name: 'Markets' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Trade' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Add to List' })).toHaveCount(0);
    });

    test('2.6 Navigate Site provides URLs, reload, Back and not-found feedback', async ({ page }) => {
        await login(page);
        await page.goto('/markets');
        await page.getByRole('link', { name: 'Trending', exact: true }).click();
        await expect(page).toHaveURL(/\/trending$/);
        await page.reload();
        await expect(page.getByRole('heading', { name: 'Trending Stocks' })).toBeVisible();
        await page.goBack();
        await expect(page).toHaveURL(/\/markets$/);
        await page.goto('/does-not-exist');
        await expect(page.getByRole('heading', { name: 'There is no page here.' })).toBeVisible();
    });
});



