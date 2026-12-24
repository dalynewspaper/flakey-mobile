import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;
const SPRING = { damping: 22, stiffness: 220, mass: 0.8 };
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 900;

/**
 * A full-screen photo that behaves like Photos: pinch to zoom, double-tap
 * to zoom in on that spot (or back out), drag around when zoomed, and swipe
 * down to close. `backdrop` fades as you pull it away.
 */
export function ZoomableImage({
  uri,
  cacheKey,
  width,
  height,
  backdrop,
  swipeToDismiss = true,
  onZoomChange,
  onDismiss,
}: {
  uri: string;
  cacheKey?: string;
  width: number;
  height: number;
  backdrop: SharedValue<number>;
  /** Off when the screen has its own swipe-down close (the iOS 18 zoom transition). */
  swipeToDismiss?: boolean;
  onZoomChange: (zoomed: boolean) => void;
  onDismiss: () => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);

  const gesture = useMemo(() => {
    const report = (z: boolean) => {
      setZoomed(z);
      onZoomChange(z);
    };

    const clampPan = (s: number) => {
      'worklet';
      const maxX = (width * (s - 1)) / 2;
      const maxY = (height * (s - 1)) / 2;
      x.set(Math.min(maxX, Math.max(-maxX, x.get())));
      y.set(Math.min(maxY, Math.max(-maxY, y.get())));
    };

    const reset = () => {
      'worklet';
      scale.set(withSpring(1, SPRING));
      x.set(withSpring(0, SPRING));
      y.set(withSpring(0, SPRING));
      savedScale.set(1);
      savedX.set(0);
      savedY.set(0);
      scheduleOnRN(report, false);
    };

    const pinch = Gesture.Pinch()
      .onUpdate((e) => {
        scale.set(Math.min(MAX_SCALE * 1.2, Math.max(0.8, savedScale.get() * e.scale)));
      })
      .onEnd(() => {
        if (scale.get() <= 1.05) {
          reset();
          return;
        }
        const s = Math.min(MAX_SCALE, scale.get());
        scale.set(withSpring(s, SPRING));
        savedScale.set(s);
        clampPan(s);
        savedX.set(x.get());
        savedY.set(y.get());
        scheduleOnRN(report, true);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDuration(250)
      .onEnd((e) => {
        if (savedScale.get() > 1) {
          reset();
          return;
        }
        // Zoom in on the spot that was tapped.
        const s = DOUBLE_TAP_SCALE;
        const maxX = (width * (s - 1)) / 2;
        const maxY = (height * (s - 1)) / 2;
        const tx = Math.min(maxX, Math.max(-maxX, (width / 2 - e.x) * (s - 1)));
        const ty = Math.min(maxY, Math.max(-maxY, (height / 2 - e.y) * (s - 1)));
        scale.set(withSpring(s, SPRING));
        x.set(withSpring(tx, SPRING));
        y.set(withSpring(ty, SPRING));
        savedScale.set(s);
        savedX.set(tx);
        savedY.set(ty);
        scheduleOnRN(report, true);
      });

    const pan = zoomed
      ? Gesture.Pan()
          .averageTouches(true)
          .onUpdate((e) => {
            x.set(savedX.get() + e.translationX);
            y.set(savedY.get() + e.translationY);
          })
          .onEnd(() => {
            const maxX = (width * (scale.get() - 1)) / 2;
            const maxY = (height * (scale.get() - 1)) / 2;
            x.set(withSpring(Math.min(maxX, Math.max(-maxX, x.get())), SPRING));
            y.set(withSpring(Math.min(maxY, Math.max(-maxY, y.get())), SPRING));
            savedX.set(Math.min(maxX, Math.max(-maxX, x.get())));
            savedY.set(Math.min(maxY, Math.max(-maxY, y.get())));
          })
      : // Not zoomed: a vertical drag pulls the photo away; sideways swipes go to the pager.
        Gesture.Pan()
          .maxPointers(1)
          .activeOffsetY([-14, 14])
          .failOffsetX([-14, 14])
          .onUpdate((e) => {
            y.set(e.translationY);
            x.set(e.translationX * 0.3);
            backdrop.set(Math.max(0.25, 1 - Math.abs(e.translationY) / (height * 0.6)));
          })
          .onEnd((e) => {
            if (Math.abs(e.translationY) > DISMISS_DISTANCE || Math.abs(e.velocityY) > DISMISS_VELOCITY) {
              y.set(withTiming(Math.sign(e.translationY || 1) * height, { duration: 180 }));
              backdrop.set(withTiming(0, { duration: 180 }));
              scheduleOnRN(onDismiss);
            } else {
              y.set(withSpring(0, SPRING));
              x.set(withSpring(0, SPRING));
              backdrop.set(withTiming(1, { duration: 150 }));
            }
          });

    return zoomed || swipeToDismiss ? Gesture.Simultaneous(pinch, pan, doubleTap) : Gesture.Simultaneous(pinch, doubleTap);
  }, [swipeToDismiss, zoomed, width, height, backdrop, onDismiss, onZoomChange, scale, savedScale, x, y, savedX, savedY]);

  const style = useAnimatedStyle(() => {
    // While pulling down to close, the photo shrinks a little, as in Photos.
    const pull = scale.get() === 1 ? Math.max(0.85, 1 - Math.abs(y.get()) / (height * 3)) : 1;
    return { transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() * pull }] };
  });

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height }, style]}>
        <Image source={{ uri, cacheKey }} style={{ width, height }} contentFit="contain" accessibilityIgnoresInvertColors />
      </Animated.View>
    </GestureDetector>
  );
}
