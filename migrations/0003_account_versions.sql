ALTER TABLE accounts ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version>0);
CREATE TABLE account_changes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 account_id uuid NOT NULL,
 operation text NOT NULL CHECK(operation IN ('edit','archive')),
 previous_name text NOT NULL,
 previous_type text NOT NULL,
 previous_version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(account_id,user_id) REFERENCES accounts(id,user_id)
);
ALTER TABLE account_changes ENABLE ROW LEVEL SECURITY;
CREATE INDEX account_changes_owner ON account_changes(user_id,account_id,created_at);
