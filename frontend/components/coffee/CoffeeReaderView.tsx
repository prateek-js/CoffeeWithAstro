"use client";

import { useState } from "react";

import { ImageUploader } from "@/components/coffee/ImageUploader";
import { CoffeeReadingResult } from "@/components/coffee/CoffeeReadingResult";
import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { useCoffeeReading } from "@/hooks/useCoffeeReading";

/**
 * Client-side orchestrator for the Coffee Cup Reader page (plan.md Task 35):
 * owns the `useCoffeeReading` state, renders the ImageUploader, a preview of
 * the selected image (handled inside ImageUploader), the submit button, and
 * the structured result display. A 402 `quota_exhausted` response opens
 * Task 21's `TokenPurchaseModal` instead of showing an error — the same
 * convention as the Barista Chat page (Task 32).
 */

export interface CoffeeReaderViewProps {
  kundliId: string;
}

export function CoffeeReaderView({ kundliId }: CoffeeReaderViewProps) {
  const { reading, quota, loading, error, readCup } = useCoffeeReading();
  const [image, setImage] = useState<File | null>(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);

  async function handleSubmit() {
    if (!image || loading) {
      return;
    }
    const outcome = await readCup(kundliId, image);
    if (outcome.kind === "quota_exhausted") {
      // Quota is gone — open the upgrade flow instead of erroring.
      setIsPurchaseModalOpen(true);
    }
  }

  return (
    <div data-spec-id="coffee-reader" data-spec-label="Coffee Cup Reader" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <QuotaCounter
          freeQuestionsRemaining={quota?.freeQuestionsRemaining ?? null}
          tokenBalance={quota?.tokenBalance ?? null}
        />
        <button
          type="button"
          onClick={() => setIsPurchaseModalOpen(true)}
          className="text-sm underline underline-offset-4"
        >
          Buy tokens
        </button>
      </div>

      <ImageUploader
        disabled={loading}
        onImageSelected={setImage}
        onImageCleared={() => setImage(null)}
      />

      <button
        type="button"
        data-testid="coffee-read-submit"
        onClick={() => void handleSubmit()}
        disabled={!image || loading}
        className="w-fit rounded bg-foreground px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
      >
        {loading ? "Reading your cup…" : "Read my cup"}
      </button>

      {loading && (
        <p role="status" className="text-sm text-foreground/60">
          The reader is swirling the grounds…
        </p>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}

      {reading && (
        <CoffeeReadingResult
          symbols={reading.symbols}
          summary={reading.summary}
        />
      )}

      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  );
}
