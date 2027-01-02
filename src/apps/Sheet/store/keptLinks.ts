import { create } from 'zustand/react';

import { changeStoredValue } from '@/platform/services/ownerStorage';

import { openLinkedDocument, showError } from './documentActions';
import { useSheetStore } from './useSheetStore';

export type KeptLink = { link: string; name: string };

const MAX_COUNT = 100;

/** Links that the site keeps for the owner, sorted by name. */
export const useKeptLinks = create<{ links: KeptLink[] }>(() => ({
  links: [],
}));

export async function forgetLink(link: string): Promise<void> {
  await changeLinks((links) => links.filter((kept) => kept.link !== link));
}

/** Also changes the name of a link that is already kept. */
export async function keepLink({ link, name }: KeptLink): Promise<void> {
  await changeLinks((links) => {
    const others = links.filter((kept) => kept.link !== link);

    if (others.length >= MAX_COUNT) {
      throw new Error(`${MAX_COUNT} links are kept. Forget one first.`);
    }
    return [...others, { link, name }].sort((first, second) =>
      first.name.localeCompare(second.name, undefined, { numeric: true }),
    );
  });
}

export async function loadKeptLinks(): Promise<void> {
  await changeLinks((links) => links);
}

/** Reads its last content, and its name if it was renamed. */
export async function openKeptLink({ link, name }: KeptLink): Promise<void> {
  if (await openLinkedDocument(link)) {
    const document = useSheetStore.getState().history.present;

    if (document.name !== name) {
      await keepLink({ link, name: document.name });
    }
  }
}

async function changeLinks(
  change: (links: KeptLink[]) => KeptLink[],
): Promise<void> {
  try {
    useKeptLinks.setState({
      links: await changeStoredValue<KeptLink[]>('sheet-links', (links = []) =>
        change(links),
      ),
    });
  } catch (error) {
    showError(error);
  }
}
