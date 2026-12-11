// App.js
// Punto de entrada de la aplicación Agüií — Filosofía Zenda en JavaScript

import React, { useEffect } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';

import { AuthProvider } from './src/context/AuthContext';
import { PlayerProvider } from './src/context/PlayerContext';
import Navigation from './src/screens/Navigation';
import { getDbConnection } from './src/database/db';

const aguiiNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: 'transparent',
    card: 'transparent',
  },
};

export default function App() {
  // Inicialización temprana de la base de datos local SQLite (Zenda)
  useEffect(() => {
    getDbConnection().catch(err => {
      console.log('Error inicializando SQLite local:', err);
    });
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#0E0A1E" />
      <AuthProvider>
        <PlayerProvider>
          <NavigationContainer theme={aguiiNavTheme}>
            <Navigation />
          </NavigationContainer>
        </PlayerProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

