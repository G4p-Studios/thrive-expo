import React, { useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { colors } from '@/styles/commonStyles';
import { MIN_SCHEDULE_LEAD_MS, formatDateTime, isScheduleTimeValid } from '@/lib/mastodon';

interface ScheduleModalProps {
  /** The time already chosen, if any. */
  value: Date | null;
  onChoose: (date: Date) => void;
  /** Offered when a time is already chosen and can be taken off again. */
  onRemove?: () => void;
  onClose: () => void;
}

/** Ready-made times, so that the usual ones don't need the date picker. */
function suggestions(now: Date): { label: string; date: Date }[] {
  const at = (days: number, hour: number) => {
    const date = new Date(now);
    date.setDate(date.getDate() + days);
    date.setHours(hour, 0, 0, 0);
    return date;
  };
  return [
    { label: 'In 1 hour', date: new Date(now.getTime() + 60 * 60 * 1000) },
    { label: 'This evening at 6', date: at(0, 18) },
    { label: 'Tomorrow morning at 9', date: at(1, 9) },
    { label: 'Tomorrow evening at 6', date: at(1, 18) },
  ].filter(option => isScheduleTimeValid(option.date, now.getTime()));
}

/** Choose when a post should go out. Mount it to open it. */
export default function ScheduleModal({ value, onChoose, onRemove, onClose }: ScheduleModalProps) {
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? colors.dark : colors.light;

  const [openedAt] = useState(() => new Date());
  const [date, setDate] = useState(() => value ?? new Date(openedAt.getTime() + 60 * 60 * 1000));
  const [error, setError] = useState('');

  const choose = (chosen: Date) => {
    // Checked against the clock now, not when this opened.
    // eslint-disable-next-line react-hooks/purity -- only ever runs on a press
    if (!isScheduleTimeValid(chosen, Date.now())) {
      setError('Choose a time at least 5 minutes from now.');
      return;
    }
    onChoose(chosen);
  };

  // Android has no combined picker, so it asks for the day and then the time.
  const openAndroidPicker = () => {
    DateTimePickerAndroid.open({
      value: date,
      mode: 'date',
      minimumDate: openedAt,
      onChange: (event, day) => {
        if (event.type !== 'set' || !day) return;
        DateTimePickerAndroid.open({
          value: day,
          mode: 'time',
          onChange: (timeEvent, full) => {
            if (timeEvent.type === 'set' && full) setDate(full);
          },
        });
      },
    });
  };

  const option = (label: string, onPress: () => void, hint?: string, color = theme.text) => (
    <TouchableOpacity
      key={label}
      style={[styles.option, { borderBottomColor: theme.border }]}
      onPress={onPress}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
    >
      <Text style={[styles.optionText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ScrollView>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
              When should this go out?
            </Text>

            {suggestions(openedAt).map(({ label, date: suggested }) =>
              option(label, () => choose(suggested), formatDateTime(suggested))
            )}

            <Text style={[styles.subtitle, { color: theme.text }]} accessibilityRole="header">
              Another time
            </Text>
            {Platform.OS === 'ios' && (
              <DateTimePicker
                value={date}
                mode="datetime"
                display="spinner"
                minimumDate={new Date(openedAt.getTime() + MIN_SCHEDULE_LEAD_MS)}
                themeVariant={isDark ? 'dark' : 'light'}
                onChange={(_event, chosen) => chosen && setDate(chosen)}
              />
            )}
            {Platform.OS === 'android' && option('Choose a day and time', openAndroidPicker)}
            {option(`Use ${formatDateTime(date)}`, () => choose(date), undefined, theme.primary)}

            {error ? <Text style={[styles.error, { color: theme.error }]}>{error}</Text> : null}

            {value && onRemove
              ? option('Don’t schedule, post now instead', onRemove, undefined, theme.error)
              : null}
            {option('Cancel', onClose)}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 14, borderWidth: 1, padding: 20, maxHeight: '90%' },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 6 },
  subtitle: { fontSize: 15, fontWeight: '700', marginTop: 18 },
  option: { paddingVertical: 14, borderBottomWidth: 1 },
  optionText: { fontSize: 16 },
  error: { fontSize: 14, marginTop: 10 },
});
