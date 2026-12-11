// src/components/HeaderBrandAvatar.js
// Insignia circular de marca oficial con gato con audífonos y etiqueta "Agüií"

import React from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS, RADIUS } from '../theme/aguiiTheme';

const logoAppImage = require('../assets/LogoApp.png');

export default function HeaderBrandAvatar({ size = 44 }) {
  return (
    <View style={[styles.container, { width: size, height: size + 8 }]}>
      <LinearGradient
        colors={COLORS.neonGradientBorder}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.outerGlow, { width: size, height: size, borderRadius: size / 2 }]}
      >
        <View style={[styles.innerCircle, { borderRadius: size / 2 }]}>
          <Image
            source={logoAppImage}
            style={[styles.logoImage, { width: size - 3, height: size - 3, borderRadius: (size - 3) / 2 }]}
            resizeMode="cover"
          />
        </View>
      </LinearGradient>

      {/* Etiqueta Agüií en la parte inferior */}
      <View style={styles.pillBadge}>
        <Text style={styles.pillText}>Agüií</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  outerGlow: {
    padding: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E040FB',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 4,
  },
  innerCircle: {
    backgroundColor: '#160E30',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    backgroundColor: 'transparent',
  },
  pillBadge: {
    position: 'absolute',
    bottom: 0,
    backgroundColor: '#1E153A',
    borderWidth: 1,
    borderColor: 'rgba(224, 64, 251, 0.45)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  pillText: {
    color: COLORS.textPrimary,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});

