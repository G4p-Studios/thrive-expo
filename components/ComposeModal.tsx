
import React, { useState } from 'react';
import {
  AccessibilityInfo,
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { colors } from '@/styles/commonStyles';
import { IconSymbol } from '@/components/IconSymbol';
import {
  uploadMedia,
  updateMediaDescription,
  buildReplyMentions,
  formatMentionPrefix,
  getReplyTarget,
  getAccountCache,
  getInstanceConfig,
  DEFAULT_INSTANCE_CONFIG,
  countStatusCharacters,
  generateIdempotencyKey,
  getStatusSource,
  getPreferences,
  stripHtml,
  joinSpokenParts,
  schedulePost,
  isScheduleTimeValid,
  formatDateTime,
  LANGUAGES,
  languageName,
  draftKey,
  getDraft,
  saveDraft,
  deleteDraft,
  tokenAt,
  useSuggestions,
  useQuoteSupport,
  type PollInput,
  type PostVisibility,
  type Suggestion,
} from '@/lib/mastodon';
import type {
  MastodonInstanceConfig,
  MastodonMediaAttachment,
  MastodonPost,
  QuoteApprovalPolicy,
} from '@/types/mastodon';
import ActionSheet from '@/components/ActionSheet';
import EmojiPicker from '@/components/EmojiPicker';
import OptionSheet from '@/components/OptionSheet';
import PollEditor, { NEW_POLL, pollProblem } from '@/components/PollEditor';
import ScheduleModal from '@/components/ScheduleModal';
import AudioRecorder from '@/components/AudioRecorder';
import { playInAppSound } from '@/lib/notifications';

/**
 * What a screen reader should say for the quoted post shown in the composer.
 *
 * It is read as one thing rather than three, because at this point it is a
 * fixed reference the writer is commenting on, not something they can edit.
 */
function buildQuotedPreviewLabel(quoted: MastodonPost, name: string): string {
  const spoiler = quoted.spoilerText?.trim();
  return joinSpokenParts([
    `Quoting ${name}, @${quoted.account.acct}`,
    // Quoting somebody does not lift the warning they put on their own post.
    spoiler ? `Content warning: ${spoiler}` : stripHtml(quoted.content ?? ''),
  ]);
}

/** Everything the composer collects alongside the post body. */
export interface ComposeSubmission {
  mediaIds?: string[];
  /**
   * Always a string, never undefined, so an edit that clears a content warning
   * actually removes it. `createPost` ignores an empty value.
   */
  spoilerText?: string;
  sensitive?: boolean;
  visibility?: PostVisibility;
  /** Stable across retries of the same post; see `generateIdempotencyKey`. */
  idempotencyKey?: string;
  /** The post being quoted, when the composer was opened to quote one. */
  quotedStatusId?: string;
  poll?: PollInput;
  /** Left out unless chosen, so that the account's own default applies. */
  language?: string;
  quoteApprovalPolicy?: QuoteApprovalPolicy;
  /** New descriptions for media that was already on the post being edited. */
  mediaDescriptions?: { id: string; description: string }[];
}

/** The least time Mastodon allows a poll to run. */
const MIN_POLL_SECONDS = 5 * 60;

const QUOTE_POLICIES: { value: QuoteApprovalPolicy; label: string; hint: string }[] = [
  { value: 'public', label: 'Anyone', hint: 'Anyone can quote this post' },
  { value: 'followers', label: 'Followers only', hint: 'Only people who follow you can quote it' },
  { value: 'nobody', label: 'Just me', hint: 'Nobody else can quote it' },
];

/**
 * Run something once a menu has finished closing. iOS won't open the camera, or
 * another sheet, on top of one that is on its way out.
 */
function afterMenuCloses(run: () => void): void {
  if (Platform.OS === 'ios') setTimeout(run, 400);
  else run();
}

type OpenSheet = 'media' | 'audience' | 'options' | 'language' | 'quotes' | 'emoji' | 'leave' | null;

const VISIBILITY_OPTIONS: {
  value: PostVisibility;
  label: string;
  hint: string;
  ios: string;
  android: 'public' | 'lock-open' | 'lock' | 'alternate-email';
}[] = [
  { value: 'public', label: 'Public', hint: 'Visible to anyone and listed in public timelines', ios: 'globe', android: 'public' },
  { value: 'unlisted', label: 'Quiet public', hint: 'Visible to anyone but kept out of public timelines', ios: 'moon', android: 'lock-open' },
  { value: 'private', label: 'Followers', hint: 'Visible only to your followers', ios: 'lock', android: 'lock' },
  { value: 'direct', label: 'Mentioned only', hint: 'Visible only to the people you mention', ios: 'at', android: 'alternate-email' },
];

interface ComposeModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (content: string, submission: ComposeSubmission) => Promise<void>;
  /** The post being replied to, if any. Boosts are unwrapped automatically. */
  replyToPost?: MastodonPost;
  /** When set, the composer edits this post instead of creating a new one. */
  editingPost?: MastodonPost;
  /**
   * When set, the new post quotes this one. Unlike a reply, a quote adds no
   * mentions and does not inherit the quoted post's audience — quoting is a
   * public act of commentary, not a private answer.
   */
  quotingPost?: MastodonPost;
  /**
   * Audience for a brand new post. A reply always inherits the audience of the
   * post it answers, so this only applies when there is nothing to inherit.
   */
  initialVisibility?: PostVisibility;
}

export default function ComposeModal({
  visible,
  onClose,
  onSubmit,
  replyToPost,
  editingPost,
  quotingPost,
  initialVisibility,
}: ComposeModalProps) {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? colors.dark : colors.light;

  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mediaAttachments, setMediaAttachments] = useState<MastodonMediaAttachment[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [audioRecorderVisible, setAudioRecorderVisible] = useState(false);

  // Content warning
  const [cwEnabled, setCwEnabled] = useState(false);
  const [spoilerText, setSpoilerText] = useState('');
  const [markSensitive, setMarkSensitive] = useState(false);

  // When to send it, or null for straight away.
  const [scheduledAt, setScheduledAt] = useState<Date | null>(null);
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);

  // Alt text editor: index of the attachment being described, or null.
  const [altTargetIndex, setAltTargetIndex] = useState<number | null>(null);
  const [altDraft, setAltDraft] = useState('');
  const [savingAlt, setSavingAlt] = useState(false);
  const [altError, setAltError] = useState('');

  // Audience
  const [visibility, setVisibility] = useState<PostVisibility>('public');

  // Null until chosen, which leaves the account's own default in charge.
  const [language, setLanguage] = useState<string | null>(null);
  const [quotePolicy, setQuotePolicy] = useState<QuoteApprovalPolicy | null>(null);
  const quoteSupported = useQuoteSupport();

  const [poll, setPoll] = useState<PollInput | null>(null);

  // Which of the composer's menus is open. Only one ever is.
  const [openSheet, setOpenSheet] = useState<OpenSheet>(null);
  const closeSheet = () => setOpenSheet(null);

  // Where the cursor is, to know what is being typed.
  const [cursor, setCursor] = useState(0);
  const inputRef = React.useRef<TextInput>(null);

  /** The text the composer opened with, to tell whether anything was written. */
  const openedWithRef = React.useRef('');
  /** Whether a saved draft has been looked for, and so could be on screen. */
  const draftCheckedRef = React.useRef(false);
  const currentDraftKey = draftKey({
    replyToId: replyToPost ? getReplyTarget(replyToPost).id : undefined,
    quotingId: quotingPost?.id,
    isMessage: initialVisibility === 'direct',
  });

  // Editing
  const [loadingSource, setLoadingSource] = useState(false);
  // Attachments that were already on the post being edited. New descriptions for
  // these are sent with the edit instead of through the media endpoint.
  const [originalMediaIds, setOriginalMediaIds] = useState<string[]>([]);
  const [changedDescriptions, setChangedDescriptions] = useState<Record<string, string>>({});

  /**
   * Held across retries so a re-tap after a dropped response doesn't post
   * twice, and cleared once a post lands.
   */
  const idempotencyKeyRef = React.useRef<string | null>(null);

  /**
   * Drop the key whenever the post changes.
   *
   * Reusing a key after an edit would make the server return the *original*
   * status and quietly throw the edit away, so only an unchanged retry should
   * be deduplicated.
   */
  const invalidateIdempotencyKey = () => {
    idempotencyKeyRef.current = null;
  };

  const handleContentChange = (text: string) => {
    invalidateIdempotencyKey();
    setContent(text);
  };

  const handleSpoilerChange = (text: string) => {
    invalidateIdempotencyKey();
    setSpoilerText(text);
  };

  // Posting limits come from the server; these are only the starting point.
  const [instanceConfig, setInstanceConfig] = useState<MastodonInstanceConfig>(
    DEFAULT_INSTANCE_CONFIG
  );

  const insets = useSafeAreaInsets();

  // The instance decides how long a post may be and how much media it takes.
  React.useEffect(() => {
    if (!visible) return;

    let cancelled = false;

    getInstanceConfig()
      .then((config) => {
        if (!cancelled) setInstanceConfig(config);
      })
      .catch(() => {
        // getInstanceConfig already falls back to defaults; nothing to do.
      });

    return () => {
      cancelled = true;
    };
  }, [visible]);

  // Declared ahead of the handlers that close over it.
  const maxAttachments = instanceConfig.maxMediaAttachments;

  // The account's own posting defaults, set in the server's web preferences.
  // Ignoring these would post publicly for someone who defaults to followers.
  React.useEffect(() => {
    if (!visible) return;
    // An explicit prop, a reply, or an edit all decide the audience themselves.
    if (initialVisibility || replyToPost || editingPost) return;

    let cancelled = false;

    Promise.all([getPreferences(), getDraft(currentDraftKey)])
      .then(([preferences, draft]) => {
        // A draft already has its own settings.
        if (cancelled || draft) return;
        setVisibility(preferences.defaultVisibility);
        if (preferences.defaultSensitive) setMarkSensitive(true);
      })
      .catch(() => {
        // Older servers may not expose preferences; the default stands.
      });

    return () => {
      cancelled = true;
    };
  }, [visible, initialVisibility, replyToPost, editingPost, currentDraftKey]);

  // Pre-fill the reply with the full handles of everyone in the thread.
  React.useEffect(() => {
    if (!visible) return;

    let cancelled = false;

    (async () => {
      // Editing: load the markup the author actually typed. The status entity
      // only carries rendered HTML, which would put tags in the editor.
      if (editingPost) {
        setLoadingSource(true);
        setMediaAttachments(editingPost.mediaAttachments || []);
        setOriginalMediaIds((editingPost.mediaAttachments || []).map(m => m.id));
        setMarkSensitive(!!editingPost.sensitive);

        try {
          const source = await getStatusSource(editingPost.id);
          if (cancelled) return;

          setContent(source.text);
          setCursor(source.text.length);
          openedWithRef.current = source.text;
          if (source.spoilerText) {
            setCwEnabled(true);
            setSpoilerText(source.spoilerText);
          }
        } catch (error: any) {
          if (!cancelled) setError(error.message || 'Could not load the post for editing');
        } finally {
          if (!cancelled) setLoadingSource(false);
        }
        return;
      }

      // Pick up where this was left off, if it was. Everything below is only for
      // starting afresh.
      const draft = await getDraft(currentDraftKey);
      if (cancelled) return;
      draftCheckedRef.current = true;

      if (!replyToPost) {
        openedWithRef.current = '';
        if (!draft) {
          setContent('');
          if (initialVisibility) setVisibility(initialVisibility);
        }
      }

      if (draft) {
        if (replyToPost) openedWithRef.current = '';
        setContent(draft.content);
        setCursor(draft.content.length);
        setCwEnabled(draft.spoilerText !== null);
        setSpoilerText(draft.spoilerText ?? '');
        setVisibility(draft.visibility);
        setPoll(draft.poll);
        setLanguage(draft.language);
        setQuotePolicy(draft.quotePolicy);
        setMediaAttachments(draft.media);
        setMarkSensitive(draft.markSensitive);
        AccessibilityInfo.announceForAccessibility('Draft restored');
        return;
      }

      if (!replyToPost) return;

      const target = getReplyTarget(replyToPost);

      // Replies default to the audience of the post they answer, so a private
      // thread doesn't accidentally get a public reply.
      if (target.visibility) {
        setVisibility(target.visibility as PostVisibility);
      }

      // Our own handle is dropped from the prefill; read it from the cache the
      // OAuth flow populates so opening the composer stays offline-fast.
      const self = await getAccountCache();
      if (cancelled) return;

      const handles = buildReplyMentions(replyToPost, self?.acct || self?.username);
      const prefix = formatMentionPrefix(handles);
      setContent(prefix);
      setCursor(prefix.length);
      openedWithRef.current = prefix;

      // Carry the warning into the reply so answering a post doesn't strip the
      // context the original author put on it.
      const inheritedWarning = target.spoilerText?.trim();
      if (inheritedWarning) {
        setCwEnabled(true);
        setSpoilerText(inheritedWarning);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, replyToPost, editingPost, initialVisibility, currentDraftKey]);

  // Said aloud, since a message appearing further down is easy to miss.
  React.useEffect(() => {
    if (error) AccessibilityInfo.announceForAccessibility(error);
  }, [error]);

  const token = visible ? tokenAt(content, cursor) : null;
  const suggestions = useSuggestions(token);
  const hasSuggestions = suggestions.length > 0;
  React.useEffect(() => {
    if (hasSuggestions) {
      AccessibilityInfo.announceForAccessibility('Suggestions available after the text field');
    }
  }, [hasSuggestions]);

  /** Put text in place of what lies between two positions, and the cursor after it. */
  const insertText = (text: string, start: number, end: number) => {
    handleContentChange(content.slice(0, start) + text + content.slice(end));
    const position = start + text.length;
    setCursor(position);
    // Once the new text is in the field; before that there is nowhere to go. The
    // web version of the field has no such method, and leaves it at the end.
    setTimeout(() => inputRef.current?.setSelection?.(position, position), 50);
  };

  const handlePickSuggestion = (suggestion: Suggestion) => {
    if (!token) return;
    insertText(suggestion.insert, token.start, token.end);
    AccessibilityInfo.announceForAccessibility(`${suggestion.label} inserted`);
  };

  const resetComposer = () => {
    setContent('');
    setError('');
    setMediaAttachments([]);
    setCwEnabled(false);
    setSpoilerText('');
    setMarkSensitive(false);
    setAltTargetIndex(null);
    setAltDraft('');
    setAltError('');
    setVisibility('public');
    setOpenSheet(null);
    setPoll(null);
    setLanguage(null);
    setQuotePolicy(null);
    setChangedDescriptions({});
    setCursor(0);
    openedWithRef.current = '';
    draftCheckedRef.current = false;
    setScheduledAt(null);
    setSchedulePickerOpen(false);
    setOriginalMediaIds([]);
    idempotencyKeyRef.current = null;
  };

  const handleSubmit = async () => {
    if (!content.trim() && mediaAttachments.length === 0) {
      setError('Please enter some content or attach media');
      return;
    }

    const trimmedSpoiler = cwEnabled ? spoilerText.trim() : '';
    if (cwEnabled && !trimmedSpoiler) {
      setError('Add a content warning or turn it off');
      return;
    }

    if (scheduledAt && !isScheduleTimeValid(scheduledAt, Date.now())) {
      setError('The scheduled time has to be at least 5 minutes from now');
      return;
    }

    const problem = poll && pollProblem(poll);
    if (problem) {
      setError(problem);
      return;
    }

    // Mastodon deletes a post's poll unless an edit sends it again, and won't
    // take it back once it has ended or is about to.
    const existingPoll = editingPost?.poll;
    const secondsLeft = existingPoll?.expiresAt
      ? Math.ceil((new Date(existingPoll.expiresAt).getTime() - Date.now()) / 1000)
      : 0;
    if (existingPoll && secondsLeft < MIN_POLL_SECONDS) {
      setError('This post can’t be edited, because its poll has ended or is about to. Mastodon would delete the poll or open it again.');
      return;
    }

    // Generated once and reused, so re-tapping Post after a timeout resolves to
    // the same status server-side instead of creating a second one.
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }

    setLoading(true);
    setError('');
    try {
      const mediaIds = mediaAttachments.length > 0
        ? mediaAttachments.map(m => m.id)
        : undefined;

      const submission: ComposeSubmission = {
        mediaIds,
        // Always a string: an edit that empties this must clear the warning.
        spoilerText: trimmedSpoiler,
        // A content warning always implies sensitive, which is what the web UI
        // does; the toggle covers media that needs hiding without a warning.
        sensitive: !!trimmedSpoiler || (markSensitive && mediaAttachments.length > 0),
        // Mastodon does not allow changing a post's audience after the fact.
        visibility: editingPost ? undefined : visibility,
        idempotencyKey: idempotencyKeyRef.current,
        // A quote cannot be added to a post after the fact, so this is only
        // ever sent when creating one.
        quotedStatusId: editingPost ? undefined : quotingPost?.id,
        poll: existingPoll
          ? {
              options: existingPoll.options.map(option => option.title),
              multiple: existingPoll.multiple,
              // The server doesn't say, but it leaves out the counts when they
              // are hidden.
              hideTotals: existingPoll.options.some(option => option.votesCount === null),
              expiresIn: secondsLeft,
            }
          : poll
            ? { ...poll, options: poll.options.map(option => option.trim()).filter(Boolean) }
            : undefined,
        language: language ?? undefined,
        quoteApprovalPolicy: canChooseQuotes ? (quotePolicy ?? undefined) : undefined,
        mediaDescriptions: Object.entries(changedDescriptions)
          .filter(([id]) => mediaIds?.includes(id))
          .map(([id, description]) => ({ id, description })),
      };

      if (scheduledAt) {
        // Handled here rather than by each screen: nothing has been posted yet,
        // so there is nothing for them to show or refresh.
        await schedulePost(content, scheduledAt, {
          inReplyToId: replyToPost ? getReplyTarget(replyToPost).id : undefined,
          ...submission,
        });
        AccessibilityInfo.announceForAccessibility(
          `Scheduled for ${formatDateTime(scheduledAt)}. Find it under Scheduled Posts in the Me tab.`
        );
      } else {
        await onSubmit(content, submission);
        playInAppSound(replyToPost ? 'sendReply' : 'sendPost');
      }
      if (!editingPost) {
        await deleteDraft(currentDraftKey).catch(() => {
          // The post went out, which is what matters.
        });
      }
      resetComposer();
      onClose();
    } catch (error: any) {
      setError(error.message || 'Failed to post. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const discard = () => {
    // Closed before the draft appeared, there was nothing to discard.
    if (!editingPost && draftCheckedRef.current) deleteDraft(currentDraftKey).catch(() => {});
    resetComposer();
    onClose();
  };

  const handleSaveDraft = async () => {
    try {
      await saveDraft(currentDraftKey, {
        content,
        spoilerText: cwEnabled ? spoilerText : null,
        visibility,
        poll,
        language,
        quotePolicy,
        media: mediaAttachments,
        markSensitive,
        savedAt: Date.now(),
      });
    } catch {
      setError('Could not save the draft');
      return;
    }
    AccessibilityInfo.announceForAccessibility('Draft saved');
    resetComposer();
    onClose();
  };

  // Closing only asks when there is something to lose.
  const handleClose = () => {
    if (loading) return;
    const mediaChanged = editingPost
      ? mediaAttachments.map(m => m.id).join() !== originalMediaIds.join() ||
        Object.keys(changedDescriptions).length > 0
      : mediaAttachments.length > 0;
    const hasWork = content.trim() !== openedWithRef.current.trim() || mediaChanged || !!poll;
    if (hasWork) setOpenSheet('leave');
    else discard();
  };

  const openAltEditor = (index: number) => {
    const attachment = mediaAttachments[index];

    setAltTargetIndex(index);
    setAltDraft(attachment?.description || '');
    setAltError('');
  };

  const handleSaveAltText = async () => {
    if (altTargetIndex === null) return;

    const attachment = mediaAttachments[altTargetIndex];
    if (!attachment) return;

    const description = altDraft.trim();
    setSavingAlt(true);
    setAltError('');
    try {
      // The media endpoint only takes media that no post has used yet.
      const isPublished = originalMediaIds.includes(attachment.id);
      if (isPublished) {
        setChangedDescriptions(prev => ({ ...prev, [attachment.id]: description }));
      }
      const updated = isPublished
        ? { description }
        : await updateMediaDescription(attachment.id, description);
      invalidateIdempotencyKey();
      setMediaAttachments(prev =>
        prev.map((item, i) =>
          i === altTargetIndex ? { ...item, description: updated.description ?? description } : item
        )
      );
      setAltTargetIndex(null);
      setAltDraft('');
    } catch (error: any) {
      setAltError(error.message || 'Could not save the description. Try again.');
    } finally {
      setSavingAlt(false);
    }
  };

  /** Upload files one after another, keeping the ones that work if one doesn't. */
  const attachFiles = async (files: { uri: string; mimeType: string }[]) => {
    const room = maxAttachments - mediaAttachments.length;
    if (room <= 0) {
      setError(`You can attach up to ${maxAttachments} ${maxAttachments === 1 ? 'file' : 'files'}`);
      return;
    }

    setUploadingMedia(true);
    setError('');
    try {
      for (const { uri, mimeType } of files.slice(0, room)) {
        const attachment = await uploadMedia(uri, mimeType);
        invalidateIdempotencyKey();
        setMediaAttachments(prev => [...prev, attachment]);
      }
      const count = Math.min(files.length, room);
      AccessibilityInfo.announceForAccessibility(
        count === 1 ? 'Attachment added' : `${count} attachments added`
      );
    } catch (error: any) {
      setError(error.message || 'Failed to upload media');
    } finally {
      setUploadingMedia(false);
    }
  };

  const attachAssets = (assets: ImagePicker.ImagePickerAsset[]) =>
    attachFiles(
      assets.map(asset => ({
        uri: asset.uri,
        mimeType: asset.mimeType || (asset.type === 'video' ? 'video/mp4' : 'image/jpeg'),
      }))
    );

  const handlePickFromLibrary = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        selectionLimit: maxAttachments - mediaAttachments.length,
        orderedSelection: true,
        quality: 0.8,
      });
      if (!result.canceled) await attachAssets(result.assets);
    } catch (error: any) {
      setError(error.message || 'Could not open your photos');
    }
  };

  const handleUseCamera = async () => {
    try {
      const { granted } = await ImagePicker.requestCameraPermissionsAsync();
      if (!granted) {
        setError('Thrive needs permission to use the camera. You can allow it in system settings.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.8,
      });
      if (!result.canceled) await attachAssets(result.assets);
    } catch (error: any) {
      setError(error.message || 'Could not use the camera');
    }
  };

  const handlePickAudioFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      await attachFiles(
        result.assets.map(asset => ({ uri: asset.uri, mimeType: asset.mimeType || 'audio/mpeg' }))
      );
    } catch (error: any) {
      setError(error.message || 'Could not open that file');
    }
  };

  const handleAudioRecorded = async (uri: string) => {
    setAudioRecorderVisible(false);
    await attachFiles([{ uri, mimeType: 'audio/m4a' }]);
  };

  const removeAttachment = (index: number) => {
    invalidateIdempotencyKey();
    setMediaAttachments(prev => prev.filter((_, i) => i !== index));
  };

  // Counted the way the server counts: URLs are flattened to a fixed width,
  // remote mention domains are free, and the content warning shares the budget.
  const maxCharacters = instanceConfig.maxCharacters;
  const characterCount = countStatusCharacters(content, {
    spoilerText: cwEnabled ? spoilerText : '',
    charactersReservedPerUrl: instanceConfig.charactersReservedPerUrl,
  });
  const charactersRemaining = maxCharacters - characterCount;
  const isOverLimit = charactersRemaining < 0;

  const atAttachmentLimit = mediaAttachments.length >= maxAttachments;
  // A post has either media or a poll, never both.
  const hasPoll = !!poll || !!editingPost?.poll;
  const cannotAttach = uploadingMedia || atAttachmentLimit || hasPoll;
  // Private posts can't be quoted by anybody else, whatever is chosen.
  const audience = editingPost ? editingPost.visibility : visibility;
  const canChooseQuotes = quoteSupported && (audience === 'public' || audience === 'unlisted');
  const unsetLabel = editingPost ? 'No change' : 'Your usual setting';
  const quotePolicyLabel = QUOTE_POLICIES.find(p => p.value === quotePolicy)?.label ?? unsetLabel;
  const languageLabel = language ? languageName(language) : unsetLabel;
  const missingAltText = mediaAttachments.filter(m => !m.description?.trim()).length;

  const canSubmit =
    (content.trim() || mediaAttachments.length > 0) &&
    !isOverLimit &&
    !loading &&
    !uploadingMedia &&
    !loadingSource;

  const quotedName =
    quotingPost?.account.displayName?.trim() || quotingPost?.account.username || '';

  const title = quotingPost
    ? `Quote @${quotingPost.account.acct}`
    : editingPost
    ? 'Edit post'
    : replyToPost
      ? `Reply to @${getReplyTarget(replyToPost).account.acct}`
      : 'New Post';

  const submitLabel = editingPost ? 'Save' : scheduledAt ? 'Schedule' : 'Post';
  const activeVisibility =
    VISIBILITY_OPTIONS.find(o => o.value === visibility) ?? VISIBILITY_OPTIONS[0];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.container, { backgroundColor: theme.background, paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight ?? insets.top) : 0 }]}
        onAccessibilityEscape={handleClose}
      >
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={handleClose}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            accessibilityHint="Double tap to close compose window"
          >
            <IconSymbol
              ios_icon_name="xmark"
              android_material_icon_name="close"
              size={24}
              color={theme.text}
            />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.text }]}>
            {title}
          </Text>
          <TouchableOpacity
            onPress={handleSubmit}
            disabled={!canSubmit}
            style={[
              styles.postButton,
              { backgroundColor: theme.primary },
              !canSubmit && styles.postButtonDisabled,
            ]}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={submitLabel}
            accessibilityHint={
              editingPost
                ? 'Double tap to save your changes'
                : scheduledAt
                  ? `Double tap to send this on ${formatDateTime(scheduledAt)}`
                  : 'Double tap to publish your post'
            }
            accessibilityState={{ disabled: !canSubmit }}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.postButtonText}>{submitLabel}</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Content */}
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          keyboardShouldPersistTaps="handled"
        >
          {loadingSource && (
            <View style={styles.sourceLoading}>
              <ActivityIndicator size="small" color={theme.primary} />
              <Text style={[styles.sourceLoadingText, { color: theme.textSecondary }]}>
                Loading your post…
              </Text>
            </View>
          )}

          {cwEnabled && (
            <TextInput
              style={[
                styles.spoilerInput,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.card },
              ]}
              placeholder="Content warning"
              placeholderTextColor={theme.textSecondary}
              value={spoilerText}
              onChangeText={handleSpoilerChange}
              autoFocus
              accessible={true}
              accessibilityLabel="Content warning"
              accessibilityHint="Describe what the post contains. This is shown before the post is revealed."
            />
          )}

          <TextInput
            ref={inputRef}
            onSelectionChange={event => setCursor(event.nativeEvent.selection.end)}
            style={[styles.input, { color: theme.text }]}
            placeholder={quotingPost ? 'Add a comment' : "What's on your mind?"}
            placeholderTextColor={theme.textSecondary}
            multiline
            value={content}
            onChangeText={handleContentChange}
            autoFocus={!cwEnabled}
            accessible={true}
            accessibilityLabel={quotingPost ? 'Your comment' : 'Post content'}
            accessibilityHint={
              quotingPost
                ? 'Enter what you want to say about the quoted post'
                : 'Enter the text for your post'
            }
          />

          {suggestions.map(suggestion => (
            <TouchableOpacity
              key={suggestion.key}
              style={[styles.suggestion, { borderBottomColor: theme.border }]}
              onPress={() => handlePickSuggestion(suggestion)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={suggestion.label}
              accessibilityHint="Double tap to insert"
            >
              <Text style={[styles.toggleLabel, { color: theme.text }]} numberOfLines={1}>
                {suggestion.label}
              </Text>
            </TouchableOpacity>
          ))}

          {poll && (
            <PollEditor
              poll={poll}
              onChange={next => {
                invalidateIdempotencyKey();
                setPoll(next);
              }}
              onRemove={() => {
                invalidateIdempotencyKey();
                setPoll(null);
              }}
              maxOptions={instanceConfig.maxPollOptions}
              maxOptionLength={instanceConfig.maxPollOptionChars}
            />
          )}

          {editingPost?.poll && (
            <Text style={[styles.altHint, { color: theme.textSecondary }]}>
              Poll: {editingPost.poll.options.map(option => option.title).join(', ')}. It stays as it
              is, with its votes.
            </Text>
          )}

          {/* What is being quoted, shown below the box the way it will appear
              in the finished post. One accessibility element, because it is a
              single thing being referred to rather than controls. */}
          {quotingPost && (
            <View
              style={[styles.quoted, { borderColor: theme.border, backgroundColor: theme.card }]}
              accessible={true}
              accessibilityLabel={buildQuotedPreviewLabel(quotingPost, quotedName)}
            >
              <Text
                style={[styles.quotedAuthor, { color: theme.textSecondary }]}
                numberOfLines={1}
                accessible={false}
              >
                {quotedName} @{quotingPost.account.acct}
              </Text>
              {quotingPost.spoilerText?.trim() ? (
                <Text
                  style={[styles.quotedBody, { color: theme.textSecondary }]}
                  accessible={false}
                >
                  Content warning: {quotingPost.spoilerText.trim()}
                </Text>
              ) : (
                <Text
                  style={[styles.quotedBody, { color: theme.text }]}
                  numberOfLines={4}
                  accessible={false}
                >
                  {stripHtml(quotingPost.content ?? '')}
                </Text>
              )}
            </View>
          )}

          {/* Media thumbnails */}
          {(mediaAttachments.length > 0 || uploadingMedia) && (
            <ScrollView horizontal style={styles.mediaPreview} showsHorizontalScrollIndicator={false}>
              {mediaAttachments.map((attachment, index) => {
                const hasAlt = !!attachment.description?.trim();
                return (
                  <View key={attachment.id} style={styles.mediaThumbnailContainer}>
                    <TouchableOpacity
                      style={styles.mediaThumbnailPress}
                      onPress={() => openAltEditor(index)}
                      accessible={true}
                      accessibilityRole="button"
                      accessibilityLabel={
                        hasAlt
                          ? `Attachment ${index + 1}, described: ${attachment.description}`
                          : `Attachment ${index + 1}, no description`
                      }
                      accessibilityHint={
                        hasAlt
                          ? 'Double tap to edit the description'
                          : 'Double tap to add a description for screen readers'
                      }
                    >
                      {attachment.type === 'audio' ? (
                        <View style={[styles.audioThumbnail, { backgroundColor: theme.card, borderColor: theme.border }]}>
                          <IconSymbol
                            ios_icon_name="waveform"
                            android_material_icon_name="audiotrack"
                            size={32}
                            color={theme.textSecondary}
                            accessible={false}
                          />
                        </View>
                      ) : (
                        <Image
                          source={{ uri: attachment.previewUrl || attachment.url }}
                          style={styles.mediaThumbnail}
                          accessible={false}
                        />
                      )}
                      <View
                        style={[
                          styles.altBadge,
                          hasAlt
                            ? { backgroundColor: theme.primary }
                            : { backgroundColor: theme.error },
                        ]}
                        accessible={false}
                        importantForAccessibility="no-hide-descendants"
                      >
                        <Text style={styles.altBadgeText}>{hasAlt ? 'ALT' : '+ALT'}</Text>
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.removeButton}
                      onPress={() => removeAttachment(index)}
                      accessible={true}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove attachment ${index + 1}`}
                    >
                      <IconSymbol
                        ios_icon_name="xmark.circle.fill"
                        android_material_icon_name="cancel"
                        size={22}
                        color="#FFFFFF"
                        accessible={false}
                      />
                    </TouchableOpacity>
                  </View>
                );
              })}
              {uploadingMedia && (
                <View style={[styles.mediaThumbnailContainer, styles.uploadingThumbnail, { borderColor: theme.border }]}>
                  <ActivityIndicator size="small" color={theme.primary} />
                </View>
              )}
            </ScrollView>
          )}

          {missingAltText > 0 && (
            <Text style={[styles.altHint, { color: theme.textSecondary }]}>
              {missingAltText === 1
                ? '1 attachment has no description. Tap it to add one.'
                : `${missingAltText} attachments have no description. Tap them to add one.`}
            </Text>
          )}

          {mediaAttachments.length > 0 && (
            <TouchableOpacity
              style={styles.toggleRow}
              onPress={() => setMarkSensitive(v => !v)}
              accessible={true}
              accessibilityRole="switch"
              accessibilityLabel="Mark media as sensitive"
              accessibilityHint="Hides the attachments behind a warning until someone taps to reveal them"
              accessibilityState={{ checked: markSensitive }}
            >
              <IconSymbol
                ios_icon_name={markSensitive ? 'checkmark.square.fill' : 'square'}
                android_material_icon_name={markSensitive ? 'check-box' : 'check-box-outline-blank'}
                size={22}
                color={markSensitive ? theme.primary : theme.textSecondary}
                accessible={false}
              />
              <Text style={[styles.toggleLabel, { color: theme.text }]}>
                Mark media as sensitive
              </Text>
            </TouchableOpacity>
          )}

          {error ? (
            <View style={styles.errorContainer}>
              <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Footer */}
        <View style={[styles.footer, { borderTopColor: theme.border }]}>
          <View style={styles.footerLeft}>
            <TouchableOpacity
              onPress={() => setOpenSheet('media')}
              disabled={cannotAttach}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Add media"
              accessibilityHint={
                hasPoll
                  ? 'A post with a poll can’t have media'
                  : 'Double tap to choose photos, videos or audio, or use the camera'
              }
              accessibilityState={{ disabled: cannotAttach }}
              style={cannotAttach ? styles.disabledButton : undefined}
            >
              <IconSymbol
                ios_icon_name="photo"
                android_material_icon_name="image"
                size={24}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setAudioRecorderVisible(true)}
              disabled={cannotAttach}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Record audio"
              accessibilityHint={hasPoll ? 'A post with a poll can’t have media' : 'Double tap to record audio'}
              accessibilityState={{ disabled: cannotAttach }}
              style={cannotAttach ? styles.disabledButton : undefined}
            >
              <IconSymbol
                ios_icon_name="mic"
                android_material_icon_name="mic"
                size={24}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
            {!editingPost && !poll && (
              <TouchableOpacity
                onPress={() => setPoll(NEW_POLL)}
                disabled={mediaAttachments.length > 0}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel="Add poll"
                accessibilityHint={
                  mediaAttachments.length > 0 ? 'A post with media can’t have a poll' : undefined
                }
                accessibilityState={{ disabled: mediaAttachments.length > 0 }}
                style={mediaAttachments.length > 0 ? styles.disabledButton : undefined}
              >
                <IconSymbol
                  ios_icon_name="chart.bar"
                  android_material_icon_name="poll"
                  size={24}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setCwEnabled(v => !v)}
              accessible={true}
              accessibilityRole="switch"
              accessibilityLabel="Content warning"
              accessibilityHint="Double tap to add a warning shown before the post is revealed"
              accessibilityState={{ checked: cwEnabled }}
            >
              <IconSymbol
                ios_icon_name="exclamationmark.triangle"
                android_material_icon_name="warning"
                size={24}
                color={cwEnabled ? theme.primary : theme.textSecondary}
              />
            </TouchableOpacity>
            {/* A published post's audience is fixed, so this is hidden when editing. */}
            {!editingPost && (
              <TouchableOpacity
                onPress={() => setOpenSheet('audience')}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`Audience: ${activeVisibility.label}`}
                accessibilityHint="Double tap to choose who can see this post"
              >
                <IconSymbol
                  ios_icon_name={activeVisibility.ios}
                  android_material_icon_name={activeVisibility.android}
                  size={24}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            )}
            {!editingPost && (
              <TouchableOpacity
                onPress={() => setSchedulePickerOpen(true)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={
                  scheduledAt ? `Scheduled for ${formatDateTime(scheduledAt)}` : 'Send later'
                }
                accessibilityHint={
                  scheduledAt
                    ? 'Double tap to change the time'
                    : 'Double tap to choose when this goes out'
                }
              >
                <IconSymbol
                  ios_icon_name="clock"
                  android_material_icon_name="schedule"
                  size={24}
                  color={scheduledAt ? theme.primary : theme.textSecondary}
                />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => setOpenSheet('options')}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="More options"
              accessibilityHint="Double tap for language, custom emoji and who can quote this"
            >
              <IconSymbol
                ios_icon_name="ellipsis"
                android_material_icon_name="more-horiz"
                size={24}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
          </View>
          <Text
            style={[
              styles.characterCount,
              { color: isOverLimit ? theme.error : theme.textSecondary },
            ]}
            accessible={true}
            accessibilityLabel={
              isOverLimit
                ? `${Math.abs(charactersRemaining)} characters over the limit of ${maxCharacters}`
                : `${charactersRemaining} characters remaining of ${maxCharacters}`
            }
          >
            {charactersRemaining}
          </Text>
        </View>
      </KeyboardAvoidingView>

      <AudioRecorder
        visible={audioRecorderVisible}
        onClose={() => setAudioRecorderVisible(false)}
        onRecordingComplete={handleAudioRecorded}
      />

      {schedulePickerOpen && (
        <ScheduleModal
          value={scheduledAt}
          onChoose={date => {
            setScheduledAt(date);
            setSchedulePickerOpen(false);
          }}
          onRemove={() => {
            setScheduledAt(null);
            setSchedulePickerOpen(false);
          }}
          onClose={() => setSchedulePickerOpen(false)}
        />
      )}

      <ActionSheet
        visible={openSheet === 'media'}
        onClose={closeSheet}
        title="Add media"
        items={[
          {
            key: 'library',
            label: 'Photo and video library',
            hint: 'Choose one or more',
            ios: 'photo.on.rectangle',
            android: 'photo-library',
            onPress: () => afterMenuCloses(handlePickFromLibrary),
          },
          {
            key: 'camera',
            label: 'Take a photo or video',
            ios: 'camera',
            android: 'photo-camera',
            onPress: () => afterMenuCloses(handleUseCamera),
          },
          {
            key: 'audio',
            label: 'Audio file',
            ios: 'music.note',
            android: 'music-note',
            onPress: () => afterMenuCloses(handlePickAudioFile),
          },
        ]}
      />

      <ActionSheet
        visible={openSheet === 'options'}
        onClose={closeSheet}
        title="More options"
        items={[
          {
            key: 'emoji',
            label: 'Insert custom emoji',
            hint: 'Your server’s own emoji',
            ios: 'face.smiling',
            android: 'emoji-emotions',
            onPress: () => afterMenuCloses(() => setOpenSheet('emoji')),
          },
          {
            key: 'language',
            label: `Language: ${languageLabel}`,
            hint: 'What this post is written in',
            ios: 'globe',
            android: 'language',
            onPress: () => afterMenuCloses(() => setOpenSheet('language')),
          },
          ...(canChooseQuotes
            ? [
                {
                  key: 'quotes',
                  label: `Who can quote: ${quotePolicyLabel}`,
                  ios: 'quote.bubble',
                  android: 'format-quote',
                  onPress: () => afterMenuCloses(() => setOpenSheet('quotes')),
                },
              ]
            : []),
        ]}
      />

      <ActionSheet
        visible={openSheet === 'leave'}
        onClose={closeSheet}
        title={editingPost ? 'Discard your changes?' : 'Keep what you’ve written?'}
        items={[
          ...(editingPost
            ? []
            : [
                {
                  key: 'save',
                  label: 'Save draft',
                  hint: replyToPost
                    ? 'It comes back when you reply to this post again'
                    : quotingPost
                      ? 'It comes back when you quote this post again'
                      : 'It comes back when you next open this',
                  ios: 'tray.and.arrow.down',
                  android: 'save',
                  onPress: () => afterMenuCloses(handleSaveDraft),
                },
              ]),
          {
            key: 'discard',
            label: 'Discard',
            ios: 'trash',
            android: 'delete',
            destructive: true,
            onPress: () => afterMenuCloses(discard),
          },
        ]}
      />

      {openSheet === 'audience' && (
        <OptionSheet
          title="Who can see this?"
          options={VISIBILITY_OPTIONS}
          selected={visibility}
          onSelect={value => {
            invalidateIdempotencyKey();
            setVisibility(value);
          }}
          onClose={closeSheet}
        />
      )}

      {openSheet === 'language' && (
        <OptionSheet
          title="What language is this in?"
          options={[
            { value: null, label: unsetLabel },
            ...LANGUAGES.map(({ code, name }) => ({ value: code, label: name })),
          ]}
          selected={language}
          onSelect={value => {
            invalidateIdempotencyKey();
            setLanguage(value);
          }}
          onClose={closeSheet}
        />
      )}

      {openSheet === 'quotes' && (
        <OptionSheet
          title="Who can quote this?"
          options={[{ value: null, label: unsetLabel }, ...QUOTE_POLICIES]}
          selected={quotePolicy}
          onSelect={value => {
            invalidateIdempotencyKey();
            setQuotePolicy(value);
          }}
          onClose={closeSheet}
        />
      )}

      {openSheet === 'emoji' && (
        <EmojiPicker
          onPick={emoji => {
            // Mastodon only recognises an emoji with a space on either side.
            const before = cursor > 0 && !/\s/.test(content[cursor - 1] ?? ' ') ? ' ' : '';
            insertText(`${before}:${emoji.shortcode}: `, cursor, cursor);
          }}
          onClose={closeSheet}
        />
      )}

      {/* Alt text editor */}
      <Modal
        visible={altTargetIndex !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setAltTargetIndex(null)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
              onPress={() => setAltTargetIndex(null)}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              accessibilityHint="Double tap to discard this description"
            >
              <IconSymbol
                ios_icon_name="xmark"
                android_material_icon_name="close"
                size={24}
                color={theme.text}
              />
            </TouchableOpacity>
            <Text style={[styles.title, { color: theme.text }]}>Describe this</Text>
            <TouchableOpacity
              onPress={handleSaveAltText}
              disabled={savingAlt}
              style={[
                styles.postButton,
                { backgroundColor: theme.primary },
                savingAlt && styles.postButtonDisabled,
              ]}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Save description"
              accessibilityState={{ disabled: savingAlt }}
            >
              {savingAlt ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.postButtonText}>Save</Text>
              )}
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={[styles.altExplainer, { color: theme.textSecondary }]}>
              Describe the attachment for people who use a screen reader or have images turned off.
            </Text>
            <TextInput
              style={[
                styles.altInput,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.card },
              ]}
              placeholder="For example: a tabby cat asleep on a keyboard"
              placeholderTextColor={theme.textSecondary}
              multiline
              value={altDraft}
              onChangeText={setAltDraft}
              autoFocus
              accessible={true}
              accessibilityLabel="Description"
              accessibilityHint="Enter a description of this attachment"
            />
            {altError ? (
              <View style={styles.errorContainer}>
                <Text style={[styles.errorText, { color: theme.error }]}>{altError}</Text>
              </View>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
  title: {
    fontSize: 18,
    fontWeight: '600',
  },
  postButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  postButtonDisabled: {
    opacity: 0.5,
  },
  postButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  contentInner: {
    flexGrow: 1,
  },
  input: {
    flex: 1,
    fontSize: 18,
    textAlignVertical: 'top',
    minHeight: 120,
    maxHeight: 300,
  },
  quoted: {
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 10,
    gap: 4,
  },
  quotedAuthor: { fontSize: 13, fontWeight: '600' },
  quotedBody: { fontSize: 14, lineHeight: 20 },
  mediaPreview: {
    flexDirection: 'row',
    marginTop: 12,
    maxHeight: 80,
  },
  mediaThumbnailContainer: {
    width: 72,
    height: 72,
    marginRight: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  mediaThumbnailPress: {
    width: '100%',
    height: '100%',
  },
  mediaThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  altBadge: {
    position: 'absolute',
    left: 3,
    bottom: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  altBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  altHint: {
    fontSize: 13,
    marginTop: 10,
    lineHeight: 18,
  },
  altExplainer: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  altInput: {
    fontSize: 16,
    minHeight: 120,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    textAlignVertical: 'top',
  },
  spoilerInput: {
    fontSize: 16,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 4,
  },
  toggleLabel: {
    fontSize: 15,
  },
  suggestion: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  sourceLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
  },
  sourceLoadingText: {
    fontSize: 14,
  },
  audioThumbnail: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadingThumbnail: {
    borderWidth: 1,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButton: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 11,
  },
  disabledButton: {
    opacity: 0.4,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerLeft: {
    flexDirection: 'row',
    gap: 16,
  },
  characterCount: {
    fontSize: 14,
  },
  errorContainer: {
    padding: 12,
    marginTop: 8,
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
  },
});
