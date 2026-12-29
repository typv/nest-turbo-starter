import {
   Inbox,
   FolderKanban,
   ContactRound,
   Box,
   Settings,
   Bell,
   KeyRound,
   Users,
   Tag,
   Layers,
   FileText,
   MessageSquare,
   Clock,
   Zap,
   UserRound,
} from 'lucide-react';

export const inboxItems = [
   {
      name: 'Inbox',
      url: '/lndev-ui/inbox',
      icon: Inbox,
   },
   // {
   //    name: 'Reviews',
   //    url: '/lndev-ui/reviews',
   //    icon: GitPullRequestArrow,
   // },
   {
      name: 'My issues',
      url: '/lndev-ui/my-issues',
      icon: FolderKanban,
   },
   // {
   //    name: 'Agent',
   //    url: '/lndev-ui/agent',
   //    icon: Bot,
   // },
];

export const workspaceItems = [
   {
      name: 'Teams',
      url: '/lndev-ui/teams',
      icon: ContactRound,
   },
   {
      name: 'Projects',
      url: '/lndev-ui/projects',
      icon: Box,
   },
   {
      name: 'Members',
      url: '/lndev-ui/members',
      icon: UserRound,
   },
];

export const accountItems = [
   {
      nameKey: 'navAccount',
      url: '/settings/account',
      icon: UserRound,
   },
   {
      nameKey: 'navPreferences',
      url: '/settings/preferences',
      icon: Settings,
   },
   {
      nameKey: 'navProfile',
      url: '/settings/profile',
      icon: UserRound,
   },
   {
      nameKey: 'navNotifications',
      url: '/settings/notifications',
      icon: Bell,
   },
   {
      nameKey: 'navSecurityAccess',
      url: '/settings/security',
      icon: KeyRound,
   },
   {
      nameKey: 'navConnectedAccounts',
      url: '/settings/connected-accounts',
      icon: Users,
   },
] as const;

export const featuresItems = [
   {
      nameKey: 'navLabels',
      url: '/settings/labels',
      icon: Tag,
   },
   {
      nameKey: 'navProjects',
      url: '/settings/projects',
      icon: Box,
   },
   {
      nameKey: 'navInitiatives',
      url: '/settings/initiatives',
      icon: Layers,
   },
   {
      nameKey: 'navCustomerRequests',
      url: '/settings/customer-requests',
      icon: Inbox,
   },
   {
      nameKey: 'navTemplates',
      url: '/settings/templates',
      icon: FileText,
   },
   {
      nameKey: 'navAsks',
      url: '/settings/asks',
      icon: MessageSquare,
   },
   {
      nameKey: 'navSlas',
      url: '/settings/slas',
      icon: Clock,
   },
   {
      nameKey: 'navEmojis',
      url: '/settings/emojis',
      icon: MessageSquare,
   },
   {
      nameKey: 'navIntegrations',
      url: '/settings/integrations',
      icon: Zap,
   },
] as const;
