-- EVENTORA: WING and WhatsApp registration flow
-- Existing registrations are retained. The institution column remains as a compatibility field and stores the selected WING.

ALTER TABLE public.eventora_agnibina_segment_prices
  DROP CONSTRAINT IF EXISTS eventora_agnibina_segment_prices_check;

ALTER TABLE public.eventora_agnibina_segment_prices
  ADD CONSTRAINT eventora_agnibina_segment_prices_check
  CHECK (
    ((segment = 'Asian Parliamentary Debate') AND (division IN ('COLLEGE','SCHOOL')) AND (price = 1050))
    OR ((segment = 'Baroari Debate') AND (price = 100))
    OR ((segment = 'General Knowledge Quiz') AND (price = 50))
  );

INSERT INTO public.eventora_agnibina_segment_prices (segment,division,price)
VALUES ('Asian Parliamentary Debate','SCHOOL',1050)
ON CONFLICT (segment,division) DO UPDATE SET price=EXCLUDED.price;

CREATE OR REPLACE FUNCTION public.submit_eventora_registration(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_name text;
  v_email text;
  v_phone text;
  v_whatsapp text;
  v_institution text;
  v_institution_type text;
  v_division text;
  v_class text;
  v_mode text;
  v_segments text[];
  v_team jsonb;
  v_segment text;
  v_base numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_discount numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_reference text;
  v_registration_id uuid;
  v_ap_count integer;
begin
  if p_payload is null or pg_catalog.octet_length(p_payload::text)>20000 then raise exception 'Invalid registration payload.'; end if;
  v_name := pg_catalog.btrim(coalesce(p_payload->>'name',''));
  v_email := pg_catalog.lower(pg_catalog.btrim(coalesce(p_payload->>'email','')));
  v_phone := pg_catalog.btrim(coalesce(p_payload->>'phone',''));
  v_whatsapp := pg_catalog.btrim(coalesce(p_payload->>'whatsappNumber',''));
  v_institution := pg_catalog.btrim(coalesce(p_payload->>'wing',p_payload->>'institution',''));
  v_institution_type := upper(pg_catalog.btrim(coalesce(p_payload->>'institutionType','')));
  v_class := pg_catalog.btrim(coalesce(p_payload->>'className',''));
  v_division := v_institution_type;
  v_mode := lower(pg_catalog.btrim(coalesce(p_payload->>'participationMode','')));
  v_team := coalesce(p_payload->'team','{}'::jsonb);

  if coalesce((p_payload->>'consent')::boolean,false) is not true then raise exception 'Please confirm the registration data consent.'; end if;
  if pg_catalog.length(v_name)<2 or pg_catalog.length(v_name)>120 then raise exception 'Enter a valid full name.'; end if;
  if v_email !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$' then raise exception 'Enter a valid email address.'; end if;
  if v_phone !~ '^(01[3-9][0-9]{8}|[+]?8801[3-9][0-9]{8})$' then raise exception 'Enter a valid Bangladesh mobile number.'; end if;
  if v_institution not in ('Bangla Version Boys','Bangla Version Girls','English Version Boys','English Version Girls') then raise exception 'Choose a valid WING.'; end if;
  if v_whatsapp !~ '^(01[3-9][0-9]{8}|[+]?8801[3-9][0-9]{8})$' then raise exception 'Enter a valid Bangladesh WhatsApp number.'; end if;
  if v_institution_type not in ('SCHOOL','COLLEGE') then raise exception 'Choose whether you attend a school or college.'; end if;
  if v_class not in ('5','6','7','8','9','10','11','12') then raise exception 'Select a valid class.'; end if;

  if pg_catalog.jsonb_typeof(p_payload->'segments')<>'array' then raise exception 'Choose at least one competition segment.'; end if;
  select pg_catalog.array_agg(x.value order by x.value) into v_segments
  from (select distinct value from pg_catalog.jsonb_array_elements_text(p_payload->'segments') as e(value)) x;
  if v_segments is null or pg_catalog.cardinality(v_segments)=0 or pg_catalog.cardinality(v_segments)>3 then
    raise exception 'Choose one or more of the three official segments.';
  end if;
  if exists (
    select 1 from pg_catalog.unnest(v_segments) s
    where s not in ('Asian Parliamentary Debate','Baroari Debate','General Knowledge Quiz')
  ) then raise exception 'One or more selected segments are invalid.'; end if;

  if 'Asian Parliamentary Debate'=any(v_segments) then
    if v_class not in ('11','12') then
      raise exception 'AP Debate requests require Class 11 or 12 details.';
    end if;
    if pg_catalog.length(pg_catalog.btrim(coalesce(v_team->>'teamName','')))<2
      or pg_catalog.length(pg_catalog.btrim(coalesce(v_team->>'member2','')))<2
      or pg_catalog.length(pg_catalog.btrim(coalesce(v_team->>'member3','')))<2
      or pg_catalog.length(pg_catalog.btrim(coalesce(v_team->>'member2Institution','')))<2
      or pg_catalog.length(pg_catalog.btrim(coalesce(v_team->>'member3Institution','')))<2
      or coalesce(v_team->>'member2Class','') not in ('11','12')
      or coalesce(v_team->>'member3Class','') not in ('11','12') then
      raise exception 'Enter all three college team members and confirm each member is in Class 11 or 12.';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(20261130,1);
    select count(*) into v_ap_count
    from public.registrations r
    where r.event_name='Agnibina – Inter-Wing Debate Competition 2026'
      and r.deleted_at is null and r.is_test is false
      and r.selected_segments @> array['Asian Parliamentary Debate']::text[];
    if v_ap_count>=8 then raise exception 'All 8 Asian Parliamentary Debate team slots have been filled.'; end if;
  end if;

  if 'Baroari Debate'=any(v_segments) and v_class not in ('5','6','7','8','9','10','11','12') then
    raise exception 'Baroari Debate is open to Class 5–12.';
  end if;

  if 'General Knowledge Quiz'=any(v_segments) then
    if v_mode not in ('','online','offline') then
      raise exception 'Invalid quiz participation mode.';
    end if;
  elsif v_mode<>'' then
    raise exception 'Quiz participation mode should only be provided for the General Knowledge Quiz.';
  end if;

  if exists (
    select 1 from public.registrations r
    where pg_catalog.lower(r.email)=v_email and r.deleted_at is null and r.is_test is false
      and r.created_at>now()-interval '60 seconds'
  ) then raise exception 'A registration was just submitted with this email. Please wait before trying again.'; end if;
  if (select count(*) from public.registrations r
      where pg_catalog.lower(r.email)=v_email and r.deleted_at is null and r.is_test is false
        and r.created_at>now()-interval '24 hours')>=5 then
    raise exception 'The daily submission limit for this email has been reached.';
  end if;

  for v_segment in select pg_catalog.unnest(v_segments) loop
    select p.price into v_base
    from public.eventora_agnibina_segment_prices p
    where p.segment=v_segment and p.division=v_division;
    if v_base is null then raise exception 'The selected segment is not available for this participant category: %',v_segment; end if;
    v_subtotal := v_subtotal + v_base;
  end loop;
  v_total := v_subtotal;

  insert into public.registrations (
    event_name,participant_name,email,phone_number,institution,team_name,division,
    selected_segments,registration_data,membership_fee,fee_subtotal,discount_type,
    discount_rate,discount_amount,total_payable,drive_archive_status
  ) values (
    'Agnibina – Inter-Wing Debate Competition 2026',
    v_name,v_email,v_phone,v_institution,
    nullif(pg_catalog.btrim(coalesce(v_team->>'teamName','')),''),
    v_division,v_segments,p_payload,0,v_subtotal,'none',0,v_discount,v_total,'not_configured'
  ) returning id,reference into v_registration_id,v_reference;

  return pg_catalog.jsonb_build_object(
    'success',true,'id',v_registration_id,'reference',v_reference,
    'subtotal',v_subtotal,'discount_rate',0,'discount_type','none',
    'discount_amount',0,'total_payable',v_total,'status','pending'
  );
end;
$function$
;
