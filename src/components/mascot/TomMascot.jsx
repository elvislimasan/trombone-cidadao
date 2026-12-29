import { useEffect, useState } from 'react';
import sprite from '@/assets/mascot/tom-sprite-expressions.webp';
import './tom.css';

// Faixa de 14 quadros (260 × 330 cada):
// 0 parado · 1 acenando · 2 falando no megafone · 3 comemorando · 4–7 andando.
// 8–9 preocupado · 10–11 apontando · 12–13 examinando com a lupa.
const FRAMES = 14;
const RATIO = 260 / 330;
const WALK = [4, 5, 6, 7, 4, 5, 6, 7].map(frame => [frame, 110]);

// Cada passo é [quadro, duração em ms]; o último é a pose em que ele fica.
const SEQUENCES = {
  guide: [...WALK, [0, 140], [10, 160], [11]],
  neutral: [[1, 700], [0]],
  celebrate: [[0, 220], [2, 380], [3]],
  oops: [[0, 160], [8, 180], [9]],
  investigate: [[0, 140], [12, 180], [13]],
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

let spriteReady;
function loadSprite() {
  spriteReady ??= new Promise(resolve => {
    const image = new Image();
    image.onload = image.onerror = resolve;
    image.src = sprite;
  });
  return spriteReady;
}

export default function TomMascot({ mood = 'neutral', size = 72, className = '' }) {
  const steps = SEQUENCES[mood] || SEQUENCES.neutral;
  const [frame, setFrame] = useState(() => (prefersReducedMotion() ? steps.at(-1) : steps[0])[0]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const timers = [];
    loadSprite().then(() => {
      if (!active) return;
      setReady(true);
      if (prefersReducedMotion()) {
        setFrame(steps.at(-1)[0]);
        return;
      }
      setFrame(steps[0][0]);
      let elapsed = 0;
      for (let index = 1; index < steps.length; index += 1) {
        elapsed += steps[index - 1][1];
        const next = steps[index][0];
        timers.push(setTimeout(() => setFrame(next), elapsed));
      }
    });
    return () => {
      active = false;
      timers.forEach(clearTimeout);
    };
  }, [steps]);

  return (
    <span key={mood} aria-hidden="true" data-mood={mood} data-ready={ready} className={`tom-mascot ${className}`}
      style={{
        width: Math.round(size * RATIO),
        height: size,
        backgroundImage: `url(${sprite})`,
        backgroundSize: `${FRAMES * 100}% 100%`,
        backgroundPosition: `${(frame / (FRAMES - 1)) * 100}% 0`,
      }} />
  );
}
