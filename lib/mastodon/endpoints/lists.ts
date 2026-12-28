import { get, post, del, put } from '../client';
import { mapList, mapAccount } from '../mappers';
import { getInstanceUrl } from '../storage';
import type { MastodonList, MastodonAccount } from '@/types/mastodon';

/**
 * Get all lists
 */
export async function getLists(): Promise<MastodonList[]> {
  const raw = await get<any[]>('/api/v1/lists');
  return raw.map(mapList);
}

/**
 * Create a new list
 */
export async function createList(title: string): Promise<MastodonList> {
  const raw = await post<any>('/api/v1/lists', { title });
  return mapList(raw);
}

/**
 * Update a list
 */
export async function updateList(listId: string, title: string): Promise<MastodonList> {
  const raw = await put<any>(`/api/v1/lists/${encodeURIComponent(listId)}`, { title });
  return mapList(raw);
}

/**
 * Delete a list
 */
export async function deleteList(listId: string): Promise<void> {
  await del(`/api/v1/lists/${encodeURIComponent(listId)}`);
}

/**
 * Get every account in a list
 */
export async function getListAccounts(listId: string): Promise<MastodonAccount[]> {
  const instanceUrl = await getInstanceUrl() || '';
  const raw = await get<any[]>(`/api/v1/lists/${encodeURIComponent(listId)}/accounts`, {
    // Means "all of them", without pages.
    limit: '0',
  });
  return raw.map((a) => mapAccount(a, instanceUrl));
}

/**
 * Add accounts to a list. You have to be following them.
 */
export async function addAccountsToList(listId: string, accountIds: string[]): Promise<void> {
  await post<any>(`/api/v1/lists/${encodeURIComponent(listId)}/accounts`, {
    account_ids: accountIds,
  });
}

/**
 * Remove accounts from a list
 */
export async function removeAccountsFromList(listId: string, accountIds: string[]): Promise<void> {
  await del(`/api/v1/lists/${encodeURIComponent(listId)}/accounts`, {
    account_ids: accountIds,
  });
}
