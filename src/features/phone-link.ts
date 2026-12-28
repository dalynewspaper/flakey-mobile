import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { claimMessage } from '@/lib/phone';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

/** Your confirmed number, or null. `watch` keeps checking while a message is on its way. */
export function useMyPhone(watch = false) {
  const userId = useAuth().user?.id;
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['my-phone', userId],
    enabled: !!userId,
    refetchInterval: watch ? 3000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.from('user_phones').select('phone_e164, verified_at').eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  // A newly confirmed number can bring waiting invites.
  const verifiedAt = query.data?.verified_at;
  useEffect(() => {
    if (verifiedAt) qc.invalidateQueries({ queryKey: ['my-invites'] });
  }, [verifiedAt, qc]);
  return query;
}

/** Whether numbers can be confirmed yet. Until then the app doesn't mention it. */
export function usePhoneLinkReady(): boolean {
  const userId = useAuth().user?.id;
  const query = useQuery({
    queryKey: ['phone-link-ready', userId],
    enabled: !!userId,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.functions.invoke('phone-link', { body: { action: 'status' } });
      if (error) throw error;
      return data?.ready === true;
    },
  });
  return query.data === true;
}

/** Opens WhatsApp with the message that proves the number is yours. You only press send. */
export function useStartPhoneLink() {
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const { data, error } = await supabase.functions.invoke('phone-link', { body: { action: 'start' } });
      if (error || !data?.code || !data?.number) throw new Error('Check your connection and try again.');
      const text = encodeURIComponent(claimMessage(data.code));
      try {
        await Linking.openURL(`whatsapp://send?phone=${data.number}&text=${text}`);
      } catch {
        await Linking.openURL(`https://wa.me/${data.number}?text=${text}`);
      }
    },
  });
}

export function useRemovePhone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('phone_remove');
      if (error) throw error;
    },
    onSettled: () => Promise.all(['my-phone', 'my-invites'].map((key) => qc.invalidateQueries({ queryKey: [key] }))),
  });
}
