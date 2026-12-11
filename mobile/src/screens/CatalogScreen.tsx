import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { resolveImageUrl } from '../api';
import { CATEGORIES, COLORS, STANDARD_SIZES, formatPrice } from '../theme';
import { Product, UserRole } from '../types';

interface Props {
  products: Product[];
  loading: boolean;
  role: UserRole;
  search: string;
  category: string;
  sizeFilter: string;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSizeFilterChange: (value: string) => void;
  onRefresh: () => void;
  onSelectProduct: (product: Product) => void;
  onAddProduct: () => void;
}

export function CatalogScreen({
  products,
  loading,
  role,
  search,
  category,
  sizeFilter,
  onSearchChange,
  onCategoryChange,
  onSizeFilterChange,
  onRefresh,
  onSelectProduct,
  onAddProduct,
}: Props) {
  const isAdmin = role === 'admin';

  return (
    <View style={styles.root}>
      <View style={styles.controls}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={COLORS.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar modelo, marca, color o código..."
              value={search}
              onChangeText={onSearchChange}
            />
            {search ? (
              <Pressable onPress={() => onSearchChange('')}>
                <Ionicons name="close-circle" size={18} color={COLORS.muted} />
              </Pressable>
            ) : null}
          </View>

          {isAdmin ? (
            <Pressable style={styles.addBtn} onPress={onAddProduct}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Nuevo</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {CATEGORIES.map((cat) => (
            <Pressable
              key={cat}
              onPress={() => onCategoryChange(cat)}
              style={[styles.chip, category === cat && styles.chipActive]}
            >
              <Text
                style={[styles.chipText, category === cat && styles.chipTextActive]}
              >
                {cat}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          <Text style={styles.filterLabel}>Talla disponible:</Text>
          {['Todas', ...STANDARD_SIZES].map((sz) => (
            <Pressable
              key={sz}
              onPress={() => onSizeFilterChange(sz)}
              style={[styles.sizeChip, sizeFilter === sz && styles.sizeChipActive]}
            >
              <Text
                style={[
                  styles.sizeChipText,
                  sizeFilter === sz && styles.sizeChipTextActive,
                ]}
              >
                {sz}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading && products.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          onRefresh={onRefresh}
          refreshing={loading}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="cube-outline" size={42} color={COLORS.muted} />
              <Text style={styles.emptyText}>
                No hay calzados que coincidan con tu filtro.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const img = resolveImageUrl(item.image_url);
            const availSizes = item.sizes.filter((s) => s.stock > 0);
            return (
              <Pressable
                style={styles.card}
                onPress={() => onSelectProduct(item)}
              >
                {img ? (
                  <Image source={{ uri: img }} style={styles.thumb} />
                ) : (
                  <View style={styles.thumbPlaceholder}>
                    <Ionicons name="footsteps" size={28} color={COLORS.muted} />
                  </View>
                )}

                <View style={styles.cardBody}>
                  <View style={styles.cardTop}>
                    <Text style={styles.brand}>{item.brand}</Text>
                    <Text style={styles.price}>{formatPrice(item.price)}</Text>
                  </View>

                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>

                  <View style={styles.metaRow}>
                    <Text style={styles.categoryTag}>{item.category}</Text>
                    {item.barcode ? (
                      <Text style={styles.codeTag}>Cód. {item.barcode}</Text>
                    ) : (
                      <Text style={styles.visualTag}>Sin código · Visual</Text>
                    )}
                  </View>

                  <View style={styles.sizesPreview}>
                    {availSizes.slice(0, 6).map((s) => (
                      <View key={s.size} style={styles.miniSize}>
                        <Text style={styles.miniSizeText}>
                          {s.size} ({s.stock})
                        </Text>
                      </View>
                    ))}
                    {availSizes.length === 0 ? (
                      <Text style={styles.outOfStock}>Agotado</Text>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  controls: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.text },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    borderRadius: 12,
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  chipsScroll: { alignItems: 'center', gap: 6, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  chipTextActive: { color: '#FFFFFF' },
  filterLabel: { fontSize: 12, fontWeight: '600', color: COLORS.muted, marginRight: 4 },
  sizeChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sizeChipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  sizeChipText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  sizeChipTextActive: { color: '#FFFFFF' },
  listContent: {
    padding: 14,
    gap: 10,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    padding: 12,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  thumb: { width: 78, height: 78, borderRadius: 12, backgroundColor: '#F1F5F9' },
  thumbPlaceholder: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 11, fontWeight: '700', color: COLORS.muted, textTransform: 'uppercase' },
  price: { fontSize: 17, fontWeight: '800', color: COLORS.primary },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  categoryTag: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  codeTag: { fontSize: 11, color: COLORS.primary, fontWeight: '600' },
  visualTag: { fontSize: 11, color: COLORS.warning, fontWeight: '600' },
  sizesPreview: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  miniSize: {
    backgroundColor: COLORS.successBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniSizeText: { fontSize: 11, fontWeight: '700', color: COLORS.success },
  outOfStock: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyText: { marginTop: 10, color: COLORS.muted, textAlign: 'center', fontSize: 14 },
});
