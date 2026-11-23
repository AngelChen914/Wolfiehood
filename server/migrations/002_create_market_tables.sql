-- 002_create_market_tables.sql


-- no uuid, realized that ticker is alr unique
CREATE TABLE stocks (
    symbol text PRIMARY KEY,
    stock_name text NOT NULL,
    exchange text NOT NULL,
    stock_type text NOT NULL CHECK (stock_type IN ('stock', 'etf')),
    sector text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    sp500 boolean NOT NULL DEFAULT false,
    dow30 boolean NOT NULL DEFAULT false,
    nasdaq boolean NOT NULL DEFAULT false
    
);

-- finds stock listing either by name, type, or sector (only when its sp500), so this makes that fast
-- **might need to fix to have consistent name when quering 
CREATE INDEX stock_name_idx ON stocks (stock_name);
CREATE INDEX stock_type_idx ON stocks (stock_type);
CREATE INDEX stock_sect_idx ON stocks (sector) WHERE sp500;

-- fetches stock data per day
CREATE TABLE daily_market (
    symbol text NOT NULL REFERENCES stocks (symbol) ON DELETE CASCADE,
    trade_date  date NOT NULL,
    daily_stock_open numeric CHECK (daily_stock_open >= 0),
    daily_stock_high numeric CHECK (daily_stock_high >= 0),
    daily_stock_low numeric CHECK (daily_stock_low >= 0),
    daily_stock_close numeric NOT NULL CHECK (daily_stock_close >= 0),
    daily_stock_volume bigint CHECK (daily_stock_volume >= 0),
    UNIQUE (symbol, trade_date)
);

-- every query asks for daily market's trade date, so this makes that fast
CREATE INDEX daily_market_trade_date_idx ON daily_market (trade_date);

CREATE TABLE price_imports (
    trade_date date PRIMARY KEY,
    row_count integer NOT NULL CHECK (row_count >= 0),
    finished_at timestamptz NOT NULL DEFAULT now()
);

-- statistics table for stock screen
CREATE TABLE stats (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol text NOT NULL UNIQUE REFERENCES stocks (symbol) ON DELETE CASCADE,
    stock_open numeric,
    day_low numeric,
    day_high numeric,
    week_52_high numeric,
    week_52_low numeric,
    market_cap numeric,
    stock_volume bigint,
    average_volume bigint,
    pe_ratio numeric,
    recent_date date,
    stock_close numeric,
    prev_close numeric,
    day_change_pct numeric
);

-- returns table for stock screen
CREATE TABLE stock_returns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol text NOT NULL UNIQUE REFERENCES stocks (symbol) ON DELETE CASCADE,
    return_1w numeric,
    return_1m numeric,
    return_3m numeric,
    return_6m numeric,
    return_1y numeric
);

-- for sorting stocks by price, day_change and volume
CREATE INDEX stats_close_idx  ON stats (stock_close);
CREATE INDEX stats_change_idx ON stats (day_change_pct DESC);
CREATE INDEX stats_volume_idx ON stats (stock_volume DESC);

-- fundamentals table for stock screen
CREATE TABLE fundamentals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    symbol text NOT NULL UNIQUE REFERENCES stocks (symbol) ON DELETE CASCADE,
    revenue numeric,
    net_income numeric,
    eps numeric,
    total_assets numeric,
    liabilities numeric,
    equity numeric,
    period_end date,
    shares_outstanding bigint,
    fiscal_year integer
);