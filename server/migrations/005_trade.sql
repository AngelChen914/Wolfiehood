CREATE TABLE positions (
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol text NOT NULL REFERENCES stocks(symbol),
    shares integer NOT NULL,
    avg_cost numeric NOT NULL,
    PRIMARY KEY (owner_id, symbol)
);

CREATE TABLE trade_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    side text NOT NULL CHECK (side IN ('buy', 'sell')),
    symbol text NOT NULL REFERENCES stocks(symbol),
    shares integer NOT NULL,
    price numeric NOT NULL CHECK (price > 0),
    price_date date NOT NULL,
    executed_at timestamptz NOT NULL DEFAULT now()
);