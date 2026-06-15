import React, { useState, useEffect, useRef } from 'react';
import { View, ScrollView, Pressable, TextInput, StyleSheet, FlatList } from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation } from '@tanstack/react-query';
import { triggerNotification, triggerSelection, NotificationFeedbackType } from '../lib/haptics';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { apiRequest, getApiUrl } from '../lib/query-client';
import { useResourceProfiles } from '../hooks/useResourceProfiles';
import { useAuth } from '../context/AuthContext';
import { QUANTITY_PRESETS } from '../constants/deviationTemplates';
import { recordMaterial, getQuantityForArticle } from '../utils/smartDefaults';
import type { Article, OrderMaterial } from '../types';

export function MaterialLogScreen({ route, navigation }: any) {
  const styles = useThemedStyles(createMaterialLogStyles);
  const { orderId, articles } = route.params;
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  const { primaryProfile } = useResourceProfiles();
  const { token } = useAuth();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);
  const [quantity, setQuantity] = useState('1');
  const [qtyPrefill, setQtyPrefill] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [costCenter, setCostCenter] = useState('');
  const [projectCode, setProjectCode] = useState('');
  const [loggedItems, setLoggedItems] = useState<any[]>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const profileDefaultsApplied = useRef(false);
  const selectionTokenRef = useRef(0);

  useEffect(() => {
    if (primaryProfile && !profileDefaultsApplied.current) {
      profileDefaultsApplied.current = true;
      if (primaryProfile.defaultCostCenter) setCostCenter(primaryProfile.defaultCostCenter);
      if (primaryProfile.projectCode) setProjectCode(primaryProfile.projectCode);
    }
  }, [primaryProfile]);

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [search]);

  const { data: searchResults } = useQuery<any[]>({
    queryKey: ['/api/mobile/articles', debouncedSearch],
    queryFn: async () => {
      const url = new URL('/api/mobile/articles', getApiUrl());
      if (debouncedSearch) url.searchParams.set('search', debouncedSearch);
      const res = await fetch(url.toString());
      return res.json();
    },
    enabled: debouncedSearch.length > 0,
  });

  const { data: orderV2 } = useQuery<any>({
    queryKey: [`/api/mobile/v2/orders/${orderId}`],
    queryFn: async () => {
      try {
        return await apiRequest('GET', `/api/mobile/v2/orders/${orderId}`);
      } catch {
        return null;
      }
    },
    staleTime: 60000,
  });
  const isFrozen = orderV2?.frozen?.isFrozen === true;

  const { data: existingMaterials, refetch: refetchMaterials } = useQuery<OrderMaterial[]>({
    queryKey: ['/api/mobile/orders', orderId, 'materials'],
    queryFn: async () => {
      try {
        const data = await apiRequest('GET', `/api/mobile/orders/${orderId}/materials`, undefined, token);
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
    enabled: !!orderId,
  });

  const mutation = useMutation({
    mutationFn: (data: any) =>
      apiRequest('POST', `/api/mobile/orders/${orderId}/materials`, data),
    onSuccess: (data) => {
      setLoggedItems(prev => [...prev, data]);
      setSelectedArticle(null);
      setQuantity('1');
      setQtyPrefill(null);
      setNote('');
      setSearch('');
      triggerNotification(NotificationFeedbackType.Success);
      refetchMaterials();
    },
  });

  // Select an article and pre-fill the quantity from the driver's most recent
  // entry for that article, falling back to the order's expected quantity.
  function applyArticleSelection(article: Article, fallbackQty?: number) {
    const token = ++selectionTokenRef.current;
    setSelectedArticle(article);
    // Apply the fallback synchronously so the form is never left in a stale
    // state, then upgrade to a history default only if this is still the
    // latest selection (guards against a slow lookup overwriting a newer tap).
    setQuantity(String(fallbackQty ?? 1));
    setQtyPrefill(null);
    triggerSelection();
    (async () => {
      const recent = await getQuantityForArticle(article.id);
      if (token !== selectionTokenRef.current) return;
      if (recent != null) {
        setQuantity(String(recent));
        setQtyPrefill(recent);
      }
    })();
  }

  function handleLog() {
    if (!selectedArticle) return;
    const qty = parseInt(quantity) || 1;
    const body: any = {
      articleId: selectedArticle.id,
      articleName: selectedArticle.name,
      quantity: qty,
      unit: selectedArticle.unit,
      note,
    };
    if (costCenter) body.costCenter = costCenter;
    if (projectCode) body.projectCode = projectCode;
    // Record the entry so future logs can pre-fill the quantity from history.
    recordMaterial({
      articleId: selectedArticle.id,
      articleName: selectedArticle.name,
      quantity: qty,
      unit: selectedArticle.unit,
      note,
    }).catch(() => {});
    mutation.mutate(body);
  }

  const orderArticles = articles || [];
  const showResults = debouncedSearch.length > 0 && searchResults && searchResults.length > 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: headerHeight + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
      testID="screen-MaterialLog"
    >
      <ThemedText variant="heading" style={styles.title}>
        Materiallogg
      </ThemedText>

      {isFrozen ? (
        <View style={styles.frozenBanner} testID="banner-frozen-wo">
          <Feather name="lock" size={15} color={Colors.warning} />
          <ThemedText variant="caption" color={Colors.warning} style={{ flex: 1 }}>
            Fryst WO — material registreras men påverkar inte fakturasumman
          </ThemedText>
        </View>
      ) : null}

      {existingMaterials && existingMaterials.length > 0 ? (
        <>
          <ThemedText variant="label" style={styles.sectionLabel}>
            Tidigare loggat
          </ThemedText>
          <Card style={styles.previousMaterialsCard}>
            {existingMaterials.map((m) => (
              <View key={String(m.id)} style={styles.previousMaterialItem} testID={`row-material-${m.id}`}>
                <View style={styles.previousMaterialIcon}>
                  <Feather
                    name={m.source === 'legacy' ? 'archive' : 'check-circle'}
                    size={16}
                    color={m.source === 'legacy' ? Colors.textMuted : Colors.success}
                  />
                </View>
                <View style={styles.previousMaterialInfo}>
                  <ThemedText variant="body">
                    {m.articleName || m.name || `Artikel ${m.articleId ?? ''}`}
                  </ThemedText>
                  <ThemedText variant="caption" color={Colors.textSecondary}>
                    {m.quantity} {m.unit ?? ''}
                    {m.source === 'legacy' ? ' • Tidigare anteckning' : ''}
                  </ThemedText>
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {orderArticles.length > 0 ? (
        <>
          <ThemedText variant="label" style={styles.sectionLabel}>
            Förväntade artiklar
          </ThemedText>
          {orderArticles.map((article: Article) => (
            <Pressable
              key={article.id}
              style={[
                styles.articleItem,
                selectedArticle?.id === article.id ? styles.articleSelected : null,
              ]}
              onPress={() => applyArticleSelection(article, article.quantity)}
              testID={`button-article-${article.id}`}
            >
              <View style={styles.articleInfo}>
                <ThemedText variant="body">{article.name}</ThemedText>
                <ThemedText variant="caption">
                  {article.quantity} {article.unit} | {article.category}
                </ThemedText>
              </View>
              {selectedArticle?.id === article.id ? (
                <Feather name="check-circle" size={20} color={Colors.secondary} />
              ) : (
                <Feather name="plus-circle" size={20} color={Colors.textMuted} />
              )}
            </Pressable>
          ))}
        </>
      ) : null}

      <ThemedText variant="label" style={[styles.sectionLabel, { marginTop: Spacing.xl }]}>
        Sök artikel
      </ThemedText>
      <View style={styles.searchContainer}>
        <Feather name="search" size={18} color={Colors.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Sök artiklar..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
          testID="input-article-search"
        />
      </View>

      {showResults ? (
        <View style={styles.searchResults}>
          {searchResults.map((article: any) => (
            <Pressable
              key={article.id}
              style={styles.searchResultItem}
              onPress={() => {
                applyArticleSelection(article, article.quantity);
                setSearch('');
              }}
            >
              <ThemedText variant="body">{article.name}</ThemedText>
              <ThemedText variant="caption">{article.category}</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {selectedArticle ? (
        <Card style={styles.logForm}>
          <ThemedText variant="subheading">{selectedArticle.name}</ThemedText>
          <View style={styles.quantityRow}>
            <ThemedText variant="body">Antal:</ThemedText>
            <View style={styles.quantityControls}>
              <Pressable
                style={styles.quantityBtn}
                onPress={() => {
                  const n = Math.max(1, parseInt(quantity) - 1);
                  setQuantity(String(n));
                  setQtyPrefill(null);
                  triggerSelection();
                }}
              >
                <Feather name="minus" size={18} color={Colors.primary} />
              </Pressable>
              <TextInput
                style={styles.quantityInput}
                value={quantity}
                onChangeText={(t) => {
                  setQuantity(t);
                  setQtyPrefill(null);
                }}
                keyboardType="number-pad"
                testID="input-quantity"
              />
              <Pressable
                style={styles.quantityBtn}
                onPress={() => {
                  const n = parseInt(quantity) + 1;
                  setQuantity(String(n));
                  setQtyPrefill(null);
                  triggerSelection();
                }}
              >
                <Feather name="plus" size={18} color={Colors.primary} />
              </Pressable>
            </View>
          </View>
          {qtyPrefill != null ? (
            <View style={styles.qtyHint} testID="hint-qty-prefill">
              <Feather name="zap" size={12} color={Colors.secondary} />
              <ThemedText variant="caption" color={Colors.textSecondary}>
                Förifyllt från din senaste registrering: {qtyPrefill}
              </ThemedText>
            </View>
          ) : null}
          <View style={styles.qtyPresetRow}>
            <ThemedText variant="caption" color={Colors.textMuted}>Snabbval:</ThemedText>
            {QUANTITY_PRESETS.map(p => (
              <Pressable
                key={p}
                style={[styles.qtyPresetChip, parseInt(quantity) === p ? styles.qtyPresetChipActive : null]}
                onPress={() => {
                  setQuantity(String(p));
                  setQtyPrefill(null);
                  triggerSelection();
                }}
                testID={`button-qty-preset-${p}`}
              >
                <ThemedText
                  variant="caption"
                  color={parseInt(quantity) === p ? Colors.textInverse : Colors.primary}
                >
                  {p}
                </ThemedText>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.noteInput}
            placeholder="Notering (valfritt)"
            placeholderTextColor={Colors.textMuted}
            value={note}
            onChangeText={setNote}
            testID="input-material-note"
          />
          <View style={styles.profileFieldsRow}>
            <View style={styles.profileField}>
              <ThemedText variant="caption" color={Colors.textSecondary}>Kostnadsställe</ThemedText>
              <TextInput
                style={styles.profileFieldInput}
                placeholder="KS-..."
                placeholderTextColor={Colors.textMuted}
                value={costCenter}
                onChangeText={setCostCenter}
                testID="input-cost-center"
              />
            </View>
            <View style={styles.profileField}>
              <ThemedText variant="caption" color={Colors.textSecondary}>Projektkod</ThemedText>
              <TextInput
                style={styles.profileFieldInput}
                placeholder="PROJ-..."
                placeholderTextColor={Colors.textMuted}
                value={projectCode}
                onChangeText={setProjectCode}
                testID="input-project-code"
              />
            </View>
          </View>
          <Pressable style={styles.logButton} onPress={handleLog} testID="button-log-material">
            <Feather name="check" size={18} color={Colors.textInverse} />
            <ThemedText variant="body" color={Colors.textInverse}>
              Registrera
            </ThemedText>
          </Pressable>
        </Card>
      ) : null}

      {loggedItems.length > 0 ? (
        <>
          <ThemedText variant="label" style={[styles.sectionLabel, { marginTop: Spacing.xl }]}>
            Registrerat idag
          </ThemedText>
          {loggedItems.map((item, idx) => (
            <View key={idx} style={styles.loggedItem}>
              <Feather name="check-circle" size={16} color={Colors.success} />
              <ThemedText variant="body">{item.articleName}</ThemedText>
              <ThemedText variant="caption">
                {item.quantity} {item.unit}
              </ThemedText>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const createMaterialLogStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  title: {
    marginBottom: Spacing.xl,
  },
  frozenBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: 'rgba(255, 165, 0, 0.12)',
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    marginBottom: Spacing.md,
  },
  articleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  articleSelected: {
    borderColor: Colors.secondary,
    backgroundColor: Colors.successLight,
  },
  articleInfo: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.lg,
    height: 48,
    gap: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.md,
    fontFamily: 'Inter_400Regular',
    color: Colors.text,
  },
  searchResults: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginTop: Spacing.sm,
  },
  searchResultItem: {
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  logForm: {
    marginTop: Spacing.lg,
    gap: Spacing.md,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qtyHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  qtyPresetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  qtyPresetChip: {
    minWidth: 36,
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.infoLight,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  qtyPresetChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quantityBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.infoLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quantityInput: {
    width: 60,
    height: 40,
    textAlign: 'center',
    fontSize: FontSize.xl,
    fontFamily: 'Inter_600SemiBold',
    color: Colors.text,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.sm,
  },
  noteInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    fontSize: FontSize.md,
    fontFamily: 'Inter_400Regular',
    color: Colors.text,
  },
  profileFieldsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  profileField: {
    flex: 1,
    gap: 4,
  },
  profileFieldInput: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    fontSize: FontSize.md,
    fontFamily: 'Inter_400Regular',
    color: Colors.text,
  },
  logButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.secondary,
    height: 48,
    borderRadius: BorderRadius.md,
  },
  loggedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  previousMaterialsCard: {
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  previousMaterialItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  previousMaterialIcon: {
    width: 24,
    alignItems: 'center',
  },
  previousMaterialInfo: {
    flex: 1,
  },
});
