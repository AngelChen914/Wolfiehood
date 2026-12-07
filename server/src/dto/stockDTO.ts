import { type IndexCode, type StockPage, type StockDetail, RATINGS, type Rating, ratingFromScore } from '@wolfie-lists/shared';
 
export interface StockRowQ {
    symbol: string;
    stock_name: string;
    stock_type: 'stock' | 'etf';
    sector: string | null;
    stock_close: string | null;
    day_change_pct: string | null;
    stock_volume: string | null;
}

export interface StockDetailRowQ {
    symbol: string; 
    stock_name: string; 
    exchange: string; 
    stock_type: 'stock' | 'etf'; 
    sector: string | null;
    sp500: boolean; 
    dow30: boolean; 
    nasdaq: boolean;
    as_of: string | null; 
    stock_close: string | null; 
    prev_close: string | null; 
    day_change_pct: string | null;
    stock_open: string | null; 
    day_high: string | null; 
    day_low: string | null; 
    stock_volume: string | null;
    week_52_high: string | null; 
    week_52_low: string | null; 
    average_volume: string | null;
    market_cap: string | null; 
    pe_ratio: string | null;
    return_1w: string | null; 
    return_1m: string | null; 
    return_3m: string | null;
    return_6m: string | null; 
    return_1y: string | null;
    fiscal_year: number | null; 
    revenue: string | null; 
    net_income: string | null; 
    eps: string | null;
    total_assets: string | null; 
    liabilities: string | null; 
    equity: string | null;
}

export interface StockOpinionRow {
    rating: number;
    target_price: string | null;
}

function toNumber(value: string | null): number | null {
    return value === null ? null : Number(value);
}

export function toStockPageJSON(rows: StockRowQ[], total: number, page: number, pageSize: number): StockPage {
    return {
        total,
        page,
        pageSize,
        items: rows.map((r) => ({
            symbol: r.symbol,
            name: r.stock_name,
            type: r.stock_type,
            sector: r.sector,
            price: toNumber(r.stock_close),
            dayChangePct: toNumber(r.day_change_pct),
            stockVolume: toNumber(r.stock_volume)
        }))
    };
}

export function toStockDetailJSON(row: StockDetailRowQ, opinions: StockOpinionRow[], commentCount: number): StockDetail {
    const counts = Object.fromEntries(RATINGS.map((r) => [r, 0])) as Record<Rating, number>;
    const targets: number[] = [];

    for (const opinion of opinions) {
        const rating = ratingFromScore(opinion.rating);
        if (rating) counts[rating]++;
        if (opinion.target_price !== null) targets.push(Number(opinion.target_price));
    }

    const price = toNumber(row.stock_close);
    const previous = toNumber(row.prev_close);

    return {
        symbol: row.symbol,
        name: row.stock_name,
        exchange: row.exchange,
        type: row.stock_type,
        sector: row.sector,
        indexes: ([row.sp500 && 'SP500', row.dow30 && 'DOW30', row.nasdaq && 'NASDAQ'] as const).filter((code): code is IndexCode => code !== false),
        asOf: row.as_of,
        price,
        change: price !== null && previous !== null ? price - previous : null,
        dayChangePct: toNumber(row.day_change_pct),
        stats: {
            open: toNumber(row.stock_open),
            dayHigh: toNumber(row.day_high),
            dayLow: toNumber(row.day_low),
            volume: toNumber(row.stock_volume),
            week52High: toNumber(row.week_52_high),
            week52Low: toNumber(row.week_52_low),
            avgVolume: toNumber(row.average_volume),
            marketCap: toNumber(row.market_cap),
            peRatio: toNumber(row.pe_ratio)
        },
        returns: {
            w1: toNumber(row.return_1w),
            m1: toNumber(row.return_1m),
            m3: toNumber(row.return_3m),
            m6: toNumber(row.return_6m),
            y1: toNumber(row.return_1y)
        },
        fundamentals: row.fiscal_year === null ? null : {
            fiscalYear: row.fiscal_year,
            revenue: toNumber(row.revenue),
            netIncome: toNumber(row.net_income),
            epsDiluted: toNumber(row.eps),
            totalAssets: toNumber(row.total_assets),
            totalLiabilities: toNumber(row.liabilities),
            equity: toNumber(row.equity)
        },
        ratings: {
            total: opinions.length,
            counts,
            averageTarget: targets.length > 0 ? targets.reduce((a, b) => a + b, 0) / targets.length : null
        },
        commentCount
    };
}