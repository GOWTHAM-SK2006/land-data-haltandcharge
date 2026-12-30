'use client';

import { useRef, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  X,
} from 'lucide-react';
import { FAST_EASE } from './MotionPrimitives';
import type { LocalPhoto } from '@/lib/types';
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  generateUuid,
  isAcceptedImageFile,
} from '@/lib/validation';
import { formatFileSize } from '@/lib/imageCompression';

interface PhotoUploadFieldProps {
  photos: LocalPhoto[];
  error?: string;
  disabled?: boolean;
  onAddPhotos: (nextPhotos: LocalPhoto[]) => void;
  onRemovePhoto: (photoId: string) => void;
}

export function PhotoUploadField({
  photos,
  error,
  disabled = false,
  onAddPhotos,
  onRemovePhoto,
}: PhotoUploadFieldProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [selectionWarning, setSelectionWarning] = useState<string | null>(null);

  const handleFilesSelected = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;

      setSelectionWarning(null);
      const remainingSlots = MAX_PHOTOS - photos.length;
      if (remainingSlots <= 0) {
        setSelectionWarning(`Maximum of ${MAX_PHOTOS} photographs reached.`);
        return;
      }

      const incoming = Array.from(fileList);
      const warnings: string[] = [];
      const accepted: LocalPhoto[] = [];

      for (const file of incoming) {
        if (accepted.length >= remainingSlots) {
          warnings.push(
            `Only the first ${MAX_PHOTOS} photographs can be attached.`
          );
          break;
        }

        if (!isAcceptedImageFile(file)) {
          warnings.push(`"${file.name}" was skipped (unsupported format).`);
          continue;
        }

        if (file.size === 0) {
          warnings.push(`"${file.name}" was skipped (empty file).`);
          continue;
        }

        if (file.size > MAX_PHOTO_BYTES) {
          warnings.push(
            `"${file.name}" was skipped (exceeds 10 MB limit).`
          );
          continue;
        }

        accepted.push({
          id: generateUuid(),
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }

      if (warnings.length > 0) {
        setSelectionWarning(warnings[0]);
      }

      if (accepted.length > 0) {
        onAddPhotos(accepted);
      }
    },
    [onAddPhotos, photos.length]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      handleFilesSelected(e.target.files);
      // Reset input value so selecting the same photo again still triggers onChange
      e.target.value = '';
    },
    [handleFilesSelected]
  );

  const remaining = MAX_PHOTOS - photos.length;
  const displayError = error || selectionWarning;

  return (
    <div className="space-y-2.5" id="field-site_photos">
      <div className="flex items-baseline justify-between gap-2">
        <label className="field-label" htmlFor="site-photos-gallery">
          8. Upload Site Photographs <span className="text-red-600">*</span>
        </label>
        <span className="text-xs font-medium text-gray-500">
          {photos.length}/{MAX_PHOTOS}
        </span>
      </div>

      {/* Hidden camera capture input (single shot launches native camera directly on iOS/Android) */}
      <input
        ref={cameraInputRef}
        id="site-photos-camera"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleInputChange}
        disabled={disabled || remaining <= 0}
        className="sr-only"
      />

      {/* Hidden gallery picker input */}
      <input
        ref={galleryInputRef}
        id="site-photos-gallery"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
        multiple
        onChange={handleInputChange}
        disabled={disabled || remaining <= 0}
        className="sr-only"
      />

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => cameraInputRef.current?.click()}
          disabled={disabled || remaining <= 0}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            error
              ? 'border-red-300 bg-red-50/40 text-red-800 hover:bg-red-50'
              : 'border-brand-200 bg-brand-50/60 text-brand-800 hover:bg-brand-50 active:bg-brand-100'
          }`}
        >
          <Camera className="h-5 w-5" aria-hidden="true" />
          <span>Take Photo</span>
        </button>

        <button
          type="button"
          onClick={() => galleryInputRef.current?.click()}
          disabled={disabled || remaining <= 0}
          className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 py-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            error
              ? 'border-red-300 bg-red-50/40 text-red-800 hover:bg-red-50'
              : 'border-gray-300 bg-gray-50/70 text-gray-800 hover:bg-gray-100 active:bg-gray-100'
          }`}
        >
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
          <span>From Gallery</span>
        </button>
      </div>

      <p className="text-xs text-gray-500">
        JPG, PNG, WebP, or HEIC &middot; Up to 10 MB per photo &middot; Large photos are compressed automatically.
      </p>

      {photos.length > 0 && (
        <div
          className="grid grid-cols-3 gap-2.5 pt-1 sm:grid-cols-4"
          role="list"
          aria-label="Selected site photographs"
        >
          <AnimatePresence initial={false}>
            {photos.map((photo, index) => (
              <motion.div
                key={photo.id}
                layout
                role="listitem"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.88 }}
                transition={{ duration: 0.18, ease: FAST_EASE }}
                className="group relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-field"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.previewUrl}
                  alt={`Site photograph ${index + 1}`}
                  decoding="async"
                  className="h-full w-full object-cover"
                />

                <button
                  type="button"
                  onClick={() => onRemovePhoto(photo.id)}
                  disabled={disabled}
                  aria-label={`Remove photograph ${index + 1}`}
                  className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-gray-900/75 text-white shadow-sm backdrop-blur-[2px] transition-colors hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                </button>

                {photo.uploadedPath && (
                  <span
                    className="absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand-700 text-white shadow-sm"
                    title="Uploaded"
                    aria-label="Uploaded to storage"
                  >
                    <Check
                      className="h-3.5 w-3.5"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  </span>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2 pb-1.5 pt-4">
                  <p className="truncate text-[10px] font-medium text-white">
                    {formatFileSize(photo.file.size)}
                  </p>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {displayError && (
        <p
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{displayError}</span>
        </p>
      )}
    </div>
  );
}
