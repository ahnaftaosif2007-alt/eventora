-- Allow AGNIBINA GK Quiz to use a variable number of active MCQs.
-- The question bank now contains 20 questions; do not hard-code a count of 10.
do $$
declare
  v_definition text;
begin
  v_definition := pg_get_functiondef('public.eventora_quiz_start(text,text)'::regprocedure);

  if position('if v_active_count<1 then' in v_definition) > 0 then
    return;
  end if;

  if position('if v_active_count<>10 then' in v_definition) = 0 then
    raise exception 'Expected quiz question-count validation was not found.';
  end if;

  v_definition := replace(
    v_definition,
    'if v_active_count<>10 then raise exception ''The exam is not ready. Please contact the organisers.''; end if;',
    'if v_active_count<1 then raise exception ''The exam is not ready. Please contact the organisers.''; end if;'
  );

  execute v_definition;
end $$;
