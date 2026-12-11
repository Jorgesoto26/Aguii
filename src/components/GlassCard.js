// src/components/GlassCard.js
// Tarjeta Translúcida con Borde Neón Gradiente Oficial (Cian a Magenta - Zenda Glassmorphism)

import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS, RADIUS, SPACING } from '../theme/aguiiTheme';

export default function GlassCard({
  children,
  style,
  innerStyle,
  onPress,
  activeOpacity = 0.8,
  variant = 'default',
  noGradientBorder = false,
}) {
  const isPressable = typeof onPress === 'function';
  const Component = isPressable ? TouchableOpacity : View;

  if (noGradientBorder || variant === 'subtle') {
    return (
      <Component
        style={[
          styles.plainCard,
          variant === 'subtle' && styles.subtle,
          style,
        ]}
        onPress={onPress}
        activeOpacity={isPressable ? activeOpacity : undefined}
      >
        {children}
      </Component>
    );
  }

  return (
    <Component
      style={[styles.outerWrapper, style]}
      onPress={onPress}
      activeOpacity={isPressable ? activeOpacity : undefined}
    >
      <LinearGradient
        colors={COLORS.neonGradientBorder}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradientBorder}
      >
        <View style={[styles.innerContent, innerStyle]}>
          {children}
        </View>
      </LinearGradient>
    </Component>
  );
}

const styles = StyleSheet.create({
  outerWrapper: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  gradientBorder: {
    padding: 1.2,
    borderRadius: RADIUS.lg,
  },
  innerContent: {
    backgroundColor: COLORS.glassCard,
    borderRadius: RADIUS.lg - 1.2,
    padding: SPACING.md,
  },
  plainCard: {
    backgroundColor: COLORS.glassCard,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: SPACING.md,
  },
  subtle: {
    backgroundColor: COLORS.surfaceSubtle,
    borderColor: 'transparent',
  },
});
