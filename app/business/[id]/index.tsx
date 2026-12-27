import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Linking,
  Modal,
  BackHandler,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Globe, MapPin, Phone, Send, Star } from 'lucide-react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  chevronBackIcon,
  chevronForwardIcon,
  headerRowDirection,
  modalDirection,
  textAlignStart,
} from '@/utils/rtl';
import { TITLE_FROM_ARROW } from '@/components/ui/HeaderTitle';
import { useLocale } from '@/context/LocaleContext';
import { EDGE_TO_EDGE_MODAL_PROPS } from '@/constants/modalProps';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { type ThemeColors } from '@/constants/theme';
import { DESIGN_COVER_HEIGHT, PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useColors, useThemedStyles, useTheme } from '@/context/ThemeContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useImageStatusBarStyle } from '@/hooks/useImageStatusBarStyle';
import { useStatusBarOverride } from '@/context/SystemBarsContext';
import HeaderIconButton, { HEADER_ICON_BTN } from '@/components/ui/HeaderIconButton';
import {
  useSettledModalVisible,
  waitForBottomSheetsToSettle,
} from '@/components/ui/BottomSheetModal';
import { t } from '@/i18n';
import { getErrorMessage } from '@/services/errors';
import WriteReviewSheet from '@/components/business/WriteReviewSheet';
import ReviewActionsSheet from '@/components/business/ReviewActionsSheet';
import BusinessDetailSkeleton from '@/components/business/BusinessDetailSkeleton';
import BusinessLocationsMap from '@/components/business/BusinessLocationsMap';
import { mapsAvailable } from '@/components/map/nativeMap';
import { branchPoint } from '@/utils/mapGeo';
import {
  canShowDirections,
  dialPhones,
  isPhysicalLocation,
  isServiceArea,
  serviceAreaLines,
} from '@/utils/locationModel';
import { openSystemDirections, openSystemPhones } from '@/services/systemApps';
import { postedLabel } from '@/utils/reviewPosted';
import { formatKm, formatRating } from '@/utils/localeFormat';
import { placeCategoryLabel } from '@/utils/placeCategoryLabel';
import { useToast } from '@/context/ToastContext';
import { branchHoursStatus, formatClosesAt, formatOpensAt, placeHoursStatus } from '@/services/placeHours';
import {
  deletePlaceReview,
  getPlace,
  readLastNearbyCoords,
  readPlaceDetail,
  rememberPlaceDetail,
  rememberPlaceReview,
  reportPlaceReview,
  takePickedBranch,
  trackPlaceEvent,
  upsertOwnReview,
  type BusinessCategory,
  type BusinessPlaceDetail,
  type OpeningHours,
  type PlaceLocation,
  type PlaceReview,
  type Weekday,
} from '@/services/places';

const WEEK: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
/** Horizontal preview strip — full list is behind See all. */
const REVIEW_PREVIEW = 10;
/** Sticky Join queue: 12 top pad + 48 button. Safe area is added at layout. */
const JOIN_QUEUE_BAR = 60;
const REVIEW_AVATAR = 36;
const REVIEW_HEAD_GAP = 16;
const REVIEW_MENU = 24;
const REVIEW_NAME_GAP = 8;
const DAY_KEY: Record<Weekday, string> = {
  mon: 'business.day_mon',
  tue: 'business.day_tue',
  wed: 'business.day_wed',
  thu: 'business.day_thu',
  fri: 'business.day_fri',
  sat: 'business.day_sat',
  sun: 'business.day_sun',
};
function hoursListed(hours: OpeningHours | undefined): boolean {
  return Boolean(hours) && hours?.provided !== false;
}

function dayHourLines(hours: OpeningHours | undefined, day: Weekday): string[] {
  if (!hoursListed(hours)) return [t('business.hours_unlisted')];
  if (!hours) return [t('home.closed')];
  if (hours.always_open) return ['00:00 – 24:00'];
  const slots = hours[day] ?? [];
  if (!slots.length) return [t('home.closed')];
  return slots.map((slot) => `${slot.open} – ${slot.close}`);
}

function addressText(address: string, city: string): string {
  const line = address.trim();
  const town = city.trim();
  if (town && line && !line.toLowerCase().includes(town.toLowerCase())) {
    return `${line}\n${town}`;
  }
  return line || town;
}

function userCoords(
  latParam?: string,
  lngParam?: string,
): { latitude: number; longitude: number } | undefined {
  const here = readLastNearbyCoords();
  if (here) return here;
  const lat = Number(latParam);
  const lng = Number(lngParam);
  if (Number.isFinite(lat) && Number.isFinite(lng) && latParam && lngParam) {
    return { latitude: lat, longitude: lng };
  }
  return undefined;
}

function openUrl(url: string) {
  const target = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  void Linking.openURL(target);
}

function openInstagram(value: string) {
  if (/^https?:\/\//i.test(value)) {
    void Linking.openURL(value);
    return;
  }
  const handle = value.replace(/^@/, '').trim();
  if (handle) void Linking.openURL(`https://instagram.com/${handle}`);
}

function HoursSchedule({ hours, id }: { hours: OpeningHours; id: string }) {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);
  return (
    <View style={styles.hoursList}>
      {WEEK.map((day) => {
        const lines = dayHourLines(hours, day);
        return (
          <View key={`${id}-${day}`} style={[styles.hoursRow, rowDir]}>
            <Text style={[styles.dayLabel, copyAlign]} numberOfLines={1}>
              {t(DAY_KEY[day])}
            </Text>
            <View style={[styles.hoursValues, isRTL ? styles.hoursValuesRtl : null]}>
              {lines.map((line) => (
                <Text key={`${id}-${day}-${line}`} style={[styles.hoursValue, copyAlign]}>
                  {line}
                </Text>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function LocationCopy({
  branch,
  onPress,
  onPressAddress,
  compact = false,
}: {
  branch: PlaceLocation;
  onPress?: () => void;
  onPressAddress?: () => void;
  /** Current Location card: address sits 2px under the distance row. */
  compact?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);
  const copy = addressText(branch.address, branch.city);
  const address = copy ? (
    <Text
      style={[
        styles.locationAddress,
        copyAlign,
        isRTL ? styles.locationAddressRtl : null,
        compact ? styles.locationAddressCompact : null,
      ]}
      {...(onPressAddress
        ? {
            onPress: onPressAddress,
            accessibilityRole: 'link' as const,
            accessibilityLabel: t('business.directions'),
          }
        : {})}
    >
      {copy}
    </Text>
  ) : null;
  const body = (
    <>
      {typeof branch.distance_km === 'number' ? (
        <View style={[styles.locationDistanceRow, rowDir]}>
          <MapPin size={12} color={colors.primaryText} />
          <Text style={styles.locationDistance}>{formatKm(branch.distance_km)}</Text>
        </View>
      ) : null}
      {address}
    </>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('business.directions')}
    >
      {body}
    </Pressable>
  );
}

export default function BusinessScreen() {
  const params = useLocalSearchParams<{
    id: string;
    locationId?: string;
    name?: string;
    image?: string;
    category?: BusinessCategory;
    distance?: string;
    rating?: string;
    openNow?: string;
    open247?: string;
    lat?: string;
    lng?: string;
    origin?: string;
  }>();
  const router = useRouter();
  const { isRTL } = useLocale();
  const copyAlign = textAlignStart();
  const rowDir = headerRowDirection(isRTL);
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { isDark } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const toast = useToast();
  const { structuralScale } = useResponsiveLayout();
  const coverHeight = Math.round(DESIGN_COVER_HEIGHT * structuralScale);

  const [place, setPlace] = useState<BusinessPlaceDetail | null>(() =>
    params.id ? readPlaceDetail(params.id) : null,
  );
  const [detailLoading, setDetailLoading] = useState(() =>
    Boolean(params.id) && !readPlaceDetail(params.id ?? ''),
  );
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutLineCount, setAboutLineCount] = useState(0);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [menuReview, setMenuReview] = useState<PlaceReview | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const savedReviewRef = useRef<PlaceReview | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<BusinessCategory | null>(null);
  const pageScrollRef = useRef<ScrollView>(null);

  const previewImage = params.image || null;
  const image = place?.image ?? previewImage;
  const coverSource = useMemo(() => ({ uri: image ?? '' }), [image]);
  const imageContrast = useImageStatusBarStyle(coverSource, isDark ? 'light' : 'dark');
  useStatusBarOverride(image ? imageContrast.style : isDark ? 'light' : 'dark');

  useEffect(() => {
    if (!params.id) return;
    const cached = readPlaceDetail(params.id);
    setPlace(cached);
    setDetailLoading(!cached);
  }, [params.id]);

  useFocusEffect(
    useCallback(() => {
      const id = params.id;
      if (!id) return;
      const coords = userCoords(params.lat, params.lng);
      let active = true;
      if (!readPlaceDetail(id)) setDetailLoading(true);
      getPlace(id, coords)
        .then((detail) => {
          if (!active) return;
          const pending = savedReviewRef.current;
          const next = pending
            ? { ...detail, reviews: upsertOwnReview(detail.reviews ?? [], pending) }
            : detail;
          if (pending) rememberPlaceDetail(next);
          setPlace(next);
          setDetailLoading(false);
        })
        .catch((err) => {
          if (!active) return;
          setDetailLoading(false);
          toast.showError(getErrorMessage(err));
        });
      return () => {
        active = false;
      };
    }, [params.id, reloadToken, toast]),
  );

  useFocusEffect(
    useCallback(() => {
      if (params.origin !== 'near') return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.dismissTo('/' as never);
        return true;
      });
      return () => sub.remove();
    }, [params.origin, router]),
  );

  const name = place?.name || params.name || '';
  const category = place?.category ?? params.category;
  const categories = place?.categories?.length
    ? place.categories
    : category
      ? [category]
      : [];
  const rating = place?.rating ?? (params.rating ? Number(params.rating) : null);
  const distance = place?.distance_km ?? (params.distance ? Number(params.distance) : null);
  const hoursKnown = place
    ? typeof place.open_now === 'boolean'
    : params.openNow === '1' || params.openNow === '0' || params.open247 === '1';
  const open = place ? Boolean(place.open_now || place.open_24_7) : params.openNow === '1' || params.open247 === '1';
  const description = place?.description?.trim() ?? '';
  const aboutOverflows = aboutLineCount > 3;
  useEffect(() => {
    setAboutOpen(false);
    setAboutLineCount(0);
  }, [place?.id, description]);
  const reviews = place?.reviews ?? [];
  const previewReviews = reviews.slice(0, REVIEW_PREVIEW);
  const phones = place?.phone ?? [];
  const physical = isPhysicalLocation(place ?? (category ? { category, categories } : null));
  const serviceArea = isServiceArea(place ?? (category ? { category, categories } : null));
  const walker = (place?.category ?? category) === 'dog_walker' || Boolean(place?.categories?.includes('dog_walker') || categories.includes('dog_walker'));
  const coverage = place && serviceArea ? serviceAreaLines(place) : null;
  const branches = physical ? (place?.locations ?? []) : [];
  const fallbackBranch: PlaceLocation[] = place && physical
    ? [{
        id: place.id,
        address: place.address,
        city: place.city,
        opening_hours: place.opening_hours,
        phone: [],
        call_phone: phones,
        shared_phone: true,
        location: place.location,
        distance_km: typeof distance === 'number' && !Number.isNaN(distance) ? distance : null,
      }]
    : [];
  const locationCards = branches.length ? branches : fallbackBranch;
  const currentBranch =
    locationCards.find((row) => row.id === (params.locationId || '')) ??
    locationCards[0] ??
    null;
  const trackedLocationId = branches.length
    ? (params.locationId || branches[0]?.id || '')
    : '';
  useEffect(() => {
    if (!place?.id || !trackedLocationId) return;
    trackPlaceEvent(place.id, trackedLocationId, 'view');
  }, [place?.id, trackedLocationId]);
  const phoneKeys = locationCards.map((branch) => [...dialPhones(null, branch)].sort().join('|'));
  const phonesOnEachLocation = locationCards.length > 1 && new Set(phoneKeys).size > 1;
  const callPhones = dialPhones(place, physical ? currentBranch : null);
  // Per-branch numbers stay under the location card; contact lists website /
  // Instagram (and phones when useful). Call sits with Directions.
  const branchPhones = phonesOnEachLocation ? callPhones : [];
  const contactPhones = Array.from(
    new Set([
      ...phones.map((phone) => phone.trim()).filter(Boolean),
      ...callPhones,
    ]),
  );
  const directionsAvailable = physical && canShowDirections(currentBranch);
  const serviceCategories = (() => {
    const seen: BusinessCategory[] = [];
    for (const branch of locationCards) {
      for (const service of branch.services ?? []) {
        if (!seen.includes(service.category)) seen.push(service.category);
      }
    }
    return seen.length ? seen : categories;
  })();
  const currentHours = (() => {
    if (!currentBranch) return undefined;
    const services = currentBranch.services ?? [];
    if (!services.length) return currentBranch.opening_hours;
    const match = selectedCategory
      ? services.find((service) => service.category === selectedCategory)
      : services[0];
    return match?.opening_hours;
  })();
  const showHours = hoursListed(currentHours);
  const branchStatus = showHours ? branchHoursStatus(currentHours) : null;
  const currentAddress = currentBranch
    ? addressText(currentBranch.address, currentBranch.city)
    : '';
  const showCurrentLocation = physical && Boolean(
    serviceCategories.length
      || currentAddress
      || (currentBranch && typeof currentBranch.distance_km === 'number')
      || showHours
      || branchPhones.length
      || callPhones.length
      || directionsAvailable,
  );
  const showServiceChips = serviceArea && serviceCategories.length > 0;
  const serviceAreaHours = serviceArea && place && hoursListed(place.opening_hours)
    ? place.opening_hours
    : undefined;
  const photoPresented = useSettledModalVisible(photoOpen && Boolean(image));
  const serviceKey = serviceCategories.join('|');

  useEffect(() => {
    const available = serviceKey.split('|').filter(Boolean) as BusinessCategory[];
    const fromParam =
      params.category === 'veterinarian'
      || params.category === 'groomer'
      || params.category === 'pharmacy'
      || params.category === 'pet_friendly'
      || params.category === 'pet_store'
      || params.category === 'pet_sitter'
      || params.category === 'dog_walker'
      || params.category === 'animal_shelter'
      || params.category === 'dog_trainer'
        ? params.category
        : null;
    setSelectedCategory((current) => {
      if (current && available.includes(current)) return current;
      if (fromParam && available.includes(fromParam)) return fromParam;
      return available[0] ?? null;
    });
  }, [place?.id, params.category, serviceKey]);

  const headerStatus = (() => {
    if (showHours && currentHours) {
      const fromBranch = branchHoursStatus(currentHours);
      if (fromBranch) return fromBranch;
    }
    if (place) {
      const fromApi = placeHoursStatus(place);
      if (fromApi) return fromApi;
    }
    const statuses = locationCards.flatMap((branch) => {
      const services = branch.services?.length
        ? branch.services
        : [{ opening_hours: branch.opening_hours }];
      return services.map((service) => branchHoursStatus(service.opening_hours));
    }).filter((row): row is NonNullable<typeof row> => row != null);
    if (!statuses.length) {
      return hoursKnown
        ? {
            open,
            color: open ? '#1EC876' : '#EF4444',
            label: open ? t('home.open') : t('home.closed'),
            detail: place
              ? (open ? formatClosesAt(place) : formatOpensAt(place))
              : null,
          }
        : null;
    }
    const opened = statuses.filter((row) => row.open);
    const closed = statuses.filter((row) => !row.open);
    if (opened.length && closed.length) {
      return {
        open: true,
        mixed: true,
        color: '#1EC876',
        label: t('home.open'),
        detail: opened[0].detail ?? t('home.some_services_closed'),
      };
    }
    return opened[0] ?? closed[0] ?? null;
  })();
  const headerStatusColor = headerStatus?.color ?? '#EF4444';

  const showPhones = (numbers?: string[]) => {
    const list = numbers ?? phones;
    if (!list.length) return;
    if (place?.id && trackedLocationId) {
      trackPlaceEvent(place.id, trackedLocationId, 'call');
    }
    void openSystemPhones(list);
  };

  const showMaps = (target?: PlaceLocation) => {
    if (place?.id && trackedLocationId) {
      trackPlaceEvent(place.id, trackedLocationId, 'directions');
    }
    void openSystemDirections(target ?? place);
  };

  const website = place?.website?.trim() ?? '';
  const instagram = place?.instagram?.trim() ?? '';
  const actionBottom = Math.max(insets.bottom, 16);

  const canShowMap = physical && mapsAvailable();
  const hasMappedBranch = canShowMap
    && locationCards.some((branch) => branchPoint(branch) != null);

  useFocusEffect(
    useCallback(() => {
      if (!params.id) return;
      const picked = takePickedBranch(params.id);
      if (picked && picked !== (params.locationId || '')) {
        router.setParams({ locationId: picked, distance: '' });
      }
    }, [params.id, params.locationId, router]),
  );

  /** View map: pins only. A pin from the small map opens with that branch's soft details. */
  const openBusinessMap = (branchId?: string, showPreview = false) => {
    if (!place) return;
    router.push({
      pathname: '/map',
      params: {
        businessId: place.id,
        locationId: branchId ?? '',
        preview: showPreview ? '1' : '',
      },
    } as never);
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={pageScrollRef}
        style={styles.scroll}
        nestedScrollEnabled
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: actionBottom + JOIN_QUEUE_BAR },
        ]}
        endFillColor={colors.background}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.cover, { height: coverHeight }]}>
          <Pressable
            style={styles.coverImage}
            disabled={!image}
            onPress={() => {
              setReviewOpen(false);
              setPhotoOpen(true);
            }}
            accessibilityRole="button"
          >
            {image ? (
              <Image
                source={{ uri: image }}
                style={styles.coverPhoto}
                contentFit="cover"
                recyclingKey={image}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={styles.coverPlaceholder}>
                <Image
                  source={require('@/assets/images/business-photo-placeholder.png')}
                  style={styles.coverPlaceholderIcon}
                  contentFit="contain"
                />
              </View>
            )}
          </Pressable>
        </View>
        <View style={styles.scrollBody} key={currentBranch?.id ?? place?.id ?? 'place'}>
        <View style={[styles.aboutCard, styles.shellLtr]}>
          <View style={[styles.aboutStatusRow, rowDir]}>
            {headerStatus ? (
              <View style={[styles.aboutStatus, rowDir]}>
                <Text style={[styles.aboutStatusText, { color: headerStatusColor }, copyAlign]}>
                  {headerStatus.label}
                </Text>
                <View style={[styles.statusDot, { backgroundColor: headerStatusColor }]} />
                {headerStatus.detail ? (
                  <Text style={[styles.aboutStatusDetail, copyAlign]} numberOfLines={2}>
                    {headerStatus.detail}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={styles.aboutStatus} />
            )}
            {typeof rating === 'number' && !Number.isNaN(rating) ? (
              <View style={[styles.ratingChip, styles.ratingChipLtr]}>
                <Star size={12} color="#F6F7F9" fill="#F6F7F9" />
                <Text style={styles.ratingText}>{formatRating(rating)}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.businessName, copyAlign]}>{name}</Text>
          {description ? (
            <View style={styles.aboutBlock}>
              <Text style={[styles.aboutTitle, copyAlign]}>{t('business.about')}</Text>
              <View>
                <Text
                  pointerEvents="none"
                  style={[styles.aboutBody, styles.aboutMeasure, copyAlign]}
                  accessible={false}
                  onTextLayout={(event) => {
                    const count = event.nativeEvent.lines.length;
                    setAboutLineCount((current) => (current === count ? current : count));
                  }}
                >
                  {description}
                </Text>
                <Text
                  style={[styles.aboutBody, copyAlign]}
                  numberOfLines={aboutOpen ? undefined : 3}
                  ellipsizeMode="tail"
                >
                  {description}
                </Text>
              </View>
              {aboutOverflows ? (
                <TouchableOpacity onPress={() => setAboutOpen((value) => !value)} hitSlop={8}>
                  <Text style={[styles.readMore, copyAlign]}>
                    {aboutOpen ? t('business.read_less') : t('business.read_more')}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </View>

        {detailLoading && !place ? <BusinessDetailSkeleton /> : null}

        {place && !physical && callPhones.length ? (
          <View style={[styles.card, styles.shellLtr]}>
            <View style={[styles.currentActions, rowDir]}>
              <TouchableOpacity
                style={[styles.upperCall, styles.actionBtnSolo, rowDir]}
                onPress={() => showPhones(callPhones)}
                accessibilityRole="button"
                accessibilityLabel={t('business.call')}
              >
                <Phone size={14} color="#F6F7F9" />
                <Text style={[styles.upperCallLabel, copyAlign]}>{t('business.call')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {showServiceChips ? (
          <View style={[styles.card, styles.shellLtr]}>
            <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
              {t('business.services')}
            </Text>
            <View style={[styles.serviceAreaChips, rowDir]}>
              {serviceCategories.map((item) => (
                <View key={item} style={styles.serviceAreaChip}>
                  <Text style={[styles.serviceAreaChipText, copyAlign]}>{placeCategoryLabel(item)}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {place && showCurrentLocation ? (
          <View style={[styles.hoursCard, styles.shellLtr]}>
            <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
              {t('business.current_location')}
            </Text>
            <View style={styles.currentCard}>
              <View style={styles.currentMain}>
                <View style={styles.currentContact}>
                  {currentBranch ? (
                    <LocationCopy
                      compact
                      branch={currentBranch}
                    />
                  ) : null}
                  {branchPhones.length ? (
                    <View style={styles.currentPhone}>
                      <Text style={[styles.currentPhoneLabel, copyAlign]}>{t('business.phone')}</Text>
                      {branchPhones.map((phone) => (
                        <Pressable
                          key={phone}
                          onPress={() => showPhones([phone])}
                          accessibilityRole="button"
                          accessibilityLabel={phone}
                        >
                          <Text
                            style={[styles.currentPhoneValue, copyAlign, styles.phoneLtr]}
                            numberOfLines={1}
                          >
                            {phone}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                </View>
                {serviceCategories.length || branchStatus || (showHours && currentHours) ? (
                  <View style={styles.currentService}>
                    {serviceCategories.length ? (
                      <ScrollView
                        key={isRTL ? 'services-rtl' : 'services-ltr'}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={isRTL ? styles.rowTrackRtl : styles.rowTrackLtr}
                        contentContainerStyle={styles.serviceTabs}
                      >
                        {serviceCategories.map((item) => {
                          const on = selectedCategory === item;
                          return (
                            <Pressable
                              key={item}
                              style={styles.serviceTab}
                              onPress={() => setSelectedCategory(item)}
                              accessibilityRole="tab"
                              accessibilityState={{ selected: on }}
                            >
                              <Text
                                style={[styles.serviceTabText, on && styles.serviceTabTextOn, copyAlign]}
                                numberOfLines={1}
                              >
                                {placeCategoryLabel(item)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    ) : null}
                    {branchStatus ? (
                      <View
                        style={[
                          styles.currentStatus,
                          rowDir,
                          serviceCategories.length ? styles.currentStatusAfterTabs : null,
                        ]}
                      >
                        <Text style={[styles.currentStatusText, { color: branchStatus.color }, copyAlign]}>
                          {branchStatus.label}
                        </Text>
                        <View style={[styles.locationStatusDot, { backgroundColor: branchStatus.color }]} />
                        {branchStatus.detail ? (
                          <Text style={[styles.currentStatusDetail, copyAlign]} numberOfLines={2}>
                            {branchStatus.detail}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                    {showHours && currentHours && currentBranch ? (
                      <View style={branchStatus ? styles.currentHoursAfterStatus : null}>
                        <HoursSchedule hours={currentHours} id={currentBranch.id} />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
              {callPhones.length || directionsAvailable ? (
                <View style={[styles.currentActions, rowDir]}>
                  {callPhones.length ? (
                    <TouchableOpacity
                      style={[
                        styles.upperCall,
                        directionsAvailable ? styles.actionBtn : styles.actionBtnSolo,
                        rowDir,
                      ]}
                      onPress={() => showPhones(callPhones)}
                      accessibilityRole="button"
                      accessibilityLabel={t('business.call')}
                    >
                      <Phone size={14} color="#F6F7F9" />
                      <Text style={[styles.upperCallLabel, copyAlign]}>{t('business.call')}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {directionsAvailable ? (
                    <TouchableOpacity
                      style={[
                        styles.currentDirections,
                        callPhones.length ? styles.actionBtn : styles.currentDirectionsSolo,
                        rowDir,
                      ]}
                      onPress={() => showMaps(currentBranch ?? undefined)}
                      accessibilityRole="button"
                      accessibilityLabel={t('business.directions')}
                    >
                      <Send size={14} color={colors.primaryText} />
                      <Text style={[styles.currentDirectionsLabel, copyAlign]}>{t('business.directions')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {place && coverage ? (
          <View style={[styles.card, styles.shellLtr]}>
            <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
              {t('business.service_area')}
            </Text>
            <View style={styles.serviceAreaBody}>
              {coverage.city ? (
                <Text style={[styles.serviceAreaLine, copyAlign]}>
                  {`${t('business.service_area_city')}: ${coverage.city}`}
                </Text>
              ) : null}
              {coverage.districts.length ? (
                <Text style={[styles.serviceAreaLine, copyAlign]}>
                  {`${t('business.service_area_districts')}: ${coverage.districts.join(', ')}`}
                </Text>
              ) : null}
              {coverage.radiusKm != null ? (
                <Text style={[styles.serviceAreaLine, copyAlign]}>
                  {`${t('business.service_area_radius')}: ${formatKm(coverage.radiusKm)}`}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {serviceAreaHours ? (
          <View style={[styles.card, styles.shellLtr]}>
            <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
              {t('business.opening_hours')}
            </Text>
            <HoursSchedule hours={serviceAreaHours} id={`${place?.id ?? 'place'}-service-hours`} />
          </View>
        ) : null}

        {place && physical && (locationCards.length > 1 || hasMappedBranch) ? (
          <View style={[styles.locationsCard, styles.shellLtr]}>
            <View style={[styles.sectionHead, rowDir]}>
              <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
                {t('business.locations_title')}
              </Text>
              {hasMappedBranch ? (
                <TouchableOpacity
                  style={[styles.seeAll, headerRowDirection(isRTL)]}
                  onPress={() => openBusinessMap()}
                  hitSlop={8}
                  accessibilityRole="button"
                >
                  <Text style={[styles.seeAllText, copyAlign]}>{t('map.view_map')}</Text>
                  <Ionicons name={chevronForwardIcon()} size={16} color={colors.primaryText} />
                </TouchableOpacity>
              ) : null}
            </View>
            {hasMappedBranch ? (
              <BusinessLocationsMap
                branches={locationCards}
                selectedId={currentBranch?.id ?? null}
                onSelect={(branch) => openBusinessMap(branch.id, true)}
              />
            ) : null}
          </View>
        ) : null}

        {place ? (
        <View style={[styles.card, styles.shellLtr]}>
          {reviews.length === 0 ? (
            <View style={styles.reviewsEmpty}>
              <View style={styles.reviewsEmptyCopy}>
                <Text style={styles.reviewsEmptyTitle}>{t('home.no_reviews')}</Text>
                <Text style={styles.reviewsEmptyBody}>{t('business.reviews_empty_body')}</Text>
              </View>
              <TouchableOpacity style={styles.writeButton} onPress={() => setReviewOpen(true)}>
                <Text style={styles.writeLabel}>{t('business.write_review')}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.reviewsFilled}>
              <View style={[styles.sectionHead, headerRowDirection(isRTL)]}>
                <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
                  {t('business.reviews')}
                </Text>
                <TouchableOpacity
                  style={[styles.seeAll, headerRowDirection(isRTL)]}
                  onPress={() =>
                    router.push({
                      pathname: '/business/[id]/reviews',
                      params: { id: params.id },
                    } as never)
                  }
                  hitSlop={8}
                >
                  <Text style={[styles.seeAllText, copyAlign]}>{t('home.see_all')}</Text>
                  <Ionicons name={chevronForwardIcon()} size={16} color={colors.primaryText} />
                </TouchableOpacity>
              </View>
              <ScrollView
                key={isRTL ? 'reviews-rtl' : 'reviews-ltr'}
                horizontal
                showsHorizontalScrollIndicator={false}
                style={isRTL ? styles.rowTrackRtl : styles.rowTrackLtr}
                contentContainerStyle={styles.reviewRow}
              >
                {previewReviews.map((review) => (
                  <View key={review.id} style={[styles.reviewCard, styles.shellLtr]}>
                    {/* LTR shell + row-reverse once — avatar/name on start, ⋮ on end (both platforms). */}
                    <View style={[styles.reviewHead, rowDir]}>
                      {review.author_photo ? (
                        <Image
                          source={{ uri: review.author_photo }}
                          style={styles.reviewAvatar}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={styles.reviewAvatar} />
                      )}
                      <View style={styles.reviewCopy}>
                        <View style={styles.reviewIdentity}>
                          <View style={[styles.reviewNameRow, rowDir]}>
                            <Text style={[styles.reviewName, copyAlign]} numberOfLines={1}>
                              {review.author_name || t('business.pet_parent')}
                            </Text>
                            <Pressable
                              style={styles.reviewMenu}
                              onPress={() => setMenuReview(review)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={t('business.review_actions')}
                            >
                              <Ionicons
                                name="ellipsis-horizontal"
                                size={20}
                                color={colors.primaryText}
                              />
                            </Pressable>
                          </View>
                          <View
                            style={[
                              styles.reviewRating,
                              { direction: 'ltr' },
                              isRTL ? styles.alignStartRtl : null,
                            ]}
                          >
                            <Star
                              size={12}
                              color={isDark ? colors.brand : '#004741'}
                              fill={isDark ? colors.brand : '#004741'}
                            />
                            <Text
                              style={[
                                styles.reviewRatingText,
                                { color: isDark ? colors.primaryText : '#1F2937' },
                              ]}
                            >
                              {formatRating(review.rating)}
                            </Text>
                          </View>
                        </View>
                        {review.comment ? (
                          <Text
                            style={[styles.reviewBody, copyAlign]}
                            numberOfLines={3}
                            ellipsizeMode="tail"
                          >
                            {review.comment}
                          </Text>
                        ) : null}
                        <Text style={[styles.reviewDate, copyAlign]}>
                          {postedLabel(review.created_at)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          )}
        </View>
        ) : null}

        {place && (website || instagram || (!callPhones.length && contactPhones.length)) ? (
          <View style={[styles.card, styles.shellLtr]}>
            <Text style={[styles.sectionTitle, isRTL ? styles.sectionTitleRtl : null]}>
              {t('business.contact')}
            </Text>
            <View style={styles.contactList}>
              {!callPhones.length
                ? contactPhones.map((phone) => (
                    <Pressable
                      key={phone}
                      style={[
                        styles.contactRow,
                        rowDir,
                        isRTL ? styles.contactRowRtl : null,
                      ]}
                      onPress={() => showPhones([phone])}
                      accessibilityRole="button"
                    >
                      <Phone size={24} color={colors.primaryText} />
                      <Text
                        style={[styles.contactValue, isRTL ? styles.contactValueRtl : null]}
                        numberOfLines={1}
                      >
                        {phone}
                      </Text>
                    </Pressable>
                  ))
                : null}
              {website ? (
                <Pressable
                  style={[
                    styles.contactRow,
                    rowDir,
                    isRTL ? styles.contactRowRtl : null,
                  ]}
                  onPress={() => {
                    if (place?.id && trackedLocationId) {
                      trackPlaceEvent(place.id, trackedLocationId, 'website');
                    }
                    openUrl(website);
                  }}
                  accessibilityRole="button"
                >
                  <Globe size={24} color={colors.primaryText} />
                  <Text
                    style={[styles.contactValue, isRTL ? styles.contactValueRtl : null]}
                    numberOfLines={1}
                  >
                    {website}
                  </Text>
                </Pressable>
              ) : null}
              {instagram ? (
                <Pressable
                  style={[
                    styles.contactRow,
                    rowDir,
                    isRTL ? styles.contactRowRtl : null,
                  ]}
                  onPress={() => {
                    if (place?.id && trackedLocationId) {
                      trackPlaceEvent(place.id, trackedLocationId, 'instagram');
                    }
                    openInstagram(instagram);
                  }}
                  accessibilityRole="button"
                >
                  <Ionicons name="logo-instagram" size={24} color={colors.primaryText} />
                  <Text
                    style={[styles.contactValue, isRTL ? styles.contactValueRtl : null]}
                    numberOfLines={1}
                  >
                    {instagram}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : null}
        </View>
      </ScrollView>

      <View
        style={[styles.joinQueueBar, { paddingBottom: actionBottom }]}
        pointerEvents="box-none"
      >
        {walker && callPhones.length ? (
          <TouchableOpacity
            style={[styles.joinQueueBtn, styles.walkerCallBtn, headerRowDirection(isRTL)]}
            onPress={() => showPhones(callPhones)}
            accessibilityRole="button"
            accessibilityLabel={t('business.call_walker')}
          >
            <Phone size={16} color="#F6F7F9" />
            <Text style={styles.joinQueueLabel}>{t('business.call_walker')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.joinQueueBtn}
            accessibilityRole="button"
            accessibilityLabel={t('business.join_queue')}
          >
            <Text style={styles.joinQueueLabel}>{t('business.join_queue')}</Text>
          </TouchableOpacity>
        )}
      </View>

      <View
        collapsable={false}
        pointerEvents="box-none"
        style={[styles.actionBar, { paddingTop: insets.top }]}
      >
        <View pointerEvents="box-none" style={[styles.actionBarRow, headerRowDirection(isRTL)]}>
          <HeaderIconButton
            onPress={() => {
              if (params.origin === 'near') {
                router.dismissTo('/' as never);
                return;
              }
              router.back();
            }}
            accessibilityLabel={t('petOnboarding.back')}
          >
            <Ionicons name={chevronBackIcon()} size={24} color={colors.primaryText} />
          </HeaderIconButton>
        </View>
      </View>

      {photoPresented && image ? (
        <Modal
          {...EDGE_TO_EDGE_MODAL_PROPS}
          visible
          animationType="fade"
          onRequestClose={() => setPhotoOpen(false)}
        >
          <View style={[styles.photoModal, modalDirection(isRTL)]}>
            <Image source={{ uri: image }} style={styles.photoFull} contentFit="contain" />
            <View
              style={[
                styles.photoClose,
                { top: insets.top + 8 },
                isRTL ? styles.photoCloseRtl : styles.photoCloseLtr,
              ]}
            >
              <HeaderIconButton
                onPress={() => setPhotoOpen(false)}
                accessibilityLabel={t('petOnboarding.photo_close_a11y')}
              >
                <Ionicons name="close" size={24} color={colors.primaryText} />
              </HeaderIconButton>
            </View>
          </View>
        </Modal>
      ) : null}

      <WriteReviewSheet
        visible={reviewOpen}
        businessId={params.id}
        onClose={() => setReviewOpen(false)}
        onSaved={(review) => {
          savedReviewRef.current = review;
          if (params.id) rememberPlaceReview(params.id, review);
          setPlace((current) => {
            if (!current) return current;
            const next = {
              ...current,
              reviews: upsertOwnReview(current.reviews ?? [], review),
            };
            rememberPlaceDetail(next);
            return next;
          });
          setReloadToken((value) => value + 1);
        }}
      />

      <ReviewActionsSheet
        visible={menuReview !== null}
        isMine={menuReview?.is_mine === true}
        businessId={params.id}
        reviewId={menuReview?.id}
        onBlocked={(blockedId) => {
          setPlace((current) =>
            current
              ? { ...current, reviews: (current.reviews ?? []).filter((item) => item.id !== blockedId) }
              : current,
          );
        }}
        onClose={() => setMenuReview(null)}
        onEdit={() => {
          if (!params.id || !menuReview) return;
          router.push({
            pathname: '/business/[id]/reviews/[reviewId]',
            params: {
              id: params.id,
              reviewId: menuReview.id,
              rating: String(menuReview.rating),
              comment: menuReview.comment ?? '',
            },
          } as never);
        }}
        onRemove={() => {
          const businessId = params.id;
          const review = menuReview;
          if (!businessId || !review) return;
          setMenuReview(null);
          setPlace((current) => {
            if (!current) return current;
            const next = {
              ...current,
              reviews: (current.reviews ?? []).filter((item) => item.id !== review.id),
            };
            rememberPlaceDetail(next);
            return next;
          });
          const restore = () => {
            setPlace((current) => {
              if (!current) return current;
              if ((current.reviews ?? []).some((item) => item.id === review.id)) return current;
              return {
                ...current,
                reviews: upsertOwnReview(current.reviews ?? [], review),
              };
            });
          };
          void waitForBottomSheetsToSettle().then(() => {
            toast.showUndo({
              message: t('business.review_deleted'),
              onUndo: restore,
              onCommit: async () => {
                try {
                  await deletePlaceReview(businessId);
                } catch (err) {
                  restore();
                  toast.showError(getErrorMessage(err));
                }
              },
            });
          });
        }}
        onReport={(reason) => {
          const review = menuReview;
          const businessId = params.id;
          setMenuReview(null);
          if (!review || !businessId) return;
          void waitForBottomSheetsToSettle().then(() => {
            toast.showUndo({
              message: t('business.report_submitted'),
              onUndo: () => {},
              onCommit: async () => {
                try {
                  await reportPlaceReview(businessId, review.id, reason);
                } catch (err) {
                  toast.showError(getErrorMessage(err));
                }
              },
            });
          });
        }}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: c.background,
      overflow: 'hidden',
    },
    cover: {
      width: '100%',
      backgroundColor: c.background,
      overflow: 'hidden',
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    coverImage: {
      width: '100%',
      height: '100%',
    },
    coverPhoto: {
      ...StyleSheet.absoluteFillObject,
    },
    coverPlaceholder: {
      width: '100%',
      height: '100%',
      backgroundColor: '#F6F7F9',
      alignItems: 'center',
      justifyContent: 'center',
    },
    coverPlaceholderIcon: {
      width: 42,
      height: 42,
    },
    joinQueueBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 12,
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      backgroundColor: c.background,
    },
    joinQueueBtn: {
      ...PRIMARY_BUTTON,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
    },
    walkerCallBtn: {
      gap: 8,
    },
    joinQueueLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 24,
      color: '#F6F7F9',
    },
    actionBar: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 30,
      elevation: 30,
    },
    actionBarRow: {
      height: 44,
      alignItems: 'center',
      justifyContent: 'flex-start',
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
    },
    scroll: {
      flex: 1,
      backgroundColor: c.background,
    },
    scrollContent: {
      paddingBottom: 0,
      backgroundColor: c.background,
    },
    scrollBody: {
      gap: 4,
      marginTop: 4,
    },
    card: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 4,
    },
    hoursCard: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 16,
    },
    locationsCard: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 16,
    },
    locationsList: {
      gap: 8,
    },
    locationsScreen: {
      flex: 1,
      backgroundColor: c.background,
    },
    locationsScreenHead: {
      alignItems: 'center',
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      paddingBottom: 8,
      minHeight: 44,
      gap: TITLE_FROM_ARROW,
    },
    locationsScreenTitleSlot: {
      flex: 1,
      minWidth: 0,
    },
    locationsScreenList: {
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 8,
      paddingTop: 8,
    },
    aboutCard: {
      backgroundColor: c.surface,
      borderRadius: 24,
      paddingTop: 22,
      paddingBottom: 22,
      paddingHorizontal: 20,
      gap: 8,
    },
    aboutStatusRow: {
      minHeight: 20,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    aboutStatus: {
      flex: 1,
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 6,
      rowGap: 2,
      minWidth: 0,
    },
    aboutStatusText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
    },
    aboutStatusDetail: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 120,
      minWidth: 0,
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
    serviceTabs: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 22,
    },
    serviceTab: {
      alignItems: 'stretch',
      flexGrow: 0,
      flexShrink: 0,
    },
    serviceTabText: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      includeFontPadding: false,
      paddingBottom: 4,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    serviceTabTextOn: {
      color: c.primaryText,
      borderBottomColor: c.primaryText,
    },
    currentCard: {
      backgroundColor: c.background,
      borderRadius: 24,
      paddingTop: 12,
      paddingBottom: 12,
      paddingHorizontal: 16,
      gap: 22,
    },
    currentMain: {
      gap: 16,
    },
    currentContact: {
      gap: 0,
    },
    currentPhone: {
      marginTop: 8,
      gap: 2,
    },
    currentPhoneLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    currentPhoneValue: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    phoneLtr: {
      writingDirection: 'ltr',
    },
    currentService: {
      alignSelf: 'stretch',
    },
    currentStatus: {
      alignItems: 'center',
      columnGap: 6,
      flexWrap: 'wrap',
    },
    currentStatusAfterTabs: {
      marginTop: 12,
    },
    currentStatusText: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
    },
    currentStatusDetail: {
      flexShrink: 1,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    currentHoursAfterStatus: {
      marginTop: 2,
    },
    currentActions: {
      alignItems: 'center',
      gap: 7,
    },
    actionBtn: {
      flex: 1,
      alignSelf: 'stretch',
    },
    actionBtnSolo: {
      flex: 0,
      alignSelf: 'stretch',
    },
    upperCall: {
      height: 32,
      borderRadius: 8,
      backgroundColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 6,
      paddingHorizontal: 16,
    },
    upperCallLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: '#F6F7F9',
    },
    currentDirections: {
      flex: 1,
      height: 32,
      borderRadius: 8,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 6,
      paddingHorizontal: 16,
    },
    currentDirectionsSolo: {
      flex: 0,
      alignSelf: 'stretch',
    },
    currentDirectionsLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: c.primaryText,
    },
    serviceAreaChips: {
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 8,
    },
    serviceAreaChip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 8,
      backgroundColor: c.surface,
    },
    serviceAreaChipText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    serviceAreaBody: {
      marginTop: 8,
      gap: 4,
    },
    serviceAreaLine: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    locationCard: {
      backgroundColor: c.background,
      borderRadius: 24,
      paddingTop: 12,
      paddingBottom: 12,
      paddingLeft: 16,
      paddingRight: 16,
      gap: 12,
    },
    locationCardRaised: {
      backgroundColor: c.surface,
    },
    locationCardSelected: {
      borderWidth: 1,
      borderColor: c.brand,
    },
    locationBody: {
      gap: 8,
    },
    locationAddressBlock: {
      gap: 2,
    },
    locationDistanceRow: {
      height: 16,
      alignItems: 'center',
      gap: 4,
    },
    locationDistance: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      textAlign: 'center',
      color: c.primaryText,
    },
    locationAddress: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    locationAddressCompact: {
      marginTop: 2,
    },
    locationAddressRtl: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    locationStatus: {
      flex: 1,
      minWidth: 0,
      flexWrap: 'wrap',
      alignItems: 'center',
      columnGap: 6,
      rowGap: 2,
    },
    locationStatusText: {
      flexShrink: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
    },
    locationStatusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    locationStatusDetail: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 120,
      minWidth: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
    },
    branchPhoneBlock: {
      gap: 2,
      marginTop: 6,
    },
    branchPhoneLabel: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    branchPhoneValue: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    metaRow: {
      minHeight: 20,
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    categoryChip: {
      height: 20,
      borderRadius: 6,
      backgroundColor: c.background,
      paddingTop: 2,
      paddingBottom: 2,
      paddingHorizontal: 6,
      justifyContent: 'center',
    },
    categoryText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      textAlign: 'center',
      color: c.secondaryText,
    },
    statusChip: {
      alignSelf: 'flex-start',
      height: 20,
      borderRadius: 6,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingTop: 2,
      paddingBottom: 2,
      paddingHorizontal: 6,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      textAlign: 'center',
    },
    ratingChip: {
      height: 20,
      alignItems: 'center',
      gap: 4,
      borderRadius: 6,
      backgroundColor: '#004741',
      paddingTop: 2,
      paddingBottom: 2,
      paddingHorizontal: 6,
    },
    ratingChipLtr: {
      direction: 'ltr',
      flexDirection: 'row',
    },
    ratingText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      color: '#F6F7F9',
    },
    businessName: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 36,
      lineHeight: 44,
      color: c.primaryText,
    },
    aboutBlock: {
      gap: 8,
    },
    aboutTitle: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      color: c.primaryText,
    },
    aboutBody: {
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    aboutMeasure: {
      position: 'absolute',
      opacity: 0,
      left: 0,
      right: 0,
    },
    readMore: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.brand,
    },
    reviewsEmpty: {
      alignSelf: 'center',
      width: 256,
      alignItems: 'center',
      gap: 20,
    },
    reviewsEmptyCopy: {
      alignItems: 'center',
      gap: 8,
    },
    reviewsEmptyTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      textAlign: 'center',
      color: c.primaryText,
    },
    reviewsEmptyBody: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      textAlign: 'center',
      color: c.secondaryText,
    },
    writeButton: {
      height: 48,
      borderRadius: 12,
      backgroundColor: c.brand,
      paddingVertical: 12,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    writeLabel: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: '#F6F7F9',
    },
    reviewsFilled: {
      gap: 16,
    },
    sectionHead: {
      minHeight: 28,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    sectionTitle: {
      flexShrink: 1,
      alignSelf: 'stretch',
      fontFamily: 'Rubik-Regular',
      fontSize: 24,
      lineHeight: 28,
      color: c.primaryText,
      direction: 'ltr',
      textAlign: 'left',
      writingDirection: 'ltr',
    },
    sectionTitleRtl: {
      textAlign: 'right',
      writingDirection: 'rtl',
    },
    seeAll: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 0,
      gap: 6,
    },
    seeAllText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.primaryText,
    },
    reviewRow: {
      flexDirection: 'row',
      gap: 6,
    },
    rowTrackLtr: {
      direction: 'ltr',
    },
    rowTrackRtl: {
      direction: 'rtl',
    },
    shellLtr: {
      direction: 'ltr',
    },
    reviewCard: {
      width: 313,
      borderRadius: 24,
      backgroundColor: c.background,
      paddingTop: 12,
      paddingBottom: 12,
      paddingHorizontal: 16,
      gap: 6,
    },
    reviewHead: {
      alignItems: 'flex-start',
      gap: REVIEW_HEAD_GAP,
    },
    reviewAvatar: {
      width: REVIEW_AVATAR,
      height: REVIEW_AVATAR,
      borderRadius: 10,
      backgroundColor: c.border,
      flexShrink: 0,
    },
    reviewCopy: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    reviewIdentity: {
      gap: 2,
    },
    reviewNameRow: {
      alignItems: 'center',
      gap: REVIEW_NAME_GAP,
      minHeight: 20,
    },
    reviewName: {
      flex: 1,
      minWidth: 0,
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    reviewMenu: {
      width: REVIEW_MENU,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    /** Figma: 32×16, gap 4 — no chip background. Score stays LTR; group mirrors. */
    reviewRating: {
      height: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
    },
    alignStartRtl: {
      alignSelf: 'flex-end',
    },
    reviewRatingText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 10,
      lineHeight: 16,
      color: '#1F2937',
    },
    reviewBody: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    reviewDate: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
    distanceChip: {
      height: 32,
      borderRadius: 10,
      backgroundColor: c.background,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingTop: 4,
      paddingBottom: 4,
      paddingStart: 8,
      paddingEnd: 10,
    },
    distanceText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
    },
    bodyText: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    contactList: {
      gap: 6,
      marginTop: 12,
    },
    contactRow: {
      height: 56,
      boxSizing: 'border-box',
      borderRadius: 16,
      padding: 16,
      backgroundColor: c.background,
      alignItems: 'center',
      gap: 12,
      justifyContent: 'flex-start',
    },
    contactRowRtl: {
      justifyContent: 'flex-start',
    },
    contactValue: {
      flex: 1,
      minWidth: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    contactValueRtl: {
      writingDirection: 'ltr',
      textAlign: 'right',
    },
    hoursList: {
      gap: 6,
    },
    hoursRow: {
      alignItems: 'flex-start',
      gap: 22,
    },
    dayLabel: {
      minWidth: 32,
      flexGrow: 0,
      flexShrink: 0,
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    hoursValues: {
      flex: 1,
      minWidth: 0,
      gap: 0,
      alignItems: 'flex-start',
    },
    hoursValuesRtl: {
      alignItems: 'flex-end',
    },
    hoursValue: {
      fontFamily: 'Rubik-Regular',
      fontSize: 16,
      lineHeight: 24,
      color: c.primaryText,
    },
    buttonDisabled: {
      opacity: 0.5,
    },
    photoModal: {
      flex: 1,
      backgroundColor: '#000000',
    },
    photoFull: {
      flex: 1,
    },
    photoClose: {
      position: 'absolute',
      zIndex: 2,
    },
    photoCloseLtr: {
      right: PAGE_HORIZONTAL_PADDING,
    },
    photoCloseRtl: {
      left: PAGE_HORIZONTAL_PADDING,
    },
  });
