import { copy } from '../lib/presentation';
import type { PublicModel } from '../lib/types';

interface ModelFallbackBannerProps {
  model: PublicModel;
  retrying: boolean;
  onRetry: () => void;
}

/** Polite notice that the screen's text comes from the copy bundled with the build, with a way to try again. */
export function ModelFallbackBanner({ model, retrying, onRetry }: ModelFallbackBannerProps) {
  return (
    <div className="model-fallback-banner" role="status">
      <span>{copy(model, 'modelFallbackNotice')}</span>
      <button type="button" className="button button-secondary" onClick={onRetry} disabled={retrying}>
        {copy(model, retrying ? 'modelFallbackRetrying' : 'modelFallbackRetry')}
      </button>
    </div>
  );
}
