-- הממשק שומר ב-invoice_sent את סוג המסמך ("חשבונית מס/קבלה", "קבלה" וכו'),
-- אבל העמודה הוגדרה boolean. לכן כל שמירת אירוע שכללה סוג מסמך נכשלה כולה,
-- כולל סטטוס התשלום. ערכי false מייצגים "לא נשלחה" והופכים לריק.
alter table public.events alter column invoice_sent drop default;
alter table public.events
  alter column invoice_sent type text
  using (case when invoice_sent then 'נשלחה' end);
