CREATE TABLE profiles (
 user_id uuid PRIMARY KEY,
 name text NOT NULL DEFAULT '' CHECK(length(name)<=80),
 theme text NOT NULL DEFAULT 'system' CHECK(theme IN ('light','dark','system')),
 sync_notices boolean NOT NULL DEFAULT true,
 avatar_path text CHECK(avatar_path IS NULL OR avatar_path LIKE user_id::text || '/%'),
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE TABLE account_deletion_requests (
 user_id uuid PRIMARY KEY,
 requested_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed'))
);
ALTER TABLE account_deletion_requests ENABLE ROW LEVEL SECURITY;
CREATE TABLE profile_security_attempts(user_id uuid NOT NULL, attempted_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX profile_security_attempts_user ON profile_security_attempts(user_id,attempted_at);
ALTER TABLE profile_security_attempts ENABLE ROW LEVEL SECURITY;
