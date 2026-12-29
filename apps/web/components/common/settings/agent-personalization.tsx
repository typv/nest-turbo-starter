'use client';

import SettingsPlaceholder from './settings-placeholder';

/** Agent preferences remain unavailable until guidance and connector records persist. */
export default function AgentPersonalization() {
   return (
      <SettingsPlaceholder
         config={{
            titleKey: 'agentPersonalization',
            descriptionKey: 'agentGuidanceSkillsAndMcp',
         }}
      />
   );
}
