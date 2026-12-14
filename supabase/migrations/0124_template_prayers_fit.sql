-- The Prayer point templates' prayers shrink to fit their boxes (TextLayer
-- fit, components/canvas-view.tsx FitWords): a church's own prayer, longer
-- than the sample, spilled into the row below on the five-prayer slide. The
-- prayers are the text layers at the prayer sizes: Night's 92 and 44, Glow's
-- 80 and 40 (headings and numbers stay as they are).
update public.slide_templates t
set slides = (
  select jsonb_agg(
    jsonb_set(s, '{canvas,layers}', (
      select coalesce(jsonb_agg(case when l->>'type' = 'text' and (l->>'size')::numeric in (92, 44, 80, 40) then l || '{"fit": true}'::jsonb else l end order by o), '[]'::jsonb)
      from jsonb_array_elements(s->'canvas'->'layers') with ordinality as x(l, o)
    ))
    order by so)
  from jsonb_array_elements(t.slides) with ordinality as y(s, so)
),
updated_at = now()
where t.category_id = 'prayer-point' and t.name in ('Night', 'Glow');
