CREATE TABLE comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    stock text REFERENCES stocks(symbol),
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
    recommendation_list uuid REFERENCES recommendation_lists(id) ON DELETE CASCADE,
    parent_id uuid REFERENCES comments(id) ON DELETE CASCADE, --for a reply (subject to change perhaps?)
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz,
    CHECK (num_nonnulls(stock, recommendation_list) = 1), --can either be stock or list not both
    CHECK (parent_id IS NULL OR parent_id <> id) --comment cant be its own parent
);

CREATE TABLE comment_likes (
    comment_id uuid NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
    owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (comment_id, owner_id)
);
