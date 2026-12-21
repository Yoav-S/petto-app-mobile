import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import AppTextInput from '@/components/ui/AppTextInput';
import { pickImageFromLibrary } from '@/services/imagePicker';
import { uploadImage } from '@/services/storage';
import { createLostFound, type LostFoundKind, type LostFoundPetType } from '@/services/lostFound';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { headerRowDirection } from '@/utils/rtl';

function parseSeen(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const seen = new Date(`${date}T${time}:00`);
  return Number.isNaN(seen.getTime()) ? null : seen;
}

export default function CreateLostFoundScreen() {
  const router = useRouter();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const { isRTL } = useLocale();
  const [kind, setKind] = useState<LostFoundKind>('lost');
  const [petType, setPetType] = useState<LostFoundPetType>('dog');
  const [photos, setPhotos] = useState<string[]>([]);
  const [petName, setPetName] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pending, setPending] = useState(false);

  const seen = parseSeen(date, time);
  const valid = useMemo(() => {
    if (!photos.length || !description.trim() || !place.trim() || !contactName.trim() || !contactPhone.trim()) {
      return false;
    }
    if (kind === 'lost' && !petName.trim()) return false;
    return Boolean(seen);
  }, [photos, description, place, contactName, contactPhone, kind, petName, seen]);

  async function addPhoto() {
    if (photos.length >= 5 || pending) return;
    const picked = await pickImageFromLibrary();
    if (!picked || picked === 'denied') return;
    setPending(true);
    try {
      const url = await uploadImage(picked.uri, 'lost-found', picked.mimeType);
      setPhotos((current) => [...current, url].slice(0, 5));
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  async function useMyLocation() {
    if (!requireOptionalNativeModule('ExpoLocation')) return;
    const Location = require('expo-location') as typeof import('expo-location');
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return;
    const position = await Location.getCurrentPositionAsync({});
    setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
    if (!place.trim()) {
      setPlace(`${position.coords.latitude.toFixed(5)}, ${position.coords.longitude.toFixed(5)}`);
    }
  }

  async function publish() {
    if (!valid || pending || !seen) return;
    setPending(true);
    try {
      const created = await createLostFound({
        kind,
        pet_type: petType,
        photos,
        pet_name: petName.trim(),
        description: description.trim(),
        place_label: place.trim(),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        seen_at: seen.toISOString(),
        contact_name: contactName.trim(),
        contact_phone: contactPhone.trim(),
      });
      router.replace(`/lost-found/${created.id}` as never);
    } catch (err) {
      toast.showError(getErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.screen}>
      <SettingsHeader title={t('lostFound.create')} rounded />
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <View style={[styles.segment, headerRowDirection(isRTL)]}>
          {(['lost', 'found'] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => setKind(item)}
              style={[styles.segmentItem, kind === item ? styles.segmentActive : null]}
            >
              <Text style={[styles.segmentText, kind === item ? styles.segmentTextActive : null]}>
                {t(`lostFound.filter_${item}`)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>{t('lostFound.type')}</Text>
        <View style={[styles.row, headerRowDirection(isRTL)]}>
          {(['dog', 'cat'] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => setPetType(item)}
              style={[styles.chip, petType === item ? styles.chipActive : null]}
            >
              <Text style={[styles.chipText, petType === item ? styles.chipTextActive : null]}>
                {t(`lostFound.${item}`)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>{t('lostFound.photos')}</Text>
        <Text style={styles.hint}>{t('lostFound.photos_hint')}</Text>
        <View style={[styles.photos, headerRowDirection(isRTL)]}>
          {photos.map((uri) => (
            <Pressable key={uri} onPress={() => setPhotos((current) => current.filter((item) => item !== uri))}>
              <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
            </Pressable>
          ))}
          {photos.length < 5 ? (
            <Pressable style={styles.addPhoto} onPress={() => void addPhoto()}>
              <Text style={styles.addPhotoText}>{t('lostFound.add_photo')}</Text>
            </Pressable>
          ) : null}
        </View>

        {kind === 'lost' ? (
          <AppTextInput
            value={petName}
            onChangeText={setPetName}
            placeholder={t('lostFound.pet_name')}
            style={styles.input}
          />
        ) : null}
        <AppTextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('lostFound.description')}
          style={[styles.input, styles.area]}
          multiline
        />
        <Text style={styles.label}>
          {kind === 'lost' ? t('lostFound.last_seen') : t('lostFound.found_at')}
        </Text>
        <AppTextInput
          value={place}
          onChangeText={setPlace}
          placeholder={t('lostFound.place')}
          style={styles.input}
        />
        <Pressable onPress={() => void useMyLocation()}>
          <Text style={styles.link}>{t('lostFound.use_location')}</Text>
        </Pressable>
        <Text style={styles.label}>
          {kind === 'lost' ? t('lostFound.when_lost') : t('lostFound.when_found')}
        </Text>
        <AppTextInput value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" style={styles.input} />
        <AppTextInput value={time} onChangeText={setTime} placeholder="HH:MM" style={styles.input} />
        <AppTextInput
          value={contactName}
          onChangeText={setContactName}
          placeholder={t('lostFound.contact_name')}
          style={styles.input}
        />
        <AppTextInput
          value={contactPhone}
          onChangeText={setContactPhone}
          placeholder={t('lostFound.contact_phone')}
          keyboardType="phone-pad"
          style={styles.input}
        />
      </ScrollView>
      <Pressable
        style={[styles.publish, !valid || pending ? styles.publishOff : null]}
        disabled={!valid || pending}
        onPress={() => void publish()}
      >
        <Text style={styles.publishText}>{t('lostFound.publish')}</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    form: { padding: 20, paddingBottom: 120, gap: 10 },
    segment: {
      backgroundColor: c.surface,
      borderRadius: 14,
      padding: 4,
    },
    segmentItem: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    segmentActive: { backgroundColor: c.brand },
    segmentText: { color: c.primaryText },
    segmentTextActive: { color: '#FFFFFF' },
    label: { marginTop: 8, color: c.primaryText, fontSize: 15 },
    hint: { color: c.secondaryText, fontSize: 13 },
    row: { gap: 8 },
    chip: {
      height: 36,
      paddingHorizontal: 14,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.brand },
    chipText: { color: c.primaryText },
    chipTextActive: { color: '#FFFFFF' },
    photos: { flexWrap: 'wrap', gap: 8 },
    thumb: { width: 72, height: 72, borderRadius: 12 },
    addPhoto: {
      width: 72,
      height: 72,
      borderRadius: 12,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 6,
    },
    addPhotoText: { color: c.secondaryText, fontSize: 11, textAlign: 'center' },
    input: {
      backgroundColor: c.surface,
      borderRadius: 14,
      paddingHorizontal: 14,
      minHeight: 48,
      color: c.primaryText,
    },
    area: { minHeight: 88, paddingTop: 12 },
    link: { color: c.brand, fontSize: 14 },
    publish: {
      position: 'absolute',
      left: 20,
      right: 20,
      bottom: 24,
      height: 48,
      borderRadius: 14,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    publishOff: { opacity: 0.45 },
    publishText: { color: '#FFFFFF', fontSize: 16 },
  });
