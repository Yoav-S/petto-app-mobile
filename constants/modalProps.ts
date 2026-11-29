import { Platform, type ModalProps } from 'react-native';

/**
 * Shared RN Modal props so Android keeps the same edge-to-edge /
 * transparent system navigation bar as the main Activity.
 * Without these, light-mode dialogs flash a solid bottom system bar.
 */
export const EDGE_TO_EDGE_MODAL_PROPS = {
  transparent: true,
  statusBarTranslucent: true,
  navigationBarTranslucent: true,
  presentationStyle:
    Platform.OS === 'ios' ? ('overFullScreen' as const) : undefined,
} satisfies Partial<ModalProps>;
