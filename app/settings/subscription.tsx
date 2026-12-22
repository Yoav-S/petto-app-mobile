import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Alert,
  ScrollView,
  AppState,
  type AppStateStatus,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import HeaderScrollLayout from '@/components/ui/HeaderScrollLayout';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { Ionicons } from '@expo/vector-icons';
import { type ThemeColors } from '@/constants/theme';
import { t } from '@/i18n';
import { useColors, useThemedStyles } from '@/context/ThemeContext';
import SettingsHeader from '@/components/settings/SettingsHeader';
import PremiumSuccessModal from '@/components/settings/PremiumSuccessModal';
import ConfirmModal from '@/components/ui/ConfirmModal';
import {
  getMyProfile,
  isPremiumPlan,
  syncSubscriptionFromStore,
} from '@/services/subscription';
import {
  getLocalizedPriceString,
  getPremiumStoreSnapshot,
  openSubscriptionManagement,
  purchasePremium,
  restorePremium,
  subscribeToPremiumStoreUpdates,
  syncPurchasesWithStore,
} from '@/services/purchases';
import { formatDisplayDateLong, formatDisplayHourMinute } from '@/utils/calendar';
import type { UserSubscription } from '@/types/api';
import { useLocale } from '@/context/LocaleContext';
import { headerRowDirection, textAlignStart } from '@/utils/rtl';

type PlanId = 'free' | 'premium';

function CurrentPlanBadge() {
  const styles = useThemedStyles(makeStyles);
  const { isRTL } = useLocale();
  return (
    <View style={[styles.badge, isRTL ? styles.badgeRtl : styles.badgeLtr]} pointerEvents="none">
      <Text style={styles.badgeText}>{t('settings.current_plan')}</Text>
    </View>
  );
}

function PlanCheckbox({ selected }: { selected: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  return (
    <View style={[styles.checkbox, selected && styles.checkboxChecked]}>
      {selected ? (
        <Ionicons name="checkmark" size={16} color={colors.button.primaryText} />
      ) : null}
    </View>
  );
}

export default function SubscriptionSettingsScreen() {
  const styles = useThemedStyles(makeStyles);
  const colors = useColors();
  const { isRTL } = useLocale();
  const rowDir = headerRowDirection(isRTL);
  const align = textAlignStart();

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<PlanId>('free');
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [priceLabel, setPriceLabel] = useState(t('settings.plan_premium_price'));
  const [successVisible, setSuccessVisible] = useState(false);
  const [downgradeVisible, setDowngradeVisible] = useState(false);

  const refresh = useCallback(async (opts?: { fresh?: boolean }) => {
    await syncPurchasesWithStore();
    try {
      const profile = await getMyProfile();
      const sub = profile.subscription ?? null;
      const snapshot = await getPremiumStoreSnapshot({ fresh: opts?.fresh });
      const merged: UserSubscription | null =
        sub && snapshot
          ? {
              ...sub,
              will_renew: snapshot.willRenew,
              expires_at: snapshot.expirationISO ?? sub.expires_at,
            }
          : sub;
      setSubscription(merged);
      setPlan(isPremiumPlan(merged) ? 'premium' : 'free');
      const expirationChanged =
        Boolean(snapshot?.expirationISO) &&
        Date.parse(snapshot?.expirationISO ?? '') !== Date.parse(sub?.expires_at ?? '');
      if (
        sub &&
        merged &&
        snapshot &&
        isPremiumPlan(merged) &&
        (snapshot.willRenew !== Boolean(sub.will_renew) || expirationChanged)
      ) {
        try {
          await syncSubscriptionFromStore({
            will_renew: snapshot.willRenew,
            expires_at: snapshot.expirationISO ?? sub.expires_at ?? null,
            product_id: sub.product_id ?? null,
          });
        } catch {
          // Webhook / next focus still reconciles Mongo.
        }
      }
    } catch {
      setSubscription(null);
      setPlan('free');
    }
    try {
      const live = await getLocalizedPriceString();
      if (live) setPriceLabel(`${live}/${t('settings.plan_month_short')}`);
    } catch {
      // Keep fallback translated price.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await refresh();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      if (next === 'active') void refresh({ fresh: true });
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => subscribeToPremiumStoreUpdates(() => void refresh()), [refresh]);

  const openSubscriptionSettings = useCallback(async () => {
    setBusy(true);
    try {
      await openSubscriptionManagement(subscription?.product_id);
    } catch {
      Alert.alert(t('common.error'), t('settings.manage_subscription_failed'));
    } finally {
      setBusy(false);
      void refresh({ fresh: true });
    }
  }, [refresh, subscription?.product_id]);

  const handleSelectFree = () => {
    if (plan !== 'premium' || busy) return;
    if (subscription?.will_renew === false) return;
    setDowngradeVisible(true);
  };

  const handleSelectPremium = async () => {
    if (plan === 'premium') return;
    setBusy(true);
    try {
      const result = await purchasePremium();
      if (result.status === 'cancelled') {
        Alert.alert(t('settings.subscription'), t('settings.purchase_cancelled'));
        return;
      }
      if (result.status === 'unavailable') {
        Alert.alert(t('settings.subscription'), result.message);
        return;
      }
      if (result.status === 'error') {
        Alert.alert(t('common.error'), result.message);
        return;
      }
      if (result.status !== 'success') return;
      if (result.premium) setPlan('premium');
      setSuccessVisible(true);
      setTimeout(() => {
        void refresh();
      }, 1500);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async () => {
    setBusy(true);
    try {
      const result = await restorePremium();
      if (result.status === 'success') {
        Alert.alert(
          t('settings.subscription'),
          result.premium ? t('settings.restore_success') : t('settings.restore_none'),
        );
        if (result.premium) setPlan('premium');
        void refresh({ fresh: true });
        return;
      }
      if (result.status === 'unavailable' || result.status === 'error') {
        Alert.alert(t('common.error'), result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const expiresAtDate = subscription?.expires_at ? new Date(subscription.expires_at) : null;
  const expiryLabel =
    expiresAtDate && !Number.isNaN(expiresAtDate.getTime())
      ? `${formatDisplayDateLong(expiresAtDate)}, ${formatDisplayHourMinute(
          expiresAtDate.getHours(),
          expiresAtDate.getMinutes(),
        )}`
      : null;
  const downgradePending = plan === 'premium' && subscription?.will_renew === false;

  return (
    <>
      <PremiumSuccessModal
        visible={successVisible}
        onClose={() => setSuccessVisible(false)}
      />
      <HeaderScrollLayout header={<SettingsHeader title={t('settings.subscription')} rounded />}>
        {({ paddingTop, paddingBottom, scrollMetricsProps }) =>
          loading ? (
            <View style={[styles.loadingWrap, { paddingTop }]}>
              <ActivityIndicator color={colors.brand} />
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={[
                styles.content,
                {
                  paddingTop,
                  paddingBottom: paddingBottom + 40,
                },
              ]}
              showsVerticalScrollIndicator={false}
              onLayout={scrollMetricsProps.onLayout}
              onContentSizeChange={scrollMetricsProps.onContentSizeChange}
            >
              <View style={styles.cardWrap}>
                {plan === 'free' ? <CurrentPlanBadge /> : null}
                <Pressable
                  style={[styles.freeCard, rowDir, plan === 'free' && styles.cardCurrent]}
                  onPress={handleSelectFree}
                  disabled={busy || plan !== 'premium'}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: plan === 'free' }}
                >
                  <View style={styles.freeLeft}>
                    <Text style={[styles.planTitle, align]}>{t('settings.plan_free')}</Text>
                    <View style={styles.freeBullets}>
                      <Text style={[styles.bullet, align]}>{t('settings.plan_free_pets')}</Text>
                      <Text style={[styles.bullet, align]}>{t('settings.plan_free_reminders')}</Text>
                    </View>
                  </View>
                  <PlanCheckbox selected={plan === 'free'} />
                </Pressable>
              </View>

              <View style={[styles.cardWrap, styles.premiumWrap]}>
                {plan === 'premium' ? <CurrentPlanBadge /> : null}
                <Pressable
                  style={[styles.premiumCard, plan === 'premium' && styles.cardCurrent]}
                  onPress={() => {
                    void handleSelectPremium();
                  }}
                  disabled={busy}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: plan === 'premium' }}
                >
                    <View style={[styles.premiumInner, rowDir]}>
                    <View style={styles.premiumCopy}>
                      <View style={styles.premiumHead}>
                        <View style={styles.premiumTitles}>
                          <Text style={[styles.planTitle, align]}>{t('settings.plan_premium')}</Text>
                          <Text style={[styles.price, align]}>{priceLabel}</Text>
                        </View>
                        <Text style={[styles.tagline, align]}>{t('settings.plan_premium_tagline')}</Text>
                      </View>
                      <View style={styles.premiumBullets}>
                        <Text style={[styles.bullet, align]}>{t('settings.plan_premium_pets')}</Text>
                        <Text style={[styles.bullet, align]}>{t('settings.plan_premium_reminders')}</Text>
                      </View>
                    </View>
                    <PlanCheckbox selected={plan === 'premium'} />
                  </View>
                </Pressable>
              </View>

              {plan === 'premium' && expiryLabel ? (
                <View style={styles.statusBlock}>
                  {downgradePending ? (
                    <>
                      <Text style={styles.statusNote}>
                        {`${t('settings.downgrade_until')} ${expiryLabel}`}
                      </Text>
                      <Text style={styles.statusHint}>{t('settings.downgrade_until_tail')}</Text>
                      <Text style={styles.statusHint}>{t('settings.keep_premium_hint')}</Text>
                      <Pressable
                        style={styles.keepPremiumBtn}
                        onPress={() => {
                          void openSubscriptionSettings();
                        }}
                        disabled={busy}
                        accessibilityRole="button"
                      >
                        {busy ? (
                          <ActivityIndicator color={colors.button.primaryText} />
                        ) : (
                          <Text style={styles.keepPremiumText}>{t('settings.keep_premium')}</Text>
                        )}
                      </Pressable>
                    </>
                  ) : (
                    <Text style={styles.statusNote}>
                      {`${t('settings.subscription_renews_on')} ${expiryLabel}`}
                    </Text>
                  )}
                </View>
              ) : null}

              <View style={styles.legalBlock}>
                <Text style={styles.disclosure}>{t('settings.subscription_disclosure')}</Text>
                <View style={styles.linkRow}>
                  <Pressable
                    onPress={() => {
                      void handleRestore();
                    }}
                    disabled={busy}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={styles.link}>{t('settings.restore_purchases')}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      void openSubscriptionSettings();
                    }}
                    disabled={busy}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={styles.link}>{t('settings.manage_subscription')}</Text>
                  </Pressable>
                </View>
                <View style={styles.linkRow}>
                  <Pressable onPress={() => router.push('/settings/terms')} accessibilityRole="link" hitSlop={8}>
                    <Text style={styles.link}>{t('settings.terms')}</Text>
                  </Pressable>
                  <Pressable onPress={() => router.push('/settings/privacy')} accessibilityRole="link" hitSlop={8}>
                    <Text style={styles.link}>{t('settings.privacy')}</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          )
        }
      </HeaderScrollLayout>
      <ConfirmModal
        visible={downgradeVisible}
        title={t('settings.downgrade_title')}
        message={t('settings.downgrade_body')}
        confirmText={t('settings.downgrade_confirm')}
        cancelText={t('settings.downgrade_stay')}
        variant="primary"
        onCancel={() => setDowngradeVisible(false)}
        onConfirm={() => {
          setDowngradeVisible(false);
          void openSubscriptionSettings();
        }}
      />
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    scroll: {
      flex: 1,
    },
    loadingWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: PAGE_HORIZONTAL_PADDING,
      gap: 22,
    },
    cardWrap: {
      position: 'relative',
    },
    premiumWrap: {
      marginTop: 0,
    },
    badge: {
      position: 'absolute',
      top: -12,
      zIndex: 2,
      height: 24,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: c.brandDark,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeLtr: {
      right: 16,
    },
    badgeRtl: {
      left: 16,
    },
    badgeText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 12,
      lineHeight: 16,
      color: c.button.primaryText,
      textAlign: 'center',
    },
    freeCard: {
      backgroundColor: c.surface,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: 106,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 2,
    },
    premiumCard: {
      backgroundColor: c.surface,
      borderRadius: 12,
      padding: 16,
      minHeight: 150,
      shadowColor: '#2D2D2A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.04,
      shadowRadius: 20,
      boxShadow: '0px 4px 20px rgba(45, 45, 42, 0.040)',
      elevation: 2,
    },
    cardCurrent: {
      borderWidth: 1,
      borderColor: c.border,
    },
    freeLeft: {
      width: 196,
      gap: 12,
    },
    freeBullets: {
      gap: 6,
    },
    planTitle: {
      fontFamily: 'Rubik-Medium',
      fontSize: 20,
      lineHeight: 24,
      color: c.primaryText,
    },
    bullet: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.primaryText,
    },
    premiumInner: {
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    premiumCopy: {
      flex: 1,
      maxWidth: 264,
      gap: 12,
    },
    premiumHead: {
      gap: 6,
    },
    premiumTitles: {
      gap: 2,
    },
    price: {
      fontFamily: 'Rubik-Medium',
      fontSize: 16,
      lineHeight: 20,
      color: c.primaryText,
    },
    tagline: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
    },
    premiumBullets: {
      gap: 6,
    },
    checkbox: {
      width: 20,
      height: 20,
      margin: 2,
      boxSizing: 'border-box',
      borderRadius: 999,
      borderWidth: 2,
      borderColor: c.brand,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    checkboxChecked: {
      backgroundColor: c.brand,
      borderColor: c.brand,
    },
    statusBlock: {
      gap: 8,
      marginTop: -4,
      alignItems: 'center',
    },
    statusNote: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.primaryText,
      textAlign: 'center',
    },
    statusHint: {
      fontFamily: 'Rubik-Regular',
      fontSize: 14,
      lineHeight: 20,
      color: c.secondaryText,
      textAlign: 'center',
    },
    keepPremiumBtn: {
      marginTop: 8,
      minHeight: 44,
      minWidth: 168,
      maxWidth: '100%',
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: c.button.primaryBg,
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
    },
    legalBlock: {
      gap: 12,
      alignItems: 'center',
    },
    disclosure: {
      fontFamily: 'Rubik-Regular',
      fontSize: 12,
      lineHeight: 16,
      color: c.secondaryText,
      textAlign: 'center',
    },
    linkRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      columnGap: 20,
      rowGap: 8,
    },
    link: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 20,
      color: c.brand,
    },
    keepPremiumText: {
      fontFamily: 'Rubik-Medium',
      fontSize: 14,
      lineHeight: 18,
      color: c.button.primaryText,
      textAlign: 'center',
      flexShrink: 1,
    },
  });
