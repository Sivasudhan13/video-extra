import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#111015] p-6 text-center">
      <div className="max-w-md space-y-4">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-[#F3EEFF] text-[#7C3AED] dark:bg-[#2A223D] dark:text-[#C4B5FD]">
          404
        </span>
        <h1 className="text-3xl font-bold text-[#19171D] dark:text-white">Page not found</h1>
        <p className="text-sm text-[#55515E] dark:text-gray-400">
          The studio route you requested does not exist or was moved.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
