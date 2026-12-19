-- First timers, Celebrants and Testimony (0126) taken back out, their
-- categories with them: Confession (0125) stays. A church that saved one
-- loses the bookmark (saved_templates cascades); presentations already made
-- from them are the church's own and stay.

delete from public.slide_templates where category_id in ('first-timers', 'celebrants', 'testimony');
delete from public.slide_template_categories where id in ('first-timers', 'celebrants', 'testimony');
