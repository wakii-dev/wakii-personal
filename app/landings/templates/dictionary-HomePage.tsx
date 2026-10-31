// templates/dictionary-HomePage.tsx — port LandingDictionaryModule
// (SearchHeaderBig + NewWordDiscovery(dictionaryNewWords) + Highlights
// (dictionaryStatictics) + Advantages) bọc trong DictionaryLayout.
import {
  DictionaryAdvantages,
  DictionaryHighlights,
  DictionaryNewWordDiscovery,
  DictionarySearchHeaderBig,
} from '../components/dictionary-HomeSections';
import { DictionaryLayout } from '../components/dictionary-Layout';
import type { DictionaryNewWord, DictionaryStatistics } from '../lib/dictionary-lib';

export interface DictionaryHomePageProps {
  dictionaryNewWords: DictionaryNewWord[];
  dictionaryStatictics: DictionaryStatistics;
}

/** Port LandingDictionaryModule — wakii thêm <main> landmark qua layout. */
export const DictionaryHomePage = ({ dictionaryNewWords, dictionaryStatictics }: DictionaryHomePageProps) => {
  return (
    <DictionaryLayout>
      <DictionarySearchHeaderBig />
      <DictionaryNewWordDiscovery data={dictionaryNewWords} />
      <DictionaryHighlights data={dictionaryStatictics} />
      <DictionaryAdvantages />
    </DictionaryLayout>
  );
};
