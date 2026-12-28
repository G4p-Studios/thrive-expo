import React from 'react';
import KeptPosts from '@/components/KeptPosts';
import { getFavourites } from '@/lib/mastodon';

export default function LikedPostsScreen() {
  return (
    <KeptPosts
      title="Liked Posts"
      load={getFavourites}
      emptyText="No liked posts yet. Posts you like will show here."
      keptBy="favourited"
    />
  );
}
