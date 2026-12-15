import type { ImageSourcePropType } from 'react-native';
import type { BusinessCategory } from '@/services/places';

export const CATEGORY_ART: Record<BusinessCategory, ImageSourcePropType> = {
  veterinarian: require('@/assets/images/categories/veterinary.png'),
  groomer: require('@/assets/images/categories/grooming.png'),
  pet_store: require('@/assets/images/categories/shops.png'),
  pharmacy: require('@/assets/images/categories/pharmacy.png'),
  pet_friendly: require('@/assets/images/categories/pet-friendly.png'),
  pet_sitter: require('@/assets/images/categories/pet-friendly.png'),
  dog_walker: require('@/assets/images/categories/pet-friendly.png'),
  animal_shelter: require('@/assets/images/categories/pet-friendly.png'),
  dog_trainer: require('@/assets/images/categories/grooming.png'),
};

const PIN_BG_LIGHT: Record<BusinessCategory, string> = {
  veterinarian: '#DCEFEA',
  groomer: '#F8E4E8',
  pharmacy: '#FCEFD6',
  pet_store: '#E4F3EA',
  pet_friendly: '#E8EEF8',
  pet_sitter: '#E8EEF8',
  dog_walker: '#E4F3EA',
  animal_shelter: '#DCEFEA',
  dog_trainer: '#F8E4E8',
};

const PIN_BG_DARK: Record<BusinessCategory, string> = {
  veterinarian: '#1E3A36',
  groomer: '#4B3135',
  pharmacy: '#3F3420',
  pet_store: '#233A2F',
  pet_friendly: '#24364D',
  pet_sitter: '#24364D',
  dog_walker: '#233A2F',
  animal_shelter: '#1E3A36',
  dog_trainer: '#4B3135',
};

export function categoryPinBg(category: BusinessCategory, isDark: boolean): string {
  return (isDark ? PIN_BG_DARK : PIN_BG_LIGHT)[category];
}
