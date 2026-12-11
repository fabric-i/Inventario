import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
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
import { CATEGORIES, COLORS, STANDARD_SIZES } from '../theme';
import { Product } from '../types';

interface Props {
  visible: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSaved: (product: Product, isNew: boolean) => void;
}

export function ProductFormModal({
  visible,
  editingProduct,
  onClose,
  onSaved,
}: Props) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('Zapatillas');
  const [color, setColor] = useState('');
  const [price, setPrice] = useState('');
  const [barcode, setBarcode] = useState('');
  const [description, setDescription] = useState('');
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | undefined>(undefined);
  const [sizeMap, setSizeMap] = useState<Record<string, number>>({});
  const [customSize, setCustomSize] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [scanningBarcode, setScanningBarcode] = useState(false);
  const [cameraPerm, requestCameraPerm] = useCameraPermissions();

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setImageBase64(undefined);
    setScanningBarcode(false);
    if (editingProduct) {
      setName(editingProduct.name);
      setBrand(editingProduct.brand);
      setCategory(editingProduct.category);
      setColor(editingProduct.color);
      setPrice(String(editingProduct.price));
      setBarcode(editingProduct.barcode ?? '');
      setDescription(editingProduct.description ?? '');
      setPreviewUri(resolveImageUrl(editingProduct.image_url));
      const map: Record<string, number> = {};
      for (const s of editingProduct.sizes) {
        map[s.size] = s.stock;
      }
      setSizeMap(map);
    } else {
      setName('');
      setBrand('');
      setCategory('Zapatillas');
      setColor('');
      setPrice('');
      setBarcode('');
      setDescription('');
      setPreviewUri(null);
      setSizeMap({ '37': 2, '38': 3, '39': 3, '40': 2 });
    }
  }, [visible, editingProduct]);

  const pickImage = async (fromCamera: boolean) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Permiso de cámara denegado.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setError('Permiso de galería denegado.');
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.65,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.65,
            base64: true,
          });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setPreviewUri(asset.uri);
        if (asset.base64) {
          const mime = asset.mimeType || 'image/jpeg';
          setImageBase64(`data:${mime};base64,${asset.base64}`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la foto.');
    }
  };

  const openBarcodeHelper = async () => {
    if (!cameraPerm?.granted) {
      const res = await requestCameraPerm();
      if (!res.granted) {
        setError('Activa el permiso de cámara para escanear el código.');
        return;
      }
    }
    setScanningBarcode(true);
  };

  const updateSizeStock = (size: string, delta: number) => {
    setSizeMap((prev) => {
      const curr = prev[size] ?? 0;
      const next = Math.max(0, curr + delta);
      return { ...prev, [size]: next };
    });
  };

  const toggleSize = (size: string) => {
    setSizeMap((prev) => {
      if (size in prev) {
        const copy = { ...prev };
        delete copy[size];
        return copy;
      }
      return { ...prev, [size]: 1 };
    });
  };

  const handleAddCustomSize = () => {
    const clean = customSize.trim();
    if (!clean) return;
    setSizeMap((prev) => ({ ...prev, [clean]: prev[clean] ?? 1 }));
    setCustomSize('');
  };

  const handleSave = async () => {
    const numericPrice = Number(price);
    if (!name.trim() || !brand.trim() || !Number.isFinite(numericPrice)) {
      setError('Completa nombre, marca y un precio válido.');
      return;
    }

    const sizes = Object.entries(sizeMap).map(([size, stock]) => ({
      size,
      stock,
    }));

    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        brand: brand.trim(),
        category,
        color: color.trim(),
        price: numericPrice,
        barcode: barcode.trim() ? barcode.trim() : null,
        description: description.trim() ? description.trim() : null,
        imageBase64,
        sizes,
      };

      if (editingProduct) {
        const res = await api.updateProduct(editingProduct.id, payload);
        onSaved(res.product, false);
      } else {
        const res = await api.createProduct(payload);
        onSaved(res.product, true);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando calzado.');
    } finally {
      setSaving(false);
    }
  };

  const activeSizes = Array.from(
    new Set([...STANDARD_SIZES, ...Object.keys(sizeMap)])
  ).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {editingProduct ? 'Editar Calzado' : 'Nuevo Calzado'}
          </Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={COLORS.text} />
          </Pressable>
        </View>

        {scanningBarcode ? (
          <View style={styles.scannerOverlay}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{
                barcodeTypes: [
                  'ean13',
                  'ean8',
                  'upc_a',
                  'upc_e',
                  'code128',
                  'code39',
                  'qr',
                ],
              }}
              onBarcodeScanned={({ data }) => {
                setBarcode(data);
                setScanningBarcode(false);
              }}
            />
            <Pressable
              style={styles.cancelScanBtn}
              onPress={() => setScanningBarcode(false)}
            >
              <Text style={styles.cancelScanText}>Cancelar escaneo</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.sectionLabel}>Foto de referencia (para reconocimiento visual)</Text>
            <View style={styles.photoRow}>
              {previewUri ? (
                <Image source={{ uri: previewUri }} style={styles.previewImg} />
              ) : (
                <View style={styles.previewPlaceholder}>
                  <Ionicons name="image-outline" size={32} color={COLORS.muted} />
                </View>
              )}
              <View style={styles.photoButtons}>
                <Pressable style={styles.photoBtn} onPress={() => pickImage(true)}>
                  <Ionicons name="camera" size={18} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Tomar foto</Text>
                </Pressable>
                <Pressable style={styles.photoBtn} onPress={() => pickImage(false)}>
                  <Ionicons name="images" size={18} color={COLORS.primary} />
                  <Text style={styles.photoBtnText}>Galería</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.label}>Nombre del modelo *</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Sandalia Verano Tiras"
              value={name}
              onChangeText={setName}
            />

            <View style={styles.row2}>
              <View style={styles.col}>
                <Text style={styles.label}>Marca *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Ej. Ipanema"
                  value={brand}
                  onChangeText={setBrand}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Precio *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="79.50"
                  keyboardType="decimal-pad"
                  value={price}
                  onChangeText={setPrice}
                />
              </View>
            </View>

            <Text style={styles.label}>Categoría</Text>
            <View style={styles.chipRow}>
              {CATEGORIES.filter((c) => c !== 'Todas').map((cat) => (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.chip, category === cat && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      category === cat && styles.chipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.label}>Color</Text>
            <TextInput
              style={styles.input}
              placeholder="Ej. Negro / Dorado"
              value={color}
              onChangeText={setColor}
            />

            <Text style={styles.label}>Código de barras (opcional — dejar vacío si no tiene)</Text>
            <View style={styles.barcodeRow}>
              <TextInput
                style={[styles.input, styles.flexInput]}
                placeholder="Ej. 7501001001011"
                value={barcode}
                onChangeText={setBarcode}
              />
              <Pressable style={styles.scanInlineBtn} onPress={openBarcodeHelper}>
                <Ionicons name="barcode-outline" size={22} color="#FFFFFF" />
              </Pressable>
            </View>

            <Text style={styles.label}>Descripción</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Detalles del material, suela, horma..."
              multiline
              value={description}
              onChangeText={setDescription}
            />

            <Text style={styles.sectionLabel}>Tallas y Stock por Talla</Text>
            <Text style={styles.hint}>
              Toca una talla para activarla/quitarla y ajusta los pares disponibles:
            </Text>

            <View style={styles.sizeEditorList}>
              {activeSizes.map((sz) => {
                const enabled = sz in sizeMap;
                const qty = sizeMap[sz] ?? 0;
                return (
                  <View
                    key={sz}
                    style={[styles.sizeEditorRow, !enabled && styles.sizeDisabledRow]}
                  >
                    <Pressable
                      style={styles.sizeToggleArea}
                      onPress={() => toggleSize(sz)}
                    >
                      <Ionicons
                        name={enabled ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={enabled ? COLORS.primary : COLORS.muted}
                      />
                      <Text style={styles.sizeEditorLabel}>Talla {sz}</Text>
                    </Pressable>

                    {enabled ? (
                      <View style={styles.stepper}>
                        <Pressable
                          style={styles.stepBtn}
                          onPress={() => updateSizeStock(sz, -1)}
                        >
                          <Text style={styles.stepBtnText}>-</Text>
                        </Pressable>
                        <Text style={styles.qtyText}>{qty}</Text>
                        <Pressable
                          style={styles.stepBtn}
                          onPress={() => updateSizeStock(sz, 1)}
                        >
                          <Text style={styles.stepBtnText}>+</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Text style={styles.inactiveLabel}>No manejada</Text>
                    )}
                  </View>
                );
              })}
            </View>

            <View style={styles.customSizeRow}>
              <TextInput
                style={[styles.input, styles.flexInput]}
                placeholder="Agregar otra talla (ej. 35.5 o 45)"
                value={customSize}
                onChangeText={setCustomSize}
              />
              <Pressable style={styles.addCustomBtn} onPress={handleAddCustomSize}>
                <Text style={styles.addCustomText}>Agregar</Text>
              </Pressable>
            </View>

            <Pressable
              style={[styles.saveBtn, saving && styles.disabledBtn]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>
                  {editingProduct ? 'Guardar Cambios' : 'Registrar Calzado'}
                </Text>
              )}
            </Pressable>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  closeBtn: { padding: 4 },
  content: { padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center', paddingBottom: 40 },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  errorText: { color: COLORS.danger, fontSize: 13, fontWeight: '600' },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginTop: 14, marginBottom: 8 },
  hint: { fontSize: 12, color: COLORS.muted, marginBottom: 8 },
  photoRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  previewImg: { width: 92, height: 92, borderRadius: 12, backgroundColor: '#E2E8F0' },
  previewPlaceholder: {
    width: 92,
    height: 92,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoButtons: { flex: 1, gap: 8 },
  photoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  photoBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
  },
  textArea: { minHeight: 70, textAlignVertical: 'top' },
  row2: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.text, fontWeight: '600' },
  chipTextActive: { color: '#FFFFFF' },
  barcodeRow: { flexDirection: 'row', gap: 8 },
  flexInput: { flex: 1 },
  scanInlineBtn: {
    width: 48,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeEditorList: { gap: 6 },
  sizeEditorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.card,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sizeDisabledRow: { opacity: 0.6 },
  sizeToggleArea: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sizeEditorLabel: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  inactiveLabel: { fontSize: 12, color: COLORS.muted },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 18, fontWeight: '700', color: COLORS.primary },
  qtyText: { fontSize: 15, fontWeight: '800', minWidth: 26, textAlign: 'center', color: COLORS.text },
  customSizeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  addCustomBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    borderRadius: 10,
    justifyContent: 'center',
  },
  addCustomText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  saveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
  },
  saveBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  disabledBtn: { opacity: 0.6 },
  scannerOverlay: { flex: 1, backgroundColor: '#000000' },
  camera: { flex: 1 },
  cancelScanBtn: {
    position: 'absolute',
    bottom: 32,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 24,
  },
  cancelScanText: { fontWeight: '700', color: COLORS.text },
});
