import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { api, resolveImageUrl } from '../api';
import { COLORS, formatPrice } from '../theme';
import { Product, VisualMatch } from '../types';

interface Props {
  onSelectProduct: (product: Product) => void;
}

type ScanMode = 'barcode' | 'visual';

export function ScannerScreen({ onSelectProduct }: Props) {
  const [mode, setMode] = useState<ScanMode>('barcode');
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraActive, setCameraActive] = useState(Platform.OS !== 'web');
  const [manualBarcode, setManualBarcode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visualMatches, setVisualMatches] = useState<VisualMatch[]>([]);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  const cameraRef = useRef<CameraView | null>(null);
  const scanCooldownRef = useRef<number>(0);

  const lookupBarcode = async (code: string) => {
    const clean = code.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getByBarcode(clean);
      onSelectProduct(res.product);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Código no encontrado.');
    } finally {
      setLoading(false);
    }
  };

  const handleBarcodeScanned = ({ data }: { data: string }) => {
    const now = Date.now();
    if (now - scanCooldownRef.current < 2200 || loading) return;
    scanCooldownRef.current = now;
    setManualBarcode(data);
    lookupBarcode(data);
  };

  const runVisualSearch = async (base64DataUrl: string, previewUri?: string) => {
    setLoading(true);
    setError(null);
    if (previewUri) setCapturedPreview(previewUri);
    try {
      const res = await api.visualSearch(base64DataUrl);
      setVisualMatches(res.matches);
      if (res.matches.length === 0) {
        setError('No hay calzados con foto de referencia registrados en el catálogo.');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo analizar la fotografía.'
      );
    } finally {
      setLoading(false);
    }
  };

  const captureVisualPhoto = async () => {
    if (!cameraRef.current) return;
    try {
      setLoading(true);
      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.6,
      });
      if (photo?.base64) {
        await runVisualSearch(`data:image/jpeg;base64,${photo.base64}`, photo.uri);
      } else {
        setLoading(false);
        setError('No se pudo capturar la imagen.');
      }
    } catch (err) {
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Error al tomar la foto.');
    }
  };

  const pickPhotoFromDevice = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Permiso de galería denegado.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.6,
        base64: true,
      });
      if (!res.canceled && res.assets[0]?.base64) {
        const asset = res.assets[0];
        const mime = asset.mimeType || 'image/jpeg';
        await runVisualSearch(`data:${mime};base64,${asset.base64}`, asset.uri);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error leyendo la imagen.');
    }
  };

  const renderCameraArea = () => {
    if (!cameraActive) {
      return (
        <View style={styles.cameraOffBox}>
          <Ionicons name="camera-outline" size={44} color={COLORS.muted} />
          <Text style={styles.cameraOffTitle}>Cámara en pausa</Text>
          <Text style={styles.cameraOffSub}>
            Activa la cámara para escanear códigos o fotografiar un calzado, o usa las
            opciones manuales abajo.
          </Text>
          <Pressable
            style={styles.activateCamBtn}
            onPress={async () => {
              if (!permission?.granted) {
                await requestPermission();
              }
              setCameraActive(true);
            }}
          >
            <Ionicons name="videocam" size={18} color="#FFFFFF" />
            <Text style={styles.activateCamText}>Activar Cámara</Text>
          </Pressable>
        </View>
      );
    }

    if (!permission) {
      return (
        <View style={styles.cameraOffBox}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      );
    }

    if (!permission.granted) {
      return (
        <View style={styles.cameraOffBox}>
          <Ionicons name="lock-closed-outline" size={40} color={COLORS.warning} />
          <Text style={styles.cameraOffTitle}>Permiso de cámara requerido</Text>
          <Text style={styles.cameraOffSub}>
            Necesitamos acceso a la cámara para leer códigos de barras y reconocer
            sandalias o zapatos sin etiqueta.
          </Text>
          <Pressable style={styles.activateCamBtn} onPress={requestPermission}>
            <Text style={styles.activateCamText}>Permitir Cámara</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.cameraWrapper}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={
            mode === 'barcode'
              ? {
                  barcodeTypes: [
                    'ean13',
                    'ean8',
                    'upc_a',
                    'upc_e',
                    'code128',
                    'code39',
                    'qr',
                  ],
                }
              : undefined
          }
          onBarcodeScanned={mode === 'barcode' ? handleBarcodeScanned : undefined}
        />
        <View style={styles.cameraOverlay} pointerEvents="box-none">
          <View style={styles.reticle} />
          <Text style={styles.overlayHint}>
            {mode === 'barcode'
              ? 'Apunta al código de barras o QR de la caja'
              : 'Centra el calzado y presiona "Identificar por Foto"'}
          </Text>
        </View>

        <Pressable
          style={styles.pauseCamBadge}
          onPress={() => setCameraActive(false)}
        >
          <Ionicons name="pause" size={14} color="#FFFFFF" />
          <Text style={styles.pauseCamText}>Pausar</Text>
        </Pressable>
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.modeSwitch}>
        <Pressable
          style={[styles.modeBtn, mode === 'barcode' && styles.modeBtnActive]}
          onPress={() => {
            setMode('barcode');
            setError(null);
          }}
        >
          <Ionicons
            name="barcode-outline"
            size={18}
            color={mode === 'barcode' ? '#FFFFFF' : COLORS.text}
          />
          <Text
            style={[
              styles.modeBtnText,
              mode === 'barcode' && styles.modeBtnTextActive,
            ]}
          >
            Código de Barras
          </Text>
        </Pressable>

        <Pressable
          style={[styles.modeBtn, mode === 'visual' && styles.modeBtnActive]}
          onPress={() => {
            setMode('visual');
            setError(null);
          }}
        >
          <Ionicons
            name="camera-outline"
            size={18}
            color={mode === 'visual' ? '#FFFFFF' : COLORS.text}
          />
          <Text
            style={[
              styles.modeBtnText,
              mode === 'visual' && styles.modeBtnTextActive,
            ]}
          >
            Foto (Sin código)
          </Text>
        </Pressable>
      </View>

      {renderCameraArea()}

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {mode === 'barcode' ? (
        <View style={styles.panel}>
          <Text style={styles.panelTitle}>Búsqueda manual por código</Text>
          <View style={styles.searchRow}>
            <TextInput
              style={styles.input}
              placeholder="Ej. 7501001001011"
              value={manualBarcode}
              onChangeText={setManualBarcode}
              onSubmitEditing={() => lookupBarcode(manualBarcode)}
            />
            <Pressable
              style={styles.searchBtn}
              onPress={() => lookupBarcode(manualBarcode)}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.searchBtnText}>Buscar</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.panel}>
          <View style={styles.visualActions}>
            {cameraActive && permission?.granted ? (
              <Pressable
                style={[styles.identifyBtn, loading && styles.disabledBtn]}
                onPress={captureVisualPhoto}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="sparkles" size={18} color="#FFFFFF" />
                    <Text style={styles.identifyBtnText}>Identificar por Foto</Text>
                  </>
                )}
              </Pressable>
            ) : null}

            <Pressable
              style={[styles.galleryBtn, loading && styles.disabledBtn]}
              onPress={pickPhotoFromDevice}
              disabled={loading}
            >
              <Ionicons name="images-outline" size={18} color={COLORS.primary} />
              <Text style={styles.galleryBtnText}>Subir Foto / Galería</Text>
            </Pressable>
          </View>

          {capturedPreview ? (
            <View style={styles.capturedRow}>
              <Image source={{ uri: capturedPreview }} style={styles.capturedThumb} />
              <Text style={styles.capturedLabel}>
                Resultados más parecidos en tu tienda:
              </Text>
            </View>
          ) : null}

          {visualMatches.length > 0 ? (
            <View style={styles.matchList}>
              {visualMatches.map((m) => {
                const img = resolveImageUrl(m.product.image_url);
                return (
                  <Pressable
                    key={m.product.id}
                    style={styles.matchCard}
                    onPress={() => onSelectProduct(m.product)}
                  >
                    {img ? (
                      <Image source={{ uri: img }} style={styles.matchImg} />
                    ) : (
                      <View style={styles.matchImgPlaceholder}>
                        <Ionicons name="footsteps" size={24} color={COLORS.muted} />
                      </View>
                    )}
                    <View style={styles.matchInfo}>
                      <View style={styles.matchTop}>
                        <Text style={styles.matchBrand}>{m.product.brand}</Text>
                        <View style={styles.simBadge}>
                          <Text style={styles.simText}>{m.similarity}% similar</Text>
                        </View>
                      </View>
                      <Text style={styles.matchName} numberOfLines={1}>
                        {m.product.name}
                      </Text>
                      <Text style={styles.matchMeta}>
                        {formatPrice(m.product.price)} · {m.product.total_stock} pares
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 32,
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  modeBtnActive: { backgroundColor: COLORS.primary },
  modeBtnText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  modeBtnTextActive: { color: '#FFFFFF' },
  cameraWrapper: {
    height: 300,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  camera: { flex: 1 },
  cameraOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  reticle: {
    width: 210,
    height: 150,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    backgroundColor: 'transparent',
  },
  overlayHint: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 12,
    backgroundColor: 'rgba(15,23,42,0.7)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    overflow: 'hidden',
  },
  pauseCamBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15,23,42,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  pauseCamText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  cameraOffBox: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cameraOffTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text, marginTop: 10 },
  cameraOffSub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  activateCamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 12,
  },
  activateCamText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    padding: 12,
    borderRadius: 12,
    marginTop: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 13, flex: 1, fontWeight: '600' },
  panel: {
    marginTop: 14,
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  panelTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 8 },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
  },
  searchBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: { color: '#FFFFFF', fontWeight: '700' },
  visualActions: { gap: 10 },
  identifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
  },
  identifyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  galleryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 12,
    borderRadius: 12,
  },
  galleryBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  disabledBtn: { opacity: 0.6 },
  capturedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  capturedThumb: { width: 46, height: 46, borderRadius: 8, backgroundColor: '#E2E8F0' },
  capturedLabel: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1 },
  matchList: { marginTop: 10, gap: 10 },
  matchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  matchImg: { width: 58, height: 58, borderRadius: 10, backgroundColor: '#FFFFFF' },
  matchImgPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchInfo: { flex: 1 },
  matchTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  matchBrand: { fontSize: 11, fontWeight: '700', color: COLORS.muted, textTransform: 'uppercase' },
  simBadge: {
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  simText: { fontSize: 11, fontWeight: '700', color: COLORS.success },
  matchName: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 2 },
  matchMeta: { fontSize: 13, fontWeight: '600', color: COLORS.primary, marginTop: 2 },
});
