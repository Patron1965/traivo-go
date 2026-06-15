import React, { useState, useCallback } from 'react';
import { View, StyleSheet, Pressable, Image, Platform, ActivityIndicator, ScrollView, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import { triggerNotification, NotificationFeedbackType } from '../lib/haptics';
import { Feather } from '@expo/vector-icons';
import { ThemedText } from '../components/ThemedText';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import { useThemedStyles } from '../context/BrandingContext';
import { apiRequest } from '../lib/query-client';
import { photoUploadQueue, PhotoTag } from '../utils/photoUploadQueue';

type PhotoStatus = 'compressing' | 'ready' | 'queued' | 'uploading' | 'uploaded' | 'failed';

type PhotoItem = {
  clientId: string;
  originalUri: string;
  compressedUri?: string;
  status: PhotoStatus;
  tag: PhotoTag | null;
  aiLoading?: boolean;
  aiReason?: string;
};

type ContextType = 'documentation' | 'inspection' | 'deviation';

const TAGS: { value: PhotoTag; label: string; icon: any }[] = [
  { value: 'fore', label: 'Före', icon: 'sunrise' },
  { value: 'under', label: 'Under', icon: 'activity' },
  { value: 'efter', label: 'Efter', icon: 'check-circle' },
  { value: 'avvikelse', label: 'Avvikelse', icon: 'alert-triangle' },
];

const SWIPE_THRESHOLD = 110;
const DELETE_REVEAL = 96;

const MAX_DIMENSION = 1600;
const COMPRESS_QUALITY = 0.6;

function makeClientId(): string {
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function CameraCaptureScreen({ route, navigation }: any) {
  const styles = useThemedStyles(createCameraCaptureStyles);
  const { orderId, contextType, contextLabel, photoSlot, taskRef } = route.params as {
    orderId: string | number;
    contextType?: ContextType;
    contextLabel?: string;
    photoSlot?: 'before' | 'after' | 'single';
    taskRef?: string | number;
  };
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(false);

  const activeCt = contextType as ContextType | undefined;

  const contextBannerColor: Record<ContextType, string> = {
    documentation: Colors.infoLight,
    inspection: Colors.primaryLight,
    deviation: '#FFF8E1',
  };
  const contextIcon: Record<ContextType, string> = {
    documentation: 'camera',
    inspection: 'clipboard',
    deviation: 'alert-triangle',
  };
  const contextIconColor: Record<ContextType, string> = {
    documentation: Colors.secondary,
    inspection: Colors.primary,
    deviation: Colors.warning,
  };

  function photoSlotLabel(slot?: string): string {
    if (slot === 'before') return ' — Före-bild';
    if (slot === 'after') return ' — Efter-bild';
    return '';
  }

  function defaultTag(): PhotoTag | null {
    if (contextType === 'deviation') return 'avvikelse';
    if (photoSlot === 'before') return 'fore';
    if (photoSlot === 'after') return 'efter';
    return null;
  }

  const updatePhoto = useCallback((clientId: string, patch: Partial<PhotoItem>) => {
    setPhotos(prev => prev.map(p => (p.clientId === clientId ? { ...p, ...patch } : p)));
  }, []);

  async function compress(uri: string): Promise<string> {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: MAX_DIMENSION } }],
      { compress: COMPRESS_QUALITY, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  }

  // Add captured/picked photos immediately as "compressing" placeholders, then
  // compress each in the background so rapid (burst) capture stays responsive.
  const addPhotos = useCallback((uris: string[]) => {
    const items: PhotoItem[] = uris.map(uri => ({
      clientId: makeClientId(),
      originalUri: uri,
      status: 'compressing',
      tag: defaultTag(),
    }));
    setPhotos(prev => [...prev, ...items]);
    setQueuedNotice(false);
    triggerNotification(NotificationFeedbackType.Success);
    items.forEach(item => {
      compress(item.originalUri)
        .then(cUri => updatePhoto(item.clientId, { compressedUri: cUri, status: 'ready' }))
        .catch(() => updatePhoto(item.clientId, { compressedUri: item.originalUri, status: 'ready' }));
    });
  }, [updatePhoto, contextType, photoSlot]);

  async function takePhoto(burst = false) {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Kamera nekad', 'Ge appen tillgång till kameran för att ta foton.');
      return;
    }
    // Burst: relaunch the camera after each shot until the user cancels.
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: false,
      });
      if (result.canceled || !result.assets?.[0]) break;
      addPhotos([result.assets[0].uri]);
      if (!burst) break;
    }
  }

  async function pickFromGallery() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Galleri nekat', 'Ge appen tillgång till bildbiblioteket för att välja foton.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: true,
    });
    if (!result.canceled && result.assets) {
      addPhotos(result.assets.map(a => a.uri));
    }
  }

  const removePhoto = useCallback(async (clientId: string) => {
    setPhotos(prev => prev.filter(p => p.clientId !== clientId));
    await photoUploadQueue.removePhoto(clientId);
  }, []);

  const selectTag = useCallback((clientId: string, tag: PhotoTag) => {
    updatePhoto(clientId, { tag, aiReason: undefined });
    triggerNotification(NotificationFeedbackType.Success);
  }, [updatePhoto]);

  const suggestTag = useCallback(async (item: PhotoItem) => {
    const uri = item.compressedUri ?? item.originalUri;
    if (!uri) return;
    updatePhoto(item.clientId, { aiLoading: true });
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      const res = await apiRequest('POST', '/api/mobile/ai/suggest-photo-tag', {
        image: base64,
        phaseHint: contextLabel || undefined,
      });
      const suggested = TAGS.find(t => t.value === res?.tag)?.value ?? null;
      updatePhoto(item.clientId, {
        tag: suggested ?? item.tag,
        aiReason: typeof res?.reason === 'string' ? res.reason : undefined,
        aiLoading: false,
      });
      triggerNotification(NotificationFeedbackType.Success);
    } catch {
      updatePhoto(item.clientId, { aiLoading: false });
      triggerNotification(NotificationFeedbackType.Error);
      Alert.alert('AI-tagg misslyckades', 'Kunde inte föreslå en tagg just nu. Välj manuellt.');
    }
  }, [updatePhoto, contextLabel]);

  async function saveAll() {
    const toSave = photos.filter(p => p.status === 'ready' || p.status === 'failed' || p.status === 'queued');
    if (toSave.length === 0) {
      navigation.goBack();
      return;
    }
    setIsSaving(true);
    setQueuedNotice(false);
    toSave.forEach(p => updatePhoto(p.clientId, { status: 'uploading' }));

    for (const p of toSave) {
      const uri = p.compressedUri ?? p.originalUri;
      try {
        await photoUploadQueue.enqueuePhoto({
          clientId: p.clientId,
          orderId: String(orderId),
          uri,
          taskRef: taskRef != null ? String(taskRef) : null,
          contextLabel: contextLabel ?? null,
          tag: p.tag,
        });
      } catch {
        updatePhoto(p.clientId, { status: 'failed' });
      }
    }

    const resultMap = await photoUploadQueue.processOutbox();
    setPhotos(prev => prev.map(p => {
      const r = resultMap.get(p.clientId);
      if (!r) return p;
      if (r === 'uploaded') return { ...p, status: 'uploaded' };
      if (r === 'queued') return { ...p, status: 'queued' };
      return { ...p, status: 'failed' };
    }));
    setIsSaving(false);

    const values = [...resultMap.values()];
    const anyFailed = values.some(v => v === 'failed');
    const anyQueued = values.some(v => v === 'queued');

    if (!anyFailed) {
      triggerNotification(NotificationFeedbackType.Success);
      if (anyQueued) {
        setQueuedNotice(true);
        setTimeout(() => navigation.goBack(), 1200);
      } else {
        setTimeout(() => navigation.goBack(), 400);
      }
    } else {
      triggerNotification(NotificationFeedbackType.Error);
    }
  }

  const saveableCount = photos.filter(p => p.status === 'ready' || p.status === 'failed' || p.status === 'queued').length;
  const compressingCount = photos.filter(p => p.status === 'compressing').length;
  const uploadedCount = photos.filter(p => p.status === 'uploaded').length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.xl, paddingBottom: insets.bottom + Spacing.xxl }}
      testID="screen-CameraCapture"
    >
      {activeCt && contextLabel ? (
        <View style={[styles.contextBanner, { backgroundColor: contextBannerColor[activeCt] }]}>
          <Feather name={contextIcon[activeCt] as any} size={16} color={contextIconColor[activeCt]} />
          <ThemedText variant="caption" color={contextIconColor[activeCt]} style={styles.contextText}>
            {contextLabel}{photoSlotLabel(photoSlot)}
          </ThemedText>
        </View>
      ) : null}

      <ThemedText variant="heading" style={styles.title}>Foton</ThemedText>
      <ThemedText variant="body" color={Colors.textSecondary} style={styles.subtitle}>
        {activeCt === 'inspection'
          ? 'Dokumentera kontrollpunkten med foto'
          : activeCt === 'deviation'
            ? 'Fotografera avvikelsen som bevis'
            : 'Ta bilder, tagga fasen och ladda upp'}
      </ThemedText>

      <View style={styles.captureRow}>
        <Pressable style={styles.captureButton} onPress={() => takePhoto(false)} testID="button-take-photo">
          <Feather name="camera" size={22} color={Colors.primary} />
          <ThemedText variant="caption" color={Colors.primary}>Ta foto</ThemedText>
        </Pressable>
        <Pressable style={styles.captureButton} onPress={() => takePhoto(true)} testID="button-burst-photo">
          <Feather name="layers" size={22} color={Colors.primary} />
          <ThemedText variant="caption" color={Colors.primary}>Seriefoto</ThemedText>
        </Pressable>
        <Pressable style={styles.captureButton} onPress={pickFromGallery} testID="button-pick-gallery">
          <Feather name="image" size={22} color={Colors.primary} />
          <ThemedText variant="caption" color={Colors.primary}>Välj bild</ThemedText>
        </Pressable>
      </View>

      {photos.length === 0 ? (
        <View style={styles.emptyState}>
          <Feather name="image" size={40} color={Colors.borderLight} />
          <ThemedText variant="caption" color={Colors.textSecondary} style={styles.emptyText}>
            Inga foton ännu. Svep ett foto åt vänster för att ta bort det.
          </ThemedText>
        </View>
      ) : null}

      <View style={styles.list}>
        {photos.map(photo => (
          <SwipeablePhotoRow
            key={photo.clientId}
            photo={photo}
            disabled={isSaving}
            onDelete={removePhoto}
            onSelectTag={selectTag}
            onSuggestAi={suggestTag}
          />
        ))}
      </View>

      {queuedNotice ? (
        <View style={styles.queuedBanner}>
          <Feather name="wifi-off" size={16} color={Colors.warning} />
          <ThemedText variant="caption" color={Colors.textSecondary} style={styles.queuedText}>
            Foton köade — laddas upp automatiskt när du är online igen.
          </ThemedText>
        </View>
      ) : null}

      {photos.length > 0 ? (
        <View style={styles.statusBar}>
          <ThemedText variant="caption" color={Colors.textSecondary}>
            {uploadedCount > 0 ? `${uploadedCount} uppladdade` : ''}
            {uploadedCount > 0 && saveableCount > 0 ? ' · ' : ''}
            {saveableCount > 0 ? `${saveableCount} att spara` : ''}
            {compressingCount > 0 ? `${(uploadedCount > 0 || saveableCount > 0) ? ' · ' : ''}${compressingCount} komprimeras` : ''}
          </ThemedText>
        </View>
      ) : null}

      {photos.length > 0 ? (
        <Pressable
          style={[styles.saveButton, (isSaving || saveableCount === 0) ? styles.saveButtonDisabled : null]}
          onPress={saveAll}
          disabled={isSaving || saveableCount === 0}
          testID="button-save-photos"
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <Feather name="upload-cloud" size={18} color={Colors.textInverse} />
          )}
          <ThemedText variant="body" color={Colors.textInverse}>
            {isSaving
              ? 'Laddar upp...'
              : saveableCount === 0
                ? 'Komprimerar...'
                : `Ladda upp ${saveableCount} foto${saveableCount > 1 ? 'n' : ''}`}
          </ThemedText>
        </Pressable>
      ) : null}

      {Platform.OS === 'web' ? (
        <View style={styles.webNote}>
          <Feather name="info" size={16} color={Colors.info} />
          <ThemedText variant="body" color={Colors.textSecondary}>
            Kör i Expo Go för full kamerafunktionalitet
          </ThemedText>
        </View>
      ) : null}
    </ScrollView>
  );
}

function SwipeablePhotoRow({
  photo,
  disabled,
  onDelete,
  onSelectTag,
  onSuggestAi,
}: {
  photo: PhotoItem;
  disabled?: boolean;
  onDelete: (clientId: string) => void;
  onSelectTag: (clientId: string, tag: PhotoTag) => void;
  onSuggestAi: (photo: PhotoItem) => void;
}) {
  const styles = useThemedStyles(createCameraCaptureStyles);
  const translateX = useSharedValue(0);
  const thumbUri = photo.compressedUri ?? photo.originalUri;
  const locked = photo.status === 'uploaded' || photo.status === 'uploading';

  const pan = Gesture.Pan()
    .activeOffsetX([-15, 15])
    .failOffsetY([-12, 12])
    .enabled(!disabled && !locked)
    .onUpdate(e => {
      if (e.translationX < 0) {
        translateX.value = Math.max(-DELETE_REVEAL * 1.8, e.translationX);
      }
    })
    .onEnd(e => {
      if (e.translationX < -SWIPE_THRESHOLD) {
        translateX.value = withTiming(-500, { duration: 200 });
        runOnJS(onDelete)(photo.clientId);
      } else {
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
      }
    });

  const animStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }));

  return (
    <View style={styles.rowWrapper}>
      <View style={styles.deleteBackground}>
        <Feather name="trash-2" size={20} color={Colors.textInverse} />
        <ThemedText variant="caption" color={Colors.textInverse}>Ta bort</ThemedText>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.row, animStyle]}>
          <View style={styles.thumbWrap}>
            <Image source={{ uri: thumbUri }} style={styles.thumb} />
            {photo.status === 'compressing' ? (
              <View style={styles.thumbOverlay}>
                <ActivityIndicator size="small" color={Colors.textInverse} />
              </View>
            ) : null}
            {!locked && !disabled ? (
              <Pressable
                style={styles.removeButton}
                onPress={() => onDelete(photo.clientId)}
                testID="button-remove-photo"
              >
                <Feather name="x" size={13} color={Colors.textInverse} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.rowBody}>
            <PhotoStatusLine status={photo.status} styles={styles} />

            <View style={styles.tagRow}>
              {TAGS.map(t => {
                const selected = photo.tag === t.value;
                return (
                  <Pressable
                    key={t.value}
                    style={[styles.tagChip, selected ? styles.tagChipSelected : null]}
                    onPress={() => onSelectTag(photo.clientId, t.value)}
                    disabled={locked || disabled}
                    testID={`tag-${t.value}`}
                  >
                    <Feather
                      name={t.icon}
                      size={11}
                      color={selected ? Colors.textInverse : Colors.textSecondary}
                    />
                    <ThemedText
                      variant="caption"
                      color={selected ? Colors.textInverse : Colors.textSecondary}
                      style={styles.tagLabel}
                    >
                      {t.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              style={styles.aiButton}
              onPress={() => onSuggestAi(photo)}
              disabled={photo.aiLoading || locked || disabled || photo.status === 'compressing'}
              testID="button-ai-tag"
            >
              {photo.aiLoading ? (
                <ActivityIndicator size="small" color={Colors.secondary} />
              ) : (
                <Feather name="zap" size={13} color={Colors.secondary} />
              )}
              <ThemedText variant="caption" color={Colors.secondary} style={styles.aiButtonText}>
                {photo.aiLoading ? 'Analyserar...' : 'Föreslå tagg (AI)'}
              </ThemedText>
            </Pressable>

            {photo.aiReason ? (
              <ThemedText variant="caption" color={Colors.textSecondary} style={styles.aiReason}>
                {photo.aiReason}
              </ThemedText>
            ) : null}
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function PhotoStatusLine({ status, styles }: { status: PhotoStatus; styles: any }) {
  switch (status) {
    case 'compressing':
      return <ThemedText variant="caption" color={Colors.textSecondary} style={styles.statusLine}>Komprimerar...</ThemedText>;
    case 'queued':
      return (
        <View style={styles.statusLineRow}>
          <Feather name="clock" size={12} color={Colors.warning} />
          <ThemedText variant="caption" color={Colors.warning} style={styles.statusLine}>Köad (offline)</ThemedText>
        </View>
      );
    case 'uploading':
      return (
        <View style={styles.statusLineRow}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <ThemedText variant="caption" color={Colors.primary} style={styles.statusLine}>Laddar upp...</ThemedText>
        </View>
      );
    case 'uploaded':
      return (
        <View style={styles.statusLineRow}>
          <Feather name="check-circle" size={12} color="#2ECC71" />
          <ThemedText variant="caption" color="#2ECC71" style={styles.statusLine}>Uppladdad</ThemedText>
        </View>
      );
    case 'failed':
      return (
        <View style={styles.statusLineRow}>
          <Feather name="alert-circle" size={12} color={Colors.danger} />
          <ThemedText variant="caption" color={Colors.danger} style={styles.statusLine}>Misslyckades — försök igen</ThemedText>
        </View>
      );
    default:
      return <ThemedText variant="caption" color={Colors.textSecondary} style={styles.statusLine}>Klar att ladda upp</ThemedText>;
  }
}

const createCameraCaptureStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.lg,
  },
  contextBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  contextText: {
    fontWeight: '600',
  },
  title: {
    marginBottom: Spacing.xs,
  },
  subtitle: {
    marginBottom: Spacing.lg,
  },
  captureRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  captureButton: {
    flex: 1,
    height: 72,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surface,
    borderWidth: 2,
    borderColor: Colors.borderLight,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    gap: Spacing.sm,
  },
  emptyText: {
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
  },
  list: {
    gap: Spacing.md,
  },
  rowWrapper: {
    position: 'relative',
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  deleteBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: Spacing.xs,
    paddingRight: Spacing.lg,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.md,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  thumbWrap: {
    position: 'relative',
    width: 88,
    height: 88,
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
  },
  thumb: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.borderLight,
  },
  thumbOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButton: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rowBody: {
    flex: 1,
    gap: Spacing.xs,
  },
  statusLine: {
    fontWeight: '600',
  },
  statusLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  tagChipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  tagLabel: {
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    alignSelf: 'flex-start',
    paddingVertical: 2,
  },
  aiButtonText: {
    fontWeight: '600',
  },
  aiReason: {
    fontStyle: 'italic',
  },
  queuedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    backgroundColor: '#FFF8E1',
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  queuedText: {
    flex: 1,
  },
  statusBar: {
    marginTop: Spacing.md,
    alignItems: 'center',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.secondary,
    height: 48,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.lg,
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  webNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.xl,
    backgroundColor: Colors.infoLight,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
  },
});
