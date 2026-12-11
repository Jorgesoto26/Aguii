// src/utils/batteryOptimization.js
// Utilidad para abrir la configuración de optimización de batería en Android y evitar cortes con pantalla apagada

import { Alert, Linking, Platform } from 'react-native';

export function promptBatteryOptimizationSettings() {
  if (Platform.OS !== 'android') {
    Alert.alert(
      'Reproducción en segundo plano',
      'En iOS la reproducción en segundo plano está habilitada automáticamente.'
    );
    return;
  }

  Alert.alert(
    'Evitar cortes con pantalla apagada',
    'Algunos teléfonos (Xiaomi, Samsung, Huawei) detienen la radio cuando se apaga la pantalla.\n\nPara escuchar sin interrupciones, selecciona "Sin restricciones" o desactiva la optimización de batería para Agüií.',
    [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Abrir ajustes de batería',
        onPress: async () => {
          try {
            await Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS');
          } catch {
            try {
              await Linking.openSettings();
            } catch {
              // Ignorar si el sistema bloquea ambos intents
            }
          }
        },
      },
    ]
  );
}
