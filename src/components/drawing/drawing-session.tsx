'use client';
import { createContext, useContext, useState } from 'react';

const DrawingContext = createContext<{ file: File | null; setFile: (file: File) => void } | null>(
  null,
);
export function DrawingSession({ children }: { children: React.ReactNode }) {
  const [file, setFile] = useState<File | null>(null);
  return <DrawingContext.Provider value={{ file, setFile }}>{children}</DrawingContext.Provider>;
}
export function useDrawingSession() {
  const context = useContext(DrawingContext);
  if (!context) {
    throw new Error('DrawingSession is required');
  }
  return context;
}
