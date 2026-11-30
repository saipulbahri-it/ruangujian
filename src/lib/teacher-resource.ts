"use client";
import { useEffect, useState } from "react";
import { liveApi } from "./live-api";
export function useTeacherResource<T>(path: string | null) {
  const [generation, setGeneration] = useState(0);
  const [result, setResult] = useState<{
    path: string;
    generation: number;
    data: T | null;
    error: string;
  }>({ path: "", generation: -1, data: null, error: "" });
  useEffect(() => {
    if (!path) return;
    const abort = new AbortController();
    liveApi<T>(path, undefined, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted)
          setResult({ path, generation, data, error: "" });
      })
      .catch((e) => {
        if (!abort.signal.aborted)
          setResult((current) => ({
            path,
            generation,
            data: current.path === path ? current.data : null,
            error: e.message,
          }));
      });
    return () => abort.abort();
  }, [path, generation]);
  return {
    data: result.path === path ? result.data : null,
    error: result.path === path ? result.error : "",
    loading:
      !!path && (result.path !== path || result.generation !== generation),
    reload: () => setGeneration((n) => n + 1),
  };
}
