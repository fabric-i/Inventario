import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api, loadSavedSessionConfig, saveToken } from './src/api';
import { ProductDetailModal } from './src/components/ProductDetailModal';
import { ProductFormModal } from './src/components/ProductFormModal';
import { AdminScreen } from './src/screens/AdminScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { ScannerScreen } from './src/screens/ScannerScreen';
import { COLORS } from './src/theme';
import { Product, User } from './src/types';

type TabKey = 'scanner' | 'catalog' | 'admin';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<TabKey>('scanner');

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');
  const [sizeFilter, setSizeFilter] = useState('Todas');

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const { token } = await loadSavedSessionConfig();
        if (token) {
          const res = await api.me();
          setUser(res.user);
        }
      } catch {
        await saveToken(null);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const fetchProducts = useCallback(async () => {
    if (!user) return;
    setLoadingProducts(true);
    try {
      const res = await api.getProducts({
        search,
        category,
        size: sizeFilter,
      });
      setProducts(res.products);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingProducts(false);
    }
  }, [user, search, category, sizeFilter]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleLogout = async () => {
    await saveToken(null);
    setUser(null);
    setProducts([]);
    setTab('scanner');
  };

  const handleProductUpdated = (updated: Product) => {
    setSelectedProduct(updated);
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleProductSaved = (saved: Product, isNew: boolean) => {
    if (isNew) {
      setProducts((prev) => [saved, ...prev]);
    } else {
      setProducts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      if (selectedProduct?.id === saved.id) {
        setSelectedProduct(saved);
      }
    }
  };

  const handleProductDeleted = (id: number) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    setSelectedProduct(null);
  };

  if (booting) {
    return (
      <SafeAreaProvider>
        <View style={styles.bootCenter}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </SafeAreaProvider>
    );
  }

  if (!user) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SafeAreaView style={styles.safe}>
          <LoginScreen onLogin={(u) => setUser(u)} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const isAdmin = user.role === 'admin';

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <View>
            <Text style={styles.appTitle}>CalzadoStock</Text>
            <Text style={styles.userSubtitle}>
              {user.name} ·{' '}
              <Text style={styles.rolePill}>
                {isAdmin ? 'Administrador' : 'Vendedor'}
              </Text>
            </Text>
          </View>
          <Pressable style={styles.logoutBtn} onPress={handleLogout}>
            <Ionicons name="log-out-outline" size={20} color={COLORS.danger} />
            <Text style={styles.logoutText}>Salir</Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          {tab === 'scanner' ? (
            <ScannerScreen onSelectProduct={(p) => setSelectedProduct(p)} />
          ) : tab === 'catalog' ? (
            <CatalogScreen
              products={products}
              loading={loadingProducts}
              role={user.role}
              search={search}
              category={category}
              sizeFilter={sizeFilter}
              onSearchChange={setSearch}
              onCategoryChange={setCategory}
              onSizeFilterChange={setSizeFilter}
              onRefresh={fetchProducts}
              onSelectProduct={(p) => setSelectedProduct(p)}
              onAddProduct={() => {
                setEditingProduct(null);
                setFormVisible(true);
              }}
            />
          ) : (
            <AdminScreen
              products={products}
              onAddProduct={() => {
                setEditingProduct(null);
                setFormVisible(true);
              }}
            />
          )}
        </View>

        <View style={styles.tabBar}>
          <Pressable
            style={styles.tabItem}
            onPress={() => setTab('scanner')}
          >
            <Ionicons
              name={tab === 'scanner' ? 'scan' : 'scan-outline'}
              size={22}
              color={tab === 'scanner' ? COLORS.primary : COLORS.muted}
            />
            <Text
              style={[
                styles.tabLabel,
                tab === 'scanner' && styles.tabLabelActive,
              ]}
            >
              Escáner
            </Text>
          </Pressable>

          <Pressable
            style={styles.tabItem}
            onPress={() => setTab('catalog')}
          >
            <Ionicons
              name={tab === 'catalog' ? 'grid' : 'grid-outline'}
              size={22}
              color={tab === 'catalog' ? COLORS.primary : COLORS.muted}
            />
            <Text
              style={[
                styles.tabLabel,
                tab === 'catalog' && styles.tabLabelActive,
              ]}
            >
              Catálogo
            </Text>
          </Pressable>

          {isAdmin ? (
            <Pressable
              style={styles.tabItem}
              onPress={() => setTab('admin')}
            >
              <Ionicons
                name={tab === 'admin' ? 'settings' : 'settings-outline'}
                size={22}
                color={tab === 'admin' ? COLORS.primary : COLORS.muted}
              />
              <Text
                style={[
                  styles.tabLabel,
                  tab === 'admin' && styles.tabLabelActive,
                ]}
              >
                Admin
              </Text>
            </Pressable>
          ) : null}
        </View>

        <ProductDetailModal
          product={selectedProduct}
          visible={Boolean(selectedProduct)}
          role={user.role}
          onClose={() => setSelectedProduct(null)}
          onUpdated={handleProductUpdated}
          onEditPress={(p) => {
            setEditingProduct(p);
            setFormVisible(true);
          }}
          onDeleted={handleProductDeleted}
        />

        {isAdmin ? (
          <ProductFormModal
            visible={formVisible}
            editingProduct={editingProduct}
            onClose={() => setFormVisible(false)}
            onSaved={handleProductSaved}
          />
        ) : null}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  bootCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  appTitle: { fontSize: 19, fontWeight: '800', color: COLORS.primary },
  userSubtitle: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  rolePill: { fontWeight: '700', color: COLORS.text },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.dangerBg,
  },
  logoutText: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  tabLabelActive: { color: COLORS.primary, fontWeight: '800' },
});
