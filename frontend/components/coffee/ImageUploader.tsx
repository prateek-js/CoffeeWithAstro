"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Image uploader for the Coffee Cup Reader page (plan.md Task 35).
 *
 * Client-side validation mirrors Task 34's server-side limits BEFORE any
 * submission: only JPEG/PNG under 5MB is accepted. Offers file picking,
 * drag-and-drop, and camera capture (`<input capture>` — honored on mobile
 * devices that support it, treated as a normal picker elsewhere). The
 * selected file is previewed via an object URL and cleared on unmount-safe
 * transitions; the parent only sees the validated file (or null).
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png"];

export interface ImageUploaderProps {
  disabled?: boolean;
  onImageSelected: (file: File) => void;
  onImageCleared: () => void;
}

export function ImageUploader({
  disabled = false,
  onImageSelected,
  onImageCleared,
}: ImageUploaderProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const acceptSelected = useCallback(
    (candidate: File | null | undefined) => {
      if (!candidate) {
        return;
      }
      if (!ALLOWED_IMAGE_TYPES.includes(candidate.type)) {
        setValidationError(
          "Only JPEG or PNG images are supported — please pick another file.",
        );
        return;
      }
      if (candidate.size > MAX_IMAGE_BYTES) {
        setValidationError(
          "Image is too large — the limit is 5MB. Please pick a smaller file.",
        );
        return;
      }
      setValidationError(null);
      setFile(candidate);
      setPreviewUrl((previous) => {
        if (previous) {
          URL.revokeObjectURL(previous);
        }
        return URL.createObjectURL(candidate);
      });
      onImageSelected(candidate);
    },
    [onImageSelected],
  );

  const clearImage = useCallback(() => {
    setFile(null);
    setValidationError(null);
    setPreviewUrl((previous) => {
      if (previous) {
        URL.revokeObjectURL(previous);
      }
      return null;
    });
    setFileInputKey((key) => key + 1);
    onImageCleared();
  }, [onImageCleared]);

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragOver(false);
    if (disabled) {
      return;
    }
    acceptSelected(event.dataTransfer.files?.[0]);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        data-testid="image-dropzone"
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) {
            setIsDragOver(true);
          }
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-center transition-colors ${
          isDragOver
            ? "border-accent bg-surface-muted"
            : "border-black/20 dark:border-white/25"
        } ${disabled ? "opacity-50" : ""}`}
      >
        {file && previewUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Selected coffee cup preview"
              data-testid="image-preview"
              className="max-h-64 rounded-lg object-contain"
            />
            <p className="text-sm text-foreground/70">{file.name}</p>
            <button
              type="button"
              onClick={clearImage}
              disabled={disabled}
              className="text-sm underline underline-offset-4"
            >
              Choose a different image
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-foreground/70">
              Drag & drop a photo of your finished coffee cup here, or use the
              buttons below.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
              >
                Choose file
              </button>
              <label
                className={`cursor-pointer rounded border border-black/10 px-4 py-2 text-sm font-medium dark:border-white/15 ${
                  disabled ? "pointer-events-none opacity-50" : ""
                }`}
              >
                Take photo
                <input
                  type="file"
                  accept="image/jpeg,image/png"
                  capture="environment"
                  className="hidden"
                  disabled={disabled}
                  onChange={(event) => {
                    acceptSelected(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          </>
        )}
        <input
          key={fileInputKey}
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          disabled={disabled}
          data-testid="image-file-input"
          onChange={(event) => {
            acceptSelected(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      {validationError && (
        <p className="text-sm text-danger" role="alert">
          {validationError}
        </p>
      )}
    </div>
  );
}
