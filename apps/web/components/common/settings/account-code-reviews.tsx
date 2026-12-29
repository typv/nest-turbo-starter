import SettingsPlaceholder from './settings-placeholder';

/**
 * Code-review controls require a real repository/provider contract and must
 * not render invented diffs or inert switches.
 */
export default function AccountCodeReviews() {
   return (
      <SettingsPlaceholder
         config={{
            titleKey: 'codeReviews',
            descriptionKey: 'repositoryReviewIntegrationsAreNot',
         }}
      />
   );
}
