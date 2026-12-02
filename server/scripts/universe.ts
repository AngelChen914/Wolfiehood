import { DATABASE_URL } from '../src/config';
import { closeDatabase, connectDatabase, withTransaction } from '../src/db';
import dow30Data from '../data/dow30.json';

const NASDAQ_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt";
const OTHER_LISTED_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt";
const SP500_URL = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv";

type StockType = "stock" | "etf";

interface Stock {
    symbol: string;
    stockName: string;
    exchange: string;
    stockType: StockType;
    sector: string | null;
    sp500: boolean;
    dow30: boolean;
    nasdaq: boolean;
}

function normalizeSymbol(symbol: string): string {
    return symbol.trim().toUpperCase().replace(/\./g, "-");
}

function cleanStockName(name: string): string {
    return name.replace(/\s+-\s+.*$/, "").trim();
}

function getStockType(securityName: string, etfFlag: string): StockType | null {
    if (etfFlag.trim() === "Y") return "etf";
    const nonStockTypes = /\b(preferred|warrants?|rights?|units?|debentures?|bonds?|notes?|etns?)\b/i;

    if (nonStockTypes.test(securityName)) {
        return null;
    }

    return "stock";
}

async function downloadText(url: string): Promise<string> {
    let response: Response;
    try {
        response = await fetch(url);
    } catch (error) {
        throw new Error(
            `Failed to download ${url}: ${(error as Error).message}`
        );
    }

    if (!response.ok) {
        throw new Error(
            `Failed to download ${url}: HTTP ${response.status}`
        );
    }

    return response.text();
}

function parsePipeFile(text: string): string[][] {
    return text.split(/\r?\n/).filter(line => line.trim() !== "" && !line.startsWith("File Creation Time")).map(line => line.split("|"));
}

function parseCSV(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];

        if (char === '"') {
            if (quoted && text[i + 1] === '"') {
                field += '"';
                i++;
            } else {
                quoted = !quoted;
            }
        } else if (char === "," && !quoted) {
            row.push(field);
            field = "";
        } else if (
            (char === "\n" || char === "\r") &&
            !quoted
        ) {
            if (char === "\r" && text[i + 1] === "\n") {
                i++;
            }

            row.push(field);

            if (row.some(value => value.trim() !== "")) {
                rows.push(row);
            }

            row = [];
            field = "";
        } else {
            field += char;
        }
    }

    if (field !== "" || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    return rows;
}

function getColumnIndex(headers: string[], columnName: string): number {
    const index = headers.map(header => header.trim()).indexOf(columnName);

    if (index === -1) {
        throw new Error(
            `Source file is missing column "${columnName}". Its format may have changed.`
        );
    }

    return index;
}

function importNasdaq(text: string): Map<string, Stock> {
    const rows = parsePipeFile(text);

    if (rows.length < 2) {
        throw new Error("NASDAQ source file is empty or invalid.");
    }

    const headers = rows[0];
    const symbolIndex = getColumnIndex(headers, "Symbol");
    const nameIndex = getColumnIndex(headers, "Security Name");
    const testIndex = getColumnIndex(headers, "Test Issue");
    const etfIndex = getColumnIndex(headers, "ETF");

    const stocks = new Map<string, Stock>();

    for (const row of rows.slice(1)) {
        const symbol = row[symbolIndex]?.trim();
        const securityName = row[nameIndex]?.trim() ?? "";
        const etfFlag = row[etfIndex]?.trim() ?? "N";

        if (!symbol || row[testIndex]?.trim() === "Y") {
            continue;
        }

        const stockType = getStockType(securityName, etfFlag);

        if (stockType === null) {
            continue;
        }

        const key = normalizeSymbol(symbol);

        stocks.set(key, {
            symbol,
            stockName: cleanStockName(securityName),
            exchange: "NASDAQ",
            stockType,
            sector: null,
            sp500: false,
            dow30: false,
            nasdaq: true
        });
    }

    return stocks;
}

function importSP500(text: string, stocks: Map<string, Stock>): Set<string> {
    const rows = parseCSV(text);

    if (rows.length < 2) {
        throw new Error("S&P 500 source file is empty or invalid.");
    }

    const headers = rows[0];
    const symbolIndex = getColumnIndex(headers, "Symbol");
    const nameIndex = getColumnIndex(headers, "Security");
    const sectorIndex = getColumnIndex(headers, "GICS Sector");
    const sp500Symbols = new Set<string>();

    for (const row of rows.slice(1)) {
        const symbol = row[symbolIndex]?.trim();

        if (!symbol) {
            continue;
        }

        const key = normalizeSymbol(symbol);
        const sector = row[sectorIndex]?.trim() || null;

        sp500Symbols.add(key);

        const existing = stocks.get(key);

        if (existing) {
            existing.sp500 = true;
            existing.sector = sector;
        } else {
            stocks.set(key, {
                symbol,
                stockName: cleanStockName(row[nameIndex] ?? ""),
                exchange: "UNKNOWN",
                stockType: "stock",
                sector,
                sp500: true,
                dow30: false,
                nasdaq: false
            });
        }
    }

    return sp500Symbols;
}

function importOtherListed(text: string, stocks: Map<string, Stock>, sp500Symbols: Set<string>, dowSymbols: Set<string>): void {
    const rows = parsePipeFile(text);

    if (rows.length < 2) {
        throw new Error("Other-listed source file is empty or invalid.");
    }

    const headers = rows[0];
    const symbolIndex = getColumnIndex(headers, "ACT Symbol");
    const nameIndex = getColumnIndex(headers, "Security Name");
    const exchangeIndex = getColumnIndex(headers, "Exchange");
    const testIndex = getColumnIndex(headers, "Test Issue");
    const etfIndex = getColumnIndex(headers, "ETF");

    for (const row of rows.slice(1)) {
        const symbol = row[symbolIndex]?.trim();

        if (!symbol || row[testIndex]?.trim() === "Y") {
            continue;
        }

        const key = normalizeSymbol(symbol);

        const isSP500 = sp500Symbols.has(key);
        const isDow30 = dowSymbols.has(key);

        if (!isSP500 && !isDow30) {
            continue;
        }

        const securityName = row[nameIndex]?.trim() ?? "";
        const etfFlag = row[etfIndex]?.trim() ?? "N";
        const stockType = getStockType(securityName, etfFlag);

        if (stockType === null) {
            continue;
        }

        const exchange = row[exchangeIndex]?.trim() || "UNKNOWN";
        const existing = stocks.get(key);

        if (existing) {
            if (existing.exchange === "UNKNOWN") {
                existing.exchange = exchange;
                existing.stockName = cleanStockName(securityName) || existing.stockName;
            }
            if (!existing.nasdaq) {
                existing.stockType = stockType;
            }
            existing.sp500 ||= isSP500;
            existing.dow30 ||= isDow30;
        } else {
            stocks.set(key, {
                symbol,
                stockName: cleanStockName(securityName),
                exchange,
                stockType,
                sector: null,
                sp500: isSP500,
                dow30: isDow30,
                nasdaq: false
            });
        }
    }
}

async function buildUniverse(): Promise<Stock[]> {
    console.log("Downloading stock universe sources...");

    const dowSymbols = new Set(Object.keys(dow30Data).map(normalizeSymbol));

    if (dowSymbols.size === 0) {
        throw new Error("data/dow30.json has no symbols in it.");
    }

    const [nasdaqText, otherText, sp500Text] =
        await Promise.all([
            downloadText(NASDAQ_URL),
            downloadText(OTHER_LISTED_URL),
            downloadText(SP500_URL)
        ]);

    const stocks = importNasdaq(nasdaqText);

    const sp500Symbols = importSP500(sp500Text, stocks);

    importOtherListed(otherText, stocks, sp500Symbols, dowSymbols);

    for (const [key, stock] of stocks) {
        if (dowSymbols.has(key)) {
            stock.dow30 = true;
        }
    }

    return Array.from(stocks.values());
}

async function saveStocks(client: Parameters<Parameters<typeof withTransaction>[0]>[0], stocks: Stock[]): Promise<void> {
    for (const stock of stocks) {
        await client.query(
            `
            INSERT INTO stocks (
                symbol,
                stock_name,
                exchange,
                stock_type,
                sector,
                updated_at,
                sp500,
                dow30,
                nasdaq
            )
            VALUES ($1, $2, $3, $4, $5, now(), $6, $7, $8)
            ON CONFLICT (symbol)
            DO UPDATE SET
                stock_name = EXCLUDED.stock_name,
                exchange = EXCLUDED.exchange,
                stock_type = EXCLUDED.stock_type,
                sector = EXCLUDED.sector,
                updated_at = now(),
                sp500 = EXCLUDED.sp500,
                dow30 = EXCLUDED.dow30,
                nasdaq = EXCLUDED.nasdaq
            `,
            [
                stock.symbol,
                stock.stockName,
                stock.exchange,
                stock.stockType,
                stock.sector,
                stock.sp500,
                stock.dow30,
                stock.nasdaq
            ]
        );
    }
}

function report(securities: Stock[]): void {
    const count = (keep: (stock: Stock) => boolean) =>
        securities.filter(keep).length;

    console.log(`${securities.length.toLocaleString()} securities, ` + `${count(stock => stock.sp500)} in S&P 500, ` + `${count(stock => stock.dow30)} in Dow`
    );
}

async function importUniverse(): Promise<void> {
    const securities = await buildUniverse();
    connectDatabase(DATABASE_URL);
    try {
        await withTransaction(async client => {
            await saveStocks(client, securities);
        });
        report(securities);
    } finally {
        await closeDatabase();
    }
}

importUniverse().catch(error => {
    console.error(`Universe import failed: ${(error as Error).message}`);
    process.exit(1);
});
