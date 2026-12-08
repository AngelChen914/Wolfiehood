import { createHash } from 'node:crypto';
import { DATABASE_URL } from '../src/config';
import { hashPassword } from '../src/auth/passwords';
import { closeDatabase, connectDatabase, withTransaction } from '../src/db';

const USERS = 500;
const LISTS = 2000;
const COMMENTS = 20000;
const TRADES = 51000;
const LIST_LIKES = 10000;
const COMMENT_LIKES = 6000;
const STOCKS = 600;
const TICKS = 10000;
const HOUR = 60 * 60 * 1000;

type Client = Parameters<Parameters<typeof withTransaction>[0]>[0];
type Rows = unknown[][];

const FIRST_NAMES = ['Michael', 'John', 'James', 'Robert', 'David', 'William', 'Richard', 'Joseph', 'Thomas', 'Christopher',
    'Charles', 'Daniel', 'Matthew', 'Anthony', 'Mark', 'Steven', 'Andrew', 'Donald', 'Joshua', 'Paul', 'Kevin', 'Kenneth',
    'Brian', 'Timothy', 'Ronald', 'Jason', 'George', 'Edward', 'Jeffrey', 'Lisa', 'Sarah', 'Karen', 'Jessica', 'Susan', 'Barbara',
    'Elizabeth', 'Mary', 'Patricia', 'Jennifer', 'Linda'];
const LAST_NAMES = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez',
    'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin',
    'Lee', 'Perez', 'Thompson', 'White', 'Harris', 'Sanchez', 'Ramirez', 'Lewis', 'Robinson', 'Walker', 'Young', 'Allen',
    'King', 'Wright', 'Scott', 'Torres', 'Hill', 'Flores', 'Green', 'Adams'];
const DESCRIPTIONS = ['Cheap.', 'My core picks.', 'Steady dividends.', 'Playing it safe.', 'Good businesses.',
    'Expensive.', 'Hold.', 'Cautious list.', 'Underrated.', 'Updated after the latest.'];
const NOTES = ['Strong balance sheet.', 'Priced too high.', 'Waiting for a better entry.', 'Waiting for a dip.',
    'Adding on dips.', 'Dividend looks good.', 'Too much debt.', 'Looks good.', 'Selling.', 'Under consideration.'];
const COMMENT_TEXTS = ['Looks fairly valued.', 'Looks badly valued.', 'Does anyone know why it moved today?',
    'Better than expected.', 'I would wait before buying.', 'Selling.', 'Underrated.', 'Careful.',
    'Holding for the long term.', 'Holding for the short term.'];
const REPLY_TEXTS = ['Agreed.', 'I disagree.', 'I see it differently.', 'I see.', 'Okay.', 'Yes.', 'Not sure.',
    'That is what I thought.', "Yeah.", "Nah."];

let state = 1;
let seedText = '1';
let counter = 0;

function mulberry32(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const randomInt = (min: number, max: number) => min + Math.floor(mulberry32() * (max - min + 1));
const pick = <T>(items: readonly T[]): T => items[randomInt(0, items.length - 1)];
const chance = (probability: number) => mulberry32() < probability;

const popular = (count: number) => Math.floor(count * mulberry32() ** 2);

const sinceThen = (start: number, now: number) => start + (now - start) * Math.sqrt(mulberry32());

function uuid(): string {
    const hex = createHash('md5').update(`${seedText}:${counter++}`).digest('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function decimal(ticks: number): string {
    const digits = String(ticks).padStart(5, '0');
    return `${digits.slice(0, -4)}.${digits.slice(-4)}`;
}

const time = (ms: number) => new Date(ms).toISOString();

function share(total: number, minimum: number): number[] {
    const counts = Array.from({ length: USERS }, () => minimum);
    for (let n = USERS * minimum; n < total; n++) counts[popular(USERS)]++;
    return counts;
}

async function insert(client: Client, table: string, columns: Array<[string, string]>, rows: Rows) {
    const names = columns.map(([name]) => name).join(', ');
    const arrays = columns.map(([, type], i) => `$${i + 1}::${type}[]`).join(', ');
    for (let from = 0; from < rows.length; from += 5000) {
        const chunk = rows.slice(from, from + 5000);
        await client.query(`INSERT INTO ${table} (${names}) SELECT * FROM unnest(${arrays})`, columns.map((_, i) => chunk.map(row => row[i])));}
}

interface Market {
    pool: string[];
    closes: Map<string, Map<string, number>>;
    dates: string[];
}

async function loadMarket(client: Client): Promise<Market> {
    const pool: string[] = (await client.query(`SELECT s.symbol FROM stocks s JOIN stats t ON t.symbol = s.symbol WHERE t.stock_close IS NOT NULL ORDER BY t.market_cap DESC NULLS LAST, s.symbol LIMIT $1`, [STOCKS])).rows.map(r => r.symbol);

    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(Date.now());
    const closes = new Map<string, Map<string, number>>(pool.map(symbol => [symbol, new Map()]));
    const days = new Set<string>();
    const prices = (await client.query(
        `SELECT symbol, trade_date::text AS day, daily_stock_close::text AS close
        FROM daily_market WHERE symbol = ANY($1) AND daily_stock_close > 0 ORDER BY trade_date`, [pool])).rows;
    for (const { symbol, day, close } of prices) {
        if (day >= today) continue;
        closes.get(symbol)!.set(day, Math.round(Number(close) * TICKS));
        days.add(day);
    }

    const dates = [...days].sort();
    if (pool.length < 10 || dates.length < 10) throw new Error('Import the market data first (npm run universe, then npm run prices).');
    return { pool, closes, dates };
}

const popularStock = (market: Market) => market.pool[popular(market.pool.length)];

interface SampleUser {
    id: string;
    name: string;
    email: string;
    password: string;
    isPublic: boolean;
    firstDay: number;
    joinedAt: number;
    cash: number;
    positions: Map<string, { shares: number; avgCost: number }>;
}

function buildUsers(market: Market, hashes: string[]): SampleUser[] {
    const lastDay = market.dates.length - 1;
    return Array.from({ length: USERS }, (_, i) => {
        const first = pick(FIRST_NAMES);
        const last = pick(LAST_NAMES);
        const firstDay = i === 0 ? 0 : randomInt(0, lastDay - 8);
        return {
            id: uuid(),
            name: i === 0 ? 'Joe Shmo' : i === 1 ? 'Jane Doe' : `${first} ${last}`,
            email: i === 0 ? 'joe@shmo.com' : i === 1 ? 'jane@doe.com' : `${first}.${last}.${i}@example.com`.toLowerCase(),
            password: hashes[Math.min(i, 2)],
            isPublic: i < 2 || chance(0.8),
            firstDay,
            joinedAt: Date.parse(`${market.dates[firstDay]}T12:00:00Z`),
            cash: 100000 * TICKS,
            positions: new Map()
        };
    });
}

function buildTrades(users: SampleUser[], market: Market): Rows {
    const lastDay = market.dates.length - 1;
    const counts = share(TRADES, 3);
    const rows: Rows = [];

    users.forEach((user, index) => {
        const days = Array.from({ length: counts[index] }, () => randomInt(user.firstDay, lastDay)).sort((a, b) => a - b);
        let tradesToday = 0;

        days.forEach((day, n) => {
            tradesToday = day === days[n - 1] ? tradesToday + 1 : 0;
            const date = market.dates[day];

            for (let attempt = 0; attempt < 20; attempt++) {
                const held = [...user.positions.keys()];
                const buying = held.length === 0 || (attempt < 10 && chance(0.6));
                const symbol = buying ? popularStock(market) : pick(held);
                const price = market.closes.get(symbol)!.get(date);
                if (price === undefined) continue;

                const position = user.positions.get(symbol) ?? { shares: 0, avgCost: 0 };
                let shares: number;
                if (buying) {
                    shares = Math.floor(user.cash * (0.02 + 0.28 * mulberry32()) / price);
                    if (shares < 1) continue;
                    position.avgCost = (position.shares * position.avgCost + shares * price / TICKS) / (position.shares + shares);
                    position.shares += shares;
                    user.positions.set(symbol, position);
                    user.cash -= shares * price;
                } else {
                    shares = chance(0.5) ? position.shares : randomInt(1, position.shares);
                    position.shares -= shares;
                    if (position.shares === 0) user.positions.delete(symbol);
                    user.cash += shares * price;
                }
                rows.push([uuid(), user.id, buying ? 'buy' : 'sell', symbol, shares, decimal(price), date, time(Date.parse(`${date}T22:00:00Z`) + tradesToday * 1000)]);
                break;
            }
        });
    });
    return rows;
}

interface Target {
    id: string;
    ownerIndex: number;
    at: number;
    stock?: string | null;
    list?: string | null;
}

function buildLists(users: SampleUser[], market: Market, now: number) {
    const counts = share(LISTS, 1);
    const published: Target[] = [];
    const listRows: Rows = [];
    const itemRows: Rows = [];

    users.forEach((user, index) => {
        const favourites = Array.from({ length: 10 }, () => popularStock(market));
        const ratings = new Map<string, number>();
        const times = Array.from({ length: counts[index] }, () => sinceThen(user.joinedAt + HOUR, now)).sort((a, b) => a - b);

        times.forEach((at, n) => {
            const isDraft = counts[index] > 1 && n === times.length - 1 && chance(0.15);
            const id = uuid();
            if (!isDraft) published.push({ id, ownerIndex: index, at });
            listRows.push([id, user.id, chance(0.8) ? pick(DESCRIPTIONS) : '', isDraft ? null : time(at), time(isDraft ? Math.max(user.joinedAt, at - randomInt(1, 72) * HOUR) : at)]);

            const chosen = new Set<string>();
            const wanted = isDraft ? randomInt(1, 6) : randomInt(3, 12);
            for (let tries = 0; chosen.size < wanted && tries < 100; tries++) {
                chosen.add(chance(0.7) ? pick(favourites) : popularStock(market));
            }

            [...chosen].forEach((symbol, position) => {
                let rating = ratings.get(symbol) ?? randomInt(-2, 2);
                if (chance(0.4)) rating = Math.max(-2, Math.min(2, rating + pick([-2, -1, 1, 2])));
                ratings.set(symbol, rating);
                const latest = [...market.closes.get(symbol)!.values()].pop()! / TICKS;
                const target = chance(0.7) ? Math.max(0.01, latest * (1 + rating * 0.07 + (mulberry32() - 0.5) * 0.1)).toFixed(2) : null;
                itemRows.push([id, symbol, position, rating, target, chance(0.4) ? pick(NOTES) : null]);
            });
        });
    });
    return { published, listRows, itemRows };
}

function buildComments(users: SampleUser[], published: Target[], market: Market, now: number) {
    const comments: Target[] = [];
    const rows: Rows = [];
    const replyRows: Rows = [];
    const topLevel = Math.round(COMMENTS * 0.7);

    for (let n = 0; n < COMMENTS; n++) {
        const isReply = n >= topLevel;
        const parent = isReply ? comments[popular(topLevel)] : null;
        const list = parent ? null : chance(0.35) ? published[popular(published.length)] : null;
        const author = popular(USERS);
        const start = Math.max(users[author].joinedAt, parent ? parent.at + 60000 : list?.at ?? 0);
        const at = sinceThen(Math.min(start, now), now);
        const stock = parent ? parent.stock! : list ? null : popularStock(market);
        const listId = parent ? parent.list! : list?.id ?? null;
        const id = uuid();

        comments.push({ id, ownerIndex: author, at, stock, list: listId });
        (isReply ? replyRows : rows).push([id, users[author].id, stock, listId, parent?.id ?? null,
            pick(isReply ? REPLY_TEXTS : COMMENT_TEXTS), time(at), time(at)]);
    }
    return { comments, rows: [...rows, ...replyRows] };
}

function buildLikes(count: number, users: SampleUser[], targets: Target[], now: number): Rows {
    const rows: Rows = [];
    const done = new Set<string>();
    for (let tries = 0; rows.length < count && tries < count * 20; tries++) {
        const target = targets[popular(targets.length)];
        const liker = popular(USERS);
        const key = `${target.id}|${liker}`;
        if (liker === target.ownerIndex || done.has(key)) continue;
        done.add(key);
        rows.push([target.id, users[liker].id, time(sinceThen(Math.max(target.at, users[liker].joinedAt), now))]);
    }
    return rows;
}

export async function generateSampleData(seed = 1): Promise<Record<string, number>> {
    if (!Number.isInteger(seed)) throw new Error('The seed must be a whole number.');
    state = seed >>> 0;
    seedText = String(seed);
    counter = 0;
    const now = Date.now();
    const hashes = [await hashPassword('12345678'), await hashPassword('abcdefgh'), await hashPassword('password123')];

    return withTransaction(async client => {
        await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
        const [{ count }] = (await client.query('SELECT count(*)::int AS count FROM users')).rows;
        if (count > 0) throw new Error(`There are already ${count} users. Run npm run reset to erase them and start again.`);

        const market = await loadMarket(client);
        const users = buildUsers(market, hashes);
        const trades = buildTrades(users, market);
        const { published, listRows, itemRows } = buildLists(users, market, now);
        const { comments, rows: commentRows } = buildComments(users, published, market, now);
        const listLikes = buildLikes(LIST_LIKES, users, published, now);
        const commentLikes = buildLikes(COMMENT_LIKES, users, comments, now);
        const positions = users.flatMap(u => [...u.positions].map(([symbol, p]) => [u.id, symbol, p.shares, p.avgCost.toFixed(6)]));

        await insert(client, 'users', [['id', 'uuid'], ['username', 'text'], ['email', 'text'], ['password_hash', 'text'],
            ['is_public', 'boolean'], ['cash', 'numeric'], ['created_at', 'timestamptz']],
            users.map(u => [u.id, u.name, u.email, u.password, u.isPublic, decimal(u.cash), time(u.joinedAt)]));
        await insert(client, 'recommendation_lists', [['id', 'uuid'], ['owner_id', 'uuid'], ['description', 'text'],
            ['published_at', 'timestamptz'], ['updated_at', 'timestamptz']], listRows);
        await insert(client, 'recommendation_items', [['list_id', 'uuid'], ['stock', 'text'], ['position', 'integer'],
            ['rating', 'integer'], ['target_price', 'numeric'], ['note', 'text']], itemRows);
        await insert(client, 'comments', [['id', 'uuid'], ['owner_id', 'uuid'], ['stock', 'text'], ['recommendation_list', 'uuid'],
            ['parent_id', 'uuid'], ['body', 'text'], ['created_at', 'timestamptz'], ['updated_at', 'timestamptz']], commentRows);
        await insert(client, 'list_likes', [['list_id', 'uuid'], ['owner_id', 'uuid'], ['created_at', 'timestamptz']], listLikes);
        await insert(client, 'comment_likes', [['comment_id', 'uuid'], ['owner_id', 'uuid'], ['created_at', 'timestamptz']], commentLikes);
        await insert(client, 'trade_history', [['id', 'uuid'], ['owner_id', 'uuid'], ['side', 'text'], ['symbol', 'text'],
            ['shares', 'integer'], ['price', 'numeric'], ['price_date', 'date'], ['executed_at', 'timestamptz']], trades);
        await insert(client, 'positions', [['owner_id', 'uuid'], ['symbol', 'text'], ['shares', 'integer'], ['avg_cost', 'numeric']], positions);

        await check(client);
        return { users: users.length, lists: listRows.length, listItems: itemRows.length, comments: commentRows.length, listLikes: listLikes.length, commentLikes: commentLikes.length, trades: trades.length, positions: positions.length };
    });
}

async function check(client: Client) {
    const rules: Array<[string, string]> = [
        ['positions that differ from the trade history', `
            SELECT count(*) FROM (SELECT owner_id, symbol, sum(CASE side WHEN 'buy' THEN shares ELSE -shares END) AS net
            FROM trade_history GROUP BY owner_id, symbol) h
            FULL JOIN positions p ON p.owner_id = h.owner_id AND p.symbol = h.symbol
            WHERE coalesce(h.net, 0) <> coalesce(p.shares, 0)`],
        ['users whose cash differs from the trade history', `
            SELECT count(*) FROM users u LEFT JOIN (
            SELECT owner_id, sum(CASE side WHEN 'buy' THEN -shares * price ELSE shares * price END) AS flow
            FROM trade_history GROUP BY owner_id) t ON t.owner_id = u.id
            WHERE u.cash <> 100000 + coalesce(t.flow, 0)`],
        ['trades not at the real close of their day', `
            SELECT count(*) FROM trade_history t
            LEFT JOIN daily_market d ON d.symbol = t.symbol AND d.trade_date = t.price_date
            WHERE d.daily_stock_close IS NULL OR round(d.daily_stock_close, 4) <> t.price`]
    ];
    for (const [description, sql] of rules) {
        const [{ count }] = (await client.query(sql)).rows;
        if (Number(count) > 0) throw new Error(`Sample data check failed: ${count} ${description}.`);
    }
}

export function seedFromArguments(): number {
    const flag = process.argv.indexOf('--seed');
    return flag < 0 ? 1 : Number(process.argv[flag + 1]);
}

if (/sampleData\.ts$/.test(process.argv[1] ?? '')) {
    (async () => {
        await connectDatabase(DATABASE_URL);
        try {
            const summary = await generateSampleData(seedFromArguments());
            for (const [name, count] of Object.entries(summary)) console.log(`  ${name}: ${count}`);
            console.log('Log in as joe@shmo.com (12345678) or jane@doe.com (abcdefgh).');
        } finally {
            await closeDatabase();
        }
    })().catch(error => {
        console.error(`Sample data failed: ${error instanceof Error ? error.message : error}`);
        process.exit(1);
    });
}