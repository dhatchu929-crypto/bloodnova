ALTER TABLE public.donors ALTER COLUMN last_donation DROP NOT NULL;

CREATE POLICY "Anyone can update donors" ON public.donors FOR UPDATE USING (true) WITH CHECK (true);