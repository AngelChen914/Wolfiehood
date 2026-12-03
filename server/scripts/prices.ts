import { DATABASE_URL } from '../src/config';
import { closeDatabase, connectDatabase, query, withTransaction } from '../src/db';

const API_KEY = process.env.MASSIVE_API_KEY;
const MASSIVE_URL = 'https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks';

const MIN_INTERVAL_MS = 12500;
const RETRY_WAIT_MS = 60000;
const MAX_RETRIES = 8;
const RECENT_DAYS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

type RawBar = Record<string, unknown>;

interface Price {
    symbol: string;
    open: number | null;
    high: number | null;
    low: number | null;
    close: number;
    volume: number | null;
}

type Client = Parameters<Parameters<typeof withTransaction>[0]>[0];

let savedDates = 0;

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function marketToday(): Date {
    const text = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    return new Date(`${text}T00:00:00Z`);
}

function weekdaysOfLastYear(): string[] {
    const end = marketToday();
    end.setUTCDate(end.getUTCDate() - 1);

    const start = new Date(end);
    start.setUTCFullYear(start.getUTCFullYear() - 1);

    const dates: string[] = [];

    for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        const day = date.getUTCDay();
        if (day !== 0 && day !== 6) {
            dates.push(date.toISOString().slice(0, 10));
        }
    }

    return dates;
}

function isRecent(date: string): boolean {
    const age = (marketToday().getTime() - Date.parse(`${date}T00:00:00Z`)) / DAY_MS;
    return age <= RECENT_DAYS;
}

function normalizeSymbol(symbol: string): string {
    return symbol.trim().toUpperCase().replace(/\./g, '-');
}

async function readJson(date: string, response: Response): Promise<unknown> {
    const text = await response.text();

    try {
        return JSON.parse(text);
    } catch {
        throw new Error(
            `Massive's answer for ${date} is not JSON, so ${date} was not recorded: ${text.slice(0, 100)}`
        );
    }
}

function readBars(date: string, data: unknown): RawBar[] {
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error(`Massive's answer for ${date} is not a JSON object, so ${date} was not recorded.`);
    }

    const answer = data as { status?: unknown; results?: unknown; resultsCount?: unknown; queryCount?: unknown };

    if (answer.status !== undefined && answer.status !== 'OK' && answer.status !== 'DELAYED') {
        throw new Error(`Massive answered ${date} with status "${String(answer.status)}", so ${date} was not recorded.`);
    }

    if (Array.isArray(answer.results)) {
        return answer.results.filter(
            (bar): bar is RawBar => bar !== null && typeof bar === 'object' && !Array.isArray(bar)
        );
    }

    if (answer.results === undefined && (answer.resultsCount === 0 || answer.queryCount === 0)) {
        return [];
    }

    throw new Error(
        `Massive's answer for ${date} has no list of results and does not say there are none, so ${date} was not recorded.`
    );
}

let lastRequestAt = 0;

async function waitForTurn(): Promise<void> {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();

    if (wait > 0) {
        await sleep(wait);
    }
}

async function fetchBars(date: string, apiKey: string): Promise<RawBar[]> {
    const url = new URL(`${MASSIVE_URL}/${date}`);

    url.searchParams.set('adjusted', 'true');
    url.searchParams.set('apiKey', apiKey);

    for (let attempt = 1; ; attempt++) {
        await waitForTurn();

        let response: Response;

        try {
            response = await fetch(url);
        } catch (error) {
            throw new Error(`Massive request failed for ${date}: ${(error as Error).message}`);
        } finally {
            lastRequestAt = Date.now();
        }

        if (response.status === 429) {
            if (attempt >= MAX_RETRIES) {
                throw new Error(`Massive kept answering 429 (too many requests) for ${date}; giving up after ${attempt} tries.`);
            }

            const retryAfter = Number(response.headers.get('retry-after'));
            const wait = retryAfter > 0 ? retryAfter * 1000 : RETRY_WAIT_MS;

            console.log(`${date}: rate limited (429), waiting ${Math.round(wait / 1000)} s...`);
            await sleep(wait);
            continue;
        }

        if (!response.ok) {
            const body = (await response.text()).slice(0, 200);

            throw new Error(`Massive request failed for ${date}: HTTP ${response.status} ${body}`);
        }

        return readBars(date, await readJson(date, response));
    }
}

function amount(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function toPrices(bars: RawBar[], symbols: Map<string, string>): Price[] {
    const prices = new Map<string, Price>();

    for (const bar of bars) {
        const symbol = typeof bar.T === 'string' ? symbols.get(normalizeSymbol(bar.T)) : undefined;
        const close = amount(bar.c);
        const volume = amount(bar.v);

        if (symbol === undefined || close === null || close === 0) {
            continue;
        }

        prices.set(symbol, {
            symbol,
            open: amount(bar.o),
            high: amount(bar.h),
            low: amount(bar.l),
            close,
            volume: volume === null ? null : Math.round(volume)
        });
    }

    return Array.from(prices.values());
}

async function savePrices(client: Client, date: string, prices: Price[]): Promise<void> {
    if (prices.length > 0) {
        await client.query(
            `
            INSERT INTO daily_market (
                symbol,
                trade_date,
                daily_stock_open,
                daily_stock_high,
                daily_stock_low,
                daily_stock_close,
                daily_stock_volume
            )
            SELECT t.symbol, $1::date, t.o, t.h, t.l, t.c, t.v
            FROM unnest(
                $2::text[], $3::numeric[], $4::numeric[],
                $5::numeric[], $6::numeric[], $7::bigint[]
            ) AS t(symbol, o, h, l, c, v)
            ON CONFLICT (symbol, trade_date)
            DO UPDATE SET
                daily_stock_open = EXCLUDED.daily_stock_open,
                daily_stock_high = EXCLUDED.daily_stock_high,
                daily_stock_low = EXCLUDED.daily_stock_low,
                daily_stock_close = EXCLUDED.daily_stock_close,
                daily_stock_volume = EXCLUDED.daily_stock_volume
            `,
            [
                date,
                prices.map(price => price.symbol),
                prices.map(price => price.open),
                prices.map(price => price.high),
                prices.map(price => price.low),
                prices.map(price => price.close),
                prices.map(price => price.volume)
            ]
        );
    }

    await client.query(
        `
        INSERT INTO price_imports (trade_date, row_count, finished_at)
        VALUES ($1, $2, now())
        ON CONFLICT (trade_date)
        DO UPDATE SET row_count = EXCLUDED.row_count, finished_at = now()
        `,
        [date, prices.length]
    );
}

const RETURN_PERIODS: [column: string, period: string][] = [
    ['return_1w', "interval '1 week'"],
    ['return_1m', "interval '1 month'"],
    ['return_3m', "interval '3 months'"],
    ['return_6m', "interval '6 months'"],
    ['return_1y', "interval '1 year'"]
];

async function rebuildStatistics(client: Client): Promise<number> {
    await client.query('DELETE FROM stock_returns');
    await client.query('DELETE FROM stats');

    await client.query(`
        INSERT INTO stats (
            symbol, stock_open, day_low, day_high, week_52_high, week_52_low,
            market_cap, stock_volume, average_volume, pe_ratio,
            recent_date, stock_close, prev_close, day_change_pct
        )
        SELECT
            s.symbol,
            cur.open, cur.low, cur.high, yr.high, yr.low,
            CASE WHEN f.shares_outstanding IS NOT NULL THEN cur.close * f.shares_outstanding END,
            cur.volume, av.average_volume,
            CASE WHEN f.eps > 0 THEN cur.close / f.eps END,
            cur.trade_date, cur.close, prev.close,
            CASE WHEN prev.close > 0 THEN cur.close / prev.close - 1 END
        FROM stocks s
        JOIN LATERAL (
            SELECT d.trade_date,
                   d.daily_stock_open AS open, d.daily_stock_high AS high,
                   d.daily_stock_low AS low, d.daily_stock_close AS close,
                   d.daily_stock_volume AS volume
            FROM daily_market d
            WHERE d.symbol = s.symbol
            ORDER BY d.trade_date DESC
            LIMIT 1
        ) cur ON true
        LEFT JOIN LATERAL (
            SELECT d.daily_stock_close AS close
            FROM daily_market d
            WHERE d.symbol = s.symbol AND d.trade_date < cur.trade_date
            ORDER BY d.trade_date DESC
            LIMIT 1
        ) prev ON true
        LEFT JOIN LATERAL (
            SELECT max(coalesce(d.daily_stock_high, d.daily_stock_close)) AS high,
                   min(coalesce(d.daily_stock_low, d.daily_stock_close)) AS low
            FROM daily_market d
            WHERE d.symbol = s.symbol AND d.trade_date > cur.trade_date - interval '1 year'
        ) yr ON true
        LEFT JOIN LATERAL (
            SELECT round(avg(d.daily_stock_volume))::bigint AS average_volume
            FROM daily_market d
            WHERE d.symbol = s.symbol AND d.trade_date > cur.trade_date - interval '3 months'
        ) av ON true
        LEFT JOIN fundamentals f ON f.symbol = s.symbol
    `);

    const columns = RETURN_PERIODS.map(([column]) => column).join(', ');
    const values = RETURN_PERIODS.map(([column]) => `r_${column}.value`).join(', ');
    const joins = RETURN_PERIODS.map(([column, period]) => `
        LEFT JOIN LATERAL (
            SELECT st.stock_close / NULLIF(d.daily_stock_close, 0) - 1 AS value
            FROM daily_market d
            WHERE d.symbol = st.symbol AND d.trade_date <= st.recent_date - ${period}
            ORDER BY d.trade_date DESC
            LIMIT 1
        ) r_${column} ON true`).join('');

    await client.query(`
        INSERT INTO stock_returns (symbol, ${columns})
        SELECT st.symbol, ${values}
        FROM stats st ${joins}
    `);

    const [{ count }] = (await client.query('SELECT count(*)::int AS count FROM stats')).rows;

    return count as number;
}

async function statisticsAreStale(): Promise<boolean> {
    const [row] = await query<{ latest: string | null; covered: string | null }>(
        `SELECT (SELECT max(trade_date) FROM daily_market)::text AS latest,
                (SELECT max(recent_date) FROM stats)::text AS covered`
    );

    return row.latest !== null && (row.covered === null || row.covered < row.latest);
}

async function importPrices(): Promise<void> {
    if (!API_KEY) {
        throw new Error('MASSIVE_API_KEY is missing from .env');
    }

    connectDatabase(DATABASE_URL);

    try {
        const stocks = await query<{ symbol: string }>('SELECT symbol FROM stocks');

        if (stocks.length === 0) {
            throw new Error('The stocks table is empty. Run "npm run universe" first.');
        }

        const symbols = new Map(stocks.map(({ symbol }) => [normalizeSymbol(symbol), symbol]));

        const finished = new Set(
            (await query<{ day: string }>(`SELECT to_char(trade_date, 'YYYY-MM-DD') AS day FROM price_imports`)).map(row => row.day)
        );

        const weekdays = weekdaysOfLastYear();
        const todo = weekdays.filter(date => !finished.has(date));

        console.log(`${stocks.length} securities in the universe.`);
        console.log(`${weekdays.length} weekdays in the last year, ${todo.length} not imported yet` + (todo.length > 0 ? ` (about ${Math.ceil(todo.length * MIN_INTERVAL_MS / 60_000)} minutes).` : '.'));

        let totalRows = 0;
        let rebuiltInLastDate = false;

        for (let i = 0; i < todo.length; i++) {
            const date = todo[i];
            const isLast = i === todo.length - 1;
            const prices = toPrices(await fetchBars(date, API_KEY), symbols);

            if (prices.length === 0 && isRecent(date)) {
                console.log(`${date}: no data yet, will be asked for again next run.`);
                continue;
            }

            await withTransaction(async client => {
                await savePrices(client, date, prices);
                if (isLast) {
                    await rebuildStatistics(client);
                    rebuiltInLastDate = true;
                }
            });

            savedDates++;
            totalRows += prices.length;

            console.log(prices.length > 0 ? `${date}: ${prices.length} prices saved.` : `${date}: no trading (holiday), recorded as finished.`);
        }

        if (!rebuiltInLastDate && (savedDates > 0 || await statisticsAreStale())) {
            const stockCount = await withTransaction(client => rebuildStatistics(client));
            console.log(`Statistics rebuilt for ${stockCount} securities.`);
        } else if (rebuiltInLastDate) {
            console.log('Statistics rebuilt.');
        } else {
            console.log('Prices are up to date.');
        }

        console.log(`\nPrice import completed: ${savedDates} dates, ${totalRows} records.`);
    } finally {
        await closeDatabase();
    }
}

importPrices().catch(error => {
    console.error(`Price import failed: ${(error as Error).message}`);

    if (savedDates > 0) {
        console.error(`${savedDates} dates were saved. Run it again to continue.`);
    }

    process.exitCode = 1;
});