import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Ionicons } from '@expo/vector-icons';
import { ImagePlus, MapPin, Phone } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ThemeColors } from '@/constants/theme';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { useLocale } from '@/context/LocaleContext';
import AppTextInput from '@/components/ui/AppTextInput';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import BirthDatePickerSheet from '@/components/onboarding/BirthDatePickerSheet';
import TimePickerSheet from '@/components/pickers/TimePickerSheet';
import LostFoundMapPreview from '@/components/lost-found/LostFoundMapPreview';
import { pickImageFromLibrary } from '@/services/imagePicker';
import { uploadImage } from '@/services/storage';
import { createLostFound, type LostFoundKind, type LostFoundPetType } from '@/services/lostFound';
import { fetchAccount } from '@/services/auth';
import { describeGeoPoint, geoPlaceLabel, searchGeoPlaces, type GeoPlace } from '@/services/geo';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { headerRowDirection, textAlignStart, textEnd } from '@/utils/rtl';
import { useHeaderLayout } from '@/utils/headerLayout';
import {
  formatDisplayDate,
  formatDisplayTime,
  formatHourMinute,
  parseIsoDate,
  todayIsoDate,
} from '@/utils/calendar';

function parseSeen(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const seen = new Date(`${date}T${time}:00`);
  return Number.isNaN(seen.getTime()) ? null : seen;
}

function isDialablePhone(value: string): boolean {
  const text = value.trim().replace(/\s+/g, ' ');
  if (!text || text.length > 32 || !/^\+?[\d\s().-]+$/.test(text)) return false;
  if ((text.match(/\+/g) ?? []).length > 1 || (text.includes('+') && !text.startsWith('+'))) return false;
  const digits = text.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export default function CreateLostFoundScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const { isRTL } = useLocale();
  const insets = useSafeAreaInsets();
  const header = useHeaderLayout();
  const [kind, setKind] = useState<LostFoundKind>('lost');
  const [petType, setPetType] = useState<LostFoundPetType>('dog');
  const [photos, setPhotos] = useState<string[]>([]);
  const [petName, setPetName] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState('');
  const [resolvedPlace, setResolvedPlace] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [date, setDate] = useState(() => todayIsoDate());
  const [time, setTime] = useState(() => {
    const now = new Date();
    return formatHourMinute(now.getHours(), now.getMinutes());
  });
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [profilePhone, setProfilePhone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const searchId = useRef(0);
  const skipSearch = useRef(false);

  const seen = parseSeen(date, time);
  const valid = useMemo(() => {
    if (!photos.length || !description.trim() || !place.trim() || !contactName.trim() || !isDialablePhone(contactPhone)) {
      return false;
    }
    if (kind === 'lost' && !petName.trim()) return false;
    if (!seen) return false;
    return seen.getTime() <= Date.now() + 60_000;
  }, [photos, description, place, contactName, contactPhone, kind, petName, seen]);

  useEffect(() => {
    void fetchAccount()
      .then((profile) => {
        const phone = (profile.phone ?? '').trim();
        setProfilePhone(phone);
        if (phone) setContactPhone((current) => current || phone);
        const name = (profile.name ?? '').trim();
        if (name) setContactName((current) => current || name);
      })
      .catch(() => {
        setProfilePhone('');
      });
  }, []);

  useEffect(() => {
    const q = place.trim();
    if (skipSearch.current) {
      skipSearch.current = false;
      setSuggestions([]);
      return;
    }
    if (q.length < 3 || q === resolvedPlace) {
      setSuggestions([]);
      return;
    }
    const id = ++searchId.current;
    const handle = setTimeout(() => {
      setSearching(true);
      void searchGeoPlaces(q, coords)
        .then((page) => {
          if (id !== searchId.current) return;
          setSuggestions(page.items ?? []);
        })
        .catch(() => {
          if (id === searchId.current) setSuggestions([]);
        })
        .finally(() => {
          if (id === searchId.current) setSearching(false);
        });
    }, 400);
    return () => clearTimeout(handle);
  }, [place, resolvedPlace, coords]);

  function applyPlace(next: GeoPlace) {
    const label = geoPlaceLabel(next);
    skipSearch.current = true;
    setPlace(label);
    setResolvedPlace(label);
    setCoords({ latitude: next.latitude, longitude: next.longitude });
    setSuggestions([]);
  }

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

  async function fillFromPoint(latitude: number, longitude: number) {
    setCoords({ latitude, longitude });
    try {
      const out = await describeGeoPoint(latitude, longitude);
      const label = geoPlaceLabel(out.place);
      if (label) {
        skipSearch.current = true;
        setPlace(label);
        setResolvedPlace(label);
      } else if (!place.trim()) {
        setPlace(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
      }
    } catch {
      if (!place.trim()) setPlace(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
    }
  }

  async function useMyLocation() {
    if (!requireOptionalNativeModule('ExpoLocation')) {
      toast.showError(t('lostFound.location_denied'));
      return;
    }
    const Location = require('expo-location') as typeof import('expo-location');
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') {
      toast.showError(t('lostFound.location_denied'));
      return;
    }
    const position = await Location.getCurrentPositionAsync({});
    await fillFromPoint(position.coords.latitude, position.coords.longitude);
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

  const align = textAlignStart();

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: header.paddingTop }]}>
        <View style={[styles.headerRow, headerRowDirection(isRTL), { paddingHorizontal: header.paddingHorizontal }]}>
          <HeaderIconButton onPress={() => router.back()}>
            <Ionicons name="close" size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
          </HeaderIconButton>
          <Text style={styles.headerTitle}>{t('lostFound.create')}</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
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

          <View style={styles.card}>
            <Text style={[styles.cardTitle, align]}>{t('lostFound.type')}</Text>
            <View style={[styles.row, headerRowDirection(isRTL)]}>
              {(['dog', 'cat'] as const).map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setPetType(item)}
                  style={[styles.typeChip, petType === item ? styles.typeChipActive : null, headerRowDirection(isRTL)]}
                >
                  <Text style={styles.typeEmoji}>{item === 'dog' ? '🐕' : '🐈'}</Text>
                  <Text style={[styles.typeText, textAlignStart(), petType === item ? styles.typeTextActive : null]}>
                    {t(`lostFound.${item}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={[styles.cardTitle, align]}>{t('lostFound.photos')}</Text>
            <Pressable style={styles.upload} onPress={() => void addPhoto()} disabled={pending || photos.length >= 5}>
              {photos.length ? (
                <View style={[styles.photos, headerRowDirection(isRTL)]}>
                  {photos.map((uri) => (
                    <Pressable key={uri} onPress={() => setPhotos((current) => current.filter((item) => item !== uri))}>
                      <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
                    </Pressable>
                  ))}
                  {photos.length < 5 ? (
                    <View style={styles.addThumb}>
                      <ImagePlus size={20} color={colors.secondaryText} />
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={[styles.uploadEmpty, headerRowDirection(isRTL)]}>
                  <View style={styles.uploadIcon}>
                    <ImagePlus size={22} color={colors.secondaryText} />
                  </View>
                  <View style={styles.uploadCopy}>
                    <Text style={[styles.uploadTitle, align]}>{t('lostFound.photos_add')}</Text>
                    <Text style={[styles.uploadHint, align]}>{t('lostFound.photos_format')}</Text>
                  </View>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.card}>
            <AppTextInput
              value={petName}
              onChangeText={setPetName}
              placeholder={kind === 'lost' ? t('lostFound.pet_name') : t('lostFound.pet_name_optional')}
              style={[styles.plainInput, align]}
            />
            <View style={styles.divider} />
            <AppTextInput
              value={description}
              onChangeText={setDescription}
              placeholder={t('lostFound.description')}
              style={[styles.plainInput, styles.area, align]}
              multiline
            />
          </View>

          <View style={styles.card}>
            <Text style={[styles.cardTitle, align]}>
              {kind === 'lost' ? t('lostFound.last_seen') : t('lostFound.found_at')}
            </Text>
            {coords ? (
              <LostFoundMapPreview latitude={coords.latitude} longitude={coords.longitude} />
            ) : (
              <View style={styles.mapEmpty}>
                <Text style={[styles.mapEmptyText, align]}>{t('lostFound.map_empty')}</Text>
              </View>
            )}
            <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
              <MapPin size={18} color={colors.secondaryText} />
              <AppTextInput
                value={place}
                onChangeText={(value) => {
                  setPlace(value);
                  if (value.trim() !== resolvedPlace) setCoords(null);
                }}
                placeholder={t('lostFound.place')}
                style={[styles.placeInput, align]}
              />
            </View>
            {searching ? <ActivityIndicator color={colors.brand} /> : null}
            {suggestions.map((item) => (
              <Pressable key={`${item.latitude},${item.longitude},${item.label}`} onPress={() => applyPlace(item)}>
                <Text style={[styles.suggestion, align]}>{geoPlaceLabel(item)}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => void useMyLocation()}>
              <Text style={[styles.link, align]}>{t('lostFound.use_location')}</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={[styles.cardTitle, align]}>
              {kind === 'lost' ? t('lostFound.when_lost') : t('lostFound.when_found')}
            </Text>
            <Pressable style={[styles.whenRow, headerRowDirection(isRTL)]} onPress={() => setDateOpen(true)}>
              <Text style={[styles.whenLabel, align]}>{t('lostFound.date')}</Text>
              <Text style={[styles.whenValue, { textAlign: textEnd() }]}>{formatDisplayDate(date)}</Text>
            </Pressable>
            <View style={styles.divider} />
            <Pressable style={[styles.whenRow, headerRowDirection(isRTL)]} onPress={() => setTimeOpen(true)}>
              <Text style={[styles.whenLabel, align]}>{t('lostFound.time')}</Text>
              <Text style={[styles.whenValue, { textAlign: textEnd() }]}>{formatDisplayTime(time)}</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={[styles.cardTitle, align]}>{t('lostFound.contact')}</Text>
            {profilePhone === '' ? (
              <Text style={[styles.phoneHint, align]}>{t('lostFound.phone_required')}</Text>
            ) : null}
            <AppTextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder={t('lostFound.contact_name')}
              style={[styles.plainInput, align]}
            />
            <View style={styles.divider} />
            <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
              <Phone size={18} color={colors.secondaryText} />
              <AppTextInput
                value={contactPhone}
                onChangeText={setContactPhone}
                placeholder={t('lostFound.contact_phone')}
                keyboardType="phone-pad"
                style={[styles.placeInput, align]}
              />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          style={[styles.publish, !valid || pending ? styles.publishOff : null]}
          disabled={!valid || pending}
          onPress={() => void publish()}
        >
          <Text style={styles.publishText}>{t('lostFound.publish')}</Text>
        </Pressable>
      </View>

      <BirthDatePickerSheet
        visible={dateOpen}
        initialDate={parseIsoDate(date)}
        onClose={() => setDateOpen(false)}
        onConfirm={(iso) => {
          setDate(iso);
          setDateOpen(false);
        }}
        title={t('lostFound.date')}
      />
      <TimePickerSheet
        visible={timeOpen}
        value={time}
        minTime={date === todayIsoDate() ? formatHourMinute(new Date().getHours(), new Date().getMinutes()) : null}
        onClose={() => setTimeOpen(false)}
        onConfirm={(next) => {
          setTime(next);
          setTimeOpen(false);
        }}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    flex: { flex: 1 },
    header: {
      backgroundColor: c.surface,
      paddingBottom: 16,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    headerRow: { alignItems: 'center', minHeight: 44 },
    headerTitle: {
      flex: 1,
      textAlign: 'center',
      fontFamily: 'Rubik-Medium',
      fontSize: 18,
      lineHeight: 24,
      color: c.primaryText,
    },
    headerSpacer: { width: HEADER_ICON_BTN.size },
    form: { padding: 20, paddingBottom: 120, gap: 12 },
    segment: {
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 4,
    },
    segmentItem: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    segmentActive: { backgroundColor: c.brand },
    segmentText: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    segmentTextActive: { color: '#FFFFFF' },
    card: {
      backgroundColor: c.surface,
      borderRadius: 20,
      padding: 16,
      gap: 12,
    },
    cardTitle: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    row: { gap: 8 },
    typeChip: {
      height: 40,
      paddingHorizontal: 14,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: c.panel,
      gap: 6,
    },
    typeChipActive: { backgroundColor: c.brand },
    typeEmoji: { fontSize: 16 },
    typeText: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 14 },
    typeTextActive: { color: '#FFFFFF' },
    upload: {
      minHeight: 88,
      borderRadius: 16,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.border,
      padding: 12,
      justifyContent: 'center',
    },
    uploadEmpty: { alignItems: 'center', gap: 12 },
    uploadIcon: {
      width: 44,
      height: 44,
      borderRadius: 12,
      backgroundColor: c.panel,
      alignItems: 'center',
      justifyContent: 'center',
    },
    uploadCopy: { flex: 1, gap: 2 },
    uploadTitle: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 14 },
    uploadHint: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 12 },
    photos: { flexWrap: 'wrap', gap: 8 },
    thumb: { width: 64, height: 64, borderRadius: 12 },
    addThumb: {
      width: 64,
      height: 64,
      borderRadius: 12,
      backgroundColor: c.panel,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plainInput: {
      minHeight: 40,
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 15,
      padding: 0,
    },
    area: { minHeight: 72, textAlignVertical: 'top' },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
    mapEmpty: {
      height: 148,
      borderRadius: 16,
      backgroundColor: c.panel,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    mapEmptyText: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 13, textAlign: 'center' },
    placeRow: { alignItems: 'center', gap: 8 },
    placeInput: { flex: 1, minHeight: 40, color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 15, padding: 0 },
    suggestion: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 14, paddingVertical: 6 },
    link: { color: c.brand, fontFamily: 'Rubik-Medium', fontSize: 14 },
    phoneHint: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 13, lineHeight: 18 },
    whenRow: { alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
    whenLabel: { color: c.secondaryText, fontFamily: 'Rubik-Regular', fontSize: 15 },
    whenValue: { color: c.primaryText, fontFamily: 'Rubik-Medium', fontSize: 15 },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: 20,
      paddingTop: 8,
      backgroundColor: c.background,
    },
    publish: {
      height: PRIMARY_BUTTON.height,
      borderRadius: PRIMARY_BUTTON.borderRadius,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    publishOff: { backgroundColor: c.button.disabledBg },
    publishText: { color: '#FFFFFF', fontFamily: 'Rubik-Medium', fontSize: 16 },
  });
