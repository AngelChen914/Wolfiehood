CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username text NOT NULL CHECK (length(btrim(username)) BETWEEN 1 AND 50),
    email text NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
    password_hash text NOT NULL,
    avatar bytea, 
    avatar_type text, 
    avatar_updated_at timestamptz,
    is_public boolean NOT NULL DEFAULT true,
    cash numeric NOT NULL DEFAULT 100000 CHECK (cash >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);