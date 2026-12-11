import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api, getApiBaseUrl, saveToken, setApiBaseUrl } from '../api';
import { COLORS } from '../theme';
import { User } from '../types';

interface Props {
  onLogin: (user: User) => void;
}

export function LoginScreen({ onLogin }: Props) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (customUser?: string, customPass?: string) => {
    const u = (customUser ?? username).trim();
    const p = customPass ?? password;
    if (!u || !p) {
      setError('Ingresa tu usuario y contraseña.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      await setApiBaseUrl(serverUrl);
      const res = await api.login(u, p);
      await saveToken(res.token);
      onLogin(res.user);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar al servidor. Revisa la URL de la API.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandBox}>
          <View style={styles.logoCircle}>
            <Ionicons name="footsteps" size={38} color="#FFFFFF" />
          </View>
          <Text style={styles.title}>CalzadoStock</Text>
          <Text style={styles.subtitle}>
            Inventario de calzados con escáner de código y reconocimiento visual
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Iniciar Sesión</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Usuario</Text>
          <TextInput
            style={styles.input}
            placeholder="admin o vendedor"
            autoCapitalize="none"
            autoCorrect={false}
            value={username}
            onChangeText={setUsername}
          />

          <Text style={styles.label}>Contraseña</Text>
          <TextInput
            style={styles.input}
            placeholder="••••••••"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => handleLogin()}
          />

          <Pressable
            style={[styles.primaryBtn, loading && styles.disabledBtn]}
            onPress={() => handleLogin()}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Entrar</Text>
            )}
          </Pressable>

          <View style={styles.demoSection}>
            <Text style={styles.demoLabel}>Acceso rápido de prueba:</Text>
            <View style={styles.demoRow}>
              <Pressable
                style={styles.demoBtn}
                onPress={() => {
                  setUsername('admin');
                  setPassword('admin123');
                  handleLogin('admin', 'admin123');
                }}
              >
                <Ionicons name="shield-checkmark" size={16} color={COLORS.primary} />
                <Text style={styles.demoBtnText}>Dueño (Admin)</Text>
              </Pressable>

              <Pressable
                style={styles.demoBtn}
                onPress={() => {
                  setUsername('vendedor');
                  setPassword('venta123');
                  handleLogin('vendedor', 'venta123');
                }}
              >
                <Ionicons name="scan" size={16} color={COLORS.accent} />
                <Text style={styles.demoBtnText}>Vendedor</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            style={styles.serverToggle}
            onPress={() => setShowServerConfig((v) => !v)}
          >
            <Ionicons name="server-outline" size={16} color={COLORS.muted} />
            <Text style={styles.serverToggleText}>
              {showServerConfig ? 'Ocultar servidor' : 'Configurar IP del servidor'}
            </Text>
          </Pressable>

          {showServerConfig ? (
            <View style={styles.serverBox}>
              <Text style={styles.serverHint}>
                En celular físico con Expo Go, usa la IP local de tu PC (ej.
                http://192.168.1.15:4000)
              </Text>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://192.168.1.15:4000"
              />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  brandBox: { alignItems: 'center', marginBottom: 24 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 28, fontWeight: '800', color: COLORS.text },
  subtitle: {
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 14,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 13, flex: 1 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.text,
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  disabledBtn: { opacity: 0.6 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  demoSection: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  demoLabel: { fontSize: 12, color: COLORS.muted, marginBottom: 8 },
  demoRow: { flexDirection: 'row', gap: 10 },
  demoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  demoBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
  },
  serverToggleText: { fontSize: 13, color: COLORS.muted },
  serverBox: { marginTop: 10 },
  serverHint: { fontSize: 12, color: COLORS.muted, marginBottom: 6 },
});
