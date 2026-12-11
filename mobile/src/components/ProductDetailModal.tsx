import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api, resolveImageUrl } from '../api';
import { COLORS, formatPrice } from '../theme';
import { Product, UserRole } from '../types';

interface Props {
  product: Product | null;
  visible: boolean;
  role: UserRole;
  onClose: () => void;
  onUpdated: (updated: Product) => void;
  onEditPress: (product: Product) => void;
  onDeleted: (id: number) => void;
}

export function ProductDetailModal({
  product,
  visible,
  role,
  onClose,
  onUpdated,
  onEditPress,
  onDeleted,
}: Props) {
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!product) return null;

  const isAdmin = role === 'admin';
  const imgUri = resolveImageUrl(product.image_url);
  const activeSizeObj = product.sizes.find((s) => s.size === selectedSize) ?? null;

  const handleAdjustStock = async (size: string, delta: number, reason: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.adjustStock(product.id, size, delta, reason);
      onUpdated(res.product);
      setFeedback(
        delta < 0
          ? `Venta registrada en talla ${size}.`
          : `Stock actualizado en talla ${size}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error actualizando stock');
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Eliminar calzado',
      `¿Seguro que deseas eliminar "${product.name}" del catálogo?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await api.deleteProduct(product.id);
              onDeleted(product.id);
              onClose();
            } catch (err) {
              setFeedback(err instanceof Error ? err.message : 'No se pudo eliminar');
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Detalle del Calzado
          </Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color={COLORS.text} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heroCard}>
            {imgUri ? (
              <Image source={{ uri: imgUri }} style={styles.image} resizeMode="contain" />
            ) : (
              <View style={styles.imagePlaceholder}>
                <Ionicons name="footsteps-outline" size={56} color={COLORS.muted} />
              </View>
            )}

            <View style={styles.badgeRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{product.category}</Text>
              </View>
              {product.barcode ? (
                <View style={[styles.badge, styles.barcodeBadge]}>
                  <Ionicons name="barcode-outline" size={14} color={COLORS.primary} />
                  <Text style={styles.barcodeBadgeText}>{product.barcode}</Text>
                </View>
              ) : (
                <View style={[styles.badge, styles.visualBadge]}>
                  <Ionicons name="camera-outline" size={14} color={COLORS.warning} />
                  <Text style={styles.visualBadgeText}>Sin código · Visual</Text>
                </View>
              )}
            </View>

            <Text style={styles.brand}>{product.brand}</Text>
            <Text style={styles.name}>{product.name}</Text>
            {product.color ? (
              <Text style={styles.meta}>Color: {product.color}</Text>
            ) : null}
            {product.description ? (
              <Text style={styles.desc}>{product.description}</Text>
            ) : null}

            <View style={styles.priceRow}>
              <View>
                <Text style={styles.priceLabel}>Precio</Text>
                <Text style={styles.price}>{formatPrice(product.price)}</Text>
              </View>
              <View style={styles.totalStockBox}>
                <Text style={styles.priceLabel}>Stock Total</Text>
                <Text
                  style={[
                    styles.totalStock,
                    {
                      color:
                        product.total_stock > 0 ? COLORS.success : COLORS.danger,
                    },
                  ]}
                >
                  {product.total_stock} pares
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.sectionTitle}>
            Tallas disponibles (toca una talla para operar)
          </Text>

          {product.sizes.length === 0 ? (
            <Text style={styles.emptySizes}>No hay tallas registradas para este modelo.</Text>
          ) : (
            <View style={styles.sizesGrid}>
              {product.sizes.map((s) => {
                const isSelected = selectedSize === s.size;
                const available = s.stock > 0;
                return (
                  <Pressable
                    key={s.size}
                    onPress={() => {
                      setSelectedSize(s.size);
                      setFeedback(null);
                    }}
                    style={[
                      styles.sizeBox,
                      available ? styles.sizeAvail : styles.sizeOut,
                      isSelected && styles.sizeSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.sizeNumber,
                        !available && styles.sizeOutText,
                        isSelected && styles.sizeSelectedText,
                      ]}
                    >
                      {s.size}
                    </Text>
                    <Text
                      style={[
                        styles.sizeStock,
                        available ? styles.stockOkText : styles.sizeOutText,
                      ]}
                    >
                      {s.stock} u.
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {feedback ? (
            <View style={styles.feedbackBox}>
              <Text style={styles.feedbackText}>{feedback}</Text>
            </View>
          ) : null}

          {activeSizeObj ? (
            <View style={styles.actionPanel}>
              <Text style={styles.actionTitle}>
                Talla {activeSizeObj.size} · {activeSizeObj.stock} disponibles
              </Text>
              <View style={styles.actionButtons}>
                <Pressable
                  style={[
                    styles.saleBtn,
                    (busy || activeSizeObj.stock <= 0) && styles.disabledBtn,
                  ]}
                  disabled={busy || activeSizeObj.stock <= 0}
                  onPress={() =>
                    handleAdjustStock(activeSizeObj.size, -1, 'Venta en tienda')
                  }
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="cart-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.saleBtnText}>Vender 1 par (-1)</Text>
                    </>
                  )}
                </Pressable>

                {isAdmin ? (
                  <Pressable
                    style={[styles.restockBtn, busy && styles.disabledBtn]}
                    disabled={busy}
                    onPress={() =>
                      handleAdjustStock(activeSizeObj.size, 1, 'Reposición rápida')
                    }
                  >
                    <Ionicons name="add-circle-outline" size={18} color={COLORS.primary} />
                    <Text style={styles.restockBtnText}>Reponer (+1)</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {isAdmin ? (
            <View style={styles.adminRow}>
              <Pressable
                style={styles.editBtn}
                onPress={() => {
                  onClose();
                  onEditPress(product);
                }}
              >
                <Ionicons name="create-outline" size={18} color="#FFFFFF" />
                <Text style={styles.editBtnText}>Editar Precio / Tallas / Foto</Text>
              </Pressable>

              <Pressable style={styles.deleteBtn} onPress={confirmDelete}>
                <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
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
  content: { padding: 16, maxWidth: 640, width: '100%', alignSelf: 'center' },
  heroCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: {
    width: '100%',
    height: 210,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    marginBottom: 14,
  },
  imagePlaceholder: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  barcodeBadge: { backgroundColor: '#EEF2FF' },
  barcodeBadgeText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  visualBadge: { backgroundColor: COLORS.warningBg },
  visualBadgeText: { fontSize: 12, fontWeight: '600', color: COLORS.warning },
  brand: { fontSize: 13, fontWeight: '700', color: COLORS.muted, textTransform: 'uppercase' },
  name: { fontSize: 22, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  meta: { fontSize: 14, color: COLORS.muted, marginTop: 4 },
  desc: { fontSize: 14, color: COLORS.text, marginTop: 8, lineHeight: 20 },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  priceLabel: { fontSize: 12, color: COLORS.muted },
  price: { fontSize: 28, fontWeight: '800', color: COLORS.primary },
  totalStockBox: { alignItems: 'flex-end' },
  totalStock: { fontSize: 18, fontWeight: '700' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 18,
    marginBottom: 10,
  },
  emptySizes: { fontSize: 14, color: COLORS.muted },
  sizesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sizeBox: {
    width: 74,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  sizeAvail: { backgroundColor: COLORS.card, borderColor: COLORS.border },
  sizeOut: { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0', opacity: 0.7 },
  sizeSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  sizeNumber: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  sizeSelectedText: { color: COLORS.primary },
  sizeStock: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  stockOkText: { color: COLORS.success },
  sizeOutText: { color: COLORS.muted },
  feedbackBox: {
    marginTop: 12,
    backgroundColor: COLORS.primaryLight,
    padding: 10,
    borderRadius: 10,
  },
  feedbackText: { color: COLORS.primary, fontWeight: '600', fontSize: 13 },
  actionPanel: {
    marginTop: 14,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 10 },
  actionButtons: { flexDirection: 'row', gap: 10 },
  saleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.success,
    paddingVertical: 12,
    borderRadius: 10,
  },
  saleBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  restockBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingVertical: 12,
    borderRadius: 10,
  },
  restockBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
  disabledBtn: { opacity: 0.5 },
  adminRow: { flexDirection: 'row', gap: 10, marginTop: 18, marginBottom: 24 },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 12,
  },
  editBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  deleteBtn: {
    width: 52,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.dangerBg,
    borderRadius: 12,
  },
});
