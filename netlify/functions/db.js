import { denyUnlessAdmin, getServerSupabase } from './lib/adminSession.mjs';

const DATE_FIELDS = new Set(['due_date', 'completed_date', 'reminder_date', 'reminder_date_time', 'follow_up_date', 'follow_up_reminder', 'payment_date', 'last_updated_at', 'reminder_sent_at', 'pickup_confirmed_at', 'focus_date']);
const NUM_FIELDS = new Set(['amount', 'paid_amount', 'potential_revenue', 'estimated_time_min', 'progress', 'priority', 'clickers_needed', 'waiting_days', 'ease_of_execution', 'gi_doc_number', 'gi_doc_type']);

/** עמודות שקיימות בטבלת events (camelCase לפני toSnake) — מונע 500 כשה-UI שולח שדות שלא קיימים ב-DB */
const EVENTS_PAYLOAD_KEYS = new Set([
  'id', 'customerId', 'title', 'date', 'startTime', 'endTime', 'amount', 'paidAmount',
  'status', 'paymentStatus', 'eventType', 'clickersNeeded', 'location', 'reminderDateTime',
  'tag', 'category', 'hebrewDate', 'paymentMethod', 'notes', 'externalId', 'phone', 'email',
  'termsAccepted', 'taskId', 'paymentDate', 'invoiceName',
  // Green Invoice document tracking
  'giDocId', 'giDocNumber', 'giDocType', 'giDocDate', 'giDocUrl',
  // סטטוס שליחת חשבונית
  'invoiceSent',
  // עמדת איסוף ומעקב תזכורות
  'pickupStationId', 'reminderSentAt', 'pickupConfirmedAt',
]);

/**
 * עמודות של טבלת tasks (camelCase לפני toSnake). שדה שלא קיים בטבלה גרם ל-400
 * ולכן לכל השמירה להיכשל — כך משימות נשארו רק בדפדפן אחד.
 */
const TASKS_PAYLOAD_KEYS = new Set([
  'id', 'title', 'category', 'priority', 'isCompleted', 'progress', 'estimatedTimeMin',
  'waitingDays', 'potentialRevenue', 'easeOfExecution', 'requiredResources', 'frequency',
  'dueDate', 'dueTime', 'focusDate', 'reminderDate', 'completedDate', 'mondayId',
  'notes', 'helper', 'subTasks', 'eventId', 'activityLog', 'emailThreadId',
  'assignee', 'doneNote', 'deskStatus',
]);

/** הטבלאות שהמסכים צריכים; כל שם אחר נדחה */
const ALLOWED_TABLES = new Set(['customers', 'events', 'leads', 'tasks', 'emails', 'email_prefs', 'custom_forms', 'settings']);

const SYNCED_TABLES = new Set(['events', 'customers', 'leads', 'tasks']);

export function filterTasksPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  return Object.fromEntries(Object.entries(data).filter(([k]) => TASKS_PAYLOAD_KEYS.has(k)));
}

/** מסנן שדות לפי הטבלה (events / tasks); טבלאות אחרות עוברות כמו שהן */
function filterPayload(table, data) {
  if (table === 'events') return filterEventsPayload(data);
  if (table === 'tasks') return filterTasksPayload(data);
  return data;
}

function filterEventsPayload(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  return Object.fromEntries(Object.entries(data).filter(([k]) => EVENTS_PAYLOAD_KEYS.has(k)));
}

function cleanRecord(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const result = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === '' || v === undefined) {
      result[k] = (DATE_FIELDS.has(k) || NUM_FIELDS.has(k)) ? null : null;
    } else {
      result[k] = v;
    }
  }
  return result;
}

function toSnake(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const snaked = Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k.replace(/[A-Z]/g, c => '_' + c.toLowerCase()), v])
  );
  return cleanRecord(snaked);
}

function toCamel(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c) => c.toUpperCase()), v])
  );
}

export const handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };

  const denied = denyUnlessAdmin(event, headers);
  if (denied) return denied;

  const supabase = getServerSupabase();
  if (!supabase) {
    return { statusCode: 503, headers, body: JSON.stringify({ error: 'Database not configured' }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Invalid JSON body' }) };
  }
  const { table, action, data, id, orderBy, orderAsc, select, expectedStatus, nextStatus } = body;

  if (!table || !action) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Missing table or action' }) };
  }
  if (!ALLOWED_TABLES.has(table)) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Unknown table' }) };
  }

  try {
    let result;

    switch (action) {
      case 'getAll': {
        const orderCol = orderBy ? orderBy.replace(/[A-Z]/g, c => '_' + c.toLowerCase()) : null;
        // לרשימת מיילים לא טוענים את גוף ה-HTML (עשרות MB) — המסך משתמש בטקסט בלבד
        const columns = table === 'emails' && typeof select === 'string' && select
          ? select
          : '*';
        let q = supabase.from(table).select(columns);
        if (orderCol) q = q.order(orderCol, { ascending: orderAsc !== false });
        if (table === 'emails') q = q.limit(200);
        const { data: rows, error } = await q;
        if (error) throw error;
        result = (rows || []).map(toCamel);
        break;
      }
      case 'getById': {
        if (table !== 'tasks' || !id) throw new Error('A task ID is required');
        const { data: row, error } = await supabase.from('tasks').select('*').eq('id', id).maybeSingle();
        if (error) throw error;
        result = row ? toCamel(row) : null;
        break;
      }
      case 'transitionEventStatus': {
        if (table !== 'events' || !id || typeof expectedStatus !== 'string' || !expectedStatus || typeof nextStatus !== 'string' || !nextStatus) throw new Error('Event ID and statuses are required');
        const payload = filterEventsPayload(data || {});
        delete payload.id;
        delete payload.status;
        const { data: row, error } = await supabase.from('events').update({ ...toSnake(payload), status: nextStatus }).eq('id', id).eq('status', expectedStatus).select().maybeSingle();
        if (error) throw error;
        result = row ? toCamel(row) : null;
        break;
      }
      case 'create': {
        const payload = filterPayload(table, data);
        const { data: row, error } = await supabase.from(table).insert([toSnake(payload)]).select().single();
        if (error) throw error;
        result = toCamel(row);
        break;
      }
      case 'update': {
        const payload = filterPayload(table, data);
        const { data: row, error } = await supabase.from(table).update(toSnake(payload)).eq('id', id).select().single();
        // ברשומות האלה הדפדפן מעלה בעצמו רשומה חסרה בשלמותה. upsert של עדכון חלקי
        // היה יוצר אירוע בלי סטטוס, או מסתיר את השגיאה האמיתית.
        if (error && SYNCED_TABLES.has(table)) throw error;
        if (error) {
          // Row might not exist yet - try upsert instead
          const merged = id ? { ...toSnake(payload), id } : toSnake(payload);
          const { data: upserted, error: upsertError } = await supabase.from(table).upsert([merged]).select().single();
          if (upsertError) throw upsertError;
          result = toCamel(upserted);
        } else {
          result = toCamel(row);
        }
        break;
      }
      case 'delete': {
        const { error } = await supabase.from(table).delete().eq('id', id);
        if (error) throw error;
        result = { success: true };
        break;
      }
      case 'bulkInsert': {
        if (!Array.isArray(data) || data.length === 0) { result = { success: true }; break; }
        const rows = data.map((row) => filterPayload(table, row));
        const { data: saved, error } = await supabase.from(table).upsert(rows.map(toSnake), { onConflict: 'id' }).select('id');
        if (error) throw error;
        // רשומה שנמחקה בעבר נחסמת בשקט במסד; הדפדפן מזהה אותה לפי ה-id החסר
        result = { success: true, ids: (saved || []).map((row) => row.id) };
        break;
      }
      case 'upsert': {
        const payload = filterPayload(table, data);
        const { data: row, error } = await supabase.from(table).upsert([toSnake(payload)]).select().single();
        if (error) throw error;
        result = toCamel(row);
        break;
      }
      default:
        return { statusCode: 400, headers, body: JSON.stringify({ error: `Unknown action: ${action}` }) };
    }

    return { statusCode: 200, headers, body: JSON.stringify({ data: result }) };
  } catch (err) {
    const message = err?.message || String(err);
    const details = err?.details || err?.hint || '';
    return { statusCode: 500, headers, body: JSON.stringify({ error: message, details }) };
  }
};
