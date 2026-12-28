import { get, post, patch, del, getPaginated } from '../client';
import { mapAccount, mapCollection, mapCollectionItem } from '../mappers';
import { getInstanceUrl } from '../storage';
import type { MastodonAccount, MastodonCollection, MastodonCollectionItem } from '@/types/mastodon';

/**
 * Collections: public sets of accounts that somebody recommends.
 *
 * Added in Mastodon 4.6. Older servers answer 404 to all of this.
 */

/** Limits set by Mastodon itself; there is nowhere to read them from. */
export const COLLECTION_NAME_MAX_LENGTH = 40;
export const COLLECTION_DESCRIPTION_MAX_LENGTH = 100;
export const COLLECTION_MAX_ACCOUNTS = 25;

export interface CollectionInput {
  name: string;
  description: string;
  /** Whether it appears on your profile. Anyone with the link can open it either way. */
  discoverable: boolean;
}

/**
 * Collections made by an account. Other people's are only listed if they chose
 * to show them on their profile.
 */
export async function getCollections(accountId: string): Promise<MastodonCollection[]> {
  return listCollections(`/api/v1/accounts/${encodeURIComponent(accountId)}/collections`);
}

/** Collections you have been added to. The server only answers this for yourself. */
export async function getCollectionsFeaturing(accountId: string): Promise<MastodonCollection[]> {
  return listCollections(`/api/v1/accounts/${encodeURIComponent(accountId)}/in_collections`);
}

async function listCollections(endpoint: string): Promise<MastodonCollection[]> {
  const { items } = await getPaginated<any>(endpoint, { limit: '80' });
  return (items?.collections ?? []).map(mapCollection);
}

/** One collection, along with the accounts in it and the account that made it. */
export async function getCollection(
  collectionId: string
): Promise<{ collection: MastodonCollection; accounts: MastodonAccount[] }> {
  const instanceUrl = (await getInstanceUrl()) || '';
  const raw = await get<any>(`/api/v1/collections/${encodeURIComponent(collectionId)}`);
  return {
    collection: mapCollection(raw.collection),
    accounts: (raw.accounts ?? []).map((a: any) => mapAccount(a, instanceUrl)),
  };
}

export async function createCollection(input: CollectionInput): Promise<MastodonCollection> {
  const raw = await post<any>('/api/v1/collections', { ...input });
  return mapCollection(raw.collection);
}

export async function updateCollection(
  collectionId: string,
  input: CollectionInput
): Promise<MastodonCollection> {
  const raw = await patch<any>(`/api/v1/collections/${encodeURIComponent(collectionId)}`, {
    ...input,
  });
  return mapCollection(raw.collection);
}

export async function deleteCollection(collectionId: string): Promise<void> {
  await del(`/api/v1/collections/${encodeURIComponent(collectionId)}`);
}

/** Refused with 422 when the account doesn't allow it. See `canBeFeatured` on accounts. */
export async function addAccountToCollection(
  collectionId: string,
  accountId: string
): Promise<MastodonCollectionItem> {
  const raw = await post<any>(`/api/v1/collections/${encodeURIComponent(collectionId)}/items`, {
    account_id: accountId,
  });
  return mapCollectionItem(raw.collection_item);
}

/** Takes the id of the item, not of the account it stands for. */
export async function removeCollectionItem(collectionId: string, itemId: string): Promise<void> {
  await del(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(itemId)}`
  );
}

/** Take yourself out of somebody else's collection. */
export async function leaveCollection(collectionId: string, itemId: string): Promise<void> {
  await post(
    `/api/v1/collections/${encodeURIComponent(collectionId)}/items/${encodeURIComponent(itemId)}/revoke`,
    {}
  );
}
