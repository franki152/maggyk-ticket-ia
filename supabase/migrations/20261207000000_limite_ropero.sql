-- Preserve existing records, including any historical labels above 200.
-- Enforce the capacity on new inserts; never delete real garments.
alter table mgk_private.ropero_real
 add constraint ropero_percha_200 check (percha between 1 and 200) not valid;
