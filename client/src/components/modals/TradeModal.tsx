import { useRef, useState } from 'react';
import * as api from '@/lib/api';
import { money } from '@/lib/format';
import { useModals, type TradeModalRequest } from '@/context/ModalContext';
import { FIELD_CONTROL } from '@/components/forms/Form';
import Modal from './Modal';

type Side = 'buy' | 'sell';

const cents = (amount: number) => Math.round(amount * 100);

export default function TradeModal() {
    const { tradeModal } = useModals();
    if (tradeModal === null) return null;
    return <TradeForm key={tradeModal.symbol} request={tradeModal} />;
}

function TradeForm({ request }: { request: TradeModalRequest }) {
    const { closeTradeModal, inform } = useModals();
    const { symbol, name, price, cash, held, initialSide, onDone } = request;
    const sharesRef = useRef<HTMLInputElement>(null);
    const [side, setSide] = useState<Side>(initialSide);
    const [text, setText] = useState('');
    const [touched, setTouched] = useState(false);
    const [pending, setPending] = useState(false);

    const trimmed = text.trim();
    const shares = /^\d+$/.test(trimmed) ? Number(trimmed) : null;

    let problem: string | null = null;
    if (price === null) problem = 'This stock has no price, so it cannot be traded.';
    else if (trimmed === '') problem = 'Enter the number of shares.';
    else if (shares === null || shares < 1) problem = 'Shares must be a whole number, 1 or more.';
    else if (side === 'buy' && cents(shares * price) > cents(cash)) {problem = `You can afford at most ${Math.floor(cash / price).toLocaleString()} shares.`;} 
    else if (side === 'sell' && shares > held) { problem = held === 0 ? `You do not own any ${symbol}.` : `You own only ${held.toLocaleString()} shares.`;}

    const total = shares !== null && shares >= 1 && price !== null ? money(shares * price) : '-';

    async function placeOrder() {
        setTouched(true);
        if (problem !== null || shares === null || pending) return;
        setPending(true);
        try {
            const result = await api.placeTrade({ symbol, side, shares });
            closeTradeModal();
            onDone(result);
        } catch (e) {
            setPending(false);
            inform({ title: 'Order not placed', message: e instanceof Error ? e.message : 'The order could not be placed' });
        }
    }

    const segment = (value: Side, label: string) => (
        <button type="button" aria-pressed={side === value} onClick={() => setSide(value)}
                className={`rounded-control px-4 py-1.5 text-[0.9rem] font-bold ${side === value ? 'bg-sbu-red text-sbu-white' : 'bg-transparent text-black hover:bg-grey-100'}`}>
            {label}
        </button>
    );

    return (
        <Modal name="trade" id="trade-modal" onCancel={closeTradeModal} initialFocusRef={sharesRef}>
            <Modal.Header>{`Trade ${symbol}`}</Modal.Header>
            <Modal.Body>
                <div className="text-[0.9rem] text-grey-700">
                    {name}: latest close <strong className="text-black">{money(price)}</strong>
                </div>

                <div role="group" aria-label="Buy or sell" className="inline-flex w-fit gap-1 rounded-control border border-grey-300 p-1">
                    {segment('buy', 'Buy')}
                    {segment('sell', 'Sell')}
                </div>

                <div className="flex flex-col gap-1">
                    <label htmlFor="trade-shares" className="text-[1rem] font-bold">Shares</label>
                    <input id="trade-shares" ref={sharesRef} type="text" inputMode="numeric" autoComplete="off"
                           value={text} aria-invalid={touched && problem !== null}
                           aria-describedby={touched && problem ? 'trade-problem' : undefined}
                           onChange={(event) => { setText(event.target.value); setTouched(true); }}
                           onKeyDown={(event) => { if (event.key === 'Enter') placeOrder(); }}
                           className={FIELD_CONTROL} />
                    {touched && problem && (<p id="trade-problem" role="alert" className="m-0 text-[0.8rem] text-sbu-red">{problem}</p>
                    )}
                </div>

                <p className="m-0 text-[0.9rem] text-grey-700">
                    The trade fills now at the latest close. Estimated total: <strong className="text-black">{total}</strong>
                </p>
            </Modal.Body>
            <Modal.Footer>
                <div className="ml-auto flex gap-2">
                    <Modal.Button id="trade-cancel-button" variant="secondary" onClick={closeTradeModal}>Cancel</Modal.Button>
                    <Modal.Button id="trade-place-button" variant="primary" disabled={problem !== null || pending} onClick={placeOrder}>
                        {pending ? 'Placing Order' : 'Place Order'}
                    </Modal.Button>
                </div>
            </Modal.Footer>
        </Modal>
    );
}