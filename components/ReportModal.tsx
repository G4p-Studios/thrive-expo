import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  useColorScheme,
  Platform,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/styles/commonStyles';
import ConfirmModal from '@/components/ConfirmModal';
import FormList from '@/components/FormList';
import KeyboardSafeView from '@/components/KeyboardSafeView';
import { IconSymbol } from '@/components/IconSymbol';
import {
  createReport,
  getInstanceConfig,
  DEFAULT_INSTANCE_CONFIG,
  REPORT_COMMENT_MAX_LENGTH,
} from '@/lib/mastodon';
import type {
  MastodonAccount,
  MastodonInstanceConfig,
  MastodonPost,
  ReportCategory,
} from '@/types/mastodon';

const CATEGORIES: { value: ReportCategory; label: string; hint: string }[] = [
  {
    value: 'spam',
    label: 'Spam',
    hint: 'Malicious links, fake engagement, or repetitive replies',
  },
  {
    value: 'violation',
    label: 'It breaks a server rule',
    hint: 'You know it breaks a specific rule',
  },
  {
    value: 'legal',
    label: 'It is illegal',
    hint: 'You believe it breaks the law of your or the server’s country',
  },
  {
    value: 'other',
    label: 'Something else',
    hint: 'The issue does not fit the categories above',
  },
];

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  /** The account being reported. */
  account: MastodonAccount;
  /** Attached as evidence when the report starts from a post. */
  post?: MastodonPost;
  /** Attached as evidence when the report starts from a collection. */
  collectionId?: string;
}

export default function ReportModal({ visible, onClose, account, post, collectionId }: ReportModalProps) {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  const [category, setCategory] = useState<ReportCategory>('other');
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [forward, setForward] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [instanceConfig, setInstanceConfig] = useState<MastodonInstanceConfig>(
    DEFAULT_INSTANCE_CONFIG
  );

  // Server rules are needed to report a violation against a specific one.
  React.useEffect(() => {
    if (!visible) return;

    let cancelled = false;

    getInstanceConfig()
      .then(config => {
        if (!cancelled) setInstanceConfig(config);
      })
      .catch(() => {
        // Falls back to defaults, which simply offers no rule list.
      });

    return () => {
      cancelled = true;
    };
  }, [visible]);

  // `acct` carries a domain only for accounts that live elsewhere, and
  // forwarding is meaningless for local ones.
  const remoteDomain = account.acct.includes('@') ? account.acct.split('@')[1] : null;
  const rules = instanceConfig.rules;

  const reset = () => {
    setCategory('other');
    setSelectedRuleIds([]);
    setComment('');
    setForward(false);
    setError('');
    setSubmitted(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const toggleRule = (ruleId: string) => {
    setSelectedRuleIds(prev =>
      prev.includes(ruleId) ? prev.filter(id => id !== ruleId) : [...prev, ruleId]
    );
  };

  const commentLength = [...comment].length;
  const commentTooLong = commentLength > REPORT_COMMENT_MAX_LENGTH;
  const needsRule = category === 'violation' && rules.length > 0 && selectedRuleIds.length === 0;
  const canSubmit = !submitting && !commentTooLong && !needsRule;

  const handleSubmit = async () => {
    if (!canSubmit) return;

    setSubmitting(true);
    setError('');
    try {
      await createReport({
        accountId: account.id,
        statusIds: post ? [post.id] : undefined,
        collectionIds: collectionId ? [collectionId] : undefined,
        comment,
        forward: !!remoteDomain && forward,
        category,
        ruleIds: selectedRuleIds,
      });
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message || 'Could not send the report. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardSafeView
        androidBehavior="height"
        iosHandlesItself
        style={[
          styles.container,
          {
            backgroundColor: theme.background,
            paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? insets.top) : 0,
          },
        ]}
      >
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={handleClose}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={submitted ? 'Done' : 'Cancel'}
            accessibilityHint={
              submitted ? 'Double tap to close' : 'Double tap to close without reporting'
            }
          >
            <IconSymbol
              ios_icon_name="xmark"
              android_material_icon_name="close"
              size={24}
              color={theme.text}
            />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>
            {submitted ? 'Report sent' : 'Report'}
          </Text>
          {submitted ? (
            <View style={styles.headerSpacer} />
          ) : (
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={!canSubmit}
              style={[
                styles.submitButton,
                { backgroundColor: theme.error },
                !canSubmit && styles.submitButtonDisabled,
              ]}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Send report"
              accessibilityHint="Double tap to send this report to the moderators"
              accessibilityState={{ disabled: !canSubmit }}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>Send</Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {submitted ? (
          <View style={styles.confirmation}>
            <IconSymbol
              ios_icon_name="checkmark.circle.fill"
              android_material_icon_name="check-circle"
              size={48}
              color={theme.success}
              accessible={false}
            />
            <Text
              style={[styles.confirmationTitle, { color: theme.text }]}
              accessibilityRole="header"
            >
              Thanks for letting us know
            </Text>
            <Text style={[styles.confirmationBody, { color: theme.textSecondary }]}>
              {remoteDomain && forward
                ? `Your report was sent to the moderators here and to ${remoteDomain}. They will review it.`
                : 'Your report was sent to the moderators. They will review it.'}
            </Text>
            <TouchableOpacity
              style={[styles.doneButton, { backgroundColor: theme.primary }]}
              onPress={handleClose}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text style={styles.doneButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FormList
            sections={[
              {
                key: 'category',
                title: post ? `What is wrong with this post by @${account.acct}?` : `What is wrong with @${account.acct}?`,
                rows: [
                  {
                    type: 'options',
                    key: 'category',
                    label: 'What is wrong with it?',
                    value: category,
                    options: CATEGORIES,
                    onChange: value => setCategory(value as ReportCategory),
                  },
                ],
              },
              ...(category === 'violation'
                ? [
                    {
                      key: 'rules',
                      title: 'Which rules does it break?',
                      footer: needsRule
                        ? 'Choose at least one rule, or pick a different reason.'
                        : undefined,
                      rows:
                        rules.length === 0
                          ? [
                              {
                                type: 'note' as const,
                                key: 'none',
                                label:
                                  'This server has not published any rules, so the report will be sent without one.',
                              },
                            ]
                          : rules.map(rule => ({
                              type: 'switch' as const,
                              key: rule.id,
                              label: rule.text,
                              hint: rule.hint,
                              value: selectedRuleIds.includes(rule.id),
                              onChange: () => toggleRule(rule.id),
                            })),
                    },
                  ]
                : []),
              {
                key: 'comment',
                title: 'Anything else we should know?',
                footer: commentTooLong
                  ? `${commentLength - REPORT_COMMENT_MAX_LENGTH} characters over the limit`
                  : `${REPORT_COMMENT_MAX_LENGTH - commentLength} characters remaining`,
                rows: [
                  {
                    type: 'text',
                    key: 'comment',
                    label: 'Additional comments',
                    placeholder: 'Optional. Add any context that would help the moderators.',
                    multiline: true,
                    value: comment,
                    onChange: setComment,
                  },
                ],
              },
              ...(remoteDomain
                ? [
                    {
                      key: 'forward',
                      footer: `This account is on another server. Moderators here can hide it, but only ${remoteDomain} can suspend it.`,
                      rows: [
                        {
                          type: 'switch' as const,
                          key: 'forward',
                          label: `Also send to ${remoteDomain}`,
                          value: forward,
                          onChange: setForward,
                        },
                      ],
                    },
                  ]
                : []),
            ]}
          />
        )}
      </KeyboardSafeView>

      <ConfirmModal
        visible={!!error}
        title="The report was not sent"
        message={error}
        confirmLabel="OK"
        onConfirm={() => setError('')}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerSpacer: {
    width: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  submitButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  submitButtonDisabled: {
    opacity: 0.5,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmation: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 14,
  },
  confirmationTitle: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  confirmationBody: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  doneButton: {
    marginTop: 10,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderRadius: 20,
  },
  doneButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
