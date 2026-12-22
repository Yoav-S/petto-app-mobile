import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ApiError } from '@/services/api';
import { getErrorMessage } from '@/services/errors';
import { t } from '@/i18n';
import {
  getPendingEmail,
  clearPendingEmail,
  verifyOtpAndSignIn,
  resendOtp,
  consumeVerifyScreenMessage,
} from '@/services/auth';
import { clearOnboardingComplete, getOnboardingComplete } from '@/services/onboarding';
import AppTextInput from '@/components/ui/AppTextInput';
import { dismissKeyboard } from '@/components/ui/keyboardUtils';
import { Radius, Spacing, type ThemeColors } from '@/constants/theme';
import { PAGE_HORIZONTAL_PADDING } from '@/constants/layout';
import { PRIMARY_BUTTON } from '@/constants/buttons';
import { useColors, useThemedStyles } from '@/context/ThemeContext';

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SEC = 20;

export default function VerifyEmailScreen() {
  const router = useRouter();
  const colors = useColors();
  const styles = useThemedStyles(makeStyles);
  const { height: screenHeight } = useWindowDimensions();
  const email = getPendingEmail() ?? '';
  const inputRef = useRef<TextInput>(null);
  const verifyLockRef = useRef(false);
  const verifiedRef = useRef(false);

  const [otp, setOtp] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SEC);
  const [info, setInfo] = useState('');

  const focusOtpInput = useCallback(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!email) {
      router.replace('/(auth)/' as never);
      return;
    }
    const flash = consumeVerifyScreenMessage();
    if (flash) setInfo(flash);
  }, [email, router]);

  useEffect(() => {
    const t = setTimeout(() => focusOtpInput(), 300);
    return () => clearTimeout(t);
  }, [focusOtpInput]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleVerify = useCallback(async (code?: string) => {
    const value = (code ?? otp).replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (verifiedRef.current || value.length !== OTP_LENGTH || verifyLockRef.current) {
      if (!verifiedRef.current && value.length !== OTP_LENGTH) {
        setError(t('errors.otp_length'));
        focusOtpInput();
      }
      return;
    }

    verifyLockRef.current = true;
    Keyboard.dismiss();
    setIsVerifying(true);
    setError('');
    setInfo('');
    try {
      const wasOnboarded = await getOnboardingComplete();
      const profile = await verifyOtpAndSignIn(email, value);
      verifiedRef.current = true;
      // Clear stale local onboarding flag if needed; RootLayoutNav routes once
      // AuthContext finishes sync — avoid racing a welcome flash from here.
      if (!profile.has_pets && wasOnboarded) {
        await clearOnboardingComplete();
      }
      // Keep the verifying spinner until root navigation replaces this screen.
      // Do not setIsVerifying(false) on success — that flash showed welcome briefly.
    } catch (err: unknown) {
      console.error(err);
      setError(getErrorMessage(err));
      focusOtpInput();
      verifyLockRef.current = false;
      setIsVerifying(false);
    }
  }, [email, focusOtpInput, otp]);

  const handleResend = async () => {
    if (cooldown > 0 || !email) return;
    setIsSending(true);
    setError('');
    try {
      await resendOtp(email);
      setCooldown(RESEND_COOLDOWN_SEC);
      setOtp('');
      setInfo(t('auth.code_resent'));
      focusOtpInput();
    } catch (err: unknown) {
      setError(getErrorMessage(err));
      if (err instanceof ApiError && err.retryAfterSec) {
        setCooldown(err.retryAfterSec);
      }
    } finally {
      setIsSending(false);
    }
  };

  const activeIndex = Math.min(otp.length, OTP_LENGTH - 1);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingTop: screenHeight * 0.06 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <Pressable accessible={false} onPress={dismissKeyboard} style={styles.dismissArea}>
          <View style={styles.card}>
            <Text style={styles.title}>{t('auth.verify_title')}</Text>
            <Text style={styles.subtitle}>
              {t('auth.verify_sent')}{'\n'}
              <Text style={styles.email}>{email}</Text>
            </Text>

            <Pressable
              style={styles.otpPressable}
              onPress={focusOtpInput}
              accessibilityRole="button"
              accessibilityLabel={t('auth.otp_a11y')}
            >
              <View style={[styles.otpRow, { direction: 'ltr' }]} pointerEvents="none">
                {Array.from({ length: OTP_LENGTH }).map((_, i) => {
                  const isActive = isFocused && i === activeIndex;
                  const isFilled = Boolean(otp[i]);
                  return (
                    <View
                      key={i}
                      style={[
                        styles.otpBox,
                        isFilled && styles.otpBoxFilled,
                        isActive && styles.otpBoxActive,
                      ]}
                    >
                      <Text style={styles.otpDigit}>{otp[i] ?? ''}</Text>
                      {isActive && !otp[i] ? <View style={styles.cursor} /> : null}
                    </View>
                  );
                })}
              </View>

              <AppTextInput
                ref={inputRef}
                style={styles.otpInputOverlay}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                maxLength={OTP_LENGTH}
                value={otp}
                onChangeText={(v) => {
                  const next = v.replace(/\D/g, '').slice(0, OTP_LENGTH);
                  setOtp(next);
                  if (error) setError('');
                  if (next.length === OTP_LENGTH) {
                    Keyboard.dismiss();
                    void handleVerify(next);
                  }
                }}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                caretHidden
                importantForAutofill="yes"
              />
            </Pressable>

            <Text style={styles.tapHint}>{t('auth.otp_edit_hint')}</Text>
            <Text style={styles.tapHint}>{t('auth.otp_spam_hint')}</Text>

            {info ? <Text style={styles.infoText}>{info}</Text> : null}
            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={[
                styles.button,
                (otp.length !== OTP_LENGTH || isVerifying) && styles.buttonDisabled,
              ]}
              onPress={() => {
                void handleVerify();
              }}
              disabled={otp.length !== OTP_LENGTH || isVerifying}
            >
              {isVerifying ? (
                <ActivityIndicator color={colors.surface} />
              ) : (
                <Text style={styles.buttonText}>{t('auth.verify')}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleResend}
              disabled={cooldown > 0 || isSending}
              style={styles.resendRow}
            >
              <Text style={[styles.resendText, cooldown > 0 && styles.resendMuted]}>
                {cooldown > 0
                  ? `${t('auth.didnt_receive')} ${t('auth.resend')} - 00:${String(cooldown).padStart(2, '0')}`
                  : isSending
                    ? t('auth.sending')
                    : `${t('auth.didnt_receive')} ${t('auth.resend')}`}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.backButton}
            onPress={() => {
              clearPendingEmail();
              router.back();
            }}
          >
            <Text style={styles.backText}>{t('auth.change_email')}</Text>
          </TouchableOpacity>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1 },
  dismissArea: {
    flexGrow: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: PAGE_HORIZONTAL_PADDING,
    justifyContent: 'flex-start',
    paddingBottom: Spacing.xl,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: Radius.lg ?? Radius.md,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: c.border,
  },
  title: {
    fontFamily: 'Rubik-SemiBold',
    fontSize: 22,
    color: c.primaryText,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontFamily: 'Rubik-Regular',
    fontSize: 15,
    color: c.secondaryText,
    textAlign: 'center',
    marginBottom: Spacing.xl,
    lineHeight: 22,
  },
  email: {
    fontFamily: 'Rubik-Medium',
    color: c.primaryText,
  },
  otpPressable: {
    position: 'relative',
    minHeight: 52,
    marginBottom: Spacing.xs,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  otpBox: {
    width: 44,
    height: 52,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.background,
  },
  otpBoxFilled: { borderColor: c.brand },
  otpBoxActive: {
    borderColor: c.brand,
    borderWidth: 2,
  },
  otpDigit: {
    fontFamily: 'Rubik-SemiBold',
    fontSize: 22,
    color: c.primaryText,
  },
  cursor: {
    position: 'absolute',
    bottom: 10,
    width: 2,
    height: 20,
    backgroundColor: c.brand,
  },
  otpInputOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0,
    fontSize: 1,
    color: 'transparent',
  },
  tapHint: {
    fontFamily: 'Rubik-Regular',
    fontSize: 12,
    color: c.secondaryText,
    textAlign: 'center',
    marginBottom: Spacing.md,
  },
  infoText: {
    fontFamily: 'Rubik-Regular',
    color: c.secondaryText,
    textAlign: 'center',
    marginBottom: Spacing.sm,
    fontSize: 13,
  },
  errorText: {
    fontFamily: 'Rubik-Regular',
    color: c.error,
    textAlign: 'center',
    marginBottom: Spacing.md,
    fontSize: 13,
  },
  button: {
    ...PRIMARY_BUTTON,
    backgroundColor: c.brand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  buttonDisabled: { backgroundColor: c.button.disabledBg },
  buttonText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 16,
    color: c.button.primaryText,
  },
  resendRow: { alignItems: 'center', marginTop: Spacing.lg },
  resendText: {
    fontFamily: 'Rubik-Medium',
    fontSize: 14,
    color: c.brand,
  },
  resendMuted: { color: c.brand, opacity: 0.55 },
  backButton: { alignItems: 'center', marginTop: Spacing.xl },
  backText: {
    fontFamily: 'Rubik-Regular',
    fontSize: 14,
    color: c.secondaryText,
  },
});
