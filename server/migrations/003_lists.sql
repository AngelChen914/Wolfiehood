CREATE TABLE recommendation_lists (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    published_at timestamptz,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    description text NOT NULL DEFAULT '',
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE recommendation_items (
    list_id uuid NOT NULL REFERENCES recommendation_lists(id) ON DELETE CASCADE,
    stock text NOT NULL REFERENCES stocks(symbol),
    rating integer NOT NULL CHECK (rating BETWEEN -2 AND 2),
    target_price numeric CHECK (target_price > 0),
    note text,
    position integer NOT NULL,
    PRIMARY KEY (list_id, stock)
);

CREATE TABLE list_likes (
    list_id uuid NOT NULL REFERENCES recommendation_lists(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (list_id, owner_id)
);

