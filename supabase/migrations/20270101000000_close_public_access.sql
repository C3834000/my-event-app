-- הגישה לנתונים היא רק דרך השרת (service role), אחרי בדיקת כניסה.
-- המפתח הציבורי הופיע בקוד האתר, ולכן אסור שתהיה לו הרשאה כלשהי.
drop policy if exists "Enable all for anon" on public.custom_forms;
drop policy if exists "Enable all for anon" on public.customers;
drop policy if exists "Enable all for anon" on public.email_prefs;
drop policy if exists "Enable all for anon" on public.emails;
drop policy if exists "Enable all for anon" on public.events;
drop policy if exists "Enable all for anon" on public.gmail_sync_state;
drop policy if exists "Enable all for anon" on public.leads;
drop policy if exists "Enable all for anon" on public.settings;
drop policy if exists "Enable all for anon" on public.tasks;
drop policy if exists "email_attachments_all" on storage.objects;
