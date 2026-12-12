import type {
  BlogArticleRecord,
  EmailCampaignBlock,
  NewsletterCampaignRecord,
  NewsletterInterestArea,
  NewsletterSubscriberRecord,
  RegisteredUser,
  StaffAccount,
  SystemGeneralConfig,
} from '../../types/archive';
import { AdminBlogTab } from './AdminBlogTab';

interface PressCampaignComposerPayload {
  id?: string;
  campaignId?: string;
  campaignName: string;
  subject: string;
  introText: string;
  blocks?: EmailCampaignBlock[];
  ctaLabel?: string;
  ctaUrl?: string;
  articleIds: string[];
  segment: NewsletterCampaignRecord['segment'];
  targetInterests?: NewsletterInterestArea[];
  includeFullBulletinSubscribers?: boolean;
  recipientIds?: string[];
}

interface AdminPressTabProps {
  pressPosts: BlogArticleRecord[];
  subscribers: NewsletterSubscriberRecord[];
  campaigns: NewsletterCampaignRecord[];
  registeredUsers?: RegisteredUser[];
  staffAccounts?: StaffAccount[];
  systemConfig?: SystemGeneralConfig;
  sheetsConnected: boolean;
  mailTransport?: {
    configured: boolean;
    senderEmail: string;
    providerLabel: string;
  };
  testingEmail?: boolean;
  onTestEmailDelivery?: () => Promise<void>;
  birthdayPresetRequest?: { nonce: number; recipientId?: string } | null;
  onClearBirthdayPresetRequest?: () => void;
  canCreateEdit: boolean;
  canApproveManage: boolean;
  canDeleteExport: boolean;
  onCreatePost: (payload: Partial<BlogArticleRecord>) => Promise<void>;
  onUpdatePost: (id: string, payload: Partial<BlogArticleRecord>) => Promise<void>;
  onDeletePost: (id: string) => Promise<void>;
  onCreateSubscriber: (payload: {
    fullName: string;
    email: string;
    interestArea: NewsletterInterestArea;
  }) => Promise<boolean>;
  onUpdateSubscriber: (
    id: string,
    payload: Partial<NewsletterSubscriberRecord>
  ) => Promise<void>;
  onDeleteSubscriber: (id: string) => Promise<void>;
  onSaveCampaignDraft: (
    payload: PressCampaignComposerPayload
  ) => Promise<NewsletterCampaignRecord | null>;
  onSendCampaign: (
    payload: PressCampaignComposerPayload
  ) => Promise<NewsletterCampaignRecord | null>;
  onDispatchExistingCampaign: (id: string) => Promise<NewsletterCampaignRecord | null>;
  onDeleteCampaign: (id: string) => Promise<void>;
  onOpenSystemConfig?: () => void;
}

export function AdminPressTab({
  pressPosts,
  subscribers,
  campaigns,
  registeredUsers = [],
  staffAccounts = [],
  systemConfig,
  sheetsConnected,
  mailTransport,
  testingEmail = false,
  onTestEmailDelivery,
  birthdayPresetRequest,
  onClearBirthdayPresetRequest,
  canCreateEdit,
  canApproveManage,
  canDeleteExport,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onCreateSubscriber,
  onUpdateSubscriber,
  onDeleteSubscriber,
  onSaveCampaignDraft,
  onSendCampaign,
  onDispatchExistingCampaign,
  onDeleteCampaign,
  onOpenSystemConfig,
}: AdminPressTabProps) {
  return (
    <AdminBlogTab
      mode="press"
      blogPosts={pressPosts}
      subscribers={subscribers}
      campaigns={campaigns}
      registeredUsers={registeredUsers}
      staffAccounts={staffAccounts}
      systemConfig={systemConfig}
      sheetsConnected={sheetsConnected}
      mailTransport={mailTransport}
      testingEmail={testingEmail}
      onTestEmailDelivery={onTestEmailDelivery}
      birthdayPresetRequest={birthdayPresetRequest}
      onClearBirthdayPresetRequest={onClearBirthdayPresetRequest}
      canCreateEdit={canCreateEdit}
      canApproveManage={canApproveManage}
      canDeleteExport={canDeleteExport}
      onCreatePost={onCreatePost}
      onUpdatePost={onUpdatePost}
      onDeletePost={onDeletePost}
      onCreateSubscriber={onCreateSubscriber}
      onUpdateSubscriber={onUpdateSubscriber}
      onDeleteSubscriber={onDeleteSubscriber}
      onSaveCampaignDraft={onSaveCampaignDraft}
      onSendCampaign={onSendCampaign}
      onDispatchExistingCampaign={onDispatchExistingCampaign}
      onDeleteCampaign={onDeleteCampaign}
      onOpenSystemConfig={onOpenSystemConfig}
    />
  );
}
