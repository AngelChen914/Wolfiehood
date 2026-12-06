// formatting for numbers + dates in markets page

const MONEY = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});

export function money(value: number | null| undefined): string{
    return value === null || value === undefined || !Number.isFinite(value)? '-':MONEY.format(value);
}

// formats fraction to signed percent
export function percentage(fraction: number | null | undefined):string{
    if (fraction === null || fraction === undefined || !Number.isFinite(fraction)) return '-';
    const percent = fraction * 100;
    return `${percent < 0 ? '-': '+'}${Math.abs(percent).toFixed(2)}%`;
}

// power of tens
export function compress(value: number | null | undefined): string {
    if (value === null || value === undefined || !Number.isFinite(value)) return '-';
    const units: [number, string][] = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    for (const [size, suffix] of units) {
        if (Math.abs(value) >= size) return `${(value / size).toFixed(1).replace(/\.0$/, '')}${suffix}`;
    }
    return String(Math.round(value));
}

// power of tens part.2
export function big(value: number | null | undefined): string {
    if (value === null || value === undefined) return '-';
    return `${value < 0 ? '-' : ''}$${compress(Math.abs(value))}`;
}

// color dor gain or loss
export function color(fraction: number | null | undefined): string {
    if (fraction === null || fraction === undefined) return 'text-grey-500';
    return fraction < 0 ? 'text-sbu-red' : 'text-green-700';
}

// shorten date so month date, year
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function shortDate(value: string | null | undefined): string {
    const match = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
    return match ? `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}` : '-';
}
