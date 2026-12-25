import type { TextStyle } from '../types';

export const FONTS: Record<string, string> = {
  Modern: 'Outfit, sans-serif',
  Amharic: "'Noto Serif Ethiopic', serif",
  Classic: "'Abyssinica SIL', serif",
  Script: 'Pacifico, cursive',
  Poster: "'Bebas Neue', Impact, sans-serif",
  Fancy: 'Lobster, cursive',
  Typewriter: 'monospace',
};

export const TEXT_COLORS = [
  '#ffffff',
  '#000000',
  '#ff2d55',
  '#ffd400',
  '#d4af67',
  '#3f8cff',
  '#8b3dff',
];

export const DEFAULT_TEXT_LOOK: Required<TextStyle> = {
  font: 'Modern',
  color: '#ffffff',
  back: 'none',
  place: '25%',
  size: 28,
  effect: 'shadow',
};

export const TEXT_EFFECTS: Record<string, string> = {
  shadow: '0 2px 8px rgba(0,0,0,.8)',
  neon: '0 0 6px #fff, 0 0 16px #ff2d75, 0 0 28px #8b3dff',
  outline: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',
  plain: 'none',
};

interface TextLayerProps {
  text?: string;
  look?: TextStyle;
}

export function TextLayer({ text, look }: TextLayerProps) {
  if (!text) return null;
  const t: Required<TextStyle> = { ...DEFAULT_TEXT_LOOK, ...look };
  return (
    <div
      className="absolute inset-x-4 text-center pointer-events-none"
      style={{ top: t.place }}
    >
      <span
        className="inline-block px-3 py-1 rounded-xl font-bold break-words whitespace-pre-wrap max-w-full"
        style={{
          fontFamily: FONTS[t.font] || FONTS.Modern,
          color: t.color,
          background: t.back === 'none' ? 'transparent' : t.back,
          fontSize: t.size,
          textShadow: TEXT_EFFECTS[t.effect] || TEXT_EFFECTS.shadow,
        }}
      >
        {text}
      </span>
    </div>
  );
}
