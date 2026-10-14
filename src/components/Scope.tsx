import { useEffect, useRef } from 'react';
import { engine } from '../audio/engine';

export function Scope({ playing }: { playing: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let frame = 0;
    const values = new Uint8Array(256);
    const draw = () => {
      const el = canvas.current, ctx = el?.getContext('2d');
      if (!el || !ctx) return;
      ctx.clearRect(0, 0, el.width, el.height);
      if (playing && engine.analyser) engine.analyser.getByteTimeDomainData(values);
      ctx.lineWidth = 1.5; ctx.strokeStyle = playing ? '#80dac7' : '#a38b66'; ctx.beginPath();
      for (let i = 0; i < values.length; i++) {
        const y = playing ? values[i] / 256 * el.height : el.height / 2;
        const x = i / (values.length - 1) * el.width;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke(); frame = requestAnimationFrame(draw);
    };
    draw(); return () => cancelAnimationFrame(frame);
  }, [playing]);
  return <canvas ref={canvas} width={170} height={32} className="scope" aria-label={playing ? 'Live waveform' : 'Playback stopped'} />;
}
