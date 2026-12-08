import { test, expect } from '@playwright/test';
import { JOE, JANE, JOE_LIST, JANE_DRAFT, JOE_COMMENT, reset, login } from '../support/wolfiehood';

test.describe('Wolfiehood authorization and privacy', () => {
    test.beforeEach(async ({ page }) => {
        await reset(page);
    });

    test('guest routes are redirected and protected APIs return 401', async ({ page }) => {
        await page.goto('/portfolio');
        await expect(page).toHaveURL(/\/login$/);
        await page.goto('/account');
        await expect(page).toHaveURL(/\/login$/);

        for (const [method, path] of [
            ['get', '/api/portfolio'],
            ['get', '/api/users/me'],
            ['post', '/api/trades']
        ] as const) {
            const response = method === 'get'
                ? await page.request.get(path)
                : await page.request.post(path, { data: {} });
            expect(response.status()).toBe(401);
        }
    });

    test('another user cannot open or edit a private draft', async ({ page }) => {
        await login(page);
        const get = await page.request.get(`/api/lists/${JANE_DRAFT}`);
        expect(get.status()).toBe(404);
        const edit = await page.request.put(`/api/lists/${JANE_DRAFT}`, {
            data: { description: 'stolen', items: [], publish: false }
        });
        expect([404, 403]).toContain(edit.status());
    });

    test('only the comment author can edit or delete it', async ({ page }) => {
        await login(page, JANE.email, JANE.password);
        const edit = await page.request.patch(`/api/comments/${JOE_COMMENT}`, {
            data: { body: 'not my comment' }
        });
        expect(edit.status()).toBe(403);
        const remove = await page.request.delete(`/api/comments/${JOE_COMMENT}`);
        expect(remove.status()).toBe(403);
    });

    test('a stock cannot be added to one draft more than once', async ({ page }) => {
        await login(page);
        const created = await page.request.post('/api/lists', { data: {} });
        expect(created.status()).toBe(201);
        const id = (await created.json()).id;
        const first = await page.request.post(`/api/lists/${id}/items`, {
            data: { symbol: 'MSFT', rating: 'BUY' }
        });
        expect(first.status()).toBe(200);
        const duplicate = await page.request.post(`/api/lists/${id}/items`, {
            data: { symbol: 'MSFT', rating: 'SELL' }
        });
        expect(duplicate.status()).toBe(409);
    });

    test('list and comment likes are idempotent', async ({ page }) => {
        await login(page, JANE.email, JANE.password);
        const firstListLike = await page.request.put(`/api/lists/${JOE_LIST}/like`);
        const secondListLike = await page.request.put(`/api/lists/${JOE_LIST}/like`);
        expect(firstListLike.status()).toBe(200);
        expect(secondListLike.status()).toBe(200);
        expect((await secondListLike.json()).likeCount).toBe(1);

        const firstCommentLike = await page.request.put(`/api/comments/${JOE_COMMENT}/like`);
        const secondCommentLike = await page.request.put(`/api/comments/${JOE_COMMENT}/like`);
        expect(firstCommentLike.status()).toBe(200);
        expect(secondCommentLike.status()).toBe(200);
        expect((await secondCommentLike.json()).likeCount).toBe(1);
    });

    test('private portfolio holdings are not sent to another investor', async ({ page }) => {
        await login(page);
        const privacy = await page.request.patch('/api/users/me', { data: { sharePortfolio: false } });
        expect(privacy.status()).toBe(200);
        expect((await privacy.json()).sharePortfolio).toBe(false);
        await page.request.post('/api/auth/logout');
        await login(page, JANE.email, JANE.password);

        const search = await page.request.get('/api/investors?query=Joe');
        const joe = (await search.json()).items.find((investor: { userName: string }) => investor.userName === 'Joe Shmo');
        expect(joe).toBeTruthy();

        const profile = await page.request.get(`/api/investors/${joe.id}`);
        expect(profile.status()).toBe(200);
        const investor = await profile.json();
        expect(investor.isPrivate).toBe(true);
        expect(investor.holdings).toBeNull();
    });

    test('invalid trades are refused and leave the portfolio unchanged', async ({ page }) => {
        await login(page);
        const beforePortfolio = await (await page.request.get('/api/portfolio')).json();
        const beforeTrades = await (await page.request.get('/api/portfolio/trades')).json();

        const fractional = await page.request.post('/api/trades', {
            data: { symbol: 'KO', side: 'buy', shares: 1.5 }
        });
        expect(fractional.status()).toBe(400);

        const oversell = await page.request.post('/api/trades', {
            data: { symbol: 'AAPL', side: 'sell', shares: 1000000 }
        });
        expect(oversell.status()).toBe(400);

        const insufficientCash = await page.request.post('/api/trades', {
            data: { symbol: 'AAPL', side: 'buy', shares: 1000000 }
        });
        expect(insufficientCash.status()).toBe(400);

        const afterPortfolio = await (await page.request.get('/api/portfolio')).json();
        const afterTrades = await (await page.request.get('/api/portfolio/trades')).json();
        expect(afterPortfolio).toEqual(beforePortfolio);
        expect(afterTrades).toEqual(beforeTrades);
    });
});
