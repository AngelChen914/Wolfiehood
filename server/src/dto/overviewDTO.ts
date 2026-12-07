import type { IndexCode, MarketOverview, MoverRow } from '@wolfie-lists/shared';

const INDEXES: [IndexCode, string][] = [['SP500', 'S&P 500'], ['DOW30', 'Dow 30'], ['NASDAQ', 'NASDAQ']];

export interface IndexRowQ { code: IndexCode; day: string | null; up: number; down: number; members: number }
export interface SectorRowQ { sector: string; members: number; day: string | null }
export interface MoverRowQ { symbol: string; stock_name: string; stock_close: string | null; day_change_pct: string | null }

const toNumber = (value: string | null | undefined) => (value === null || value === undefined ? null : Number(value));

function toMover(row: MoverRowQ): MoverRow {
    return { symbol: row.symbol, name: row.stock_name, price: toNumber(row.stock_close), dayChangePct: toNumber(row.day_change_pct) };
}

export function toEmptyOverviewJSON(): MarketOverview {
    return {
        asOf: null,
        indexes: INDEXES.map(([code, name]) => ({ code, name, dayChangePct: null, up: 0, down: 0, members: 0 })),
        sectors: [], gainers: [], losers: [], mostActive: []
    };
}

export function toOverviewJSON(
    asOf: string, indexes: IndexRowQ[], sectors: SectorRowQ[],
    gainers: MoverRowQ[], losers: MoverRowQ[], active: MoverRowQ[]
): MarketOverview {
    return {
        asOf,
        indexes: INDEXES.map(([code, name]) => {
            const row = indexes.find((r) => r.code === code);
            return { code, name, dayChangePct: toNumber(row?.day), up: row?.up ?? 0, down: row?.down ?? 0, members: row?.members ?? 0 };
        }),
        sectors: sectors.map((r) => ({ sector: r.sector, members: r.members, dayChangePct: toNumber(r.day) })),
        gainers: gainers.map(toMover),
        losers: losers.map(toMover),
        mostActive: active.map(toMover)
    };
}