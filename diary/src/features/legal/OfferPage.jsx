import ResultContent from '../../components/ResultContent';
import Page from '../../components/Page';
import { useProfile } from '../../context/profile';
import { OFFER_WITHOUT_PRICES, PREMIUM_OFFER_TEXT, PUBLIC_OFFER_TEXT } from './offer';

export default function OfferPage({ onBack, checkout = false }) {
  const { profile } = useProfile();
  const content = !profile || (profile.free_access && !checkout) ? OFFER_WITHOUT_PRICES
    : profile.free_access ? PREMIUM_OFFER_TEXT : PUBLIC_OFFER_TEXT;
  return (
    <Page title="Публичная оферта" onBack={onBack}>
      <ResultContent content={content} />
    </Page>
  );
}
