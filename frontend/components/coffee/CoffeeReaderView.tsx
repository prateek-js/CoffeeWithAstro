"use client";

import { useState } from "react";

import { ImageUploader } from "@/components/coffee/ImageUploader";
import { CoffeeReadingResult } from "@/components/coffee/CoffeeReadingResult";
import { QuotaCounter } from "@/components/ai/QuotaCounter";
import { InsufficientTokensNotice } from "@/components/ai/InsufficientTokensNotice";
import { TokenPurchaseModal } from "@/components/subscription/TokenPurchaseModal";
import { Button } from "@/components/ui/Button";
import { CosmicBrewLoader } from "@/components/ui/CosmicBrewLoader";
import { GlassCard } from "@/components/ui/GlassCard";
import { useCoffeeReading } from "@/hooks/useCoffeeReading";

/**
 * Client-side orchestrator for the Coffee Cup Reader page (plan.md Task 35):
 * owns the `useCoffeeReading` state, renders the ImageUploader, a preview of
 * the selected image (handled inside ImageUploader), the submit button, and
 * the structured result display. A 402 `quota_exhausted` response shows an
 * inline insufficient-tokens notice whose CTA opens Task 21's
 * `TokenPurchaseModal`; there is deliberately no always-visible buy link
 * (the header's credits pill already covers that).
 */

export interface CoffeeReaderViewProps {
  kundliId: string;
}

export function CoffeeReaderView({ kundliId }: CoffeeReaderViewProps) {
  const { reading, quota, loading, error, readCup } = useCoffeeReading();
  const [image, setImage] = useState<File | null>(null);
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [insufficientTokens, setInsufficientTokens] = useState(false);

  async function handleSubmit() {
    if (!image || loading) {
      return;
    }
    setInsufficientTokens(false);
    const outcome = await readCup(kundliId, image);
    if (outcome.kind === "quota_exhausted") {
      setInsufficientTokens(true);
    }
  }

  return (
    <div data-spec-id="coffee-reader" data-spec-label="Coffee Cup Reader" className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <QuotaCounter
          freeQuestionsRemaining={quota?.freeQuestionsRemaining ?? null}
          tokenBalance={quota?.tokenBalance ?? null}
        />
      </div>

      <ImageUploader
        disabled={loading}
        onImageSelected={setImage}
        onImageCleared={() => setImage(null)}
      />

      <Button
        type="button"
        data-testid="coffee-read-submit"
        onClick={() => void handleSubmit()}
        disabled={!image || loading}
        isLoading={loading}
        className="w-fit"
      >
        {loading ? "Reading your cup…" : "Read my cup"}
      </Button>

      {loading && (
        <GlassCard glow className="p-2">
          <CosmicBrewLoader
            variant="compact"
            title="Swirling the Coffee Grounds..."
            subtitle="The reader is deciphering celestial symbols in the crema"
          />
        </GlassCard>
      )}

      {insufficientTokens && (
        <InsufficientTokensNotice onGetTokens={() => setIsPurchaseModalOpen(true)} />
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
