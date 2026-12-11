// src/components/AppBackground.js
// Fondo General Ilustrado Oficial de Agüií (FondoGeneral.png)

import React from 'react';
import { View, Image, StyleSheet, Dimensions } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../theme/aguiiTheme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('screen');
const fondoGeneralImage = require('../assets/FondoGeneral.png');

export default function AppBackground() {
  return (
    <View style={styles.container} pointerEvents="none">
      {/* Fondo Ilustrado Oficial de Agüií (FondoGeneral.png) */}
      <Image
        source={fondoGeneralImage}
        style={styles.backgroundImage}
        resizeMode="cover"
      />

      {/* Capa de contraste y gradiente sutil para garantizar legibilidad de tarjetas y textos */}
      <LinearGradient
        colors={[
          'rgba(14, 10, 30, 0.20)',
          'rgba(14, 10, 30, 0.45)',
          'rgba(14, 10, 30, 0.80)',
        ]}
        locations={[0.0, 0.45, 1.0]}
        style={styles.gradient}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
    zIndex: -1,
  },
  backgroundImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    position: 'absolute',
    top: 0,
    left: 0,
  },
  gradient: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    position: 'absolute',
    top: 0,
    left: 0,
  },
});

