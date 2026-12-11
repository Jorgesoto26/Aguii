// src/theme/aguiiTheme.js
// Sistema de Diseño Oficial de Agüií — Dark Glassmorphism con Acento Zenda Escarlata (ADR-007)

export const COLORS = {
  // Primario y Acentos de Marca (Coral / Zenda Neón)
  brandRed: '#FF5E57',
  brandRedHover: '#E84D46',
  brandRedGlow: 'rgba(255, 94, 87, 0.40)',
  brandCoral: '#FF5E57',
  brandCoralGradient: ['#FF6B60', '#FF534B'],
  accentCoral: '#FF655B',

  // Fondos y Superficies Profundas (Midnight Purple de Agüií)
  background: '#0E0A1E',
  backgroundElevated: '#16112C',
  surface: '#1A1435',
  surfaceSubtle: 'rgba(255, 255, 255, 0.06)',

  // Efectos de Vidrio Translúcido (Glassmorphism con Borde Neón)
  glassCard: 'rgba(25, 18, 50, 0.72)',
  glassCardHover: 'rgba(38, 28, 75, 0.85)',
  glassHeader: 'rgba(14, 10, 30, 0.85)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  glassBorderHighlight: 'rgba(0, 229, 255, 0.40)',

  // Gradiente de Borde Neón Oficial (Cian a Magenta)
  neonGradientBorder: [
    'rgba(0, 229, 255, 0.80)',
    'rgba(140, 80, 255, 0.55)',
    'rgba(255, 64, 200, 0.80)',
  ],

  // Textos y Contraste
  textPrimary: '#FFFFFF',
  textSecondary: '#B8B2D8',
  textMuted: '#7E77A3',
  textInverse: '#0E0A1E',

  // Estados Funcionales
  success: '#10B981',
  successGlow: 'rgba(16, 185, 129, 0.30)',
  warning: '#F59E0B',
  warningGlow: 'rgba(245, 158, 11, 0.30)',
  error: '#EF4444',
  errorGlow: 'rgba(239, 68, 68, 0.30)',

  // Reproductor y Medios
  playerBar: 'rgba(19, 15, 38, 0.96)',
  progressBarTrack: 'rgba(255, 255, 255, 0.15)',
  progressBarFill: '#FF5E57',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};

export const FONTS = {
  regular: 'System',
  medium: 'System',
  bold: 'System',
  sizes: {
    xs: 11,
    sm: 13,
    md: 15,
    lg: 18,
    xl: 22,
    xxl: 28,
    hero: 34,
  },
};

export const SHADOWS = {
  subtle: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  card: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  brandGlow: {
    shadowColor: COLORS.brandRed,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
};

export default {
  COLORS,
  SPACING,
  RADIUS,
  FONTS,
  SHADOWS,
};

