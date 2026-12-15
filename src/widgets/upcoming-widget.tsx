import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  kerning,
  lineLimit,
  minimumScaleFactor,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetProps } from '@/lib/widgetData';

/**
 * Home and lock screen widget: the next dates, black with a lime accent.
 * Every string arrives ready-made in props (see lib/widgetData.ts); widgets
 * run outside the app, so the layout only arranges them. Instrument Serif
 * isn't available inside the widget, so the big text uses Apple's serif.
 */
const UpcomingDates = (props: WidgetProps, env: WidgetEnvironment) => {
  'widget';
  const INK = '#FFFFFF';
  const MUTED = '#8F8F8F';
  const LIME = '#D4FF3A';
  const items = props.items ?? [];
  const first = items[0];
  const family = env.widgetFamily;
  const open = widgetURL('flakey://');

  if (family === 'accessoryInline') {
    return <Text modifiers={[open]}>{first ? `${first.name} · ${first.when}` : 'Flakey: nothing soon'}</Text>;
  }

  if (family === 'accessoryCircular') {
    return (
      <VStack spacing={0} modifiers={[open]}>
        <Text modifiers={[font({ size: 22, design: 'serif', weight: 'semibold' })]}>{first ? first.day : '–'}</Text>
        <Text modifiers={[font({ size: 10, weight: 'semibold' })]}>{first ? first.month : ''}</Text>
      </VStack>
    );
  }

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[open]}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), kerning(1)]}>NEXT UP</Text>
        <Text modifiers={[font({ size: 16, weight: 'bold', design: 'serif' }), lineLimit(1)]}>{first ? first.name : 'Nothing soon'}</Text>
        <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{first ? `${first.label} · ${first.when}` : 'Enjoy the quiet'}</Text>
      </VStack>
    );
  }

  const background = containerBackground('#000000', 'widget');
  const eyebrow = (
    <Text modifiers={[font({ size: 11, weight: 'semibold' }), kerning(1.4), foregroundStyle(LIME)]}>NEXT UP</Text>
  );

  if (!first) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[background, open]}>
        {eyebrow}
        <Spacer />
        <Text modifiers={[font({ size: 24, design: 'serif' }), foregroundStyle(INK)]}>A quiet stretch.</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(MUTED)]}>Add people in Flakey</Text>
      </VStack>
    );
  }

  if (family === 'systemMedium' || family === 'systemLarge') {
    return (
      <VStack alignment="leading" spacing={8} modifiers={[background, open]}>
        {eyebrow}
        {items.map((item, i) => (
          <HStack key={`${item.name}-${i}`} spacing={10}>
            <VStack spacing={0}>
              <Text modifiers={[font({ size: 20, design: 'serif' }), foregroundStyle(INK)]}>{item.day}</Text>
              <Text modifiers={[font({ size: 9, weight: 'semibold' }), kerning(0.8), foregroundStyle(MUTED)]}>{item.month}</Text>
            </VStack>
            <VStack alignment="leading" spacing={1}>
              <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(INK), lineLimit(1)]}>{item.name}</Text>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(MUTED), lineLimit(1)]}>{item.label}</Text>
            </VStack>
            <Spacer />
            <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(item.soon ? LIME : MUTED)]}>{item.when}</Text>
          </HStack>
        ))}
        <Spacer />
      </VStack>
    );
  }

  // systemSmall: the next date, big.
  return (
    <VStack alignment="leading" spacing={4} modifiers={[background, open]}>
      {eyebrow}
      <Spacer />
      <Text modifiers={[font({ size: 32, design: 'serif' }), foregroundStyle(INK), lineLimit(1), minimumScaleFactor(0.5)]}>{first.name}</Text>
      <Text modifiers={[font({ size: 13 }), foregroundStyle(MUTED), lineLimit(1)]}>{first.label}</Text>
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), foregroundStyle(first.soon ? LIME : INK), padding({ top: 2 })]}>{first.when}</Text>
    </VStack>
  );
};

export const upcomingWidget = createWidget<WidgetProps>('UpcomingDates', UpcomingDates, { items: [] });
