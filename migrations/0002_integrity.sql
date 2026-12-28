CREATE INDEX operations_rate ON operations(user_id,created_at);
-- Garante também que um evento liquidado tenha partidas, mesmo quando nenhuma foi inserida.
CREATE FUNCTION check_event_balance() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n int; total numeric; current_status text;
BEGIN
 SELECT status INTO current_status FROM events WHERE id=NEW.id;
 SELECT count(*),coalesce(sum(amount),0) INTO n,total FROM postings WHERE event_id=NEW.id;
 IF current_status='settled' AND (n<2 OR total<>0) THEN RAISE EXCEPTION 'Settled event requires balanced postings'; END IF;
 IF current_status<>'settled' AND n<>0 THEN RAISE EXCEPTION 'Draft event cannot have postings'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER event_requires_postings AFTER INSERT OR UPDATE ON events DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_event_balance();
-- Um evento só recebe partidas na transação em que é liquidado.
ALTER TABLE events ADD COLUMN ledger_transaction bigint;
CREATE FUNCTION mark_settlement() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='settled' AND (TG_OP='INSERT' OR OLD.status<>'settled') THEN NEW.ledger_transaction=txid_current(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER event_settlement BEFORE INSERT OR UPDATE ON events FOR EACH ROW EXECUTE FUNCTION mark_settlement();
CREATE FUNCTION prevent_late_posting() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE creation_tx bigint;
BEGIN
 SELECT ledger_transaction INTO creation_tx FROM events WHERE id=NEW.event_id;
 IF creation_tx IS DISTINCT FROM txid_current() THEN RAISE EXCEPTION 'Cannot append postings to a settled ledger'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER no_late_postings BEFORE INSERT ON postings FOR EACH ROW EXECUTE FUNCTION prevent_late_posting();
