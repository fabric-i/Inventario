import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../api';
import { COLORS, formatPrice } from '../theme';
import { Product, StockMovement, User, UserRole } from '../types';

interface Props {
  products: Product[];
  onAddProduct: () => void;
}

export function AdminScreen({ products, onAddProduct }: Props) {
  const [users, setUsers] = useState<User[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('seller');
  const [userMsg, setUserMsg] = useState<string | null>(null);

  const loadAdminData = async () => {
    setLoading(true);
    try {
      const [uRes, mRes] = await Promise.all([api.getUsers(), api.getMovements()]);
      setUsers(uRes.users);
      setMovements(mRes.movements);
    } catch {
      // Ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [products.length]);

  const totalModels = products.length;
  const totalPairs = products.reduce((sum, p) => sum + p.total_stock, 0);
  const withoutBarcode = products.filter((p) => !p.barcode).length;
  const inventoryValue = products.reduce(
    (sum, p) => sum + p.price * p.total_stock,
    0
  );

  const handleCreateUser = async () => {
    if (!newName.trim() || !newUsername.trim() || !newPassword.trim()) {
      setUserMsg('Completa nombre, usuario y contraseña.');
      return;
    }
    try {
      const res = await api.createUser({
        name: newName.trim(),
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      setUsers((prev) => [...prev, res.user]);
      setNewName('');
      setNewUsername('');
      setNewPassword('');
      setUserMsg(`Usuario "${res.user.username}" creado.`);
    } catch (err) {
      setUserMsg(err instanceof Error ? err.message : 'Error creando usuario');
    }
  };

  const handleToggleUser = async (u: User) => {
    try {
      const res = await api.toggleUserActive(u.id, u.active !== 1);
      setUsers((prev) => prev.map((x) => (x.id === u.id ? res.user : x)));
    } catch {
      // Ignore
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.topRow}>
        <Text style={styles.sectionTitle}>Resumen del Inventario</Text>
        <Pressable style={styles.newBtn} onPress={onAddProduct}>
          <Ionicons name="add-circle" size={18} color="#FFFFFF" />
          <Text style={styles.newBtnText}>Agregar Calzado</Text>
        </Pressable>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{totalModels}</Text>
          <Text style={styles.kpiLabel}>Modelos</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{totalPairs}</Text>
          <Text style={styles.kpiLabel}>Pares en stock</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{withoutBarcode}</Text>
          <Text style={styles.kpiLabel}>Sin código (Visual)</Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: COLORS.primary }]}>
            {formatPrice(inventoryValue)}
          </Text>
          <Text style={styles.kpiLabel}>Valor catálogo</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Equipo (Vendedores y Admins)</Text>

        {users.map((u) => (
          <View key={u.id} style={styles.userRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName}>
                {u.name} <Text style={styles.userHandle}>(@{u.username})</Text>
              </Text>
              <Text style={styles.userRole}>
                {u.role === 'admin' ? 'Administrador' : 'Vendedor'} ·{' '}
                {u.active === 1 ? 'Activo' : 'Inactivo'}
              </Text>
            </View>
            <Pressable
              style={[
                styles.toggleBtn,
                u.active === 1 ? styles.toggleActive : styles.toggleInactive,
              ]}
              onPress={() => handleToggleUser(u)}
            >
              <Text style={styles.toggleText}>
                {u.active === 1 ? 'Desactivar' : 'Activar'}
              </Text>
            </Pressable>
          </View>
        ))}

        <Text style={styles.subTitle}>Crear nueva cuenta</Text>
        {userMsg ? <Text style={styles.msgText}>{userMsg}</Text> : null}

        <TextInput
          style={styles.input}
          placeholder="Nombre completo (ej. María López)"
          value={newName}
          onChangeText={setNewName}
        />
        <View style={styles.row2}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Usuario"
            autoCapitalize="none"
            value={newUsername}
            onChangeText={setNewUsername}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            placeholder="Contraseña"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
        </View>

        <View style={styles.roleRow}>
          <Pressable
            style={[styles.roleChip, newRole === 'seller' && styles.roleChipActive]}
            onPress={() => setNewRole('seller')}
          >
            <Text
              style={[
                styles.roleChipText,
                newRole === 'seller' && styles.roleChipTextActive,
              ]}
            >
              Vendedor
            </Text>
          </Pressable>
          <Pressable
            style={[styles.roleChip, newRole === 'admin' && styles.roleChipActive]}
            onPress={() => setNewRole('admin')}
          >
            <Text
              style={[
                styles.roleChipText,
                newRole === 'admin' && styles.roleChipTextActive,
              ]}
            >
              Administrador
            </Text>
          </Pressable>
          <Pressable style={styles.createUserBtn} onPress={handleCreateUser}>
            <Text style={styles.createUserText}>Crear</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.cardTitle}>Movimientos Recientes</Text>
          <Pressable onPress={loadAdminData}>
            <Ionicons name="refresh" size={18} color={COLORS.primary} />
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={COLORS.primary} />
        ) : movements.length === 0 ? (
          <Text style={styles.emptyText}>Aún no hay movimientos registrados.</Text>
        ) : (
          movements.slice(0, 15).map((m) => (
            <View key={m.id} style={styles.moveRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.moveProduct}>
                  {m.product_name || `Producto #${m.product_id}`} · Talla {m.size}
                </Text>
                <Text style={styles.moveMeta}>
                  {m.reason} · {m.user_name || 'Sistema'}
                </Text>
              </View>
              <Text
                style={[
                  styles.moveDelta,
                  { color: m.delta < 0 ? COLORS.danger : COLORS.success },
                ]}
              >
                {m.delta > 0 ? `+${m.delta}` : m.delta}
              </Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
    paddingBottom: 32,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  newBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: COLORS.card,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiValue: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  kpiLabel: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  subTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginTop: 8 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  userName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  userHandle: { fontWeight: '500', color: COLORS.muted },
  userRole: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  toggleActive: { backgroundColor: COLORS.dangerBg },
  toggleInactive: { backgroundColor: COLORS.successBg },
  toggleText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  msgText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: COLORS.text,
  },
  row2: { flexDirection: 'row', gap: 8 },
  roleRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  roleChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  roleChipActive: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  roleChipText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  roleChipTextActive: { color: COLORS.primary },
  createUserBtn: {
    marginLeft: 'auto',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  createUserText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  emptyText: { fontSize: 13, color: COLORS.muted },
  moveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  moveProduct: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  moveMeta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  moveDelta: { fontSize: 16, fontWeight: '800', marginLeft: 8 },
});
