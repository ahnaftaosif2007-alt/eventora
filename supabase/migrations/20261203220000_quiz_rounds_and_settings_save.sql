-- Support repeatable GK Quiz rounds while preserving previous attempts and scores.
alter table public.eventora_quiz_settings
  add column if not exists quiz_round integer not null default 1;
alter table public.eventora_quiz_attempts
  add column if not exists quiz_round integer not null default 1;
alter table public.eventora_quiz_attempts
  drop constraint if exists eventora_quiz_attempts_registration_id_key;
create unique index if not exists eventora_quiz_attempts_registration_round_key
  on public.eventora_quiz_attempts(registration_id, quiz_round);

create or replace function public.eventora_save_quiz_settings(
  p_is_enabled boolean, p_starts_at timestamptz, p_ends_at timestamptz,
  p_duration_minutes integer, p_instructions text, p_results_published boolean
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare v_settings public.eventora_quiz_settings%rowtype; v_question_count integer; v_new_round integer;
begin
  if not (select public.is_eventora_main_admin()) then raise exception 'Main Admin access is required.'; end if;
  if p_duration_minutes is null or p_duration_minutes < 5 or p_duration_minutes > 180 then raise exception 'Exam duration must be between 5 and 180 minutes.'; end if;
  if p_is_enabled and (p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at) then raise exception 'Set a valid exam start and closing time before enabling access.'; end if;
  if p_is_enabled then
    select count(*) into v_question_count from public.eventora_quiz_questions where is_active;
    if v_question_count < 1 then raise exception 'Add at least one active MCQ before enabling the exam.'; end if;
  end if;
  select * into v_settings from public.eventora_quiz_settings where id=1 for update;
  if v_settings.id is null then
    v_new_round:=1;
    insert into public.eventora_quiz_settings(id,is_enabled,starts_at,ends_at,duration_minutes,instructions,results_published,quiz_round,updated_at,updated_by)
    values(1,p_is_enabled,p_starts_at,p_ends_at,p_duration_minutes,coalesce(p_instructions,''),p_results_published,v_new_round,now(),auth.uid())
    returning * into v_settings;
  else
    v_new_round:=v_settings.quiz_round;
    if v_settings.starts_at is distinct from p_starts_at or v_settings.ends_at is distinct from p_ends_at or v_settings.duration_minutes is distinct from p_duration_minutes then
      v_new_round:=v_new_round+1;
    end if;
    update public.eventora_quiz_settings set is_enabled=p_is_enabled,starts_at=p_starts_at,ends_at=p_ends_at,
      duration_minutes=p_duration_minutes,instructions=coalesce(p_instructions,''),results_published=p_results_published,
      quiz_round=v_new_round,updated_at=now(),updated_by=auth.uid()
    where id=1 returning * into v_settings;
  end if;
  return jsonb_build_object('success',true,'quiz_round',v_settings.quiz_round,'is_enabled',v_settings.is_enabled,
    'starts_at',v_settings.starts_at,'ends_at',v_settings.ends_at,'duration_minutes',v_settings.duration_minutes,
    'results_published',v_settings.results_published);
end;
$function$;
revoke all on function public.eventora_save_quiz_settings(boolean,timestamptz,timestamptz,integer,text,boolean) from public;
grant execute on function public.eventora_save_quiz_settings(boolean,timestamptz,timestamptz,integer,text,boolean) to authenticated;

create or replace function public.eventora_quiz_portal(p_reference text,p_email text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_reg public.registrations%rowtype; v_settings public.eventora_quiz_settings%rowtype;
  v_attempt public.eventora_quiz_attempts%rowtype; v_score numeric(8,2); v_questions integer; v_answered integer;
begin
  if coalesce(length(btrim(p_reference)),0)<6 or coalesce(length(btrim(p_email)),0)<5 then return jsonb_build_object('status','invalid'); end if;
  select r.* into v_reg from public.registrations r
  where r.reference=upper(btrim(p_reference)) and lower(r.email)=lower(btrim(p_email))
    and r.deleted_at is null and r.is_test is false
    and r.selected_segments @> array['General Knowledge Quiz']::text[]
    and r.registration_data->>'participationMode'='online' limit 1;
  if v_reg.id is null then return jsonb_build_object('status','not_found'); end if;
  select * into v_settings from public.eventora_quiz_settings where id=1;
  if v_reg.status<>'approved' then return jsonb_build_object('status','awaiting_approval'); end if;
  if v_reg.organizer_payment_status is distinct from 'paid' then return jsonb_build_object('status','payment_not_verified'); end if;
  if v_settings.id is null or not v_settings.is_enabled or v_settings.starts_at is null or v_settings.ends_at is null then return jsonb_build_object('status','not_scheduled'); end if;
  select * into v_attempt from public.eventora_quiz_attempts a where a.registration_id=v_reg.id and a.quiz_round=v_settings.quiz_round;
  if v_attempt.id is not null and v_attempt.status='in_progress' and (now()>=v_attempt.ends_at or now()>=v_settings.ends_at) then
    select coalesce(sum(q.points),0) into v_score from public.eventora_quiz_answers a
    join public.eventora_quiz_questions q on q.id=a.question_id and q.is_active
    where a.attempt_id=v_attempt.id and a.selected_option=q.correct_option;
    update public.eventora_quiz_attempts set status='submitted',submitted_at=coalesce(submitted_at,now()),score=v_score
    where id=v_attempt.id returning * into v_attempt;
  end if;
  select count(*) into v_questions from public.eventora_quiz_questions where is_active;
  if v_attempt.id is not null then select count(*) into v_answered from public.eventora_quiz_answers where attempt_id=v_attempt.id; else v_answered:=0; end if;
  return jsonb_build_object(
    'status',case when v_attempt.status='submitted' then 'submitted'
      when now()<v_settings.starts_at-interval '10 minutes' then 'upcoming'
      when now()<v_settings.starts_at then 'lobby'
      when now()>=v_settings.ends_at then 'closed'
      when v_attempt.id is not null then 'in_progress' else 'ready' end,
    'participant_name',v_reg.participant_name,'starts_at',v_settings.starts_at,'ends_at',v_settings.ends_at,
    'duration_minutes',v_settings.duration_minutes,'instructions',v_settings.instructions,'attempt_id',v_attempt.id,
    'attempt_ends_at',v_attempt.ends_at,'question_count',v_questions,'answered_count',v_answered,
    'results_published',v_settings.results_published,
    'score',case when v_settings.results_published and v_attempt.status='submitted' then v_attempt.score else null end);
end;
$function$;

create or replace function public.eventora_quiz_start(p_reference text,p_email text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_reg public.registrations%rowtype; v_settings public.eventora_quiz_settings%rowtype;
  v_attempt public.eventora_quiz_attempts%rowtype; v_questions jsonb; v_active_count integer;
begin
  select r.* into v_reg from public.registrations r
  where r.reference=upper(btrim(p_reference)) and lower(r.email)=lower(btrim(p_email))
    and r.deleted_at is null and r.is_test is false
    and r.selected_segments @> array['General Knowledge Quiz']::text[]
    and r.registration_data->>'participationMode'='online' for update;
  if v_reg.id is null then raise exception 'Online GK Quiz registration not found.'; end if;
  if v_reg.status<>'approved' then raise exception 'Your registration is not approved yet.'; end if;
  if v_reg.organizer_payment_status is distinct from 'paid' then raise exception 'Your payment has not been verified yet.'; end if;
  select * into v_settings from public.eventora_quiz_settings where id=1;
  if not coalesce(v_settings.is_enabled,false) or v_settings.starts_at is null or v_settings.ends_at is null then raise exception 'The exam schedule has not been published yet.'; end if;
  if now()<v_settings.starts_at then raise exception 'The exam has not started yet.'; end if;
  if now()>=v_settings.ends_at then raise exception 'The exam window is closed.'; end if;
  select count(*) into v_active_count from public.eventora_quiz_questions where is_active;
  if v_active_count<1 then raise exception 'The exam is not ready. Please contact the organisers.'; end if;
  select * into v_attempt from public.eventora_quiz_attempts a
    where a.registration_id=v_reg.id and a.quiz_round=v_settings.quiz_round for update;
  if v_attempt.id is null then
    insert into public.eventora_quiz_attempts(registration_id,quiz_round,ends_at)
    values(v_reg.id,v_settings.quiz_round,least(now()+make_interval(mins=>v_settings.duration_minutes),v_settings.ends_at))
    returning * into v_attempt;
  elsif v_attempt.status='submitted' then raise exception 'Your quiz attempt has already been submitted.';
  elsif now()>=v_attempt.ends_at then raise exception 'Your exam time has ended.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'question_text',q.question_text,'options',q.options,
    'points',q.points,'selected_option',a.selected_option) order by q.sort_order,q.created_at),'[]'::jsonb)
  into v_questions from public.eventora_quiz_questions q
  left join public.eventora_quiz_answers a on a.question_id=q.id and a.attempt_id=v_attempt.id
  where q.is_active;
  return jsonb_build_object('success',true,'attempt_id',v_attempt.id,'ends_at',v_attempt.ends_at,'questions',v_questions);
end;
$function$;
