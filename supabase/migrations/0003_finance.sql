-- Fund, donations, member dues, automatic bKash/Nagad matching via Telegram, notifications
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL, message text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'info', category text NOT NULL DEFAULT 'general', priority text NOT NULL DEFAULT 'normal',
  image_url text, due_date date, sender_id uuid, sender_name text NOT NULL DEFAULT '',
  read boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications (user_id, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Users mark own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Staff send notifications" ON public.notifications FOR INSERT TO authenticated WITH CHECK (public.is_finance_or_admin(auth.uid()) OR public.is_dos_or_admin(auth.uid()) OR public.is_it_web_or_admin(auth.uid()));
CREATE POLICY "Admins delete notifications" ON public.notifications FOR DELETE TO authenticated USING (public.is_finance_or_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.normalize_phone(p text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT right(regexp_replace(coalesce(p,''), '\D', '', 'g'), 11)
$$;

-- Public donations
CREATE TABLE public.donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  donor_name text NOT NULL DEFAULT 'Anonymous' CHECK (length(donor_name) <= 120),
  phone text NOT NULL CHECK (length(phone) BETWEEN 6 AND 20),
  amount numeric NOT NULL CHECK (amount > 0 AND amount <= 10000000),
  transaction_id text NOT NULL CHECK (length(transaction_id) BETWEEN 4 AND 40),
  method text NOT NULL DEFAULT 'bkash',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text NOT NULL DEFAULT '', approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER donations_updated_at BEFORE UPDATE ON public.donations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone submits donation" ON public.donations FOR INSERT TO anon, authenticated
  WITH CHECK (status = 'pending' AND admin_note = '' AND approved_at IS NULL AND (user_id IS NULL OR user_id = auth.uid()));
CREATE POLICY "Own or finance read donations" ON public.donations FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Finance manage donations" ON public.donations FOR UPDATE TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Admins delete donations" ON public.donations FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- Fund invoices: principal members paying into the fund
CREATE TABLE public.fund_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '',
  amount numeric NOT NULL CHECK (amount > 0), purpose text NOT NULL DEFAULT 'monthly', reason text NOT NULL DEFAULT '',
  trx_id text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text NOT NULL DEFAULT '', approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER fund_invoices_updated_at BEFORE UPDATE ON public.fund_invoices FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.fund_invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals submit own invoices" ON public.fund_invoices FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending' AND public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Principals read own and approved invoices" ON public.fund_invoices FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_finance_or_admin(auth.uid()) OR (status = 'approved' AND public.is_principal_or_admin(auth.uid())));
CREATE POLICY "Finance manage invoices" ON public.fund_invoices FOR UPDATE TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Finance delete invoices" ON public.fund_invoices FOR DELETE TO authenticated USING (public.is_finance_or_admin(auth.uid()));

-- bKash/Nagad SMS forwarded to the Telegram bot, parsed by the server
CREATE TABLE public.telegram_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'unknown', sender_phone text NOT NULL DEFAULT '', amount numeric NOT NULL DEFAULT 0,
  trx_id text NOT NULL DEFAULT '', raw_message text NOT NULL DEFAULT '', parse_status text NOT NULL DEFAULT 'parsed',
  telegram_chat_id text, telegram_message_id text,
  matched_donation_id uuid REFERENCES public.donations(id) ON DELETE SET NULL,
  matched_fund_invoice_id uuid REFERENCES public.fund_invoices(id) ON DELETE SET NULL,
  matched_at timestamptz, received_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.payment_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  donation_id uuid, fund_invoice_id uuid, telegram_payment_id uuid, actor_id uuid,
  source text NOT NULL, result text NOT NULL, reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.telegram_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Finance manage telegram payments" ON public.telegram_payments FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Finance read audit log" ON public.payment_audit_log FOR SELECT TO authenticated USING (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Finance write audit log" ON public.payment_audit_log FOR INSERT TO authenticated WITH CHECK (public.is_finance_or_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.try_match_donation(_d_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record; tp_id uuid;
BEGIN
  SELECT * INTO d FROM public.donations WHERE id = _d_id;
  IF d IS NULL OR d.status <> 'pending' THEN RETURN NULL; END IF;
  SELECT id INTO tp_id FROM public.telegram_payments
   WHERE matched_donation_id IS NULL AND matched_fund_invoice_id IS NULL
     AND lower(trx_id) = lower(d.transaction_id) AND amount = d.amount
     AND public.normalize_phone(sender_phone) = public.normalize_phone(d.phone)
   ORDER BY received_at LIMIT 1;
  IF tp_id IS NOT NULL THEN
    UPDATE public.donations SET status = 'approved', approved_at = now(), admin_note = 'Auto-verified via Telegram' WHERE id = _d_id;
    UPDATE public.telegram_payments SET matched_donation_id = _d_id, matched_at = now() WHERE id = tp_id;
    INSERT INTO public.payment_audit_log (donation_id, telegram_payment_id, source, result, reason)
      VALUES (_d_id, tp_id, 'auto_telegram', 'matched', 'donation matched existing payment');
  END IF;
  RETURN tp_id;
END $$;

CREATE OR REPLACE FUNCTION public.try_match_fund_invoice(_fi_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE f record; tp_id uuid;
BEGIN
  SELECT * INTO f FROM public.fund_invoices WHERE id = _fi_id;
  IF f IS NULL OR f.status <> 'pending' OR f.trx_id = '' THEN RETURN NULL; END IF;
  SELECT id INTO tp_id FROM public.telegram_payments
   WHERE matched_donation_id IS NULL AND matched_fund_invoice_id IS NULL
     AND lower(trx_id) = lower(f.trx_id) AND amount = f.amount
   ORDER BY received_at LIMIT 1;
  IF tp_id IS NOT NULL THEN
    UPDATE public.fund_invoices SET status = 'approved', approved_at = now(), admin_note = 'Auto-verified via Telegram' WHERE id = _fi_id;
    UPDATE public.telegram_payments SET matched_fund_invoice_id = _fi_id, matched_at = now() WHERE id = tp_id;
    INSERT INTO public.payment_audit_log (fund_invoice_id, telegram_payment_id, source, result, reason)
      VALUES (_fi_id, tp_id, 'auto_telegram', 'matched', 'invoice matched existing payment');
  END IF;
  RETURN tp_id;
END $$;

CREATE OR REPLACE FUNCTION public.try_match_telegram_payment(_tp_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE tp record; d_id uuid; f_id uuid;
BEGIN
  SELECT * INTO tp FROM public.telegram_payments WHERE id = _tp_id;
  IF tp IS NULL OR tp.matched_donation_id IS NOT NULL OR tp.matched_fund_invoice_id IS NOT NULL OR tp.trx_id = '' THEN RETURN NULL; END IF;
  SELECT id INTO d_id FROM public.donations
   WHERE status = 'pending' AND lower(transaction_id) = lower(tp.trx_id) AND amount = tp.amount
     AND public.normalize_phone(phone) = public.normalize_phone(tp.sender_phone)
   ORDER BY created_at LIMIT 1;
  IF d_id IS NOT NULL THEN
    UPDATE public.donations SET status = 'approved', approved_at = now(), admin_note = 'Auto-verified via Telegram' WHERE id = d_id;
    UPDATE public.telegram_payments SET matched_donation_id = d_id, matched_at = now() WHERE id = _tp_id;
    INSERT INTO public.payment_audit_log (donation_id, telegram_payment_id, source, result, reason)
      VALUES (d_id, _tp_id, 'auto_telegram', 'matched', 'sender+amount+trx exact match');
    RETURN d_id;
  END IF;
  SELECT id INTO f_id FROM public.fund_invoices
   WHERE status = 'pending' AND lower(trx_id) = lower(tp.trx_id) AND amount = tp.amount
   ORDER BY created_at LIMIT 1;
  IF f_id IS NOT NULL THEN
    UPDATE public.fund_invoices SET status = 'approved', approved_at = now(), admin_note = 'Auto-verified via Telegram' WHERE id = f_id;
    UPDATE public.telegram_payments SET matched_fund_invoice_id = f_id, matched_at = now() WHERE id = _tp_id;
    INSERT INTO public.payment_audit_log (fund_invoice_id, telegram_payment_id, source, result, reason)
      VALUES (f_id, _tp_id, 'auto_telegram', 'matched', 'amount+trx match');
    RETURN f_id;
  END IF;
  INSERT INTO public.payment_audit_log (telegram_payment_id, source, result, reason)
    VALUES (_tp_id, 'auto_telegram', 'no_match', 'no pending donation or invoice found');
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public._tg_after_donation_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.try_match_donation(NEW.id); RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public._tg_after_fund_invoice_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.try_match_fund_invoice(NEW.id); RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public._tg_after_telegram_payment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN PERFORM public.try_match_telegram_payment(NEW.id); RETURN NEW; END $$;
CREATE TRIGGER donation_auto_match AFTER INSERT ON public.donations FOR EACH ROW EXECUTE FUNCTION public._tg_after_donation_insert();
CREATE TRIGGER fund_invoice_auto_match AFTER INSERT ON public.fund_invoices FOR EACH ROW EXECUTE FUNCTION public._tg_after_fund_invoice_insert();
CREATE TRIGGER telegram_payment_auto_match AFTER INSERT ON public.telegram_payments FOR EACH ROW EXECUTE FUNCTION public._tg_after_telegram_payment();

CREATE OR REPLACE FUNCTION public.notify_donation_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.user_id IS NOT NULL AND NEW.status <> OLD.status THEN
    IF NEW.status = 'approved' THEN
      INSERT INTO public.notifications (user_id, title, message, type, category)
      VALUES (NEW.user_id, 'Donation approved', 'Your donation of ৳' || NEW.amount || ' has been approved. Thank you!', 'success', 'finance');
    ELSIF NEW.status = 'rejected' THEN
      INSERT INTO public.notifications (user_id, title, message, type, category)
      VALUES (NEW.user_id, 'Donation rejected', 'Your donation was rejected.' || CASE WHEN NEW.admin_note <> '' THEN ' Note: ' || NEW.admin_note ELSE '' END, 'warning', 'finance');
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER donation_status_notify AFTER UPDATE ON public.donations FOR EACH ROW EXECUTE FUNCTION public.notify_donation_status();

CREATE OR REPLACE FUNCTION public.notify_fund_invoice_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status <> OLD.status AND NEW.status IN ('approved','rejected') THEN
    INSERT INTO public.notifications (user_id, title, message, type, category)
    VALUES (NEW.user_id,
      CASE WHEN NEW.status = 'approved' THEN 'Fund payment approved' ELSE 'Fund payment rejected' END,
      'Your payment of ৳' || NEW.amount || CASE WHEN NEW.status = 'approved' THEN ' has been approved.' ELSE ' was rejected.' END
        || CASE WHEN NEW.admin_note <> '' THEN ' Note: ' || NEW.admin_note ELSE '' END,
      CASE WHEN NEW.status = 'approved' THEN 'success' ELSE 'warning' END, 'finance');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER fund_invoice_status_notify AFTER UPDATE ON public.fund_invoices FOR EACH ROW EXECUTE FUNCTION public.notify_fund_invoice_status();

-- Manual adjustments, organization expenses, where the fund was used
CREATE TABLE public.funding_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  amount numeric NOT NULL, target text NOT NULL DEFAULT 'fund', note text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.fund_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, category text NOT NULL DEFAULT 'other', reason text NOT NULL DEFAULT '',
  amount numeric NOT NULL CHECK (amount >= 0), expense_date date NOT NULL DEFAULT CURRENT_DATE,
  program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL, receipt_url text,
  bn jsonb NOT NULL DEFAULT '{}',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL, approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.fund_usage_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL DEFAULT 'other',
  amount numeric NOT NULL DEFAULT 0, usage_date date NOT NULL DEFAULT CURRENT_DATE, photos jsonb NOT NULL DEFAULT '[]',
  bn jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER fund_expenses_updated_at BEFORE UPDATE ON public.fund_expenses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER fund_usage_posts_updated_at BEFORE UPDATE ON public.fund_usage_posts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.funding_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fund_usage_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals read adjustments" ON public.funding_adjustments FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Finance manage adjustments" ON public.funding_adjustments FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Anyone reads fund expenses" ON public.fund_expenses FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Finance manage fund expenses" ON public.fund_expenses FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Anyone reads fund usage" ON public.fund_usage_posts FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Finance manage fund usage" ON public.fund_usage_posts FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));

-- Member dues (monthly fund, fines, other categories)
CREATE TABLE public.finance_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, icon text NOT NULL DEFAULT '', color text NOT NULL DEFAULT '',
  default_amount numeric NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true, position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.member_dues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.finance_categories(id) ON DELETE SET NULL, category_name text NOT NULL DEFAULT '',
  amount numeric NOT NULL CHECK (amount >= 0), reason text NOT NULL DEFAULT '', deadline date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','overdue','waived')),
  paid_at timestamptz, created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.due_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  due_id uuid NOT NULL REFERENCES public.member_dues(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric NOT NULL CHECK (amount > 0), trx_id text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text NOT NULL DEFAULT '', approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.monthly_funds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  year int NOT NULL, month int NOT NULL CHECK (month BETWEEN 1 AND 12),
  amount numeric NOT NULL DEFAULT 0, status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('paid','pending','unpaid')),
  note text NOT NULL DEFAULT '', paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id, year, month)
);
CREATE TRIGGER finance_categories_updated_at BEFORE UPDATE ON public.finance_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER member_dues_updated_at BEFORE UPDATE ON public.member_dues FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER due_payments_updated_at BEFORE UPDATE ON public.due_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER monthly_funds_updated_at BEFORE UPDATE ON public.monthly_funds FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
ALTER TABLE public.finance_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_dues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.due_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_funds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Principals read categories" ON public.finance_categories FOR SELECT TO authenticated USING (public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Finance manage categories" ON public.finance_categories FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Principals read dues" ON public.member_dues FOR SELECT TO authenticated USING (member_id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Finance manage dues" ON public.member_dues FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Members read own due payments" ON public.due_payments FOR SELECT TO authenticated USING (member_id = auth.uid() OR public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Members submit own due payments" ON public.due_payments FOR INSERT TO authenticated WITH CHECK (member_id = auth.uid() AND status = 'pending');
CREATE POLICY "Finance manage due payments" ON public.due_payments FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));
CREATE POLICY "Principals read monthly funds" ON public.monthly_funds FOR SELECT TO authenticated USING (member_id = auth.uid() OR public.is_principal_or_admin(auth.uid()));
CREATE POLICY "Finance manage monthly funds" ON public.monthly_funds FOR ALL TO authenticated USING (public.is_finance_or_admin(auth.uid())) WITH CHECK (public.is_finance_or_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public._notify_member_due_added() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, category, priority, due_date)
  VALUES (NEW.member_id, 'New due: ' || COALESCE(NULLIF(NEW.category_name,''),'payment'),
          '৳' || NEW.amount || CASE WHEN NEW.reason <> '' THEN ' for ' || NEW.reason ELSE '' END
            || CASE WHEN NEW.deadline IS NOT NULL THEN '. Pay by ' || to_char(NEW.deadline,'DD Mon YYYY') ELSE '' END,
          'info', 'finance', 'high', NEW.deadline);
  RETURN NEW;
END $$;
CREATE TRIGGER member_due_notify AFTER INSERT ON public.member_dues FOR EACH ROW EXECUTE FUNCTION public._notify_member_due_added();

CREATE OR REPLACE FUNCTION public._handle_due_payment_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE d record;
BEGIN
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;
  SELECT * INTO d FROM public.member_dues WHERE id = NEW.due_id;
  IF NEW.status = 'approved' THEN
    UPDATE public.member_dues SET status = 'paid', paid_at = now() WHERE id = NEW.due_id;
    INSERT INTO public.notifications (user_id, title, message, type, category)
    VALUES (NEW.member_id, 'Payment approved', 'Your payment of ৳' || NEW.amount || ' for ' || COALESCE(NULLIF(d.category_name,''),'due') || ' has been approved.', 'success', 'finance');
  ELSIF NEW.status = 'rejected' THEN
    INSERT INTO public.notifications (user_id, title, message, type, category, priority)
    VALUES (NEW.member_id, 'Payment rejected', 'Your payment for ' || COALESCE(NULLIF(d.category_name,''),'due') || ' was rejected.'
      || CASE WHEN NEW.admin_note <> '' THEN ' Note: ' || NEW.admin_note ELSE '' END, 'warning', 'finance', 'high');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER due_payment_status AFTER UPDATE ON public.due_payments FOR EACH ROW EXECUTE FUNCTION public._handle_due_payment_status();

-- Fund totals for the website (no personal data)
CREATE OR REPLACE FUNCTION public.get_fund_summary() RETURNS TABLE(received numeric, spent numeric, balance numeric, supporters_week bigint, last_updated timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH r AS (
    SELECT COALESCE((SELECT SUM(amount) FROM public.donations WHERE status = 'approved'),0)
         + COALESCE((SELECT SUM(amount) FROM public.fund_invoices WHERE status = 'approved'),0)
         + COALESCE((SELECT SUM(amount) FROM public.due_payments WHERE status = 'approved'),0)
         + COALESCE((SELECT SUM(amount) FROM public.funding_adjustments),0) AS v
  ), s AS (SELECT COALESCE(SUM(amount),0) AS v FROM public.fund_expenses)
  SELECT r.v, s.v, r.v - s.v,
    (SELECT COUNT(*) FROM public.donations WHERE status = 'approved' AND approved_at >= now() - interval '7 days')
      + (SELECT COUNT(*) FROM public.fund_invoices WHERE status = 'approved' AND approved_at >= now() - interval '7 days'),
    GREATEST(
      (SELECT MAX(approved_at) FROM public.donations WHERE status = 'approved'),
      (SELECT MAX(approved_at) FROM public.fund_invoices WHERE status = 'approved'),
      (SELECT MAX(approved_at) FROM public.due_payments WHERE status = 'approved'),
      (SELECT MAX(created_at) FROM public.funding_adjustments),
      (SELECT MAX(updated_at) FROM public.fund_expenses))
  FROM r, s
$$;
CREATE OR REPLACE FUNCTION public.get_recent_donors() RETURNS TABLE(donor_name text, amount numeric, approved_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT donor_name, amount, approved_at FROM public.donations
  WHERE status = 'approved' AND approved_at >= now() - interval '30 days'
  ORDER BY approved_at DESC LIMIT 20
$$;
GRANT EXECUTE ON FUNCTION public.get_fund_summary() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recent_donors() TO anon, authenticated;
