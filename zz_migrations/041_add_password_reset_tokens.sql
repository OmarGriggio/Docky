-- "Mot de passe oublié": a one-time link sent by e-mail, valid one hour.
-- Only the token's hash is stored (like refresh_tokens) - a database leak
-- alone doesn't hand out working links. used_at is set when the password is
-- changed through it, or when a newer link replaces it.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS password_reset_tokens_user_id_idx ON password_reset_tokens (user_id);
