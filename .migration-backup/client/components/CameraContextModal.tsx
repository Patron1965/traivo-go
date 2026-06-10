import React, { useState } from 'react';
import {
  Modal,
  View,
  Pressable,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect, Circle, Polyline, Line } from 'react-native-svg';
import { ThemedText } from './ThemedText';
import { Colors, Spacing, BorderRadius, FontSize, Shadows } from '../constants/theme';
import {
  INSPECTION_CATEGORIES,
  DEVIATION_CATEGORIES,
  type DeviationCategory,
} from '../types';

export type PhotoContext =
  | { type: 'documentation' }
  | { type: 'inspection'; categoryKey: string; categoryLabel: string; photoSlot?: 'before' | 'after' | 'single' }
  | { type: 'deviation'; categoryKey: DeviationCategory; categoryLabel: string };

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (ctx: PhotoContext) => void;
}

type Step = 'type' | 'inspection_pick' | 'deviation_pick';

function IconCamera() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
      <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" stroke={Colors.secondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx="12" cy="13" r="4" stroke={Colors.secondary} strokeWidth={2} />
    </Svg>
  );
}

function IconClipboard() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
      <Rect x="9" y="2" width="6" height="4" rx="1" ry="1" stroke={Colors.primary} strokeWidth={2} />
      <Path d="M9 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2h-3" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
      <Line x1="9" y1="12" x2="15" y2="12" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
      <Line x1="9" y1="16" x2="13" y2="16" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function IconAlert() {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
      <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke={Colors.warning} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Line x1="12" y1="9" x2="12" y2="13" stroke={Colors.warning} strokeWidth={2} strokeLinecap="round" />
      <Line x1="12" y1="17" x2="12.01" y2="17" stroke={Colors.warning} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function IconChevronRight() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Polyline points="9 18 15 12 9 6" stroke={Colors.textSecondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function IconBack() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Polyline points="15 18 9 12 15 6" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function INSPECTION_ICON_MAP(): Record<string, React.ReactNode> {
  return {
    access: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Rect x="3" y="11" width="18" height="11" rx="2" ry="2" stroke={Colors.primary} strokeWidth={2} />
        <Path d="M7 11V7a5 5 0 0 1 10 0v4" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    ),
    container: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" stroke={Colors.primary} strokeWidth={2} />
      </Svg>
    ),
    environment: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="5" stroke={Colors.primary} strokeWidth={2} />
        <Line x1="12" y1="1" x2="12" y2="3" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
        <Line x1="12" y1="21" x2="12" y2="23" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
        <Line x1="4.22" y1="4.22" x2="5.64" y2="5.64" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
        <Line x1="18.36" y1="18.36" x2="19.78" y2="19.78" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
        <Line x1="1" y1="12" x2="3" y2="12" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
        <Line x1="21" y1="12" x2="23" y2="12" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    ),
    safety: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    ),
    cleanliness: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" stroke={Colors.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    ),
    other: (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="12" r="1" fill={Colors.primary} />
        <Circle cx="19" cy="12" r="1" fill={Colors.primary} />
        <Circle cx="5" cy="12" r="1" fill={Colors.primary} />
      </Svg>
    ),
  };
}

export function CameraContextModal({ visible, onClose, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('type');
  const icons = INSPECTION_ICON_MAP();

  function reset() {
    setStep('type');
  }

  function handleClose() {
    reset();
    onClose();
  }

  function handleSelect(ctx: PhotoContext) {
    reset();
    onSelect(ctx);
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={handleClose} />

      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, Spacing.lg) }]}>
        <View style={styles.handle} />

        {step === 'type' ? (
          <>
            <ThemedText variant="heading" style={styles.title}>
              Vad ska du fotografera?
            </ThemedText>
            <ThemedText variant="body" color={Colors.textSecondary} style={styles.subtitle}>
              Välj typ så kopplas fotot rätt
            </ThemedText>

            <Pressable
              style={styles.typeCard}
              onPress={() => setStep('inspection_pick')}
              testID="button-ctx-inspection"
            >
              <View style={[styles.typeIcon, { backgroundColor: Colors.primaryLight }]}>
                <IconClipboard />
              </View>
              <View style={styles.typeText}>
                <ThemedText variant="subheading">Besiktning</ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Före/efter-bild kopplad till kontrollpunkt
                </ThemedText>
              </View>
              <IconChevronRight />
            </Pressable>

            <Pressable
              style={styles.typeCard}
              onPress={() => setStep('deviation_pick')}
              testID="button-ctx-deviation"
            >
              <View style={[styles.typeIcon, { backgroundColor: '#FFF8E1' }]}>
                <IconAlert />
              </View>
              <View style={styles.typeText}>
                <ThemedText variant="subheading">Avvikelse</ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Dokumentera problem eller skada
                </ThemedText>
              </View>
              <IconChevronRight />
            </Pressable>

            <Pressable
              style={styles.typeCard}
              onPress={() => handleSelect({ type: 'documentation' })}
              testID="button-ctx-documentation"
            >
              <View style={[styles.typeIcon, { backgroundColor: '#E8F5E9' }]}>
                <IconCamera />
              </View>
              <View style={styles.typeText}>
                <ThemedText variant="subheading">Dokumentation</ThemedText>
                <ThemedText variant="caption" color={Colors.textSecondary}>
                  Allmänt foto kopplat till uppdraget
                </ThemedText>
              </View>
              <IconChevronRight />
            </Pressable>
          </>
        ) : step === 'inspection_pick' ? (
          <>
            <View style={styles.stepHeader}>
              <Pressable onPress={() => setStep('type')} style={styles.backButton} testID="button-ctx-back">
                <IconBack />
              </Pressable>
              <ThemedText variant="heading" style={styles.title}>
                Välj kontrollpunkt
              </ThemedText>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {INSPECTION_CATEGORIES.map(cat => (
                <View key={cat.key}>
                  {cat.photoType === 'before_after' ? (
                    <>
                      <Pressable
                        style={styles.itemRow}
                        onPress={() =>
                          handleSelect({
                            type: 'inspection',
                            categoryKey: cat.key,
                            categoryLabel: cat.label,
                            photoSlot: 'before',
                          })
                        }
                        testID={`button-insp-${cat.key}-before`}
                      >
                        <View style={styles.itemIcon}>{icons[cat.key]}</View>
                        <View style={styles.itemText}>
                          <ThemedText variant="body">{cat.label}</ThemedText>
                          <ThemedText variant="caption" color={Colors.textSecondary}>
                            Före-bild
                          </ThemedText>
                        </View>
                        {cat.photoRequired ? (
                          <View style={styles.requiredBadge}>
                            <ThemedText variant="caption" color={Colors.textInverse} style={styles.requiredText}>
                              Krav
                            </ThemedText>
                          </View>
                        ) : null}
                        <IconChevronRight />
                      </Pressable>

                      <Pressable
                        style={styles.itemRow}
                        onPress={() =>
                          handleSelect({
                            type: 'inspection',
                            categoryKey: cat.key,
                            categoryLabel: cat.label,
                            photoSlot: 'after',
                          })
                        }
                        testID={`button-insp-${cat.key}-after`}
                      >
                        <View style={styles.itemIcon}>{icons[cat.key]}</View>
                        <View style={styles.itemText}>
                          <ThemedText variant="body">{cat.label}</ThemedText>
                          <ThemedText variant="caption" color={Colors.textSecondary}>
                            Efter-bild
                          </ThemedText>
                        </View>
                        <IconChevronRight />
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      style={styles.itemRow}
                      onPress={() =>
                        handleSelect({
                          type: 'inspection',
                          categoryKey: cat.key,
                          categoryLabel: cat.label,
                          photoSlot: 'single',
                        })
                      }
                      testID={`button-insp-${cat.key}`}
                    >
                      <View style={styles.itemIcon}>{icons[cat.key]}</View>
                      <View style={styles.itemText}>
                        <ThemedText variant="body">{cat.label}</ThemedText>
                        <ThemedText variant="caption" color={Colors.textSecondary}>
                          Foto
                        </ThemedText>
                      </View>
                      {cat.photoRequired ? (
                        <View style={styles.requiredBadge}>
                          <ThemedText variant="caption" color={Colors.textInverse} style={styles.requiredText}>
                            Krav
                          </ThemedText>
                        </View>
                      ) : null}
                      <IconChevronRight />
                    </Pressable>
                  )}
                </View>
              ))}
            </ScrollView>
          </>
        ) : (
          <>
            <View style={styles.stepHeader}>
              <Pressable onPress={() => setStep('type')} style={styles.backButton} testID="button-ctx-back-dev">
                <IconBack />
              </Pressable>
              <ThemedText variant="heading" style={styles.title}>
                Välj avvikelsekategori
              </ThemedText>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {(Object.entries(DEVIATION_CATEGORIES) as [DeviationCategory, string][]).map(
                ([key, label]) => (
                  <Pressable
                    key={key}
                    style={styles.itemRow}
                    onPress={() =>
                      handleSelect({
                        type: 'deviation',
                        categoryKey: key,
                        categoryLabel: label,
                      })
                    }
                    testID={`button-dev-${key}`}
                  >
                    <View style={[styles.itemIcon, { backgroundColor: '#FFF8E1' }]}>
                      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                        <Path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" stroke={Colors.warning} strokeWidth={2} />
                        <Line x1="12" y1="9" x2="12" y2="13" stroke={Colors.warning} strokeWidth={2} strokeLinecap="round" />
                        <Line x1="12" y1="17" x2="12.01" y2="17" stroke={Colors.warning} strokeWidth={2} strokeLinecap="round" />
                      </Svg>
                    </View>
                    <View style={styles.itemText}>
                      <ThemedText variant="body">{label}</ThemedText>
                    </View>
                    <IconChevronRight />
                  </Pressable>
                ),
              )}
            </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    maxHeight: '80%',
    ...Shadows.lg,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderLight,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  title: {
    flex: 1,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    marginBottom: Spacing.lg,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  backButton: {
    padding: Spacing.xs,
  },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  typeIcon: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeText: {
    flex: 1,
    gap: 2,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: Spacing.md,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    flex: 1,
    gap: 2,
  },
  requiredBadge: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  requiredText: {
    fontSize: 10,
  },
});
