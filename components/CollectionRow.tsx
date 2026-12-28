import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { colors } from '@/styles/commonStyles';
import { IconSymbol } from '@/components/IconSymbol';
import { joinSpokenParts, stripHtml } from '@/lib/mastodon';
import type { MastodonCollection } from '@/types/mastodon';

export function countAccounts(count: number): string {
  return `${count} ${count === 1 ? 'account' : 'accounts'}`;
}

/** A collection in a list. Opens it. */
export default function CollectionRow({ collection }: { collection: MastodonCollection }) {
  const router = useRouter();
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;

  const description = collection.description ? stripHtml(collection.description).trim() : '';
  const details = collection.discoverable
    ? countAccounts(collection.itemCount)
    : `${countAccounts(collection.itemCount)}, not shown on profile`;

  return (
    <TouchableOpacity
      style={[styles.row, { borderBottomColor: theme.border }]}
      onPress={() => router.push(`/collection/${collection.id}` as any)}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={joinSpokenParts([collection.name, details, description].filter(Boolean))}
      accessibilityHint="Double tap to open this collection"
    >
      <View style={styles.text}>
        <Text style={[styles.name, { color: theme.text }]}>{collection.name}</Text>
        <Text style={[styles.details, { color: theme.textSecondary }]}>{details}</Text>
        {description ? (
          <Text style={[styles.details, { color: theme.textSecondary }]}>{description}</Text>
        ) : null}
      </View>
      <IconSymbol
        ios_icon_name="chevron.right"
        android_material_icon_name="arrow-forward"
        size={18}
        color={theme.textSecondary}
        accessible={false}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  text: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '600' },
  details: { fontSize: 13, lineHeight: 18 },
});
