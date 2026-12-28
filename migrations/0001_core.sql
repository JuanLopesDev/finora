CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 60), type text NOT NULL CHECK(type IN ('checking','digital','savings','cash','investment')),
 archived boolean NOT NULL DEFAULT false, UNIQUE(id,user_id)
);
CREATE TABLE cards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL,
 credit_limit numeric(18,2) NOT NULL CHECK(credit_limit>0), closing_day int NOT NULL CHECK(closing_day BETWEEN 1 AND 31), due_day int NOT NULL CHECK(due_day BETWEEN 1 AND 31), UNIQUE(id,user_id)
);
CREATE TABLE events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('income','expense','transfer','opening','adjustment','card_purchase','card_payment','reversal')),
 description text NOT NULL CHECK(length(description) BETWEEN 1 AND 120), amount numeric(18,2) NOT NULL,
 account_id uuid, destination_id uuid, card_id uuid, category text NOT NULL DEFAULT '', occurrence date NOT NULL, due_date date,
 status text NOT NULL CHECK(status IN ('settled','planned','pending','cancelled')), notes text NOT NULL DEFAULT '',
 version int NOT NULL DEFAULT 1, reversed_by uuid, reversal_of uuid,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,user_id),
 FOREIGN KEY(account_id,user_id) REFERENCES accounts(id,user_id), FOREIGN KEY(destination_id,user_id) REFERENCES accounts(id,user_id), FOREIGN KEY(card_id,user_id) REFERENCES cards(id,user_id),
 FOREIGN KEY(reversed_by,user_id) REFERENCES events(id,user_id) DEFERRABLE INITIALLY DEFERRED,
 FOREIGN KEY(reversal_of,user_id) REFERENCES events(id,user_id), UNIQUE(reversal_of)
);
CREATE TABLE postings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, event_id uuid NOT NULL,
 account_id uuid, card_id uuid, bucket text NOT NULL CHECK(bucket IN ('asset','income','expense','equity','adjustment','liability')),
 currency text NOT NULL DEFAULT 'BRL' CHECK(currency='BRL'), amount numeric(18,2) NOT NULL CHECK(amount<>0),
 FOREIGN KEY(event_id,user_id) REFERENCES events(id,user_id),
 FOREIGN KEY(account_id,user_id) REFERENCES accounts(id,user_id), FOREIGN KEY(card_id,user_id) REFERENCES cards(id,user_id),
 CHECK ((bucket='asset' AND account_id IS NOT NULL AND card_id IS NULL) OR (bucket='liability' AND card_id IS NOT NULL AND account_id IS NULL) OR (bucket IN ('income','expense','equity','adjustment') AND account_id IS NULL AND card_id IS NULL))
);
CREATE TABLE invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, card_id uuid NOT NULL,
 closing date NOT NULL, due date NOT NULL CHECK(due>closing), UNIQUE(card_id,closing), UNIQUE(id,user_id), FOREIGN KEY(card_id,user_id) REFERENCES cards(id,user_id)
);
CREATE TABLE invoice_items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, invoice_id uuid NOT NULL, event_id uuid NOT NULL,
 installment int NOT NULL, amount numeric(18,2) NOT NULL CHECK(amount>0),
 FOREIGN KEY(invoice_id,user_id) REFERENCES invoices(id,user_id), FOREIGN KEY(event_id,user_id) REFERENCES events(id,user_id), UNIQUE(event_id,installment)
);
CREATE TABLE invoice_payments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, invoice_id uuid NOT NULL, event_id uuid NOT NULL, amount numeric(18,2) NOT NULL CHECK(amount>0),
 FOREIGN KEY(invoice_id,user_id) REFERENCES invoices(id,user_id), FOREIGN KEY(event_id,user_id) REFERENCES events(id,user_id)
);
CREATE TABLE budgets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, category text NOT NULL, month text NOT NULL CHECK(month ~ '^\d{4}-(0[1-9]|1[0-2])$'), amount numeric(18,2) NOT NULL CHECK(amount>0), UNIQUE(user_id,category,month)
);
CREATE TABLE goals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, name text NOT NULL, target numeric(18,2) NOT NULL CHECK(target>0), saved numeric(18,2) NOT NULL DEFAULT 0 CHECK(saved>=0), deadline date, version int NOT NULL DEFAULT 1, UNIQUE(id,user_id)
);
CREATE TABLE contributions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, goal_id uuid NOT NULL, amount numeric(18,2) NOT NULL CHECK(amount<>0), created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(goal_id,user_id) REFERENCES goals(id,user_id)
);
CREATE TABLE operations (
 user_id uuid NOT NULL, key uuid NOT NULL, payload jsonb NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,key)
);
CREATE INDEX events_user_date ON events(user_id,occurrence DESC,id);
CREATE INDEX postings_account ON postings(user_id,account_id);
CREATE INDEX postings_event ON postings(event_id);
CREATE INDEX cards_user ON cards(user_id);
CREATE INDEX accounts_user ON accounts(user_id);
CREATE INDEX invoices_user_due ON invoices(user_id,due);

CREATE FUNCTION immutable_posting() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Ledger entries are immutable'; END $$;
CREATE TRIGGER postings_immutable BEFORE UPDATE OR DELETE ON postings FOR EACH ROW EXECUTE FUNCTION immutable_posting();
CREATE FUNCTION check_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE event_status text; n int; total numeric;
BEGIN
 SELECT status INTO event_status FROM events WHERE id=NEW.event_id;
 SELECT count(*),coalesce(sum(amount),0) INTO n,total FROM postings WHERE event_id=NEW.event_id;
 IF event_status<>'settled' OR n<2 OR total<>0 THEN RAISE EXCEPTION 'Unbalanced or non-settled ledger'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER postings_balanced AFTER INSERT ON postings DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_balance();
CREATE FUNCTION protect_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Events must be retained'; END IF;
 IF OLD.status='settled' AND (NEW.user_id,NEW.kind,NEW.description,NEW.amount,NEW.account_id,NEW.destination_id,NEW.card_id,NEW.category,NEW.occurrence,NEW.status,NEW.notes,NEW.due_date,NEW.created_at) IS DISTINCT FROM (OLD.user_id,OLD.kind,OLD.description,OLD.amount,OLD.account_id,OLD.destination_id,OLD.card_id,OLD.category,OLD.occurrence,OLD.status,OLD.notes,OLD.due_date,OLD.created_at) THEN RAISE EXCEPTION 'Settled events require reversal'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER events_protected BEFORE UPDATE OR DELETE ON events FOR EACH ROW EXECUTE FUNCTION protect_event();

-- Bloqueio de acesso direto via Data API: Drizzle faz autorização explícita.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['accounts','cards','events','postings','invoices','invoice_items','invoice_payments','budgets','goals','contributions','operations'] LOOP
 EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',t);
 END LOOP;
END $$;
