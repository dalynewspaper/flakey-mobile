import { Alert, Linking } from 'react-native';

import { whatsappUrl } from '@/lib/whatsapp';

/** Opens WhatsApp with the draft filled in; the person picks the chat there. */
export async function openWhatsApp(text: string): Promise<void> {
  try {
    await Linking.openURL(whatsappUrl(text));
  } catch {
    Alert.alert("Couldn't open WhatsApp", 'Check that WhatsApp is installed on this phone.');
  }
}
