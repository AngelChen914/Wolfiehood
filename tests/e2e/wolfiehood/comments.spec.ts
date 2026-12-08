import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood comments', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('2.23 Post Comment rejects blank text and accepts plain text', async ({ page }) => {
        await login(page);
        await page.goto('/stocks/AAPL');
        await expect(page.getByRole('button', { name: 'Post', exact: true })).toBeDisabled();
        await page.getByPlaceholder('Add a comment').fill('<b>plain text comment</b>');
        await page.getByRole('button', { name: 'Post', exact: true }).click();
        await expect(page.getByText('<b>plain text comment</b>', { exact: true })).toBeVisible();
    });

    test('2.24 Reply to Comment adds one indented reply', async ({ page }) => {
        await login(page);
        const response = await page.request.post(`/api/comments/${JOE_COMMENT}/replies`, { data: { body: 'Agreed.' } });
        expect(response.status()).toBe(201);
        await page.goto('/stocks/AAPL');
        await expect(page.getByText('Agreed.', { exact: true })).toBeVisible();
        const reply = page.getByText('Agreed.', { exact: true }).locator('xpath=ancestor::li[1]');
        await expect(reply.getByRole('button', { name: 'Reply' })).toHaveCount(0);
        const nestedReplies = page.locator('ul.border-l');
        await expect(nestedReplies).toContainText('Agreed.');
        await expect(nestedReplies.first()).toHaveClass(/border-l/);
    });

    test('2.25 Edit Comment changes text and marks it edited', async ({ page }) => {
        await login(page);
        await page.goto('/stocks/AAPL');
        const comment = page.locator('li').filter({ hasText: 'Joe Shmo' }).first();
        await comment.getByRole('button', { name: 'Edit', exact: true }).click();
        await comment.getByRole('textbox').fill('Fixed typo.');
        await comment.getByRole('button', { name: 'Save', exact: true }).click();
        await expect(comment).toContainText('Fixed typo.');
        await expect(comment).toContainText(/edited/i);
    });

    test('2.26 Delete Comment verifies and removes the comment and replies', async ({ page }) => {
        await login(page);
        await page.goto('/stocks/AAPL');
        await page.request.post(`/api/comments/${JOE_COMMENT}/replies`, { data: { body: 'Reply to remove' } });
        await page.reload();
        await expect(page.getByText('Reply to remove', { exact: true })).toBeVisible();
        const parentComment = page.locator('li').filter({ hasText: 'Owls are underrated.' }).first();
        const parentActions = parentComment.locator(':scope > div.mt-1');
        await parentActions.getByRole('button', { name: 'Delete', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await parentActions.getByRole('button', { name: 'Delete', exact: true }).click();
        await page.locator('#confirm-accept-button').click();
        await expect(page.getByText('Owls are underrated.', { exact: true })).toHaveCount(0);
        const deleted = await page.request.get(`/api/stocks/AAPL/comments`);
        expect(deleted.status()).toBe(200);
        const remaining = JSON.stringify(await deleted.json());
        expect(remaining).not.toContain('Owls are underrated.');
        expect(remaining).not.toContain('Reply to remove');
    });

    test('2.27 Like Comment toggles once and supports liked sorting', async ({ page }) => {
        await login(page);
        await page.goto('/stocks/AAPL');
        const comment = page.locator('li').filter({ hasText: 'Owls are underrated.' }).first();
        await comment.getByRole('button', { name: 'Like (0)', exact: true }).click();
        await expect(comment.getByRole('button', { name: 'Like (1)', exact: true })).toBeVisible();
        await comment.getByRole('button', { name: 'Like (1)', exact: true }).click();
        await expect(comment.getByRole('button', { name: 'Like (0)', exact: true })).toBeVisible();
        await comment.getByRole('button', { name: 'Like (0)', exact: true }).click();
        await page.request.post('/api/stocks/AAPL/comments', { data: { body: 'A less-liked comment' } });
        await page.reload();
        await page.getByLabel('Sort comments').selectOption('liked');
        await expect(page.getByText(/Owls are underrated/i)).toBeVisible();
        const commentRows = await page.locator('li').allTextContents();
        const likedIndex = commentRows.findIndex((text) => text.includes('Owls are underrated.'));
        const lessLikedIndex = commentRows.findIndex((text) => text.includes('A less-liked comment'));
        expect(likedIndex).toBeGreaterThanOrEqual(0);
        expect(lessLikedIndex).toBeGreaterThanOrEqual(0);
        expect(likedIndex).toBeLessThan(lessLikedIndex);
    });
});
