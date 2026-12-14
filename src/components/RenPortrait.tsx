import React, { useEffect, useRef, useState } from 'react';

const REN_PORTRAIT_URL = '/assets/aistudio/WhatsApp_Image_2026-12-13_at_12.45.17_PM_5c21658d.jpeg';

interface RenPortraitProps {
  className?: string;
  view?: 'portrait' | 'sheet' | 'full';
}

export const RenPortrait: React.FC<RenPortraitProps> = ({ className = 'w-full h-full', view = 'portrait' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.src = REN_PORTRAIT_URL;
    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = img.naturalWidth || 1536;
      const h = img.naturalHeight || 1024;

      if (view === 'sheet') {
        // Front, Side & Back full-body 3-view turnaround region
        const sx = w * 0.075;
        const sy = h * 0.015;
        const sw = w * 0.465;
        const sh = h * 0.950;
        canvas.width = 720;
        canvas.height = Math.round((720 * sh) / sw);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      } else if (view === 'full') {
        // Front standing protagonist figure from the 3-view turnaround
        const sx = w * 0.088;
        const sy = h * 0.015;
        const sw = w * 0.175;
        const sh = h * 0.950;
        canvas.width = 320;
        canvas.height = Math.round((320 * sh) / sw);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      } else {
        // Square portrait crop centered on Ren's front face, messy black hair, sharp blue eyes & black mock-neck collar
        const cropSize = Math.min(w * 0.186, h * 0.365);
        const sx = w * 0.544;
        const sy = h * 0.010;
        canvas.width = 192;
        canvas.height = 192;
        ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, 192, 192);
      }
      setLoaded(true);
    };
    return () => {
      cancelled = true;
    };
  }, [view]);

  return (
    <div className={`relative overflow-hidden bg-[#121620] ${className}`}>
      <canvas
        ref={canvasRef}
        className={`w-full h-full object-cover transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        aria-label="Ren character portrait"
      />
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-[#19202e] to-[#0a0e16] text-xs font-display font-bold text-cyan-300">
          REN
        </div>
      )}
    </div>
  );
};
