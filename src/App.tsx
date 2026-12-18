import { useEffect, useRef } from 'react';
import { ApologyEngine } from './engine/Engine';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const engine = new ApologyEngine(canvasRef.current!);
    return () => engine.destroy();
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-night">
      <h1 className="sr-only">I’m Sorry ❤️</h1>
      <canvas ref={canvasRef} className="block h-full w-full touch-none" aria-hidden="true" />
    </main>
  );
}
