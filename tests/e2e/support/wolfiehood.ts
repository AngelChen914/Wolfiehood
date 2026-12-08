import { expect, type Page } from '@playwright/test';

export const JOE = { email: 'joe@shmo.com', password: '12345678', userName: 'Joe Shmo' };
export const JANE = { email: 'jane@doe.com', password: 'abcdefgh', userName: 'Jane Doe' };
export const JOE_LIST = '20000000-0000-4000-8000-000000000001';
export const JANE_DRAFT = '20000000-0000-4000-8000-000000000002';
export const JOE_COMMENT = '30000000-0000-4000-8000-000000000001';

export async function reset(page: Page) {
    const response = await page.request.post('http://localhost:4100/test/reset');
    expect(response.ok(), 'test database reset failed').toBe(true);
}

export async function login(page: Page, email = JOE.email, password = JOE.password) {
    const response = await page.request.post('/api/auth/login', { data: { email, password } });
    expect(response.ok(), `login failed for ${email}`).toBe(true);
}
