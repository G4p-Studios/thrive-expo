import React from 'react';
import KeptPosts from '@/components/KeptPosts';
import { getBookmarks } from '@/lib/mastodon';

export default function SavedPostsScreen() {
  return (
    <KeptPosts
      title="Saved Posts"
      load={getBookmarks}
      emptyText="No saved posts yet. Save posts to keep them for later!"
      keptBy="bookmarked"
    />
  );
}
