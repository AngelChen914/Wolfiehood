import { DATABASE_URL } from '../src/config';
import { closeDatabase, connectDatabase, query, withTransaction } from '../src/db';

const USER_AGENT = process.env.SEC_EDGAR;
const DATA_URL = 'https://data.sec.gov';
const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const MIN_INTERVAL_MS = 150;
const RETRY_WAIT_MS = 10000;
const MAX_RETRIES = 3;
const DAY_MS = 86400000;
const TOLERANCE_MS = 10 * DAY_MS;

interface Concept {
    taxonomy: string;
    tag: string;
    unit: string;
}

type FieldName = 'revenue' | 'net_income' | 'eps' | 'shares_outstanding' | 'total_assets' | 'liabilities' | 'equity';

interface Field {
    name: FieldName;
    kind: 'duration' | 'instant';
    concepts: Concept[];
}

const gaap = (tag: string, unit = 'USD'): Concept => ({ taxonomy: 'us-gaap', tag, unit });

const FIELDS: Field[] = [
    {
        name: 'revenue', kind: 'duration', concepts: [
            gaap('Revenues'),
            gaap('RevenueFromContractWithCustomerExcludingAssessedTax'),
            gaap('RevenueFromContractWithCustomerIncludingAssessedTax'),
            gaap('SalesRevenueNet')
        ]
    },
    { name: 'net_income', kind: 'duration', concepts: [gaap('NetIncomeLoss'), gaap('ProfitLoss')] },
    {
        name: 'eps', kind: 'duration', concepts: [
            gaap('EarningsPerShareDiluted', 'USD-per-shares'),
            gaap('EarningsPerShareBasic', 'USD-per-shares')
        ]
    },
    {
        name: 'shares_outstanding', kind: 'duration', concepts: [
            gaap('WeightedAverageNumberOfDilutedSharesOutstanding', 'shares'),
            gaap('WeightedAverageNumberOfSharesOutstandingBasic', 'shares')
        ]
    },
    { name: 'total_assets', kind: 'instant', concepts: [gaap('Assets')] },
    { name: 'liabilities', kind: 'instant', concepts: [gaap('Liabilities')] },
    {
        name: 'equity', kind: 'instant', concepts: [
            gaap('StockholdersEquity'),
            gaap('StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest')
        ]
    }
];

interface Fact {
    rank: number; //lower better
    end: number;
    value: number;
}

type Facts = Map<number, Fact[]>;

interface Fundamental {
    symbol: string;
    revenue: number | null;
    net_income: number | null;
    eps: number | null;
    total_assets: number | null;
    liabilities: number | null;
    equity: number | null;
    period_end: string;
    shares_outstanding: number | null;
    fiscal_year: number;
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function normalizeSymbol(symbol: string): string {
    return symbol.trim().toUpperCase().replace(/\./g, '-');
}

let lastRequestAt = 0;

async function waitForTurn(): Promise<void> {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();

    if (wait > 0) {
        await sleep(wait);
    }
}

async function getJson(url: string): Promise<unknown | null> {
    for (let attempt = 0; ; attempt++) {
        await waitForTurn();

        let response: Response;

        try {
            response = await fetch(url, { headers: { 'User-Agent': USER_AGENT as string, Accept: 'application/json' }});
        } finally {
            lastRequestAt = Date.now();
        }

        if (response.status === 404) {
            return null;
        }

        if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES) {
            console.log(`SEC answered ${response.status}; waiting ${Math.round(RETRY_WAIT_MS / 1000)} seconds.`);
            await sleep(RETRY_WAIT_MS);
            continue;
        }

        if (response.status === 403) {
            throw new Error(
                `SEC refused the request (403).`
            );
        }

        const text = await response.text();

        if (!response.ok) {
            throw new Error(`SEC answered ${response.status} for ${url}: ${text.slice(0, 200)}`);
        }

        try {
            return JSON.parse(text);
        } catch {
            throw new Error(`SEC's answer for ${url} is not JSON: ${text.slice(0, 100)}`);
        }
    }
}

async function loadCiks(): Promise<Map<string, number>> {
    const data = await getJson(TICKERS_URL);

    if (data === null || typeof data !== 'object') {
        throw new Error('SEC ticker list is missing or not an object.');
    }

    const ciks = new Map<string, number>();

    for (const entry of Object.values(data as Record<string, unknown>)) {
        const { cik_str: cik, ticker } = (entry ?? {}) as { cik_str?: unknown; ticker?: unknown };

        if (typeof ticker === 'string' && Number.isInteger(Number(cik)) && Number(cik) > 0) {
            ciks.set(normalizeSymbol(ticker), Number(cik));
        }
    }

    if (ciks.size === 0) {
        throw new Error('SEC ticker list holds no tickers.');
    }

    return ciks;
}

async function loadFrame(concept: Concept, period: string): Promise<{ cik: number; end: number; value: number }[]> {
    const url = `${DATA_URL}/api/xbrl/frames/${concept.taxonomy}/${concept.tag}/${concept.unit}/${period}.json`;
    const data = await getJson(url);

    if (data === null) {
        return [];
    }

    const entries = (data as { data?: unknown }).data;

    if (!Array.isArray(entries)) {
        throw new Error(`The SEC's answer for ${concept.tag} ${period} has no list of data.`);
    }

    const facts = [];

    for (const entry of entries) {
        const { cik, end, val } = (entry ?? {}) as { cik?: unknown; end?: unknown; val?: unknown };
        const time = typeof end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(end) ? Date.parse(`${end}T00:00:00Z`) : NaN;

        if (Number.isInteger(cik) && typeof val === 'number' && Number.isFinite(val) && !Number.isNaN(time)) {
            facts.push({ cik: cik as number, end: time, value: val });
        }
    }

    return facts;
}

async function loadFacts(field: Field, periods: string[], wanted: Set<number>): Promise<Facts> {
    const facts: Facts = new Map();

    for (const [rank, concept] of field.concepts.entries()) {
        for (const period of periods) {
            for (const fact of await loadFrame(concept, period)) {
                if (wanted.has(fact.cik)) {
                    const list = facts.get(fact.cik) ?? [];
                    list.push({ rank, end: fact.end, value: fact.value });
                    facts.set(fact.cik, list);
                }
            }
        }
    }

    return facts;
}

function pick(facts: Fact[] | undefined, periodEnd: number): number | null {
    let best: Fact | undefined;

    for (const fact of facts ?? []) {
        if (Math.abs(fact.end - periodEnd) > TOLERANCE_MS) {
            continue;
        }

        if (best === undefined || fact.rank < best.rank || (fact.rank === best.rank && Math.abs(fact.end - periodEnd) < Math.abs(best.end - periodEnd))) {
            best = fact;
        }
    }

    return best === undefined ? null : best.value;
}

function checked(name: FieldName, value: number | null): number | null {
    if (value === null) {
        return null;
    }

    switch (name) {
        case 'revenue':
        case 'total_assets':
        case 'liabilities':
            return value >= 0 ? value : null;
        case 'shares_outstanding':
            return value >= 1 ? Math.round(value) : null;
        default:
            return value;
    }
}

function isoDate(time: number): string {
    return new Date(time).toISOString().slice(0, 10);
}

function instantPeriod(time: number): string {
    const year = new Date(time).getUTCFullYear();
    let best = { period: '', distance: Infinity };

    for (let y = year - 1; y <= year + 1; y++) {
        for (let quarter = 1; quarter <= 4; quarter++) {
            const end = Date.UTC(y, quarter * 3, 0);
            const distance = Math.abs(end - time);

            if (distance < best.distance) {
                best = { period: `CY${y}Q${quarter}I`, distance };
            }
        }
    }

    return best.period;
}

async function importFundamentals(): Promise<void> {
    if (!USER_AGENT || !USER_AGENT.includes('@')) {
        throw new Error(
            'SEC_EDGAR is missing from .env, or it has no email in it.'
        );
    }

    connectDatabase(DATABASE_URL);

    try {
        const stocks = await query<{ symbol: string; sp500: boolean; dow30: boolean }>(
            'SELECT symbol, sp500, dow30 FROM stocks ORDER BY symbol'
        );

        if (stocks.length === 0) {
            throw new Error('The stocks table is empty. Run "npm run universe" first.');
        }

        console.log('Loading the SEC ticker list...');
        const ciksByTicker = await loadCiks();

        const cikOf = new Map<string, number>();

        for (const { symbol } of stocks) {
            const cik = ciksByTicker.get(normalizeSymbol(symbol));

            if (cik !== undefined) {
                cikOf.set(symbol, cik);
            }
        }

        const wanted = new Set(cikOf.values());
        console.log(`${wanted.size} of ${stocks.length} securities have a CIK.`);

        const thisYear = new Date().getUTCFullYear();
        const annualPeriods = [thisYear, thisYear - 1, thisYear - 2].map(year => `CY${year}`);
        const facts = new Map<FieldName, Facts>();

        for (const field of FIELDS.filter(candidate => candidate.kind === 'duration')) {
            console.log(`Loading ${field.name}...`);
            facts.set(field.name, await loadFacts(field, annualPeriods, wanted));
        }

        const periodEnds = new Map<number, number>();

        for (const field of FIELDS.filter(candidate => candidate.kind === 'duration')) {
            for (const [cik, list] of facts.get(field.name) as Facts) {
                for (const fact of list) {
                    periodEnds.set(cik, Math.max(periodEnds.get(cik) ?? 0, fact.end));
                }
            }
        }

        const instantPeriods = Array.from(new Set(Array.from(periodEnds.values(), instantPeriod)));

        for (const field of FIELDS.filter(candidate => candidate.kind === 'instant')) {
            console.log(`Loading ${field.name}...`);
            facts.set(field.name, await loadFacts(field, instantPeriods, new Set(periodEnds.keys())));
        }

        const rows: Fundamental[] = [];

        for (const { symbol } of stocks) {
            const cik = cikOf.get(symbol);
            const periodEnd = cik === undefined ? undefined : periodEnds.get(cik);

            if (cik === undefined || periodEnd === undefined) {
                continue;
            }

            const value = (name: FieldName): number | null => checked(name, pick(facts.get(name)?.get(cik), periodEnd));

            rows.push({
                symbol,
                revenue: value('revenue'),
                net_income: value('net_income'),
                eps: value('eps'),
                total_assets: value('total_assets'),
                liabilities: value('liabilities'),
                equity: value('equity'),
                period_end: isoDate(periodEnd),
                shares_outstanding: value('shares_outstanding'),
                fiscal_year: new Date(periodEnd - 45 * DAY_MS).getUTCFullYear()
            });
        }

        if (rows.length === 0) {
            throw new Error('No company in the universe has annual figures, so nothing was changed.');
        }

        const updated = await withTransaction(async client => {
            await client.query('DELETE FROM fundamentals');
            await client.query(
                `INSERT INTO fundamentals (
                     symbol, revenue, net_income, eps, total_assets, liabilities, equity,
                     period_end, shares_outstanding, fiscal_year
                 )
                 SELECT * FROM unnest(
                     $1::text[], $2::numeric[], $3::numeric[], $4::numeric[], $5::numeric[],
                     $6::numeric[], $7::numeric[], $8::date[], $9::bigint[], $10::int[]
                 )`,
                [
                    rows.map(row => row.symbol),
                    rows.map(row => row.revenue),
                    rows.map(row => row.net_income),
                    rows.map(row => row.eps),
                    rows.map(row => row.total_assets),
                    rows.map(row => row.liabilities),
                    rows.map(row => row.equity),
                    rows.map(row => row.period_end),
                    rows.map(row => row.shares_outstanding),
                    rows.map(row => row.fiscal_year)
                ]
            );

            const result = await client.query(`
                UPDATE stats st SET
                    market_cap = CASE WHEN f.shares_outstanding IS NOT NULL THEN st.stock_close * f.shares_outstanding END,
                    pe_ratio = CASE WHEN f.eps > 0 THEN st.stock_close / f.eps END
                FROM stocks s
                LEFT JOIN fundamentals f ON f.symbol = s.symbol
                WHERE s.symbol = st.symbol
            `);

            return result.rowCount ?? 0;
        });

        const members = new Set(rows.map(row => row.symbol));
        const missing = stocks.filter(stock => (stock.sp500 || stock.dow30) && !members.has(stock.symbol));

        console.log(`\nFundamentals imported: ${rows.length} of ${stocks.length} securities. Market cap and P/E updated for ${updated} stats rows.`);

        if (missing.length > 0) {
            console.warn(`${missing.length} S&P 500 or Dow 30 members have no fundamentals: ` + missing.slice(0, 20).map(stock => stock.symbol).join(', '));
        }
    } finally {
        await closeDatabase();
    }
}

importFundamentals().catch((error: unknown) => {
    console.error(`\nFundamentals import failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
});