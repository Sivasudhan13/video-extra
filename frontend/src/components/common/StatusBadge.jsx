const STATUS_STYLES = {
  uploaded: 'bg-[#F3EEFF] text-[#7C3AED] border-[#DDD6FE] dark:bg-[#2A223D] dark:text-[#C4B5FD] dark:border-[#3D3159]',
  queued: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  analyzing: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
  processing: 'bg-[#F3EEFF] text-[#7C3AED] border-[#DDD6FE] dark:bg-[#2A223D] dark:text-[#C4B5FD] dark:border-[#3D3159]',
  finalizing: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  failed: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700',
};

export default function StatusBadge({ status }) {
  const key = (status || 'uploaded').toLowerCase();
  const style = STATUS_STYLES[key] || STATUS_STYLES.uploaded;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${style}`}>
      {key}
    </span>
  );
}
