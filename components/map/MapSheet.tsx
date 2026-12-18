import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type FlatList, type ListRenderItem } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  runOnJS,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { type ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/context/ThemeContext';

export type SheetSnap = 'down' | 'standard' | 'up';

/** Gap under the places-count text in the collapsed sheet, so the card image stays hidden. */
export const SHEET_COUNT_GAP = 12;
/** Handle, count line, and the 12px gap. Replaced by the measured head height once it lays out. */
export const SHEET_HEAD = 8 + 5 + 10 + 22 + SHEET_COUNT_GAP;
/** Space between the sheet head and the first place card image. */
export const SHEET_LIST_PAD_TOP = 16;
/** Collapsed (“barely seen”) sheet height. */
const COLLAPSED_VISIBLE = 60;
/** Halfway-open sheet height (~50px shorter than the old ~280 ratio-based peek). */
const STANDARD_VISIBLE = 225;
/**
 * When fully open, tuck the places-count head under the map search header so the
 * first card image sits this far below that header.
 */
const OPEN_IMAGE_FROM_HEADER = 16;
const SLOP = 8;
const SNAP_MS = 260;

export function sheetSnapTops(frameHeight: number, topLimit: number, collapsedHeight: number) {
  const head = collapsedHeight > 0 ? collapsedHeight : SHEET_HEAD;
  // Pull the open sheet up so the count sits under the pinned header.
  const up = Math.max(0, topLimit + OPEN_IMAGE_FROM_HEADER - head - SHEET_LIST_PAD_TOP);
  const down = Math.max(up, frameHeight - COLLAPSED_VISIBLE);
  const standard = Math.min(
    down,
    Math.max(up + 80, frameHeight - STANDARD_VISIBLE),
  );
  return { up, standard, down };
}

interface MapSheetProps<T> {
  frameHeight: number;
  /** Screen y where the expanded sheet stops, right under the pinned search and filters. */
  topLimit: number;
  bottomInset: number;
  snap: SheetSnap;
  onSnapChange: (snap: SheetSnap) => void;
  /** Screen y of the sheet's top edge. Floating map controls ride on it. */
  sheetTop: SharedValue<number>;
  head: React.ReactNode;
  data: T[];
  renderItem: ListRenderItem<T>;
  keyExtractor: (item: T) => string;
  ListEmptyComponent?: React.ReactElement | null;
}

/**
 * One bottom sheet with three resting heights over the map. The handle row
 * drags it from any state; the list drags it until it is fully up, then scrolls.
 * A pull down from the top of the scrolled list takes it back down.
 */
export default function MapSheet<T>({
  frameHeight,
  topLimit,
  bottomInset,
  snap,
  onSnapChange,
  sheetTop,
  head,
  data,
  renderItem,
  keyExtractor,
  ListEmptyComponent,
}: MapSheetProps<T>) {
  const styles = useThemedStyles(makeStyles);
  const listRef = useAnimatedRef<FlatList<T>>();
  const [collapsedHeight, setCollapsedHeight] = useState(SHEET_HEAD);
  const tops = useMemo(
    () => sheetSnapTops(frameHeight, topLimit, collapsedHeight),
    [collapsedHeight, frameHeight, topLimit],
  );
  const upY = useSharedValue(tops.up);
  const standardY = useSharedValue(tops.standard);
  const downY = useSharedValue(tops.down);
  const target = useSharedValue<SheetSnap>(snap);
  const scrollY = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const dragging = useSharedValue(false);
  const ready = frameHeight > 0;

  const settled = useCallback((next: SheetSnap) => onSnapChange(next), [onSnapChange]);

  useEffect(() => {
    upY.value = tops.up;
    standardY.value = tops.standard;
    downY.value = tops.down;
    const y = target.value === 'up' ? tops.up : target.value === 'down' ? tops.down : tops.standard;
    cancelAnimation(sheetTop);
    sheetTop.value = y;
  }, [downY, sheetTop, standardY, target, tops, upY]);

  useEffect(() => {
    if (target.value === snap) return;
    target.value = snap;
    const y = snap === 'up' ? tops.up : snap === 'down' ? tops.down : tops.standard;
    if (snap !== 'up') scrollTo(listRef, 0, 0, false);
    sheetTop.value = withTiming(y, { duration: SNAP_MS });
  }, [listRef, sheetTop, snap, target, tops]);

  const { headGesture, listGesture } = useMemo(() => {
    const move = (dy: number) => {
      'worklet';
      sheetTop.value = Math.min(downY.value, Math.max(upY.value, sheetTop.value + dy));
    };
    const settle = (velocityY: number) => {
      'worklet';
      const projected = sheetTop.value + velocityY * 0.12;
      const options: [SheetSnap, number][] = [
        ['up', upY.value],
        ['standard', standardY.value],
        ['down', downY.value],
      ];
      let best = options[0];
      for (const option of options) {
        if (Math.abs(option[1] - projected) < Math.abs(best[1] - projected)) best = option;
      }
      target.value = best[0];
      if (best[0] !== 'up') {
        scrollY.value = 0;
        scrollTo(listRef, 0, 0, false);
      }
      sheetTop.value = withTiming(best[1], { duration: SNAP_MS });
      runOnJS(settled)(best[0]);
    };

    const headPan = Gesture.Pan()
      .activeOffsetY([-SLOP, SLOP])
      .onBegin(() => {
        cancelAnimation(sheetTop);
      })
      .onChange((event) => move(event.changeY))
      .onEnd((event) => settle(event.velocityY));

    const nativeScroll = Gesture.Native();
    const listPan = Gesture.Pan()
      .manualActivation(true)
      .onTouchesDown((event) => {
        const touch = event.allTouches[0];
        if (!touch) return;
        startX.value = touch.absoluteX;
        startY.value = touch.absoluteY;
        dragging.value = false;
      })
      .onTouchesMove((event, state) => {
        if (dragging.value) return;
        const touch = event.allTouches[0];
        if (!touch) return;
        const dx = touch.absoluteX - startX.value;
        const dy = touch.absoluteY - startY.value;
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        if (Math.abs(dx) > Math.abs(dy)) {
          state.fail();
          return;
        }
        const atUp = sheetTop.value <= upY.value + 1;
        if (!atUp || (dy > 0 && scrollY.value <= 0)) {
          cancelAnimation(sheetTop);
          dragging.value = true;
          state.activate();
          return;
        }
        state.fail();
      })
      .onTouchesUp((_, state) => {
        if (!dragging.value) state.fail();
      })
      .onChange((event) => move(event.changeY))
      .onEnd((event) => {
        if (dragging.value) settle(event.velocityY);
      })
      .onFinalize(() => {
        dragging.value = false;
      });

    return { headGesture: headPan, listGesture: Gesture.Exclusive(listPan, nativeScroll) };
  }, [downY, dragging, listRef, scrollY, settled, sheetTop, standardY, startX, startY, target, upY]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(0, sheetTop.value - upY.value) }],
  }));

  if (!ready) return null;

  return (
    <Animated.View
      style={[styles.sheet, { top: tops.up, height: frameHeight - tops.up }, sheetStyle]}
    >
      <GestureDetector gesture={headGesture}>
        <View
          collapsable={false}
          style={styles.head}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.height);
            if (next > 0) setCollapsedHeight((current) => (current === next ? current : next));
          }}
        >
          <View style={styles.handle} />
          {head}
        </View>
      </GestureDetector>
      <GestureDetector gesture={listGesture}>
        <Animated.FlatList
          ref={listRef}
          style={styles.list}
          data={data}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          scrollEnabled={snap === 'up'}
          onScroll={onScroll}
          scrollEventThrottle={16}
          bounces={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset + 24 }]}
          ListEmptyComponent={ListEmptyComponent}
        />
      </GestureDetector>
    </Animated.View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 4,
      backgroundColor: c.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
      elevation: 12,
    },
    head: {
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: SHEET_COUNT_GAP,
      gap: 10,
    },
    handle: {
      width: 36,
      height: 5,
      borderRadius: 100,
      backgroundColor: c.border,
    },
    list: {
      flex: 1,
    },
    listContent: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: SHEET_LIST_PAD_TOP,
      gap: 16,
    },
  });
}
