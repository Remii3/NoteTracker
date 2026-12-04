import { useCallback, useEffect, useState } from "react";

export type RichTextModule = typeof import("../components/rich-text-editor");

let loadedModule: RichTextModule | null = null;
let modulePromise: Promise<RichTextModule> | null = null;

export function loadRichTextModule() {
  if (loadedModule) return Promise.resolve(loadedModule);
  modulePromise ??= import("../components/rich-text-editor")
    .then((module) => {
      loadedModule = module;
      return module;
    })
    .catch((error: unknown) => {
      modulePromise = null;
      throw error;
    });
  return modulePromise;
}

export function useRichTextModule(enabled: boolean) {
  const [module, setModule] = useState<RichTextModule | null>(loadedModule);

  const [error, setError] = useState<string | null>(null);

  const preload = useCallback(() => {
    setError(null);
    void loadRichTextModule()
      .then(setModule)
      .catch(() => {
        setError("Nie udało się wczytać edytora notatki.");
      });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void loadRichTextModule()
      .then((loaded) => {
        if (active) {
          setModule(loaded);
          setError(null);
        }
      })
      .catch(() => {
        if (active) setError("Nie udało się wczytać edytora notatki.");
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  return {
    richTextModule: module,
    richTextError: error,
    preloadRichTextEditor: preload,
  };
}
