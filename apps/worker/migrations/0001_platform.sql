CREATE TABLE projects(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, origins TEXT NOT NULL, private INTEGER NOT NULL, key_hash TEXT NOT NULL, release TEXT, last_seen TEXT);
CREATE INDEX projects_owner ON projects(owner);
CREATE TABLE usage(project TEXT NOT NULL REFERENCES projects(id), month TEXT NOT NULL, requests INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(project,month));
