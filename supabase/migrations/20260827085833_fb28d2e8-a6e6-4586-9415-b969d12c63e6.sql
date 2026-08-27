CREATE TABLE public.donors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  blood_group TEXT NOT NULL,
  city TEXT NOT NULL,
  phone TEXT NOT NULL,
  last_donation DATE NOT NULL,
  available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.blood_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  blood_group TEXT NOT NULL,
  units INTEGER NOT NULL DEFAULT 1,
  city TEXT NOT NULL,
  urgency TEXT NOT NULL DEFAULT 'critical',
  matches_found INTEGER NOT NULL DEFAULT 0,
  avg_score INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE TABLE public.contact_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  request_id UUID REFERENCES public.blood_requests(id) ON DELETE SET NULL,
  donor_id UUID REFERENCES public.donors(id) ON DELETE SET NULL,
  donor_name TEXT NOT NULL,
  donor_phone TEXT NOT NULL,
  channel TEXT NOT NULL,
  match_score INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.donors TO anon, authenticated;
GRANT SELECT, INSERT ON public.blood_requests TO anon, authenticated;
GRANT SELECT, INSERT ON public.contact_log TO anon, authenticated;
GRANT ALL ON public.donors TO service_role;
GRANT ALL ON public.blood_requests TO service_role;
GRANT ALL ON public.contact_log TO service_role;

ALTER TABLE public.donors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blood_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view donors" ON public.donors FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can register donors" ON public.donors FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Anyone can view requests" ON public.blood_requests FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can create requests" ON public.blood_requests FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Anyone can view contact log" ON public.contact_log FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can add contact log" ON public.contact_log FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE INDEX idx_donors_group_city ON public.donors (blood_group, city);
CREATE INDEX idx_blood_requests_created_at ON public.blood_requests (created_at DESC);
CREATE INDEX idx_contact_log_created_at ON public.contact_log (created_at DESC);

INSERT INTO public.donors (name, blood_group, city, phone, last_donation, available) VALUES
  ('Arjun Menon', 'O-', 'Chennai', '9876543210', (now() - interval '120 days')::date, true),
  ('Priya Raman', 'A+', 'Chennai', '9876500011', (now() - interval '30 days')::date, true),
  ('Karthik Iyer', 'B+', 'Bengaluru', '9845012233', (now() - interval '200 days')::date, true),
  ('Sneha Rao', 'AB+', 'Hyderabad', '9912345678', (now() - interval '15 days')::date, false),
  ('Vignesh S', 'O+', 'Coimbatore', '9843211122', (now() - interval '180 days')::date, true),
  ('Divya Nair', 'O-', 'Bengaluru', '9900112233', (now() - interval '400 days')::date, true),
  ('Rahul Verma', 'A-', 'Mumbai', '9820098765', (now() - interval '60 days')::date, false),
  ('Meera Pillai', 'B-', 'Chennai', '9962233445', (now() - interval '95 days')::date, true),
  ('Aditya Kumar', 'AB-', 'Delhi', '9811223344', (now() - interval '150 days')::date, true),
  ('Lakshmi Devi', 'O+', 'Vellore', '9791122334', (now() - interval '500 days')::date, true),
  ('Farhan Sheikh', 'B+', 'Kolkata', '9831122445', (now() - interval '45 days')::date, true),
  ('Ritika Sharma', 'A+', 'Pune', '9765544332', (now() - interval '365 days')::date, false);