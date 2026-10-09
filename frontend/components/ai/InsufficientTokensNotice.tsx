"use client";

export interface InsufficientTokensNoticeProps {
  onGetTokens: () => void;
}

export function InsufficientTokensNotice({ onGetTokens }: InsufficientTokensNoticeProps) {
  return (
    <div
      role="alert"
      data-testid="insufficient-tokens"
      className="flex flex-wrap items-center gap-3 text-sm text-danger"
    >
      <span>You don&rsquo;t have enough tokens for this request.</span>
      <button
        type="button"
        onClick={onGetTokens}
        className="underline underline-offset-4"
      >
        Get more tokens
      </button>
    </div>
  );
}
