import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { useLocale, useT } from '@/context/LocaleContext';
import AppTextInput from '@/components/ui/AppTextInput';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import StartLabel from '@/components/ui/StartLabel';
import BirthDatePickerSheet from '@/components/onboarding/BirthDatePickerSheet';
import TimePickerSheet from '@/components/pickers/TimePickerSheet';
import LostFoundMapPreview from '@/components/lost-found/LostFoundMapPreview';
import { pickImagesFromLibrary } from '@/services/imagePicker';
import { uploadLostFoundImage } from '@/services/storage';
import {
  createLostFound,
  type LostFoundCollar,
  type LostFoundKind,
  type LostFoundPetType,
} from '@/services/lostFound';
import { fetchAccount } from '@/services/auth';
import { describeGeoPoint, geoPlaceLabel, searchGeoPlaces, type GeoPlace } from '@/services/geo';
import { getErrorMessage } from '@/services/errors';
import { headerRowDirection, inputStart, ltrLock, stretchTextStart, textEnd } from '@/utils/rtl';
import { useHeaderLayout } from '@/utils/headerLayout';
import { useKeyboardAwareScroll } from '@/hooks/useKeyboardAwareScroll';
import {
  KEYBOARD_DONE_BAR_HEIGHT,
  useKeyboardOpen,
  useKeyboardWindowResized,
} from '@/components/ui/keyboardUtils';
import {
  formatDisplayDate,
  formatDisplayTime,
  formatHourMinute,
  parseIsoDate,
  todayIsoDate,
} from '@/utils/calendar';

type FoundWhen = 'just_now' | 'hours_1_3' | 'hours_3_6' | 'today' | 'yesterday' | 'earlier';

const FOUND_WHEN: FoundWhen[] = ['just_now', 'hours_1_3', 'hours_3_6', 'today', 'yesterday', 'earlier'];
const COLLARS: LostFoundCollar[] = ['yes', 'no', 'unknown'];

function parseSeen(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const seen = new Date(`${date}T${time}:00`);
  return Number.isNaN(seen.getTime()) ? null : seen;
}

function foundSeenAt(bucket: FoundWhen, date: string, time: string): Date | null {
  const now = new Date();
  if (bucket === 'just_now') return now;
  if (bucket === 'hours_1_3') return new Date(now.getTime() - 2 * 60 * 60 * 1000);
  if (bucket === 'hours_3_6') return new Date(now.getTime() - 4.5 * 60 * 60 * 1000);
  if (bucket === 'today') return now;
  if (bucket === 'yesterday') return new Date(now.getTime() - 24 * 60 * 60 * 1000);
  return parseSeen(date, time);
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
  const t = useT();
  const insets = useSafeAreaInsets();
  const header = useHeaderLayout();
  const keyboardOpen = useKeyboardOpen();
  const windowResized = useKeyboardWindowResized();
  const {
    scrollRef,
    keyboardOffset,
    onScroll,
    onInputFocus,
  } = useKeyboardAwareScroll(120);
  const keyboardRoom =
    keyboardOffset <= 0
      ? 0
      : Platform.OS === 'android' && windowResized
        ? KEYBOARD_DONE_BAR_HEIGHT
        : keyboardOffset + KEYBOARD_DONE_BAR_HEIGHT;
  const [kind, setKind] = useState<LostFoundKind>('lost');
  const [petType, setPetType] = useState<LostFoundPetType>('dog');
  const [photos, setPhotos] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [place, setPlace] = useState('');
  const [resolvedPlace, setResolvedPlace] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [collar, setCollar] = useState<LostFoundCollar | null>(null);
  const [date, setDate] = useState(() => todayIsoDate());
  const [time, setTime] = useState(() => {
    const now = new Date();
    return formatHourMinute(now.getHours(), now.getMinutes());
  });
  const [foundWhen, setFoundWhen] = useState<FoundWhen>('just_now');
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [profilePhone, setProfilePhone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const searchId = useRef(0);
  const skipSearch = useRef(false);
  const describeRef = useRef<TextInput>(null);

  const seen = kind === 'lost' ? parseSeen(date, time) : foundSeenAt(foundWhen, date, time);
  const valid = useMemo(() => {
    if (!photos.length || !title.trim() || !description.trim() || !place.trim()) return false;
    if (!contactName.trim() || !isDialablePhone(contactPhone) || !collar) return false;
    if (!seen) return false;
    return seen.getTime() <= Date.now() + 60_000;
  }, [photos, title, description, place, contactName, contactPhone, collar, seen]);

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
    const picked = await pickImagesFromLibrary(5 - photos.length);
    if (picked === 'denied') {
      toast.showError(t('lostFound.photos_denied'));
      return;
    }
    if (!picked?.length) return;
    setPending(true);
    try {
      for (const item of picked) {
        const url = await uploadLostFoundImage(item.uri);
        setPhotos((current) => (current.includes(url) ? current : [...current, url].slice(0, 5)));
      }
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
    if (!valid || pending || !seen || !collar) return;
    setPending(true);
    try {
      const created = await createLostFound({
        kind,
        pet_type: petType,
        photos,
        pet_name: title.trim(),
        title: title.trim(),
        description: description.trim(),
        place_label: place.trim(),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        seen_at: seen.toISOString(),
        collar,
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

  const locationBlock = (
    <View style={styles.card}>
      <StartLabel style={styles.cardTitle}>
        {kind === 'lost' ? t('lostFound.last_seen') : t('lostFound.found_at')}
      </StartLabel>
      {coords ? (
        <LostFoundMapPreview latitude={coords.latitude} longitude={coords.longitude} />
      ) : (
        <Pressable style={styles.mapEmpty} onPress={() => void useMyLocation()}>
          <Text style={styles.mapEmptyText}>{t('lostFound.map_empty')}</Text>
        </Pressable>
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
          style={[styles.placeInput, inputStart()]}
          onFocus={onInputFocus}
        />
      </View>
      {searching ? <ActivityIndicator color={colors.brand} /> : null}
      {suggestions.map((item) => (
        <Pressable key={`${item.latitude},${item.longitude},${item.label}`} onPress={() => applyPlace(item)}>
          <Text style={[styles.suggestion, inputStart()]}>{geoPlaceLabel(item)}</Text>
        </Pressable>
      ))}
      <Pressable onPress={() => void useMyLocation()}>
        <StartLabel style={styles.link}>{t('lostFound.use_location')}</StartLabel>
      </Pressable>
    </View>
  );

  const whenBlock =
    kind === 'lost' || foundWhen === 'earlier' ? (
      <View style={styles.card}>
        {kind === 'lost' ? (
          <StartLabel style={styles.cardTitle}>{t('lostFound.when_lost')}</StartLabel>
        ) : null}
        <Pressable style={[styles.whenRow, headerRowDirection(isRTL)]} onPress={() => setDateOpen(true)}>
          <Text style={styles.whenLabel}>{t('lostFound.date')}</Text>
          <Text style={[styles.whenValue, { textAlign: textEnd() }]}>{formatDisplayDate(date)}</Text>
        </Pressable>
        <View style={styles.divider} />
        <Pressable style={[styles.whenRow, headerRowDirection(isRTL)]} onPress={() => setTimeOpen(true)}>
          <Text style={styles.whenLabel}>{t('lostFound.time')}</Text>
          <Text style={[styles.whenValue, { textAlign: textEnd() }]}>{formatDisplayTime(time)}</Text>
        </Pressable>
      </View>
    ) : null;

  const titleBlock = (
    <View style={styles.titleField}>
      <AppTextInput
        value={title}
        onChangeText={setTitle}
        placeholder={t('lostFound.title_field')}
        placeholderTextColor={colors.secondaryText}
        style={[styles.titleInput, inputStart()]}
        onFocus={onInputFocus}
      />
    </View>
  );

  const describePlaceholder =
    kind === 'lost' ? t('lostFound.description') : t('lostFound.found_description');

  const descriptionBlock = (
    <Pressable style={styles.describeField} onPress={() => describeRef.current?.focus()}>
      <StartLabel style={styles.describeLabel}>
        {kind === 'lost' ? t('lostFound.describe_pet') : t('lostFound.additional_details')}
      </StartLabel>
      <View style={styles.describeInputWrap}>
        {description ? null : (
          <Text pointerEvents="none" style={[styles.describePlaceholder, stretchTextStart()]}>
            {describePlaceholder}
          </Text>
        )}
        <AppTextInput
          ref={describeRef}
          value={description}
          onChangeText={setDescription}
          placeholder=""
          style={[styles.describeInput, inputStart(), description ? null : styles.describeInputEmpty]}
          onFocus={onInputFocus}
        />
      </View>
    </Pressable>
  );

  return (
    <View style={[styles.screen, ltrLock()]}>
      <View style={[styles.header, { paddingTop: header.paddingTop }]}>
        <View style={[styles.headerRow, headerRowDirection(isRTL), { paddingHorizontal: header.paddingHorizontal }]}>
          <HeaderIconButton onPress={() => router.back()}>
            <Ionicons name="close" size={HEADER_ICON_BTN.iconSize} color={colors.primaryText} />
          </HeaderIconButton>
          <Text style={styles.headerTitle}>{t('lostFound.create')}</Text>
          <View style={styles.headerSpacer} />
        </View>
      </View>

      <View style={styles.flex}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.form, { paddingBottom: 120 + keyboardRoom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onScroll={onScroll}
          scrollEventThrottle={16}
        >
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
            <StartLabel style={styles.cardTitle}>
              {kind === 'lost' ? t('lostFound.looking_for') : t('lostFound.animal_found')}
            </StartLabel>
            <View style={[styles.row, headerRowDirection(isRTL)]}>
              {(['dog', 'cat'] as const).map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setPetType(item)}
                  style={[styles.typeChip, petType === item ? styles.typeChipActive : null, headerRowDirection(isRTL)]}
                >
                  <Text style={styles.typeEmoji}>{item === 'dog' ? '🐕' : '🐈'}</Text>
                  <Text style={[styles.typeText, petType === item ? styles.typeTextActive : null]}>
                    {t(`lostFound.${item}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>{t('lostFound.photos')}</StartLabel>
            {photos.length ? (
              <View style={[styles.photos, headerRowDirection(isRTL)]}>
                {photos.map((uri) => (
                  <Pressable key={uri} onPress={() => setPhotos((current) => current.filter((item) => item !== uri))}>
                    <Image source={{ uri }} style={styles.thumb} contentFit="cover" />
                  </Pressable>
                ))}
                {photos.length < 5 ? (
                  <Pressable style={styles.addThumb} onPress={() => void addPhoto()} disabled={pending}>
                    <ImagePlus size={20} color={colors.secondaryText} />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Pressable style={styles.upload} onPress={() => void addPhoto()} disabled={pending}>
                <View style={[styles.uploadEmpty, headerRowDirection(isRTL)]}>
                  <View style={styles.uploadIcon}>
                    <ImagePlus size={22} color={colors.secondaryText} />
                  </View>
                  <View style={styles.uploadCopy}>
                    <Text style={[styles.uploadTitle, inputStart()]}>{t('lostFound.photos_add')}</Text>
                    <Text style={[styles.uploadHint, inputStart()]}>{t('lostFound.photos_format')}</Text>
                  </View>
                </View>
              </Pressable>
            )}
          </View>

          {kind === 'lost' ? (
            <>
              {titleBlock}
              {descriptionBlock}
              {locationBlock}
            </>
          ) : (
            <>
              {locationBlock}
              <View style={styles.card}>
                <StartLabel style={styles.cardTitle}>{t('lostFound.when_found')}</StartLabel>
                <View style={[styles.row, styles.wrap, headerRowDirection(isRTL)]}>
                  {FOUND_WHEN.map((item) => (
                    <Pressable
                      key={item}
                      onPress={() => setFoundWhen(item)}
                      style={[styles.whenChip, foundWhen === item ? styles.whenChipActive : null]}
                    >
                      <Text style={[styles.whenChipText, foundWhen === item ? styles.whenChipTextActive : null]}>
                        {t(`lostFound.found_${item}`)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {whenBlock}
            </>
          )}

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>{t('lostFound.collar')}</StartLabel>
            <View style={[styles.row, headerRowDirection(isRTL)]}>
              {COLLARS.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setCollar(item)}
                  style={[styles.whenChip, collar === item ? styles.whenChipActive : null]}
                >
                  <Text style={[styles.whenChipText, collar === item ? styles.whenChipTextActive : null]}>
                    {t(`lostFound.collar_${item}`)}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {kind === 'lost' ? whenBlock : null}
          {kind === 'found' ? (
            <>
              {titleBlock}
              {descriptionBlock}
            </>
          ) : null}

          <View style={styles.card}>
            <StartLabel style={styles.cardTitle}>{t('lostFound.contact')}</StartLabel>
            {profilePhone === '' ? (
              <StartLabel style={styles.phoneHint}>{t('lostFound.phone_required')}</StartLabel>
            ) : null}
            <AppTextInput
              value={contactName}
              onChangeText={setContactName}
              placeholder={kind === 'found' ? t('lostFound.your_name') : t('lostFound.contact_name')}
              style={[styles.plainInput, inputStart()]}
              onFocus={onInputFocus}
            />
            <View style={styles.divider} />
            <View style={[styles.placeRow, headerRowDirection(isRTL)]}>
              <Phone size={18} color={colors.secondaryText} />
              <AppTextInput
                value={contactPhone}
                onChangeText={setContactPhone}
                placeholder={t('lostFound.contact_phone')}
                keyboardType="phone-pad"
                style={[styles.placeInput, inputStart()]}
                onFocus={onInputFocus}
              />
            </View>
          </View>
        </ScrollView>
      </View>

      {keyboardOpen ? null : (
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable
          style={[styles.publish, !valid || pending ? styles.publishOff : null]}
          disabled={!valid || pending}
          onPress={() => void publish()}
        >
          <Text style={styles.publishText}>{t('lostFound.publish')}</Text>
        </Pressable>
      </View>
      )}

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
        minTime={null}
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
    titleField: {
      height: 48,
      borderRadius: 12,
      paddingHorizontal: 16,
      justifyContent: 'center',
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0x0a / 255,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px 0px #2D2D2A0A',
      elevation: 2,
    },
    titleInput: {
      height: 20,
      padding: 0,
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
    },
    describeField: {
      height: 126,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 14,
      gap: 6,
      backgroundColor: c.surface,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0x0a / 255,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px 0px #2D2D2A0A',
      elevation: 2,
    },
    describeLabel: {
      color: c.primaryText,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
    },
    describeInputWrap: {
      flex: 1,
      minHeight: 72,
    },
    describePlaceholder: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      color: c.secondaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
    },
    describeInput: {
      height: 24,
      padding: 0,
      color: c.primaryText,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
    },
    describeInputEmpty: {
      ...StyleSheet.absoluteFillObject,
      height: undefined,
    },
    row: { gap: 8 },
    wrap: { flexWrap: 'wrap' },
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
    thumb: { width: 96, height: 96, borderRadius: 12 },
    addThumb: {
      width: 96,
      height: 96,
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
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
    mapEmpty: {
      height: 168,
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
    whenChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 10,
      backgroundColor: c.panel,
    },
    whenChipActive: { backgroundColor: c.brand },
    whenChipText: { color: c.primaryText, fontFamily: 'Rubik-Regular', fontSize: 14 },
    whenChipTextActive: { color: '#FFFFFF', fontFamily: 'Rubik-Medium' },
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
