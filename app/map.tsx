import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import MapExplore from '@/components/map/MapExplore';
import BusinessMap from '@/components/map/BusinessMap';

/** `/map` explores every place; `/map?businessId=…` shows one business's branches. */
export default function MapScreen() {
  const { businessId } = useLocalSearchParams<{ businessId?: string }>();
  return businessId ? <BusinessMap /> : <MapExplore />;
}
