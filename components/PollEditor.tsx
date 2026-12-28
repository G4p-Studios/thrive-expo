import React, { useState } from 'react';
import {
  AccessibilityInfo,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { colors } from '@/styles/commonStyles';
import OptionSheet from '@/components/OptionSheet';
import type { PollInput } from '@/lib/mastodon';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DURATIONS = [
  { value: 5 * MINUTE, label: '5 minutes' },
  { value: 30 * MINUTE, label: '30 minutes' },
  { value: HOUR, label: '1 hour' },
  { value: 6 * HOUR, label: '6 hours' },
  { value: 12 * HOUR, label: '12 hours' },
  { value: DAY, label: '1 day' },
  { value: 3 * DAY, label: '3 days' },
  { value: 7 * DAY, label: '7 days' },
];

export const NEW_POLL: PollInput = {
  options: ['', ''],
  multiple: false,
  hideTotals: false,
  expiresIn: DAY,
};

/** What is wrong with a poll, or null if it can be sent. */
export function pollProblem(poll: PollInput): string | null {
  const filled = poll.options.map(option => option.trim()).filter(Boolean);
  if (filled.length < 2) return 'A poll needs at least two choices';
  if (new Set(filled.map(option => option.toLowerCase())).size < filled.length) {
    return 'Each choice in a poll has to be different';
  }
  return null;
}

interface PollEditorProps {
  poll: PollInput;
  onChange: (poll: PollInput) => void;
  onRemove: () => void;
  maxOptions: number;
  maxOptionLength: number;
}

export default function PollEditor({
  poll,
  onChange,
  onRemove,
  maxOptions,
  maxOptionLength,
}: PollEditorProps) {
  const theme = useColorScheme() === 'dark' ? colors.dark : colors.light;
  const [choosingDuration, setChoosingDuration] = useState(false);

  const duration = DURATIONS.find(d => d.value === poll.expiresIn)?.label ?? 'Custom';
  const setOption = (index: number, text: string) =>
    onChange({ ...poll, options: poll.options.map((option, i) => (i === index ? text : option)) });

  const renderSwitch = (
    label: string,
    hint: string,
    value: boolean,
    onValueChange: (value: boolean) => void
  ) => (
    <View style={styles.switchRow}>
      <Text
        style={[styles.text, styles.grow, { color: theme.text }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {label}
      </Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.border, true: theme.primary }}
        thumbColor="#fff"
        accessible={true}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: value }}
      />
    </View>
  );

  return (
    <View style={[styles.container, { borderColor: theme.border }]}>
      <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
        Poll
      </Text>

      {poll.options.map((option, index) => (
        <View key={index} style={styles.optionRow}>
          <TextInput
            style={[
              styles.input,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.card },
            ]}
            value={option}
            onChangeText={text => setOption(index, text)}
            maxLength={maxOptionLength}
            placeholder={`Choice ${index + 1}`}
            placeholderTextColor={theme.textSecondary}
            accessibilityLabel={`Choice ${index + 1}`}
            accessibilityHint={`Up to ${maxOptionLength} characters`}
          />
          {poll.options.length > 2 && (
            <TouchableOpacity
              style={styles.remove}
              onPress={() => {
                onChange({ ...poll, options: poll.options.filter((_, i) => i !== index) });
                AccessibilityInfo.announceForAccessibility(`Choice ${index + 1} removed`);
              }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={`Remove choice ${index + 1}`}
            >
              <Text style={[styles.text, { color: theme.error }]}>Remove</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {poll.options.length < maxOptions && (
        <TouchableOpacity
          style={styles.row}
          onPress={() => onChange({ ...poll, options: [...poll.options, ''] })}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Add a choice"
        >
          <Text style={[styles.text, { color: theme.primary }]}>Add a choice</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={styles.row}
        onPress={() => setChoosingDuration(true)}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`Open for ${duration}`}
        accessibilityHint="Double tap to change how long people can vote"
      >
        <Text style={[styles.text, { color: theme.text }]}>Open for {duration}</Text>
      </TouchableOpacity>

      {renderSwitch('Allow several choices', 'People can vote for more than one', poll.multiple, multiple =>
        onChange({ ...poll, multiple })
      )}
      {renderSwitch('Hide results until it ends', 'Nobody sees the votes while the poll is open', poll.hideTotals, hideTotals =>
        onChange({ ...poll, hideTotals })
      )}

      <TouchableOpacity
        style={styles.row}
        onPress={onRemove}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel="Remove poll"
      >
        <Text style={[styles.text, { color: theme.error }]}>Remove poll</Text>
      </TouchableOpacity>

      {choosingDuration && (
        <OptionSheet
          title="How long can people vote?"
          options={DURATIONS}
          selected={poll.expiresIn}
          onSelect={expiresIn => onChange({ ...poll, expiresIn })}
          onClose={() => setChoosingDuration(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 12, padding: 12, borderWidth: 1, borderRadius: 10, gap: 8 },
  title: { fontSize: 16, fontWeight: '700' },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 8, padding: 10, fontSize: 16 },
  remove: { padding: 8 },
  row: { paddingVertical: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  text: { fontSize: 15 },
});
