CREATE TABLE passkeys(
  credential_id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL
);
CREATE TABLE auth_challenges(
  id TEXT PRIMARY KEY,
  flow TEXT NOT NULL,
  owner TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX auth_challenge_expiry ON auth_challenges(expires);
