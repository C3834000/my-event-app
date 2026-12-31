
export enum EventStatus {
  PendingApproval = 'בקשת הזמנה ממתינה לאישור',
  ApprovalEmailPending = 'אושר - ממתין לשליחת הודעה',
  QuoteSent = 'הצעת מחיר נשלחה',
  PreliminaryApproval = 'אישור ראשוני',
  Booked = 'שוריין',
  DoneUnpaid = 'בוצע ולא שולם',
  Paid = 'שולם מלא',
  Cancelled = 'בוטל'
}

export enum PaymentStatus {
  NotPaid = 'טרם שולם',
  PaidCash = 'שולם - מזומן',
  Paid = 'שולם',
  PaidTransferL = "שולם העברה ל'",
  PaidPartial = 'שולם חלקית',
  PaidCredit = 'שולם - אשראי',
  Net30 = 'שוטף + 30',
  PaidCheck = "שולם -צ'ק",
  Net60 = 'שוטף + 60',
  PaidTransferH = "שולם - העברה ח'",
  PaidTransferM = "שולם - העברה מ'",
  PaidProvider = "שולם לספק אלזס / קו..."
}

export enum EventType {
  ClickersProgram = 'תוכנית קליקרים כולל הנחיה / הפעלה',
  ClickAurimProgram = 'תוכנית קליקאורים כולל הנחיה / הפעלה',
  ClickForYouClickers = 'קליק פור יו - ערכת קליקרים להשכרה',
  ClickForYouAurim = 'קליק פור יו - ערכת קליקאורים להשכרה',
  TalkClick = 'טוק קליק - חדר ועידה אינטראקטיבי',
  PhoneClick = 'פון קליק - חידון במערכת הטלפונית'
}

export enum PaymentMethod {
  CreditCard = 'אשראי',
  BankTransfer = 'העברה בנקאית',
  Check = "צ'ק",
  Bit = 'ביט',
  Cash = 'מזומן',
  Other = 'אחר'
}

export enum LeadStatus {
  New = 'חדש',
  Contacted = 'נוצר קשר',
  Qualified = 'רלוונטי',
  Lost = 'לא רלוונטי',
  Converted = 'הפך ללקוח'
}

export enum TaskPriority {
  Low = 1,
  Medium = 3,
  High = 5
}

export type TaskAssignee = 'משה' | 'מזכירה';
export type TaskDeskStatus = 'partial' | 'stuck' | 'no_answer';

export type TaskCategory =
  | 'קליכיף'
  | 'קליכיף שוטף'
  | 'קליכיף שיווק'
  | 'קליקלייט'
  | 'אישי'
  | 'בית'
  | 'בית ומשפחה'
  | 'חתונה'
  | 'משפחה'
  | 'תוכנית מדע'
  | 'תוכנית קיץ'
  | 'הקליק הנכון'
  | 'שיווק'
  | 'תוכן'
  | 'תוכנה'
  | 'וידאו'
  | 'משחקים'
  | 'אירועים'
  | 'כספים'
  | 'מתיקין'
  | 'תפעול'
  | 'ציוד'
  | 'שיחות'
  | 'מערכת'
  | 'גיוס'
  | 'רעיונות'
  | 'כללי'
  | 'דחוף'
  | 'דחוף / לסיווג'
  | 'לסיווג'
  | 'ארכיון'
  /** קטגוריות שהמשתמש הוסיף בניהול הקטגוריות */
  | (string & {});

export type EmailDirection = 'inbound' | 'outbound';

export type EmailStatus = 'open' | 'waiting' | 'done';

export interface EmailAttachment {
  filename: string;
  contentType?: string;
  size?: number;
  url: string;
}

export interface Email {
  id: string;
  customerId?: string | null;
  leadId?: string | null;
  direction: EmailDirection;
  fromEmail: string;
  fromName?: string;
  toEmail?: string;
  subject?: string;
  snippet?: string;
  bodyText?: string;
  bodyHtml?: string;
  messageId?: string;
  threadId?: string;
  inReplyTo?: string;
  sentAt?: string;
  createdAt?: string;
  attachments?: EmailAttachment[];
  status?: EmailStatus;
  isRead?: boolean;
  ccEmail?: string | null;
}

export interface EmailTemplate {
  id: string;
  name: string;
  body: string;
}

export interface EmailPrefs {
  signature: string;
  templates: EmailTemplate[];
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  companyName?: string;
  notes?: string;
  taskIds?: string[];
}

export interface AppEvent {
  id: string;
  /** תאריך יצירת הרשומה במערכת; אינו בהכרח תאריך סגירת ההזמנה. */
  createdAt?: string | null;
  customerId: string;
  title: string; 
  date: string; 
  startTime: string;
  endTime: string;
  amount: number;
  paidAmount: number;
  status: EventStatus;
  paymentStatus: PaymentStatus;
  eventType: EventType;
  clickersNeeded: number;
  location: string;
  reminderDateTime?: string;
  tag: string;
  category?: string;
  hebrewDate?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  externalId?: string; 
  phone?: string;
  email?: string;
  termsAccepted?: boolean;
  taskId?: string;
  /** תאריך תשלום בפועל (YYYY-MM-DD) */
  paymentDate?: string;
  /** שם הלקוח כפי שיופיע במסמך חשבונית ירוקה */
  invoiceName?: string;
  /** Green Invoice – מזהה מסמך אחרון שנשלח */
  giDocId?: string;
  /** Green Invoice – מספר מסמך */
  giDocNumber?: number;
  /** Green Invoice – סוג מסמך (10/300/305/320/400) */
  giDocType?: number;
  /** Green Invoice – תאריך יצירת המסמך */
  giDocDate?: string;
  /** Green Invoice – כתובת URL להורדה */
  giDocUrl?: string;
  /** סוג החשבונית שנשלחה ללקוח */
  invoiceSent?: string;
  pickupStationId?: string;
  reminderSentAt?: string;
  pickupConfirmedAt?: string;
}

export interface PickupStation {
  id: string;
  name: string;
  phone: string;
  address?: string;
  active: boolean;
  createdAt: string;
}

export interface Lead {
  id: string;
  name: string;
  source: string;
  status: LeadStatus;
  phone: string;
  email?: string;
  notes?: string;
  eventDetails?: string;
  followUpDate?: string;
  followUpReminder?: string;
  /** סיכום שיחה – מה דיברנו */
  conversationNotes?: string;
  /** למה הליד מחכה */
  waitingOn?: string;
  /** עדכון אחרון (ISO) */
  lastUpdatedAt?: string;
}

export enum TaskFrequency {
  OneTime = 'חד פעמית',
  Daily = 'יומית',
  Weekly = 'שבועית',
  Monthly = 'חודשית',
  Periodic = 'תקופתית'
}

export interface Task {
  id: string;
  title: string;
  isCompleted: boolean;
  priority: TaskPriority;
  category: TaskCategory;
  estimatedTimeMin: number;
  progress: number; 
  dueDate?: string;
  /**
   * יום פוקוס מקומי YYYY-MM-DD (מ-toDateKey, לא ISO).
   * המשימה בפוקוס של היום רק כשהערך שווה להיום. null / יום אחר = לא בפוקוס.
   */
  focusDate?: string | null;
  /** שעת יעד ביום היעד (HH:mm) */
  dueTime?: string;
  completedDate?: string;
  reminderDate?: string;
  mondayId?: string;
  waitingDays?: number;
  potentialRevenue?: number;
  easeOfExecution?: number;
  requiredResources?: string;
  /** מי יעזור במשימה */
  helper?: string;
  /** אחראי על המשימה והדיווח משולחן המזכירה */
  assignee?: TaskAssignee;
  doneNote?: string;
  deskStatus?: TaskDeskStatus | null;
  /** אירוע שהמשימה נוצרה ממנו / קשורה אליו */
  eventId?: string | null;
  /** שרשור מייל שהמשימה ננעצה ממנו */
  emailThreadId?: string | null;
  /** יומן פעילות: רשומות עם חותמת זמן */
  activityLog?: TaskActivity[];
  /** הערות חופשיות (גם מייבוא עמודת «הערות») */
  notes?: string;
  frequency?: TaskFrequency;
  subTasks?: SubTask[];
}

export interface TaskActivity {
  id: string;
  /** ISO */
  at: string;
  text: string;
}

export interface SubTask {
  id: string;
  title: string;
  isCompleted: boolean;
  priority: TaskPriority;
  estimatedTimeMin: number;
  progress: number;
  dueDate?: string;
  completedDate?: string;
  waitingDays?: number;
  potentialRevenue?: number;
  easeOfExecution?: number;
  requiredResources?: string;
}

export type FormFieldType = 'text' | 'number' | 'date' | 'time' | 'email' | 'tel' | 'select' | 'textarea' | 'checkbox';

export interface FormField {
  id: string;
  type: FormFieldType;
  label: string;
  placeholder?: string;
  required: boolean;
  options?: string[];
  mapping?: string;
}

export interface CustomForm {
  id: string;
  title: string;
  description: string;
  fields: FormField[];
  isActive: boolean;
  autoConfirm: boolean;
  themeColor: string;
}
