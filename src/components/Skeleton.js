// src/components/Skeleton.js
// Placeholders translúcidos para estados de carga visuales (Zenda Blueprint)

import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { RADIUS, SPACING } from '../theme/aguiiTheme';

export default function Skeleton({ width = '100%', height = 20, borderRadius = RADIUS.sm, style }) {
  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.7,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius,
          opacity: pulseAnim,
        },
        style,
      ]}
    />
  );
}

export function SkeletonTrackItem() {
  return (
    <View style={styles.trackItem}>
      <Skeleton width={52} height={52} borderRadius={RADIUS.sm} />
      <View style={styles.trackDetails}>
        <Skeleton width="70%" height={16} style={{ marginBottom: SPACING.xs }} />
        <Skeleton width="45%" height={12} />
      </View>
    </View>
  );
}

export function SkeletonTrackList({ count = 6 }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonTrackItem key={`skel-${index}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  trackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  trackDetails: {
    flex: 1,
    marginLeft: SPACING.md,
    justifyContent: 'center',
  },
  list: {
    width: '100%',
    paddingVertical: SPACING.sm,
  },
});

