import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood recommendation lists', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.14 Create List creates an empty owned draft', async ({ page }) => {
        await login(page);
        await page.goto('/lists');
        await page.getByRole('button', { name: 'Create List' }).click();
        await expect(page.locator('#edit-list-modal-heading')).toBeVisible();
        await expect(page.getByText(/No stocks yet/).last()).toBeVisible();
        await page.getByRole('button', { name: 'Save Draft' }).click();
        await expect(page.locator('#edit-list-modal-heading')).toHaveCount(0);
        await expect(page.locator('#list-card-container')).toContainText('Draft');
        const drafts = await page.request.get('/api/users/self/drafts');
        expect(drafts.status()).toBe(200);
        expect((await drafts.json()).length).toBeGreaterThanOrEqual(1);
    });

    test('2.15 Edit List saves and publishes only from an owned draft', async ({ page }) => {
        await login(page);

        const created = await page.request.post('/api/lists', { data: {} });
        expect(created.status()).toBe(201);
        const id = (await created.json()).id;

        const edited = await page.request.put(`/api/lists/${id}`, {
            data: {
                description: 'My updated investment recommendations',
                items: [{ symbol: 'AAPL', rating: 'BUY', targetPrice: 250, note: 'Core holding' }],
                publish: true
            }
        });
        expect(edited.status()).toBe(200);
        expect((await edited.json()).description).toBe('My updated investment recommendations');

        const hiddenDraft = await page.request.get(`/api/lists/${JANE_DRAFT}`);
        expect(hiddenDraft.status()).toBe(404);

        const unauthorizedEdit = await page.request.put(`/api/lists/${JANE_DRAFT}`, {
            data: { description: 'Stolen', items: [], publish: false }
        });
        expect([403, 404]).toContain(unauthorizedEdit.status());
    });

    test('2.16 Add Stock to List adds a rated stock to a draft', async ({ page }) => {
        await login(page);
        const created = await page.request.post('/api/lists', { data: {} });
        expect(created.status()).toBe(201);
        const id = (await created.json()).id;
        const added = await page.request.post(`/api/lists/${id}/items`, { data: { symbol: 'MSFT', rating: 'BUY' } });
        expect(added.status()).toBe(200);
    });

    test('2.17 Copy List creates an independent draft', async ({ page }) => {
        await login(page);
        const copied = await page.request.post(`/api/lists/${JOE_LIST}/duplicate`);
        expect(copied.status()).toBe(201);
        const copy = await copied.json();
        expect(copy.id).not.toBe(JOE_LIST);
        await page.goto(`/lists/${copy.id}`);
        await expect(page.locator('#list-title')).toHaveText('Draft');
    });

    test('2.18 Delete List removes owned lists and can be cancelled', async ({ page }) => {
        await login(page);
        await page.goto(`/lists/${JOE_LIST}`);
        await page.getByRole('button', { name: 'Delete' }).click();
        await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: 'Delete' }).click();
        await page.locator('#confirm-accept-button').click();
        await expect(page).toHaveURL(/\/lists$/);
        const deleted = await page.request.get(`/api/lists/${JOE_LIST}`);
        expect(deleted.status()).toBe(404);
    });

    test('2.19 Find Lists combines owner and symbol criteria', async ({ page }) => {
        await login(page);
        await page.goto('/lists');
        await page.getByLabel("Owner's user name").fill('Joe');
        await page.getByLabel('Contains symbol').fill('AAPL');
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page).toHaveURL(/owner=Joe.*symbol=AAPL|symbol=AAPL.*owner=Joe/);
        const cards = page.locator('#list-card-container > li');
        await expect(cards.first()).toContainText('@Joe Shmo');
        await expect(cards.first()).toContainText('AAPL');
        const response = await page.request.get('/api/lists?owner=Joe&symbol=AAPL');
        expect(response.status()).toBe(200);
        const result = await response.json();
        expect(result.items.length).toBeGreaterThanOrEqual(1);
        expect(result.items.every((list: { owner: string; symbols: string[] }) =>
            list.owner.includes('Joe') && list.symbols.includes('AAPL'))).toBe(true);
    });

    test('2.20 Sort Lists applies a single list sort across pages', async ({ page }) => {
        await login(page);
        await page.goto('/lists');
        await page.locator('#list-sort').selectOption('likes_desc');
        await expect(page).toHaveURL(/sort=likes_desc/);
        const response = await page.request.get('/api/lists?sort=likes_desc');
        expect(response.status()).toBe(200);
        const result = await response.json();
        const counts = result.items.map((list: { likeCount: number }) => list.likeCount);
        expect(counts).toEqual([...counts].sort((a, b) => b - a));
    });

    test('2.21 Like List toggles a registered user like', async ({ page }) => {
        await login(page);
        await page.goto(`/lists/${JOE_LIST}`);
        const like = page.getByRole('button', { name: /Like \(/ });
        await like.click();
        await expect(page.getByRole('button', { name: /Liked \(/ })).toBeVisible();
        await page.getByRole('button', { name: /Liked \(/ }).click();
        await expect(page.getByRole('button', { name: /Like \(/ })).toBeVisible();
    });
});
