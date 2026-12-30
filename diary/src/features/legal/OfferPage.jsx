import ResultContent from '../../components/ResultContent';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { OFFER_WITHOUT_PRICES, PUBLIC_OFFER_TEXT } from './offer';

export default function OfferPage({ onBack }) {
  const { profile } = useProfile();
  return (
    <Page title="Публичная оферта" onBack={onBack}>
      <ResultContent content={!profile || profile.free_access ? OFFER_WITHOUT_PRICES : PUBLIC_OFFER_TEXT} />
    </Page>
  );
}
