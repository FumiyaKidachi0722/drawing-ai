'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type SetFileOptions = {
  /** The file is the bundled fictional sample drawing. */
  sample?: boolean;
  /** Start the analysis as soon as the drawing is displayed. */
  autoAnalyze?: boolean;
};
type Session = { file: File | null; sample: boolean; autoAnalyze: boolean };
type DrawingContextValue = Session & {
  setFile: (file: File, options?: SetFileOptions) => void;
  /** Called once the automatic start has been handled, so it never repeats. */
  consumeAutoAnalyze: () => void;
};

const DrawingContext = createContext<DrawingContextValue | null>(null);
export function DrawingSession({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session>({
    file: null,
    sample: false,
    autoAnalyze: false,
  });
  const setFile = useCallback((file: File, options: SetFileOptions = {}) => {
    setSession({
      file,
      sample: options.sample ?? false,
      autoAnalyze: options.autoAnalyze ?? false,
    });
  }, []);
  const consumeAutoAnalyze = useCallback(() => {
    setSession((previous) =>
      previous.autoAnalyze ? { ...previous, autoAnalyze: false } : previous,
    );
  }, []);
  const value = useMemo(
    () => ({ ...session, setFile, consumeAutoAnalyze }),
    [session, setFile, consumeAutoAnalyze],
  );
  return <DrawingContext.Provider value={value}>{children}</DrawingContext.Provider>;
}
export function useDrawingSession() {
  const context = useContext(DrawingContext);
  if (!context) {
    throw new Error('DrawingSession is required');
  }
  return context;
}
