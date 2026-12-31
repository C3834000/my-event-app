/** מחלקות העיצוב המשותפות לכל אזורי שולחן המזכירה. */
const button = 'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 font-bold whitespace-nowrap transition-colors disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-desk-gold';
export const desk = {
  pane: 'min-h-0 min-w-0 flex flex-col overflow-hidden rounded-xl border border-desk-line bg-white',
  paneHead: 'shrink-0 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-desk-line px-5 py-3',
  heading: 'font-desk-title text-xl font-medium text-desk-navy',
  label: 'text-[15px] font-bold text-desk-gold',
  primary: `${button} bg-desk-navy text-white hover:bg-desk-navy-dark`,
  secondary: `${button} border border-desk-edge bg-white text-desk-navy hover:bg-desk-selected`,
  gold: `${button} bg-desk-gold-soft text-desk-gold-ink hover:bg-desk-gold-light`,
  field: 'rounded-lg border border-desk-edge bg-white px-3 py-2 font-normal text-desk-ink placeholder:text-desk-muted focus:border-desk-navy focus:outline-none',
  tab: (on: boolean) => `shrink-0 rounded-lg px-4 py-1.5 font-semibold ${on ? 'bg-desk-navy text-white' : 'text-desk-muted hover:bg-desk-selected'}`,
  link: 'font-bold text-desk-navy underline-offset-4 hover:underline',
  empty: 'px-5 py-10 text-center text-desk-muted',
};
