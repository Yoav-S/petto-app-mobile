import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { requireOptionalNativeModule } from 'expo-modules-core';
import type { BlurViewProps } from 'expo-blur';
import { useActivePet } from '@/store/petStore';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { useHomePanelLayout } from '@/hooks/useHomePanelLayout';
import { Spacing, type ThemeColors } from '@/constants/theme';
import { useTheme, useThemedStyles } from '@/context/ThemeContext';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import { useAuth } from '@/context/AuthContext';
import { playPetSound } from '@/services/petSound';
import { firstIncludedPet, guardAddPet, guardAddReminder, guardSelectPet } from '@/services/subscription';
import type { Journal, Reminder } from '@/types/api';
import { isIsoDateToday, normalizeToDatePart, todayIsoDate } from '@/utils/calendar';
import { prefetchPetPhoto } from '@/utils/petPhotoSource';
import {
  usePetsQuery,
  useVaccinationsQuery,
  useRemindersQuery,
  useRecordsQuery,
} from '@/hooks/useCachedQueries';

import PetHeader from '@/components/home/PetHeader';
import VaccinesCard from '@/components/home/VaccinesCard';
import RemindersCard from '@/components/home/RemindersCard';
import HealthCard from '@/components/home/HealthCard';
import FABMenu from '@/components/home/FABMenu';
import PetProfilePanel from '@/components/home/PetProfilePanel';
import PetSwitcherSheet from '@/components/home/PetSwitcherSheet';
import { SignOutModal } from '@/components/ui/ConfirmModal';
import { pushDirect } from '@/utils/navigation';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

const blurModule = requireOptionalNativeModule('ExpoBlurView')
  ? (require('expo-blur') as { BlurView?: React.ComponentType<BlurViewProps>; default?: React.ComponentType<BlurViewProps> })
  : null;
const BlurView = blurModule?.BlurView ?? blurModule?.default ?? null;

function reminderToScheduledAt(reminder: Reminder): string {
  return `${reminder.date}T${reminder.time}:00`;
}

type HomeReminder = {
  title: string;
  scheduled_at: string;
  status: 'today' | 'scheduled';
};

function healthRecordToReminder(record: Journal): HomeReminder | null {
  const date = normalizeToDatePart(record.linked_reminder_date ?? undefined);
  const time = record.linked_reminder_time?.trim();
  if (!date || !time) return null;
  if (date < todayIsoDate()) return null;
  return {
    title: record.title,
    scheduled_at: `${date}T${time}:00`,
    status: isIsoDateToday(date) ? 'today' : 'scheduled',
  };
}

function dedupeReminders(items: HomeReminder[]): HomeReminder[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = `${item.scheduled_at}|${item.title}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function sortByScheduledAt(items: HomeReminder[]): HomeReminder[] {
  return [...items].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
}

function pickNextReminder(
  apiToday: Reminder[],
  apiUpcoming: Reminder[],
  healthRecords: Journal[],
): { next: HomeReminder | null; count: number } {
  const healthReminders = healthRecords
    .map(healthRecordToReminder)
    .filter((r): r is HomeReminder => r != null);

  const today = dedupeReminders(
    sortByScheduledAt([
      ...apiToday.map((r) => ({
        title: r.title,
        scheduled_at: reminderToScheduledAt(r),
        status: 'today' as const,
      })),
      ...healthReminders.filter((r) => r.status === 'today'),
    ]),
  );

  const upcoming = dedupeReminders(
    sortByScheduledAt([
      ...apiUpcoming.map((r) => ({
        title: r.title,
        scheduled_at: reminderToScheduledAt(r),
        status: 'scheduled' as const,
      })),
      ...healthReminders.filter((r) => r.status === 'scheduled'),
    ]),
  );

  return {
    next: today[0] ?? upcoming[0] ?? null,
    count: today.length + upcoming.length,
  };
}

function pickLatestHealthRecord(records: Journal[]): Journal | null {
  if (!records.length) return null;
  return (
    [...records].sort((a, b) => {
      const aTime = a.updated_at ?? a.created_at;
      const bTime = b.updated_at ?? b.created_at;
      return bTime.localeCompare(aTime);
    })[0] ?? null
  );
}

export default function HomeScreen() {
  const styles = useThemedStyles(makeStyles);
  const { isDark } = useTheme();
  const { isRTL } = useLocale();
  const { halfCardHeight, journalCardHeight, cardRowGap, halfCardGap, fabBottom } = useHomePanelLayout();
  const router = useRouter();
  const { user, isLoading: authLoading, syncError, retryBackendSync, isSyncing, signOut } = useAuth();
  const { activePetId, setActivePetId } = useActivePet();
  const cardsRowDir = headerRowDirection(isRTL);

  const [fabOpen, setFabOpen] = useState(false);
  const [switchVisible, setSwitchVisible] = useState(false);
  const [petTab, setPetTab] = useState<'overview' | 'about'>('overview');
  const [signOutVisible, setSignOutVisible] = useState(false);

  const petsQuery = usePetsQuery(Boolean(user) && !authLoading);
  const pets = petsQuery.data ?? [];

  const resolvedPetId = useMemo(() => {
    if (!pets.length) return null;
    const included = firstIncludedPet(pets);
    if (activePetId) {
      const current = pets.find((p) => p.id === activePetId);
      if (current && !current.locked) return current.id;
    }
    return included?.id ?? null;
  }, [activePetId, pets]);

  useEffect(() => {
    if (resolvedPetId && resolvedPetId !== activePetId) {
      void setActivePetId(resolvedPetId);
    }
  }, [resolvedPetId, activePetId, setActivePetId]);

  const pet = useMemo(
    () => (resolvedPetId ? pets.find((p) => p.id === resolvedPetId) ?? pets[0] ?? null : null),
    [pets, resolvedPetId],
  );

  const vaccinesQuery = useVaccinationsQuery(resolvedPetId);
  const todayQuery = useRemindersQuery(resolvedPetId, 'today');
  const upcomingQuery = useRemindersQuery(resolvedPetId, 'upcoming');
  const recentQuery = useRemindersQuery(resolvedPetId, 'recent');
  const recordsQuery = useRecordsQuery(resolvedPetId, 'active');
  const resolvedRecordsQuery = useRecordsQuery(resolvedPetId, 'resolved');

  const latestVaccine = vaccinesQuery.data?.[0] ?? null;
  const { nextReminder, upcomingCount, latestRecord, remindersAllDone, journalAllDone } =
    useMemo(() => {
    const today = todayQuery.data ?? [];
    const upcoming = upcomingQuery.data ?? [];
    const recent = recentQuery.data ?? [];
    const records = recordsQuery.data ?? [];
    const resolved = resolvedRecordsQuery.data ?? [];
    const { next, count } = pickNextReminder(today, upcoming, records);
    const record = pickLatestHealthRecord(records);
    const hasAnyReminders = today.length + upcoming.length + recent.length > 0;
    const hasAnyRecords = records.length + resolved.length > 0;
    return {
      nextReminder: next
        ? {
            title: next.title,
            scheduled_at: next.scheduled_at,
            status: next.status as 'today' | 'scheduled' | 'missed' | 'completed',
          }
        : null,
      upcomingCount: count,
      latestRecord: record
        ? {
            type: record.title,
            description: record.description?.trim() || undefined,
            date: record.created_at,
            reminder_date: record.linked_reminder_date ?? undefined,
            reminder_time: record.linked_reminder_time ?? undefined,
          }
        : null,
      remindersAllDone: !next && hasAnyReminders,
      journalAllDone: !record && hasAnyRecords,
    };
  }, [
    todayQuery.data,
    upcomingQuery.data,
    recentQuery.data,
    recordsQuery.data,
    resolvedRecordsQuery.data,
  ]);

  const domainFetching =
    Boolean(resolvedPetId) &&
    (vaccinesQuery.isFetching ||
      todayQuery.isFetching ||
      upcomingQuery.isFetching ||
      recentQuery.isFetching ||
      recordsQuery.isFetching ||
      resolvedRecordsQuery.isFetching);

  const hasCachedHome =
    petsQuery.isSuccess ||
    Boolean(vaccinesQuery.data) ||
    Boolean(todayQuery.data) ||
    Boolean(recordsQuery.data);

  /** Only block UI on first load with no cache — otherwise show stale data. */
  const loading =
    authLoading ||
    (petsQuery.isLoading && !petsQuery.data) ||
    (Boolean(resolvedPetId) && !hasCachedHome && domainFetching);

  const fetchError = petsQuery.error
    ? getErrorMessage(petsQuery.error)
    : vaccinesQuery.error
      ? getErrorMessage(vaccinesQuery.error)
      : todayQuery.error
        ? getErrorMessage(todayQuery.error)
        : recordsQuery.error
          ? getErrorMessage(recordsQuery.error)
          : null;

  const refetchHome = useCallback(() => {
    void vaccinesQuery.refetch();
    void todayQuery.refetch();
    void upcomingQuery.refetch();
    void recentQuery.refetch();
    void recordsQuery.refetch();
    void resolvedRecordsQuery.refetch();
  }, [
    vaccinesQuery.refetch,
    todayQuery.refetch,
    upcomingQuery.refetch,
    recentQuery.refetch,
    recordsQuery.refetch,
    resolvedRecordsQuery.refetch,
  ]);

  useFocusEffect(
    useCallback(() => {
      setSwitchVisible(false);
      setFabOpen(false);
    }, []),
  );

  // Writes invalidate these queries (and React Query refetches them), so on
  // return only refresh what is actually stale — cache paints instantly.
  useFocusRefresh(() => {
    if (authLoading || !user) return;
    for (const query of [
      vaccinesQuery,
      todayQuery,
      upcomingQuery,
      recentQuery,
      recordsQuery,
      resolvedRecordsQuery,
    ]) {
      if (query.isStale && !query.isFetching) void query.refetch();
    }
  });

  const handleSelectPet = async (petId: string) => {
    const nextPet = pets.find((p) => p.id === petId);
    if (
      !(await guardSelectPet(router, nextPet, {
        onBeforeNavigate: () => setSwitchVisible(false),
      }))
    ) {
      return;
    }
    setSwitchVisible(false);
    playPetSound(nextPet?.type);
    if (petId !== activePetId) {
      void prefetchPetPhoto(nextPet?.photo_url);
      await setActivePetId(petId);
    }
  };

  const handleAddPet = async () => {
    if (
      !(await guardAddPet(router, pets.length, {
        onBeforeNavigate: () => setSwitchVisible(false),
      }))
    ) {
      return;
    }
    setSwitchVisible(false);
    router.push('/pets/add' as never);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <View style={styles.screen}>
        <View style={styles.homeFrame}>
          <PetHeader
            pet={pet}
            loading={loading}
            switchOpen={switchVisible}
            onSwitchPress={() => setSwitchVisible(true)}
            onReturnHome={() => router.back()}
            onEditProfile={() => router.push('/profile/edit' as never)}
          >
            <View style={[styles.tabs, cardsRowDir, isRTL ? styles.tabsRtl : styles.tabsLtr]}>
              {(['overview', 'about'] as const).map((tab) => {
                const selected = petTab === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    style={[styles.tab, selected && styles.tabOn]}
                    onPress={() => setPetTab(tab)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    {!selected && BlurView ? (
                      <BlurView
                        pointerEvents="none"
                        intensity={40}
                        tint={isDark ? 'dark' : 'light'}
                        blurReductionFactor={1}
                        experimentalBlurMethod="dimezisBlurView"
                        style={styles.tabBlur}
                      />
                    ) : null}
                    <View style={styles.tabLabel}>
                      <Text style={[styles.tabText, selected && styles.tabTextOn]}>
                        {tab === 'overview'
                          ? t('profile.tab_overview')
                          : t('profile.tab_details')}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
            {petTab === 'about' ? (
              <View style={styles.aboutWrap}>
                <PetProfilePanel pet={pet} />
              </View>
            ) : (
              <View style={[styles.cardsGrid, { gap: cardRowGap }]} pointerEvents="auto">
                <View style={[styles.row, cardsRowDir, { height: halfCardHeight, gap: halfCardGap }]}>
                  <VaccinesCard
                    latestVaccine={
                      latestVaccine
                        ? {
                            name: latestVaccine.name,
                            date: latestVaccine.date,
                            next_date: latestVaccine.next_date ?? undefined,
                          }
                        : null
                    }
                    loading={loading}
                    onPress={() => router.push('/vaccines' as never)}
                  />
                  <RemindersCard
                    nextReminder={nextReminder}
                    upcomingCount={upcomingCount}
                    allDoneToday={remindersAllDone}
                    loading={loading}
                    onPress={() => router.push('/reminders' as never)}
                  />
                </View>

                <View style={[styles.healthWrap, { height: journalCardHeight }]}>
                  <HealthCard
                    latestRecord={latestRecord}
                    allDoneToday={journalAllDone}
                    loading={loading}
                    onPress={() => router.push('/journal' as never)}
                  />
                </View>
              </View>
            )}
          </PetHeader>

          {(syncError || fetchError) ? (
            <View style={styles.errorBanner} pointerEvents="box-none">
              <View style={styles.errorBannerCard}>
                <Text style={[styles.errorBannerText, textAlignStart()]}>{syncError ?? fetchError}</Text>
                <TouchableOpacity
                  onPress={() => {
                    if (syncError) retryBackendSync();
                    else refetchHome();
                  }}
                  disabled={isSyncing}
                >
                  <Text style={[styles.errorBannerAction, textAlignStart()]}>
                    {isSyncing ? t('common.loading') : t('common.retry')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}
        </View>

        {pet ? (
          <FABMenu
            bottom={fabBottom}
            open={fabOpen}
            onOpenChange={setFabOpen}
            onVaccinePress={() => pushDirect('/vaccines/add')}
            onHealthPress={() => pushDirect('/journal/add')}
            onReminderPress={() => {
              void (async () => {
                if (!(await guardAddReminder(router, pets))) return;
                pushDirect('/reminders/add');
              })();
            }}
          />
        ) : null}
      </View>

      <PetSwitcherSheet
        visible={switchVisible}
        pets={pets}
        activePetId={activePetId}
        onClose={() => setSwitchVisible(false)}
        onSelectPet={(petId) => {
          void handleSelectPet(petId);
        }}
        onAddPet={() => {
          void handleAddPet();
        }}
      />
      <SignOutModal
        visible={signOutVisible}
        onCancel={() => setSignOutVisible(false)}
        onConfirm={() => {
          setSignOutVisible(false);
          void signOut();
        }}
      />
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: 'transparent',
    },
    screen: {
      flex: 1,
      overflow: 'visible',
      position: 'relative',
    },
    homeFrame: {
      flex: 1,
      position: 'relative',
      width: '100%',
      overflow: 'visible',
      zIndex: 0,
    },
    errorBanner: {
      position: 'absolute',
      top: Spacing.sm,
      left: PAGE_HORIZONTAL_PADDING,
      right: PAGE_HORIZONTAL_PADDING,
      zIndex: 100,
      elevation: 8,
    },
    errorBannerCard: {
      padding: Spacing.md,
      backgroundColor: c.surface,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
      boxShadow: '0px 2px 6px rgba(0, 0, 0, 0.120)',
      elevation: 4,
    },
    errorBannerText: {
      fontFamily: 'Rubik-Regular',
      fontSize: 13,
      color: c.secondaryText,
      marginBottom: 4,
    },
    errorBannerAction: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      color: c.primaryText,
    },
    tabs: {
      alignItems: 'center',
      gap: 8,
    },
    tabsLtr: {
      alignSelf: 'flex-start',
    },
    tabsRtl: {
      alignSelf: 'flex-end',
    },
    tab: {
      height: 32,
      boxSizing: 'border-box',
      borderRadius: 10,
      paddingTop: 6,
      paddingRight: 10,
      paddingBottom: 6,
      paddingLeft: 10,
      // Unmarked: #F6F7F9 + blur(40). Dark twin: panel.
      backgroundColor: c.panel,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabOn: {
      backgroundColor: c.brandDark,
    },
    tabBlur: {
      ...StyleSheet.absoluteFillObject,
    },
    tabLabel: {
      height: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
    tabText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: Platform.OS === 'ios' ? 16 : 20,
      includeFontPadding: false,
      textAlign: 'center',
      textAlignVertical: 'center',
      color: c.primaryText,
    },
    tabTextOn: {
      color: c.button.primaryText,
    },
    aboutWrap: {
      marginTop: 16,
    },
    cardsGrid: {
      width: '100%',
      marginTop: 16,
      overflow: 'visible',
    },
    row: {
      alignItems: 'stretch',
      overflow: 'visible',
    },
    healthWrap: {
      position: 'relative',
      overflow: 'visible',
    },
  });
