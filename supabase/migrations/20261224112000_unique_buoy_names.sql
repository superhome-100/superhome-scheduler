-- Reservations identify buoys by name. Also prevent concurrent duplicate inserts.
CREATE UNIQUE INDEX buoys_normalized_name_key ON public."Buoys" (lower(btrim(name)));
