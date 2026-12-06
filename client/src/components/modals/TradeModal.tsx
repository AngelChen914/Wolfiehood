import { useState} from 'react';
import type { TradeResult } from '@wolfie-lists/shared';
import * as api from '@/lib/api';
import { money } from '@/lib/format';
import Dialog from '@/components/Dialog';
import { FIELD_CONTROL } from '@/components/Form';

type Side = 'buy' | 'sell';

interface TradeModalProps {
    symbol: string;
    name: string;
    price: number | null;
    cash: number;
    held: number;
    initialSide: Side;
    onClose: () => void;
    onDone: (result: TradeResult) => void;
}

const cents = (amount: number) => Math.round(amount * 100);

export default function TradeModal({ symbol, name, price, cash, held, initialSide, onClose, onDone }: TradeModalProps) {
    const [side, setSide] = useState<Side>(initialSide);
    const [text, setText] = useState('');
    const [touched, setTouched] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const trimmed = text.trim();
    const shares = /^\d+$/.test(trimmed) ? Number(trimmed) : null;

    let problem: string | null = null;
    if (price === null) problem = 'This stock has no price, so it cannot be traded.';
    else if (trimmed === '') problem = 'Enter the number of shares.';
    else if (shares === null || shares < 1) problem = 'Shares must be a whole number, 1 or more.';
    else if (side === 'buy' && cents(shares * price) > cents(cash)) {problem = `You can afford at most ${Math.floor(cash / price).toLocaleString()} shares.`;} 
    else if (side === 'sell' && shares > held) { problem = held === 0 ? `You do not own any ${symbol}.` : `You own only ${held.toLocaleString()} shares.`;}

    const total = shares !== null && shares >= 1 && price !== null ? money(shares * price) : '-';

    async function submit(event: Parameters<NonNullable<React.ComponentProps<'form'>['onSubmit']>>[0]) {
        event.preventDefault();
        setTouched(true);
        if (problem !== null || shares === null || pending) return;
        setPending(true);
        setError(null);
        try {
            onDone(await api.placeTrade({ symbol, side, shares }));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'The order could not be placed.');
            setPending(false);
        }
    }

    const segment = (value: Side, label: string) => (
        <button type="button" aria-pressed={side === value} onClick={() => setSide(value)}
                className={`rounded-control px-4 py-1.5 text-[0.9rem] font-bold ${side === value ? 'bg-sbu-red text-sbu-white' : 'bg-transparent text-black hover:bg-grey-100'}`}>
            {label}
        </button>
    );

    return (
        <Dialog title={`Trade ${symbol}`} onClose={onClose}>
            <form onSubmit={submit} noValidate className="flex flex-col gap-4">
                <div className="text-[0.9rem] text-grey-700">
                    {name}: latest close <strong className="text-black">{money(price)}</strong>
                </div>

                <div role="group" aria-label="Buy or sell" className="inline-flex w-fit gap-1 rounded-control border border-grey-300 p-1"> 
                    {segment('buy', 'Buy')}
                    {segment('sell', 'Sell')}
                </div>

                <div className="flex flex-col gap-1">
                    <label htmlFor="trade-shares" className="text-[1rem] font-bold">Shares</label>
                    <input id="trade-shares" type="text" inputMode="numeric" autoComplete="off" autoFocus
                           value={text} aria-invalid={touched && problem !== null}
                           aria-describedby={touched && problem ? 'trade-problem' : undefined}
                           onChange={(event) => { setText(event.target.value); setTouched(true); }}
                           className={FIELD_CONTROL} />
                    {touched && problem && (
                        <p id="trade-problem" role="alert" className="m-0 text-[0.8rem] text-sbu-red">{problem}</p>
                    )}
                </div>

                <p className="m-0 text-[0.9rem] text-grey-700">
                    The trade fills now at the latest close. Estimated total: <strong className="text-black">{total}</strong>
                </p>

                {error && <p role="alert" className="m-0 text-[0.85rem] text-sbu-red">{error}</p>}

                <div className="flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="rounded-control border border-grey-500 bg-sbu-white px-5 py-2 text-[0.9rem] font-semibold hover:bg-grey-100">
                        Cancel
                    </button>
                    <button type="submit" disabled={problem !== null || pending} className="rounded-control bg-sbu-red px-5 py-2 text-[0.9rem] font-semibold text-sbu-white hover:bg-sbu-red-dark disabled:opacity-50">
                        {pending ? 'Placing Order' : 'Place Order'}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}