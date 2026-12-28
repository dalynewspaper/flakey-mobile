import { Image } from 'expo-image';
import { Link, useRouter, type Href } from 'expo-router';
import { useId, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextProps as RNTextProps,
  type ViewStyle,
} from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { haptics } from '@/lib/haptics';
import { getPersonInitial, resolveAvatarUri, type PersonNameFields } from '@/lib/people';

import { PlusIcon } from './icons';

// ---------- Text ----------

type TextVariant = 'hero' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'eyebrow';

export function Text({ variant = 'body', muted, style, ...rest }: RNTextProps & { variant?: TextVariant; muted?: boolean }) {
  const t = useTheme();
  const color = muted ? t.textMuted : variant === 'hero' || variant === 'title' ? t.textStrong : t.text;
  return <RNText style={[textStyles[variant], { color }, style]} {...rest} />;
}

const textStyles = StyleSheet.create({
  hero: { fontFamily: Fonts.display, fontSize: 46, lineHeight: 48, letterSpacing: -0.6 },
  title: { fontFamily: Fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.3 },
  heading: { fontFamily: Fonts.display, fontSize: 24, lineHeight: 28 },
  body: { fontFamily: Fonts.body, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: Fonts.bodySemiBold, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: Fonts.body, fontSize: 13, lineHeight: 18 },
  eyebrow: { fontFamily: Fonts.bodySemiBold, fontSize: 11, lineHeight: 14, letterSpacing: 1.6, textTransform: 'uppercase' },
});

// ---------- Layout ----------

/** Scrollable screen body on the paper canvas. Native headers handle the top inset. */
/**
 * Keyboard: drag the content down to pull the keyboard away with your finger
 * (iOS), and the focused field always scrolls clear of the keyboard.
 */
export function Screen({
  children,
  contentContainerStyle,
  ref,
  ...rest
}: ScrollViewProps & { children: ReactNode; ref?: Ref<ComponentRef<typeof ScrollView>> }) {
  const t = useTheme();
  return (
    <ScrollView
      ref={ref}
      style={{ flex: 1, backgroundColor: t.background }}
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[{ padding: Spacing.lg, paddingBottom: Spacing.xxl * 2, gap: Spacing.lg }, contentContainerStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      {...rest}>
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
  tone = 'card',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'card' | 'surface' | 'ink';
}) {
  const t = useTheme();
  const bg = tone === 'ink' ? t.primary : tone === 'surface' ? t.surface : t.card;
  return (
    <View
      style={[
        {
          backgroundColor: bg,
          borderRadius: Radius.lg,
          borderWidth: tone === 'card' ? StyleSheet.hairlineWidth : 0,
          borderColor: t.border,
          padding: Spacing.lg,
          gap: Spacing.sm,
        },
        style,
      ]}>
      {children}
    </View>
  );
}

/** Eyebrow label with Flakey's single signal-red dot. */
export function SectionLabel({ children, action }: { children: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.accent, borderWidth: 1, borderColor: t.textStrong }} />
        <Text variant="eyebrow" muted>
          {children}
        </Text>
      </View>
      {action}
    </View>
  );
}

/** Inline italic serif run, for the one word in a headline that should sing. */
export function Em({ children }: { children: ReactNode }) {
  return <RNText style={{ fontFamily: Fonts.displayItalic }}>{children}</RNText>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <Card tone="surface" style={{ alignItems: 'flex-start', gap: Spacing.md, paddingVertical: Spacing.xl }}>
      <Text variant="heading">{title}</Text>
      <Text muted>{body}</Text>
      {action}
    </Card>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.background, padding: Spacing.xl }}>
      <ActivityIndicator color={t.textMuted} />
    </View>
  );
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return (
    <EmptyState
      title="Couldn't load this"
      body={message}
      action={onRetry ? <Button title="Try again" variant="secondary" onPress={onRetry} /> : undefined}
    />
  );
}

// ---------- Controls ----------

type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';

export function Button({
  title,
  variant = 'primary',
  loading,
  disabled,
  onPress,
  style,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  variant?: ButtonVariant;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const bg = variant === 'primary' ? t.primary : variant === 'accent' ? t.accent : variant === 'secondary' ? t.surface : 'transparent';
  const fg = variant === 'primary' ? t.onPrimary : variant === 'accent' ? t.onAccent : variant === 'danger' ? t.danger : t.textStrong;
  const isDisabled = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      disabled={isDisabled}
      onPress={(e) => {
        haptics.select();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        {
          minHeight: 50,
          borderRadius: Radius.pill,
          paddingHorizontal: Spacing.xl,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: bg,
          opacity: isDisabled ? 0.45 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed && !isDisabled ? 0.97 : 1 }],
        },
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text variant="label" style={{ color: fg }}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const NUMERIC_KEYBOARDS = new Set(['phone-pad', 'number-pad', 'decimal-pad', 'numeric']);

/**
 * A bar above the iOS keyboard with Next or Done. Number pads and multi-line
 * fields have no usable return key, so this is the way forward or out.
 * Pass the returned id as the input's `inputAccessoryViewID`.
 */
export function useKeyboardBar(onNext?: () => void): { id: string | undefined; bar: ReactNode } {
  const t = useTheme();
  const id = `kb${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  if (Platform.OS !== 'ios') return { id: undefined, bar: null };
  const label = onNext ? 'Next' : 'Done';
  return {
    id,
    bar: (
      // React Native can show the bar's placeholder inside the form, on top of
      // the field, while the real bar sits above the keyboard. Clip it away.
      <View pointerEvents="none" style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}>
        <InputAccessoryView nativeID={id} backgroundColor={t.surface}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'flex-end',
              paddingHorizontal: Spacing.lg,
              paddingVertical: Spacing.sm,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: t.border,
            }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              hitSlop={10}
              onPress={() => {
                haptics.select();
                if (onNext) onNext();
                else Keyboard.dismiss();
              }}
              style={({ pressed }) => ({
                paddingHorizontal: Spacing.lg,
                paddingVertical: Spacing.xs + 2,
                borderRadius: Radius.pill,
                backgroundColor: t.primary,
                opacity: pressed ? 0.8 : 1,
              })}>
              <Text variant="label" style={{ color: t.onPrimary }}>
                {label}
              </Text>
            </Pressable>
          </View>
        </InputAccessoryView>
      </View>
    ),
  };
}

/**
 * Text field. `onNext` moves to the following field: from the return key on
 * single-line fields, from the bar above the keyboard on number pads and
 * multi-line fields. Without it, return submits (`onSubmitEditing`) or closes.
 */
export function Field({
  label,
  hint,
  error,
  style,
  onNext,
  ref,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & {
  label?: string;
  hint?: string;
  error?: string | null;
  onNext?: () => void;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const needsBar = !!rest.multiline || NUMERIC_KEYBOARDS.has(String(rest.keyboardType ?? ''));
  const { id, bar } = useKeyboardBar(onNext);
  return (
    <View style={{ gap: Spacing.xs }}>
      {label ? <Text variant="label">{label}</Text> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={t.textMuted}
        selectionColor={t.textStrong}
        returnKeyType={rest.returnKeyType ?? (onNext ? 'next' : undefined)}
        submitBehavior={onNext && !rest.multiline ? 'submit' : rest.submitBehavior}
        inputAccessoryViewID={needsBar ? id : undefined}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          {
            minHeight: 50,
            borderRadius: Radius.md,
            borderWidth: 1,
            borderColor: error ? t.danger : focused ? t.textStrong : t.border,
            backgroundColor: t.card,
            paddingHorizontal: Spacing.lg,
            paddingVertical: Spacing.md,
            fontFamily: Fonts.body,
            fontSize: 16,
            color: t.textStrong,
          },
          style,
        ]}
        {...rest}
        // After the spread: with onNext, return moves on instead of submitting.
        {...(onNext && !rest.multiline ? { onSubmitEditing: () => onNext() } : {})}
      />
      {needsBar ? bar : null}
      {error ? (
        <Text variant="caption" style={{ color: t.danger }}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 40,
        paddingHorizontal: Spacing.lg,
        borderRadius: Radius.pill,
        justifyContent: 'center',
        backgroundColor: selected ? t.primary : t.card,
        borderWidth: 1,
        borderColor: selected ? t.primary : t.border,
        opacity: pressed ? 0.8 : 1,
      })}>
      <Text variant="label" style={{ color: selected ? t.onPrimary : t.text, fontSize: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm }}>{children}</View>;
}

/** Tappable list row used in People and Dates. */
export function Row({
  leading,
  title,
  subtitle,
  trailing,
  action,
  onPress,
  href,
  menu,
  zoomLeading,
  titleLines = 1,
  expanded,
}: {
  leading?: ReactNode;
  title: string;
  subtitle?: string;
  /** Display-only content at the end of the tappable row (e.g. a badge). */
  trailing?: ReactNode;
  /** A separate button beside the row. Kept outside the row's own button so screen readers can reach both. */
  action?: ReactNode;
  onPress?: () => void;
  /**
   * Where the row goes. On iOS, press and hold shows a live preview of that
   * screen with `menu` (Link.MenuAction items) beneath it; tap opens it.
   */
  href?: Href;
  menu?: ReactNode;
  /** iOS 18+: the leading view (e.g. an avatar) zooms into the opened screen's `Link.AppleZoomTarget`. */
  zoomLeading?: boolean;
  /** How many lines the title may take before it is cut off. */
  titleLines?: number;
  /** For rows that open in place: tells screen readers whether they are open. */
  expanded?: boolean;
}) {
  const t = useTheme();
  const withPreview = !!href && Platform.OS === 'ios';
  const router = useRouter();
  const press = onPress ?? (href ? () => router.push(href) : undefined);
  const [pressed, setPressed] = useState(false);
  // Layout lives on an inner View with plain styles: on iOS the Pressable is
  // wrapped by Link (asChild), which drops a style function, so a pressed-style
  // callback would lose the row layout and stack everything vertically.
  const body = (
    <Pressable
      accessibilityRole={press ? 'button' : undefined}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={withPreview ? undefined : press}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={!press}
      style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.md,
          paddingVertical: Spacing.md,
          minHeight: 56,
          opacity: pressed ? 0.6 : 1,
        }}>
        {withPreview && zoomLeading && leading ? <Link.AppleZoom>{leading}</Link.AppleZoom> : leading}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="label" numberOfLines={titleLines} style={{ color: t.textStrong }}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" muted numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {trailing}
      </View>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
      {withPreview ? (
        <Link href={href} asChild>
          <Link.Trigger>{body}</Link.Trigger>
          <Link.Preview />
          {menu ? <Link.Menu>{menu}</Link.Menu> : null}
        </Link>
      ) : (
        body
      )}
      {action}
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

export function Avatar({
  person,
  size = 44,
  localFile,
}: {
  person: PersonNameFields & { avatar_url?: string | null };
  size?: number;
  /** avatar_url may be a photo just picked on this phone, not yet uploaded. */
  localFile?: boolean;
}) {
  const t = useTheme();
  const uri = resolveAvatarUri(person.avatar_url) ?? (localFile ? (person.avatar_url ?? null) : null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const shape = { width: size, height: size, borderRadius: size / 2 };
  // Initials sit underneath, so a slow or failed image still shows something.
  return (
    <View style={[shape, { backgroundColor: t.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }]}>
      <Text style={{ fontFamily: Fonts.display, fontSize: size * 0.48, lineHeight: size * 0.6, color: t.textStrong }}>
        {getPersonInitial(person)}
      </Text>
      {uri && failedUri !== uri ? (
        <Image
          source={{ uri }}
          style={[shape, { position: 'absolute', top: 0, left: 0 }]}
          contentFit="cover"
          transition={150}
          onError={() => setFailedUri(uri)}
          accessibilityIgnoresInvertColors
        />
      ) : null}
    </View>
  );
}

/** Small pill showing days until a date, e.g. "Tomorrow" / "In 5 days". */
export function DaysBadge({ days, label }: { days: number; label: string }) {
  const t = useTheme();
  const soon = days <= 7;
  return (
    <View
      style={{
        paddingHorizontal: Spacing.md,
        paddingVertical: 6,
        borderRadius: Radius.pill,
        backgroundColor: soon ? t.accent : 'transparent',
        borderWidth: soon ? 0 : 1,
        borderColor: t.border,
      }}>
      <Text variant="caption" style={{ fontFamily: Fonts.bodySemiBold, color: soon ? t.onAccent : t.text }}>
        {label}
      </Text>
    </View>
  );
}

/** Round ink "+" button used beside screen titles. */
export function AddButton({ onPress, label }: { onPress: () => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: Radius.pill,
        backgroundColor: t.primary,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.8 : 1,
      })}>
      <PlusIcon color={t.onPrimary} />
    </Pressable>
  );
}
