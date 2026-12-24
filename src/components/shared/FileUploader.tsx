import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  deleteUploadedFile,
  fetchProtectedBlobObjectUrl,
  fetchUploadStatus,
  uploadAssetFile,
} from '../../lib/dataService';
import { useAuth } from '../../contexts/AuthContext';
import type { FileMetadata, UploadCategory } from '../../types';

interface FileUploaderProps {
  category: UploadCategory;
  label: string;
  helperText?: string;
  accept?: string;
  maxMb?: number;
  currentUrl?: string;
  currentFileId?: string;
  currentFileName?: string;
  bookingId?: string;
  shipmentId?: string;
  entityType?: string;
  entityId?: string;
  onUploaded: (meta: FileMetadata) => void | Promise<void>;
  onDeleted?: () => void | Promise<void>;
  dark?: boolean;
  compact?: boolean;
  previewShape?: 'rect' | 'circle';
  disabled?: boolean;
}

function isImageUrlOrName(url?: string, fileType?: string, fileName?: string): boolean {
  if (fileType?.startsWith('image/')) return true;
  const target = `${url || ''} ${fileName || ''}`.toLowerCase();
  return /\.(png|jpe?g|webp|gif)(\?|$|\s)/.test(target);
}

export const FileUploader: React.FC<FileUploaderProps> = ({
  category,
  label,
  helperText,
  accept = 'image/png,image/jpeg,image/webp,image/gif,application/pdf',
  maxMb = 8,
  currentUrl,
  currentFileId,
  currentFileName,
  bookingId,
  shipmentId,
  entityType,
  entityId,
  onUploaded,
  onDeleted,
  dark = true,
  compact = false,
  previewShape = 'rect',
  disabled = false,
}) => {
  const { firebaseUser } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [blobConfigured, setBlobConfigured] = useState<boolean | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [openingPreview, setOpeningPreview] = useState(false);
  const [activeMeta, setActiveMeta] = useState<FileMetadata | null>(null);

  const effectiveUrl = activeMeta?.fileUrl || currentUrl || '';
  const effectiveFileId = activeMeta?.id || currentFileId || '';
  const effectiveFileName = activeMeta?.fileName || currentFileName || '';
  const effectiveMime = activeMeta?.fileType;

  useEffect(() => {
    let mounted = true;
    fetchUploadStatus().then((status) => {
      if (mounted) setBlobConfigured(status.configured);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const performUpload = async (file: File) => {
    setError('');
    setSuccess('');
    setLastFile(file);

    if (!firebaseUser) {
      setError('Please sign in with your Kirenga account before uploading files.');
      return;
    }

    if (file.size > maxMb * 1024 * 1024) {
      setError(`File exceeds the ${maxMb} MB limit.`);
      return;
    }

    setUploading(true);
    setProgress(5);
    try {
      const meta = await uploadAssetFile(file, category, {
        bookingId,
        shipmentId,
        entityType,
        entityId,
        onProgress: (pct) => setProgress(pct),
      });
      setActiveMeta(meta);
      await onUploaded(meta);
      setSuccess(`Uploaded ${meta.fileName} securely.`);
      setLastFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed. You can retry below.');
    } finally {
      setUploading(false);
    }
  };

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0 || disabled || uploading) return;
    void performUpload(files[0]);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDeleteConfirm = async () => {
    setDeleting(true);
    setError('');
    try {
      if (effectiveFileId) {
        await deleteUploadedFile(effectiveFileId);
      }
      setActiveMeta(null);
      setSuccess('File removed.');
      setConfirmDeleteOpen(false);
      if (onDeleted) await onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete file.');
    } finally {
      setDeleting(false);
    }
  };

  const handleOpenPreview = async () => {
    if (!effectiveUrl) return;
    setOpeningPreview(true);
    setError('');
    try {
      const url = await fetchProtectedBlobObjectUrl(effectiveUrl);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      if (url.startsWith('blob:')) {
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview document.');
    } finally {
      setOpeningPreview(false);
    }
  };

  const isImg = isImageUrlOrName(effectiveUrl, effectiveMime, effectiveFileName);
  const canInlineImg = isImg && effectiveUrl && !effectiveUrl.startsWith('/api/uploads/file');

  const surfaceCls = dark
    ? dragging
      ? 'border-[#D4AF37] bg-[#D4AF37]/10'
      : 'border-[#D4AF37]/25 bg-[#080808]/60 hover:border-[#D4AF37]/50'
    : dragging
      ? 'border-[#650F12] bg-[#650F12]/10'
      : 'border-[#380808]/20 bg-[#F7F5F2] hover:border-[#D4AF37]';

  const labelCls = dark ? 'text-[#B9B0A4]' : 'text-[#380808]';
  const textCls = dark ? 'text-[#F5F2EC]' : 'text-[#140C0C]';
  const mutedCls = dark ? 'text-[#8C8378]' : 'text-[#6B6158]';

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${labelCls}`}>
          {label}
        </label>
        <span className={`text-[10px] font-mono ${mutedCls}`}>MAX {maxMb} MB</span>
      </div>

      {blobConfigured === false && (
        <div
          className={`flex items-start gap-2 rounded-[14px] border px-3 py-2 text-[11px] leading-relaxed ${
            dark
              ? 'border-[#D4AF37]/35 bg-[#380808]/55 text-[#F4D58A]'
              : 'border-[#D4AF37]/50 bg-[#D4AF37]/15 text-[#380808]'
          }`}
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span>
            Vercel Blob storage is not yet configured (<span className="font-mono">BLOB_READ_WRITE_TOKEN</span> missing on the server). Add the token in your project settings to enable live uploads.
          </span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-[20px] border-2 border-dashed transition-all duration-200 ${surfaceCls} ${
          compact ? 'p-3.5' : 'p-5'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          disabled={disabled || uploading}
          onChange={(e) => handleFiles(e.target.files)}
        />

        {effectiveUrl && !uploading ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
            {canInlineImg ? (
              <img
                src={effectiveUrl}
                alt={effectiveFileName || label}
                className={`object-cover border border-[#D4AF37]/30 shrink-0 ${
                  previewShape === 'circle'
                    ? 'w-16 h-16 rounded-full'
                    : compact
                      ? 'w-16 h-14 rounded-[14px]'
                      : 'w-24 h-20 rounded-[16px]'
                }`}
              />
            ) : (
              <div
                className={`flex items-center justify-center border border-[#D4AF37]/30 shrink-0 ${
                  previewShape === 'circle' ? 'w-14 h-14 rounded-full' : 'w-14 h-14 rounded-[16px]'
                } ${dark ? 'bg-[#171212] text-[#D4AF37]' : 'bg-white text-[#650F12]'}`}
              >
                {isImg ? <ImageIcon size={22} /> : <FileText size={22} />}
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <div className={`text-xs font-semibold truncate ${textCls}`}>
                {effectiveFileName || 'Uploaded file'}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenPreview}
                  disabled={openingPreview}
                  className={`inline-flex items-center gap-1 rounded-[12px] px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    dark
                      ? 'bg-white/10 text-[#F4D58A] hover:bg-white/20'
                      : 'bg-white text-[#380808] border border-[#380808]/15 hover:bg-[#380808]/5'
                  }`}
                >
                  {openingPreview ? <Loader2 size={12} className="animate-spin" /> : <ExternalLink size={12} />}
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  disabled={disabled || uploading}
                  className="inline-flex items-center gap-1 rounded-[12px] bg-[#D4AF37] px-2.5 py-1.5 text-[11px] font-bold text-[#080808] hover:bg-[#F4D58A] transition"
                >
                  <RefreshCw size={12} /> Replace
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={disabled || deleting}
                  className="inline-flex items-center gap-1 rounded-[12px] border border-red-400/40 bg-red-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-900/50 transition"
                >
                  <Trash2 size={12} /> Delete
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center text-center gap-2.5">
            <div
              className={`w-11 h-11 rounded-[16px] flex items-center justify-center ${
                dark ? 'bg-[#D4AF37]/15 text-[#D4AF37]' : 'bg-[#650F12]/10 text-[#650F12]'
              }`}
            >
              {uploading ? <Loader2 size={20} className="animate-spin" /> : <UploadCloud size={20} />}
            </div>

            {uploading ? (
              <div className="w-full max-w-xs space-y-1.5">
                <div className={`text-xs font-semibold ${textCls}`}>Uploading… {progress}%</div>
                <div className={`h-2 w-full overflow-hidden rounded-full ${dark ? 'bg-white/10' : 'bg-[#380808]/10'}`}>
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F4D58A] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className={`text-xs font-medium ${textCls}`}>
                  Drag and drop your file here, or{' '}
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={disabled}
                    className={`underline underline-offset-2 font-bold ${
                      dark ? 'text-[#D4AF37] hover:text-[#F4D58A]' : 'text-[#650F12] hover:text-[#380808]'
                    }`}
                  >
                    browse device
                  </button>
                </div>
                {helperText && <p className={`text-[11px] max-w-md ${mutedCls}`}>{helperText}</p>}
                {!firebaseUser && (
                  <p className="text-[11px] text-[#F4D58A] font-medium">
                    Sign in required to attach files securely.
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {success && !error && (
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
          <CheckCircle2 size={13} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-red-400/35 bg-red-950/30 px-3 py-2 text-[11px] text-red-200">
          <span className="flex items-center gap-1.5">
            <AlertCircle size={13} className="shrink-0" />
            {error}
          </span>
          {lastFile && (
            <button
              type="button"
              onClick={() => performUpload(lastFile)}
              className="inline-flex items-center gap-1 rounded-[10px] bg-red-500/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-red-100 hover:bg-red-500/35 transition"
            >
              <RefreshCw size={11} /> Retry
            </button>
          )}
        </div>
      )}

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-[24px] border border-[#D4AF37]/30 bg-[#120D0D] p-6 text-[#F5F2EC] shadow-2xl space-y-4">
            <h4 className="font-brand text-base tracking-[0.1em] text-[#D4AF37]">
              Remove Uploaded File?
            </h4>
            <p className="text-xs text-[#B9B0A4] leading-relaxed">
              This will permanently remove <span className="text-white font-semibold">{effectiveFileName || 'this file'}</span> from Vercel Blob storage and unlink it from this record.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                disabled={deleting}
                className="rounded-[14px] border border-white/15 px-4 py-2 text-xs font-semibold text-[#D6CFC5] hover:bg-white/10 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 rounded-[14px] bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-500 transition"
              >
                {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
