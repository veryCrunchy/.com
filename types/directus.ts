import type { DirectusFile } from "@directus/sdk";

export const DEFAULT_CMS_SITE_SETTINGS: CmsSiteSettings = {
  siteName: "veryCrunchy",
  siteTagline: "Fullstack developer, photo journal, and personal notes.",
  siteDescription:
    "Personal site for projects, photography, and long-form writing by veryCrunchy.",
  githubUrl: "https://github.com/verycrunchy",
  supportUrl: "https://ko-fi.com/verycrunchy",
  navCtaLabel: "Support",
  navCtaUrl: "https://ko-fi.com/verycrunchy",
  postsLabel: "Blog",
  photosLabel: "Photos",
  heroTagline: "Fullstack developer — I build web apps, developer tools, and things I want to exist.",
  heroDescription: "Self-taught. I care more about shipping something real than getting the architecture perfect on the first pass. Always building, usually in public.",
  availabilityLabel: "Open to freelance work",
  availabilityActive: true,
  primaryCtaLabel: "View my GitHub \u2192",
  primaryCtaUrl: "https://github.com/verycrunchy",
  secondaryCtaLabel: "Support me",
  secondaryCtaUrl: "https://ko-fi.com/verycrunchy",
  bio: "",
  streetDeliveryRequestMessageTemplate:
    "Hi! I photographed you recently and I’m sorting the photos now.\nWhen you get a chance, could you fill in this short form? [form link]\nIt helps me make sure I match the right photos to the right person, and it lets you note your preference for public sharing.\nOnce they’re ready, I’ll send you a private link where you can view and download everything in full quality.\n\nHoi! Ik heb je onlangs gefotografeerd en ik ben de foto’s nu aan het uitzoeken.\nAls je even tijd hebt, zou je dit korte formulier kunnen invullen? [form link]\nHet helpt me om zeker te weten dat ik de juiste foto’s aan de juiste persoon koppel, en je kunt daar ook je voorkeur voor openbare publicatie aangeven.\nZodra ze klaar zijn, stuur ik je een privelink waarmee je alles in volledige kwaliteit kunt bekijken en downloaden.",
  streetDeliveryReadyMessageTemplate:
    "Hi! Your photos are ready. Here’s your private gallery link where you can view and download everything in full quality: [gallery link]\n\nHoi! Je foto’s zijn klaar. Hier is je private gallery link waarmee je alles in volledige kwaliteit kunt bekijken en downloaden: [gallery link]",
};

export interface DirectusAsset {
  id: string;
  title?: string | null;
  description?: string | null;
  width?: number | null;
  height?: number | null;
  filename_download?: string | null;
}

export interface DirectusLocation {
  id: number;
  slug: string;
  title: string;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
}

export interface DirectusCameraBody {
  id: number;
  slug: string;
  brand?: string | null;
  model: string;
  label?: string | null;
}

export interface DirectusLens {
  id: number;
  slug: string;
  brand?: string | null;
  model: string;
  label?: string | null;
  mount?: string | null;
  focal_range?: string | null;
  max_aperture?: string | null;
}

export interface DirectusSiteSettings {
  id: string;
  site_name?: string | null;
  site_tagline?: string | null;
  site_description?: string | null;
  github_url?: string | null;
  support_url?: string | null;
  nav_cta_label?: string | null;
  nav_cta_url?: string | null;
  posts_label?: string | null;
  photos_label?: string | null;
  hero_tagline?: string | null;
  hero_description?: string | null;
  availability_label?: string | null;
  availability_active?: boolean | null;
  primary_cta_label?: string | null;
  primary_cta_url?: string | null;
  secondary_cta_label?: string | null;
  secondary_cta_url?: string | null;
  bio?: string | null;
  street_delivery_request_message_template?: string | null;
  street_delivery_ready_message_template?: string | null;
}

export interface DirectusPost {
  id: string;
  status?: string | null;
  slug: string;
  title: string;
  excerpt?: string | null;
  content?: string | null;
  cover_image?: string | DirectusAsset | null;
  published_at?: string | null;
  featured?: boolean | null;
  tags?: string[] | null;
}

export interface DirectusPhoto {
  id: string;
  status?: string | null;
  slug: string;
  title?: string | null;
  description?: string | null;
  image?: string | DirectusAsset | null;
  published_at?: string | null;
  taken_at?: string | null;
  location?: string | null;
  camera?: string | null;
  lens?: string | null;
  location_ref?: number | DirectusLocation | null;
  camera_ref?: number | DirectusCameraBody | null;
  lens_ref?: number | DirectusLens | null;
  featured?: boolean | null;
  tags?: string[] | null;
  motion_frames?: DirectusPhotoMotionFrame[] | null;
  motion_frame_count?: number | null;
  shots?: DirectusPhotoShot[] | null;
  shot_count?: number | null;
  image_watermarked?: string | DirectusAsset | null;
  crops?: DirectusPhotoCrop[] | null;
  translations?: DirectusTranslation[] | null;
}

/** A row of a <collection>_translations junction: overrides the English base fields for one language. */
export interface DirectusTranslation {
  id?: number;
  languages_code: string;
  title?: string | null;
  description?: string | null;
}

/** One piece of site copy, addressed by the i18n key the page asks for. */
export interface DirectusSiteText {
  id: number;
  key: string;
  value?: string | null;
  translations?: Array<{ languages_code: string; value?: string | null }> | null;
}

export interface DirectusPhotoCrop {
  id: number;
  photos_id: number | string;
  sort: number | null;
  aspect?: string | null;
  image?: string | DirectusAsset | null;
  image_watermarked?: string | DirectusAsset | null;
}

export interface DirectusPhotoMotionFrame {
  id: number;
  photos_id: number | string;
  frame_file?: string | DirectusAsset | null;
  sort: number | null;
}

export interface DirectusPhotoShot {
  id: number;
  photos_id: number | string;
  shot_file?: string | DirectusAsset | null;
  sort: number | null;
  role?: string | null;
  title?: string | null;
  description?: string | null;
}

export interface DirectusProject {
  id: number;
  status?: string | null;
  sort?: number | null;
  chapter?: string | null;
  eyebrow?: string | null;
  title: string;
  description?: string | null;
  tags?: Array<{ label: string; variant?: 'blue' | 'rust' | 'green' | 'purple' | 'orange' }> | null;
  link_href?: string | null;
  link_label?: string | null;
  link_target?: string | null;
  link_variant?: string | null;
  accent_color?: string | null;
  wide?: boolean | null;
  footer_label?: string | null;
  footer_live?: boolean | null;
  status_label?: string | null;
}


export interface DirectusPhotosetPhoto {
  id: number;
  photosets_id: number;
  photos_id: string | DirectusPhoto;
  sort: number | null;
}

export interface DirectusPhotoset {
  id: number;
  status?: string | null;
  slug: string;
  title: string;
  description?: string | null;
  cover_image?: string | DirectusAsset | null;
  published_at?: string | null;
  tags?: string[] | null;
  photos?: DirectusPhotosetPhoto[] | null;
  translations?: DirectusTranslation[] | null;
}

export interface DirectusTimelinePhoto {
  id: number;
  timelines_id: number;
  photos_id: string | DirectusPhoto;
  sort: number | null;
  chapter_title?: string | null;
  story_text?: string | null;
}

export interface DirectusTimeline {
  id: number;
  status?: string | null;
  slug: string;
  title: string;
  description?: string | null;
  story?: string | null;
  cover_image?: string | DirectusAsset | null;
  published_at?: string | null;
  tags?: string[] | null;
  entries?: DirectusTimelinePhoto[] | null;
}

export interface DirectusStreetDeliverySession {
  id: number;
  status?: string | null;
  code: string;
  date_created?: string | null;
  date_updated?: string | null;
  distribution_state?: string | null;
  printed_at?: string | null;
  photographed_at?: string | null;
  location?: string | null;
  notes?: string | null;
  public_enabled?: boolean | null;
  gallery_token?: string | null;
  last_submission_at?: string | null;
  delivered_at?: string | null;
  contacts?: DirectusStreetDeliveryContact[] | null;
  photos?: DirectusStreetDeliverySessionPhoto[] | null;
}

export interface DirectusStreetDeliveryContact {
  id: number;
  street_delivery_sessions_id: number | DirectusStreetDeliverySession;
  sort?: number | null;
  date_created?: string | null;
  method: "email" | "instagram" | "phone";
  value: string;
  first_name?: string | null;
  description?: string | null;
  selfie?: string | DirectusAsset | null;
  consent_send?: boolean | null;
  consent_publish?: boolean | null;
}

export interface DirectusStreetDeliverySessionPhoto {
  id: number;
  street_delivery_sessions_id: number | DirectusStreetDeliverySession;
  photos_id: string | number | DirectusPhoto;
  sort?: number | null;
  consent_publish?: boolean | null;
}

export interface DirectusChapterItem {
  id: number;
  sort?: number | null;
  chapter?: number | null;
  type: 'sub_section' | 'project' | 'para_card' | 'component';
  sub_section_num?: string | null;
  sub_section_title?: string | null;
  sub_section_lead?: string | null;
  project?: number | null;
  para_card_text?: string | null;
  component?: string | null;
}

export interface DirectusChapter {
  id: number;
  sort?: number | null;
  status?: string | null;
  slug: string;
  chapter_num: string;
  watermark?: string | null;
  title: string;
  chapter_label?: string | null;
  title_href?: string | null;
  tagline?: string | null;
  description?: string | null;
  theme: string;
  card_theme: string;
  marquee_items?: string[] | null;
  footer_links?: Array<{ href: string; label: string; dim?: boolean }> | null;
  items?: DirectusChapterItem[] | null;
}

export interface DirectusSchema {
  site_settings: DirectusSiteSettings[];
  posts: DirectusPost[];
  photos: DirectusPhoto[];
  photos_motion_frames: DirectusPhotoMotionFrame[];
  photos_shots: DirectusPhotoShot[];
  photos_crops: DirectusPhotoCrop[];
  site_texts: DirectusSiteText[];
  photo_locations: DirectusLocation[];
  camera_bodies: DirectusCameraBody[];
  lenses: DirectusLens[];
  photosets: DirectusPhotoset[];
  photosets_photos: DirectusPhotosetPhoto[];
  timelines: DirectusTimeline[];
  timelines_photos: DirectusTimelinePhoto[];
  street_delivery_sessions: DirectusStreetDeliverySession[];
  street_delivery_contacts: DirectusStreetDeliveryContact[];
  street_delivery_session_photos: DirectusStreetDeliverySessionPhoto[];
  projects: DirectusProject[];
  chapters: DirectusChapter[];
  chapter_items: DirectusChapterItem[];
}

export interface CmsAsset {
  id: string;
  alt: string | null;
  width: number | null;
  height: number | null;
  downloadFilename: string | null;
  url: string;
  fallbackUrl: string | null;
  /** The original file, served as an attachment. */
  downloadUrl: string | null;
  previewUrl: string | null;
  srcset: string | null;
  previewSrcset: string | null;
}

export interface CmsLocationMeta {
  id: number;
  slug: string;
  title: string;
  city: string | null;
  region: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  description: string | null;
}

export interface CmsCameraMeta {
  id: number;
  slug: string;
  brand: string | null;
  model: string;
  label: string | null;
}

export interface CmsLensMeta {
  id: number;
  slug: string;
  brand: string | null;
  model: string;
  label: string | null;
  mount: string | null;
  focalRange: string | null;
  maxAperture: string | null;
}

export interface CmsSiteSettings {
  siteName: string;
  siteTagline: string;
  siteDescription: string;
  githubUrl: string;
  supportUrl: string;
  navCtaLabel: string;
  navCtaUrl: string;
  postsLabel: string;
  photosLabel: string;
  heroTagline: string;
  heroDescription: string;
  availabilityLabel: string;
  availabilityActive: boolean;
  primaryCtaLabel: string;
  primaryCtaUrl: string;
  secondaryCtaLabel: string;
  secondaryCtaUrl: string;
  bio: string;
  streetDeliveryRequestMessageTemplate: string;
  streetDeliveryReadyMessageTemplate: string;
}

export interface CmsProject {
  id: number;
  chapter: string;
  eyebrow: string | null;
  title: string;
  description: string | null;
  tags: Array<{ label: string; variant?: 'blue' | 'rust' | 'green' | 'purple' | 'orange' }>;
  linkHref: string | null;
  linkLabel: string | null;
  linkTarget: string | null;
  linkVariant: string | null;
  accentColor: string | null;
  wide: boolean;
  footerLabel: string | null;
  footerLive: boolean;
  statusLabel: string | null;
}


export interface CmsPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: string | null;
  tags: string[];
  coverImage: CmsAsset | null;
}

export interface CmsPost extends CmsPostSummary {
  content: string | null;
}

export interface CmsPhotoSummary {
  id: string;
  slug: string;
  /** Empty when the photo has no title; show its frame number instead. */
  title: string;
  description: string | null;
  publishedAt: string | null;
  takenAt: string | null;
  location: string | null;
  camera: string | null;
  lens: string | null;
  locationMeta: CmsLocationMeta | null;
  cameraMeta: CmsCameraMeta | null;
  lensMeta: CmsLensMeta | null;
  tags: string[];
  image: CmsAsset | null;
  /** The same frame with the watermark, when there is one. */
  imageWatermarked: CmsAsset | null;
  /** Other crops of the same frame. */
  crops: CmsPhotoCrop[];
  hasMotion: boolean;
  motionFrameCount: number;
  motionFrames: CmsMotionFrame[];
  shotCount: number;
  shots: CmsPhotoShot[];
  sets?: CmsSetRef[];
  timelines?: CmsTimelineRef[];
  /** Where the photo sits in its set, so a photo without a title can go by its frame number. */
  frame?: CmsPhotoFrame | null;
}

export interface CmsPhotoFrame {
  number: number;
  total: number;
  set: CmsSetRef;
}

export interface CmsMotionFrame {
  id: number;
  sort: number | null;
  image: CmsAsset | null;
}

export interface CmsPhotoShot {
  id: number;
  sort: number | null;
  role: string | null;
  title: string | null;
  description: string | null;
  image: CmsAsset | null;
}

export interface CmsPhotoCrop {
  id: number;
  sort: number | null;
  aspect: string | null;
  image: CmsAsset | null;
  imageWatermarked: CmsAsset | null;
}

export interface CmsPhotosetSummary {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  publishedAt: string | null;
  tags: string[];
  coverImage: CmsAsset | null;
  photoCount: number;
}

export interface CmsPhotoset extends CmsPhotosetSummary {
  photos: CmsPhotoSummary[];
}

export interface CmsTimelineSummary {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  story: string | null;
  publishedAt: string | null;
  tags: string[];
  coverImage: CmsAsset | null;
  photoCount: number;
}

export interface CmsTimelineEntry {
  id: number;
  sort: number | null;
  chapterTitle: string | null;
  storyText: string | null;
  photo: CmsPhotoSummary | null;
}

export interface CmsTimeline extends CmsTimelineSummary {
  entries: CmsTimelineEntry[];
}

export interface CmsSetRef {
  id: number;
  slug: string;
  title: string;
}

export interface CmsTimelineRef {
  id: number;
  slug: string;
  title: string;
}

export type CmsStreetDeliveryContactMethod = "email" | "instagram" | "phone";
export type CmsStreetDeliveryDistributionState = "available" | "printed" | "sent";

export interface CmsStreetDeliverySessionPublic {
  id: number;
  code: string;
  status: string | null;
  photographedAt: string | null;
  location: string | null;
  galleryToken: string | null;
  galleryReady: boolean;
}

export interface CmsStreetDeliveryGallery {
  session: CmsStreetDeliverySessionPublic;
  defaultConsentPublish: boolean;
  photos: CmsStreetDeliveryGalleryPhoto[];
}

export interface CmsStreetDeliveryGalleryPhoto {
  linkId: number;
  consentPublish: boolean;
  photo: CmsPhotoSummary;
}

export interface CmsStreetDeliverySubmissionResult {
  session: CmsStreetDeliverySessionPublic;
  galleryUrl: string | null;
}

export interface CmsStreetDeliveryAdminContactPreview {
  id: number;
  dateCreated: string | null;
  method: CmsStreetDeliveryContactMethod;
  value: string;
  firstName: string | null;
  description: string | null;
  consentPublish: boolean;
}

export interface CmsStreetDeliveryAdminSessionSummary {
  id: number;
  code: string;
  status: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  distributionState: CmsStreetDeliveryDistributionState;
  printedAt: string | null;
  printed: boolean;
  photographedAt: string | null;
  location: string | null;
  publicEnabled: boolean;
  galleryToken: string | null;
  galleryReady: boolean;
  lastSubmissionAt: string | null;
  deliveredAt: string | null;
  contactCount: number;
  photoCount: number;
  publicPath: string;
  galleryPath: string | null;
  latestContact: CmsStreetDeliveryAdminContactPreview | null;
}

export interface CmsStreetDeliveryAdminPhotoLink {
  id: number;
  sort: number | null;
  consentPublish: boolean | null;
  photo: CmsPhotoSummary | null;
}

export interface CmsStreetDeliveryAdminSessionDetail extends CmsStreetDeliveryAdminSessionSummary {
  contacts: CmsStreetDeliveryAdminContactPreview[];
  photos: CmsStreetDeliveryAdminPhotoLink[];
}

export interface CmsPhoto extends CmsPhotoSummary {
  sets: CmsSetRef[];
  timelines: CmsTimelineRef[];
  motionFrames: CmsMotionFrame[];
  shots: CmsPhotoShot[];
}

export interface CmsChapterItem {
  id: number;
  sort: number | null;
  type: 'sub_section' | 'project' | 'para_card' | 'component';
  subSectionNum: string | null;
  subSectionTitle: string | null;
  subSectionLead: string | null;
  projectId: number | null;
  paraCardText: string | null;
  component: string | null;
}

export interface CmsChapter {
  id: number;
  sort: number | null;
  slug: string;
  chapterNum: string;
  watermark: string | null;
  title: string;
  chapterLabel: string | null;
  titleHref: string | null;
  tagline: string | null;
  description: string | null;
  theme: string;
  cardTheme: string;
  marqueeItems: string[] | null;
  footerLinks: Array<{ href: string; label: string; dim?: boolean }> | null;
  items: CmsChapterItem[];
}

export interface CmsHomePayload {
  site: CmsSiteSettings;
  recentPosts: CmsPostSummary[];
  recentPhotos: CmsPhotoSummary[];
  highlights: CmsPhotoSummary[];
  projects: CmsProject[];
  chapters: CmsChapter[];
}
