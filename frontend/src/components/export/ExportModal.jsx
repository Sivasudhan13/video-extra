import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Download, Archive, FileCheck2, Loader2 } from 'lucide-react';
import { exportService, frameService } from '../../services/studioService';
import { formatBytes } from '../../utils/formatters';
import { useToast } from '../../context/ToastContext';

export default function ExportModal({
  open,
  onClose,
  project,
  files = [],
  selectedIds = [],
}) {
  const toast = useToast();
  const [capabilities, setCapabilities] = useState(null);
  const [zipLevel, setZipLevel] = useState(6);
  const [archiveName, setArchiveName] = useState('');
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (open) {
      setArchiveName(`${project?.projectName || 'studio'}_export`);
      exportService
        .getCapabilities()
        .then((d) => setCapabilities(d.capabilities))
        .catch(() => {});
    }
  }, [open, project?.projectName]);

  const targetFiles = selectedIds.length
    ? files.filter((f) => selectedIds.includes(f._id))
    : files;

  const totalSize = targetFiles.reduce((acc, f) => acc + (f.fileSize || 0), 0);
  const estimatedZipRatio = zipLevel === 0 ? 1 : Math.max(0.65, 1 - zipLevel * 0.035);
  const estimatedSize = Math.round(totalSize * estimatedZipRatio);
  const compressionPct = totalSize > 0 ? Math.max(0, Math.round(((totalSize - estimatedSize) / totalSize) * 100)) : 0;

  const handleDownloadZip = async () => {
    if (!targetFiles.length) {
      toast.error('No files available to export.');
      return;
    }
    setExporting(true);
    try {
      await frameService.downloadSelectedZip(
        targetFiles.map((f) => f._id),
        zipLevel,
        `${archiveName || 'export'}.zip`
      );
      toast.success('ZIP archive downloaded.');
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to stream ZIP export.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            className="w-full max-w-lg bg-white dark:bg-[#19171D] rounded-2xl border border-[#E8E7ED] dark:border-[#2E2B38] shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E8E7ED] dark:border-[#2E2B38] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#F3EEFF] dark:bg-[#2A223D] text-[#7C3AED] dark:text-[#C4B5FD]">
                  <Archive className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-[#19171D] dark:text-white">
                    Export & Download Manager
                  </h3>
                  <p className="text-xs text-[#55515E] dark:text-gray-400">
                    {targetFiles.length} file{targetFiles.length === 1 ? '' : 's'} ready for export
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#55515E] hover:bg-[#FAF9FC] dark:text-gray-400 dark:hover:bg-[#24212B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-[#55515E] dark:text-gray-400 mb-1.5">
                  Archive Filename
                </label>
                <input
                  type="text"
                  value={archiveName}
                  onChange={(e) => setArchiveName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E8E7ED] dark:border-[#2E2B38] bg-[#FAF9FC] dark:bg-[#141218] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                  <span className="text-[#55515E] dark:text-gray-400">ZIP Compression Level</span>
                  <span className="text-[#7C3AED] dark:text-[#C4B5FD] font-semibold">
                    Level {zipLevel} {zipLevel === 0 ? '(Store)' : zipLevel >= 7 ? '(Max)' : '(Balanced)'}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={9}
                  value={zipLevel}
                  onChange={(e) => setZipLevel(Number(e.target.value))}
                  className="w-full accent-[#A78BFA] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#FAF9FC] dark:bg-[#24212B] border border-[#E8E7ED] dark:border-[#2E2B38]">
                <div>
                  <p className="text-[11px] text-[#55515E] dark:text-gray-400">Original Total</p>
                  <p className="text-sm font-semibold mt-0.5">{formatBytes(totalSize)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#55515E] dark:text-gray-400">Est. ZIP Size</p>
                  <p className="text-sm font-semibold mt-0.5">{formatBytes(estimatedSize)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-[#55515E] dark:text-gray-400">Est. Savings</p>
                  <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {compressionPct}%
                  </p>
                </div>
              </div>

              {capabilities && (
                <div className="text-[11px] text-[#55515E] dark:text-gray-400 flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  <span>
                    FFmpeg codecs verified: {capabilities.videoFormats.join(', ').toUpperCase()} ·{' '}
                    {capabilities.audioFormats.join(', ').toUpperCase()}
                  </span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-[#FAF9FC] dark:bg-[#141218] border-t border-[#E8E7ED] dark:border-[#2E2B38] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium border border-[#E8E7ED] dark:border-[#2E2B38] hover:bg-white dark:hover:bg-[#24212B] transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownloadZip}
                disabled={exporting || !targetFiles.length}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-medium bg-[#A78BFA] hover:bg-[#8B5CF6] text-white transition disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{exporting ? 'Streaming ZIP...' : 'Download ZIP'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
