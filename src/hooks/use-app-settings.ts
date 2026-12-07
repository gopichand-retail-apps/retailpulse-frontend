import { useCallback, useEffect, useState } from 'react';
import { loadBundledModel, loadModel } from '../lib/api';
import type { PublicModel, ThemeMode } from '../lib/types';

interface AppSettings {
  model: PublicModel | null;
  /** True while the screen runs on the copy bundled with the build because the fetched model failed to load. */
  usingBundledModel: boolean;
  retryingModel: boolean;
  retryModel: () => void;
  offline: boolean;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
}

export function useAppSettings(): AppSettings {
  const [model, setModel] = useState<PublicModel | null>(null);
  const [usingBundledModel, setUsingBundledModel] = useState(false);
  const [retryingModel, setRetryingModel] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [theme, setTheme] = useState<ThemeMode>('light');

  const applyModel = useCallback((nextModel: PublicModel, bundled: boolean) => {
    setModel(nextModel);
    setUsingBundledModel(bundled);
    const storedTheme = window.localStorage.getItem(nextModel.theme.storageKey);
    setTheme(storedTheme === 'dark' || storedTheme === 'light' ? storedTheme : nextModel.theme.default);
    document.title = `${nextModel.app.name} | ${nextModel.app.descriptor}`;
    document.documentElement.lang = nextModel.app.locale.split('-')[0];
    setDocumentDescription(nextModel.app.description);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadModel(controller.signal)
      .then((loadedModel) => {
        if (!controller.signal.aborted) applyModel(loadedModel, false);
      })
      .catch(() => {
        if (!controller.signal.aborted) applyModel(loadBundledModel(), true);
      });
    return () => controller.abort();
  }, [applyModel]);

  const retryModel = useCallback(() => {
    setRetryingModel(true);
    void loadModel()
      .then((loadedModel) => applyModel(loadedModel, false))
      .catch(() => {})
      .finally(() => setRetryingModel(false));
  }, [applyModel]);

  useEffect(() => {
    const handleOffline = () => setOffline(true);
    const handleOnline = () => setOffline(false);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    if (model) window.localStorage.setItem(model.theme.storageKey, theme);
  }, [model, theme]);

  return { model, usingBundledModel, retryingModel, retryModel, offline, theme, setTheme };
}

function setDocumentDescription(value: string) {
  let description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (!description) {
    description = document.createElement('meta');
    description.name = 'description';
    document.head.append(description);
  }
  description.content = value;
}
