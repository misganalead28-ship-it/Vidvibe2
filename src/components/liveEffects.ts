import type React from 'react';

export interface BeautifyPreset {
  id: 'off' | 'natural' | 'glow' | 'soft';
  label: string;
  filter: string;
  glowOpacity: number;
}

export const BEAUTIFY_PRESETS: BeautifyPreset[] = [
  { id: 'off', label: 'Off', filter: '', glowOpacity: 0 },
  {
    id: 'natural',
    label: 'Natural',
    filter: 'brightness(1.06) contrast(0.97) saturate(1.06)',
    glowOpacity: 0.08,
  },
  {
    id: 'glow',
    label: 'Glow',
    filter: 'brightness(1.12) contrast(0.95) saturate(1.12)',
    glowOpacity: 0.14,
  },
  {
    id: 'soft',
    label: 'Soft',
    filter: 'brightness(1.1) contrast(0.9) saturate(1.04) sepia(0.08)',
    glowOpacity: 0.18,
  },
];

export type OverlayEffect = 'none' | 'vignette' | 'lightleak' | 'warmframe';

export interface LiveEffectOption {
  id: string;
  label: string;
  filter: string;
  overlay?: OverlayEffect;
}

export const LIVE_EFFECTS: LiveEffectOption[] = [
  { id: 'none', label: 'None', filter: '' },
  { id: 'golden', label: 'Golden', filter: 'sepia(0.3) saturate(1.5) brightness(1.06)' },
  { id: 'warm', label: 'Warm', filter: 'sepia(0.45) brightness(1.04)' },
  { id: 'dreamy', label: 'Dreamy', filter: 'brightness(1.14) contrast(0.88) saturate(1.2)' },
  { id: 'vivid', label: 'Vivid', filter: 'saturate(1.7) contrast(1.08)' },
  { id: 'cinema', label: 'Cinema', filter: 'contrast(1.18) saturate(1.25) brightness(0.95)' },
  { id: 'noir', label: 'Noir', filter: 'grayscale(1) contrast(1.35)' },
  { id: 'rose', label: 'Rose', filter: 'hue-rotate(-14deg) saturate(1.25)' },
  { id: 'ocean', label: 'Ocean', filter: 'hue-rotate(28deg) brightness(1.05)' },
  { id: 'night', label: 'Night', filter: 'brightness(0.85) contrast(1.25) saturate(1.15)' },
  { id: 'vignette', label: 'Vignette', filter: 'contrast(1.12)', overlay: 'vignette' },
  { id: 'lightleak', label: 'Light Leak', filter: 'brightness(1.06) saturate(1.2)', overlay: 'lightleak' },
  { id: 'warmframe', label: 'Gold Glow', filter: 'sepia(0.2) saturate(1.25)', overlay: 'warmframe' },
];

export function combineCssFilters(...parts: (string | undefined)[]): string {
  const clean = parts.map((p) => (p || '').trim()).filter((p) => p && p !== 'none');
  return clean.length ? clean.join(' ') : 'none';
}

export function overlayStyle(overlay: OverlayEffect | undefined): React.CSSProperties | null {
  if (!overlay || overlay === 'none') return null;
  if (overlay === 'vignette') {
    return {
      background:
        'radial-gradient(circle at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.68) 100%)',
    };
  }
  if (overlay === 'lightleak') {
    return {
      background:
        'linear-gradient(125deg, rgba(255,140,80,0.34) 0%, rgba(255,210,120,0.12) 32%, rgba(0,0,0,0) 60%, rgba(255,60,130,0.22) 100%)',
    };
  }
  return {
    background:
      'radial-gradient(circle at 20% 20%, rgba(247,231,190,0.28), transparent 45%), radial-gradient(circle at 80% 80%, rgba(212,175,103,0.26), transparent 50%)',
  };
}
