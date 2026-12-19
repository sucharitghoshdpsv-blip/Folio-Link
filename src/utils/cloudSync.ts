import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  OWNER_ADMIN_EMAIL,
} from '../lib/firebase';
import type {
  CollabInquiryEntry,
  GalleryPhoto,
  PortfolioState,
  PublicPortfolioPayload,
  SubscriberEntry,
} from '../types/portfolio';
import type { CloudPrivateAnalyticsData } from './cloudMerge';
import { SEED_GALLERY_PHOTOS } from './galleryAndDigest';

const PUBLIC_HUB_DOC_PATH = 'public_hub/main';
const GALLERY_COLLECTION = 'gallery_photos';
const SUBSCRIBERS_COLLECTION = 'subscribers';
const COLLAB_COLLECTION = 'collab_inquiries';
const OWNER_PRIVATE_DOC_PATH = 'owner_private/analytics';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeDocId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (cleaned && SAFE_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function toIsoTimestamp(value: unknown, fallback = new Date().toISOString()): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate().toISOString();
  }
  return fallback;
}

export function isVerifiedOwnerGoogleUser(user: User | null | undefined): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase(),
  );
}

export function buildBlueprintPublicHubPayload(
  state: PortfolioState,
  ownerUid: string,
) {
  const cleanTheme = sanitizeDocId(state.theme || 'botanical', 'botanical').slice(0, 40);
  const cleanOwnerUid = sanitizeDocId(ownerUid, 'owner');
  return stripUndefinedDeep({
    version: Math.min(100, Math.max(1, Number(state.version) || 4)),
    theme: cleanTheme,
    darkMode: Boolean(state.darkMode),
    qrColorStyle: state.qrColorStyle === 'classic' ? 'classic' : 'theme',
    profile: state.profile,
    customDomain: state.customDomain,
    seo: state.seo,
    youtubeSync: state.youtubeSync ?? {
      channelId: '',
      lastSyncedAt: null,
      weeklyAutoSync: true,
    },
    links: state.links.slice(0, 80).map(({ clicks: _c, ...rest }) => rest),
    socials: state.socials.slice(0, 20).map(({ clicks: _c, ...rest }) => rest),
    publicSocialStats: (
      state.insightsConfig?.liveSocialMetrics?.platforms ??
      state.publicSocialStats ??
      []
    ).slice(0, 12),
    ownerUid: cleanOwnerUid,
  });
}

function buildBlueprintGalleryPhoto(
  photo: GalleryPhoto,
  order: number,
  ownerUid: string,
) {
  const safeId = sanitizeDocId(photo.id, 'photo');
  const birdTag =
    photo.birdTag === 'coco' || photo.birdTag === 'mico' || photo.birdTag === 'duo'
      ? photo.birdTag
      : 'coco';
  return stripUndefinedDeep({
    id: safeId,
    title: String(photo.title || 'Untitled Moment').trim().slice(0, 80),
    caption: String(photo.caption || '').trim().slice(0, 260),
    imageUrl: String(photo.imageUrl || '').trim().slice(0, 1000),
    birdTag,
    dateLabel: String(photo.dateLabel || '').trim().slice(0, 32),
    objectPosition: String(photo.objectPosition || 'object-center')
      .trim()
      .slice(0, 40),
    likes: Math.max(0, Math.min(10_000_000, Math.round(Number(photo.likes) || 0))),
    visible: photo.visible !== false,
    sortOrder: Math.max(0, Math.min(1000, Math.round(order))),
    ownerUid: sanitizeDocId(ownerUid, 'owner'),
  });
}

export interface CloudPublicHubData {
  hub?: Partial<PublicPortfolioPayload>;
  galleryPhotos?: GalleryPhoto[];
}

/**
 * Fetches public Bio Hub state and visible gallery photos from Cloud Firestore.
 * Uses bounded one-time reads (getDoc + query with limit 60) to stay quota efficient.
 */
export async function fetchCloudPublicHub(): Promise<CloudPublicHubData> {
  const out: CloudPublicHubData = {};

  try {
    const hubSnap = await getDoc(doc(db, PUBLIC_HUB_DOC_PATH));
    if (hubSnap.exists()) {
      const data = hubSnap.data() as Record<string, unknown>;
      out.hub = {
        version: typeof data.version === 'number' ? data.version : undefined,
        theme: data.theme as PublicPortfolioPayload['theme'] | undefined,
        darkMode: typeof data.darkMode === 'boolean' ? data.darkMode : undefined,
        qrColorStyle:
          data.qrColorStyle === 'classic' ? 'classic' : 'theme',
        profile: data.profile as PublicPortfolioPayload['profile'] | undefined,
        customDomain: data.customDomain as PublicPortfolioPayload['customDomain'] | undefined,
        seo: data.seo as PublicPortfolioPayload['seo'] | undefined,
        youtubeSync: data.youtubeSync as PublicPortfolioPayload['youtubeSync'] | undefined,
        links: Array.isArray(data.links)
          ? (data.links as PublicPortfolioPayload['links'])
          : undefined,
        socials: Array.isArray(data.socials)
          ? (data.socials as PublicPortfolioPayload['socials'])
          : undefined,
        publicSocialStats: Array.isArray(data.publicSocialStats)
          ? (data.publicSocialStats as PublicPortfolioPayload['publicSocialStats'])
          : undefined,
      };
    }
  } catch (err) {
    // Allow graceful fallback if Firestore isn't seeded or transiently unavailable
    console.warn('Could not read cloud public hub:', err);
  }

  try {
    const q = query(
      collection(db, GALLERY_COLLECTION),
      where('visible', '==', true),
      limit(60),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const photos = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 999,
            photo: {
              id: String(data.id || d.id),
              title: String(data.title || 'Coco Moment'),
              caption: String(data.caption || ''),
              imageUrl: String(data.imageUrl || ''),
              birdTag:
                data.birdTag === 'coco' ||
                data.birdTag === 'mico' ||
                data.birdTag === 'duo'
                  ? data.birdTag
                  : 'coco',
              dateLabel: String(data.dateLabel || ''),
              objectPosition:
                typeof data.objectPosition === 'string'
                  ? data.objectPosition
                  : 'object-center',
              likes: typeof data.likes === 'number' ? data.likes : 0,
              visible: data.visible !== false,
              createdAt: toIsoTimestamp(data.createdAt),
            } satisfies GalleryPhoto,
          };
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((item) => item.photo);
      out.galleryPhotos = photos;
    }
  } catch (err) {
    console.warn('Could not read cloud gallery photos:', err);
  }

  return out;
}

/**
 * Persists a visitor heart reaction for a photo in Cloud Firestore when that photo doc exists.
 */
export async function reactCloudGalleryPhoto(
  photoId: string,
  action: 'like' | 'unlike',
): Promise<number | null> {
  const safeId = sanitizeDocId(photoId, 'photo');
  const ref = doc(db, GALLERY_COLLECTION, safeId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const currentLikes = Number(snap.data()?.likes ?? 0);
    const nextLikes = Math.max(
      0,
      Math.min(10_000_000, currentLikes + (action === 'unlike' ? -1 : 1)),
    );
    if (nextLikes === currentLikes) return currentLikes;
    await updateDoc(ref, {
      likes: nextLikes,
      updatedAt: serverTimestamp(),
    });
    return nextLikes;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${GALLERY_COLLECTION}/${safeId}`);
  }
}

/**
 * Stores a Flock email subscriber in Cloud Firestore (PII isolated to owner read/list).
 */
export async function submitCloudSubscriber(email: string): Promise<boolean> {
  const normalized = email.replace(/[\r\n\0]/g, '').trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 254 || !EMAIL_REGEX.test(normalized)) {
    return false;
  }
  const subId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, SUBSCRIBERS_COLLECTION, subId), {
      id: subId,
      email: normalized,
      source: 'bio_hub',
      subscribedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${SUBSCRIBERS_COLLECTION}/${subId}`);
  }
}

/**
 * Stores a Sponsor/Collab inquiry in Cloud Firestore (PII isolated to owner read/list).
 */
export async function submitCloudCollabInquiry(payload: {
  brandName: string;
  contactEmail: string;
  collabType: string;
  budgetRange: string;
  message: string;
}): Promise<string> {
  const inqId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const brandName = payload.brandName.trim().slice(0, 120);
  const contactEmail = payload.contactEmail.trim().toLowerCase().slice(0, 254);
  const collabType = payload.collabType.trim().slice(0, 60);
  const budgetRange = payload.budgetRange.trim().slice(0, 60);
  const message = payload.message.trim().slice(0, 2000);

  if (!brandName || !EMAIL_REGEX.test(contactEmail) || !collabType || !budgetRange || !message) {
    throw new Error('Invalid inquiry fields for cloud storage.');
  }

  try {
    await setDoc(doc(db, COLLAB_COLLECTION, inqId), {
      id: inqId,
      brandName,
      contactEmail,
      collabType,
      budgetRange,
      message,
      status: 'new',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inqId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COLLAB_COLLECTION}/${inqId}`);
  }
}

/**
 * Ensures initial cloud documents exist once when an authenticated owner connects Cloud Sync.
 * Uses a single existence check on public_hub/main so repeated mounts never overwrite cloud edits.
 */
export async function bootstrapCloudStoreIfNeeded(
  state: PortfolioState,
): Promise<{
  seeded: boolean;
  cloudHub?: Partial<PublicPortfolioPayload>;
  cloudPhotos?: GalleryPhoto[];
  cloudSubscribers?: SubscriberEntry[];
  cloudInquiries?: CollabInquiryEntry[];
  cloudPrivateAnalytics?: CloudPrivateAnalyticsData;
}> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user) || !user) {
    return { seeded: false };
  }
  const ownerUid = sanitizeDocId(user.uid, 'owner');

  try {
    // Ensure owner admin doc exists for the verified primary email
    await setDoc(doc(db, 'admins', ownerUid), {
      uid: ownerUid,
      email: (user.email || OWNER_ADMIN_EMAIL).toLowerCase().slice(0, 254),
      role: 'owner',
      grantedAt: serverTimestamp(),
    });

    const hubRef = doc(db, PUBLIC_HUB_DOC_PATH);
    const hubSnap = await getDoc(hubRef);

    if (!hubSnap.exists()) {
      await setDoc(hubRef, {
        ...buildBlueprintPublicHubPayload(state, ownerUid),
        updatedAt: serverTimestamp(),
      });

      const photos = state.galleryPhotos?.length ? state.galleryPhotos : SEED_GALLERY_PHOTOS;
      const batch = writeBatch(db);
      photos.slice(0, 25).forEach((photo, idx) => {
        const clean = buildBlueprintGalleryPhoto(photo, idx, ownerUid);
        batch.set(doc(db, GALLERY_COLLECTION, clean.id), {
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();

      await syncOwnerAnalyticsToCloud(state);
      return { seeded: true };
    }

    const publicData = await fetchCloudPublicHub();
    const ownerPhotosSnap = await getDocs(
      query(collection(db, GALLERY_COLLECTION), limit(60)),
    );
    const allCloudPhotos = ownerPhotosSnap.empty
      ? publicData.galleryPhotos
      : ownerPhotosSnap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 999,
              photo: {
                id: String(data.id || d.id),
                title: String(data.title || 'Coco Moment'),
                caption: String(data.caption || ''),
                imageUrl: String(data.imageUrl || ''),
                birdTag:
                  data.birdTag === 'coco' ||
                  data.birdTag === 'mico' ||
                  data.birdTag === 'duo'
                    ? data.birdTag
                    : 'coco',
                dateLabel: String(data.dateLabel || ''),
                objectPosition:
                  typeof data.objectPosition === 'string'
                    ? data.objectPosition
                    : 'object-center',
                likes: typeof data.likes === 'number' ? data.likes : 0,
                visible: data.visible !== false,
                createdAt: toIsoTimestamp(data.createdAt),
              } satisfies GalleryPhoto,
            };
          })
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((item) => item.photo);

    const [subsSnap, inqSnap, privateSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, SUBSCRIBERS_COLLECTION),
          orderBy('subscribedAt', 'desc'),
          limit(200),
        ),
      ),
      getDocs(
        query(
          collection(db, COLLAB_COLLECTION),
          orderBy('submittedAt', 'desc'),
          limit(100),
        ),
      ),
      getDoc(doc(db, OWNER_PRIVATE_DOC_PATH)),
    ]);

    const cloudSubscribers: SubscriberEntry[] = subsSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        email: String(data.email || ''),
        subscribedAt: toIsoTimestamp(data.subscribedAt),
      };
    });

    const cloudInquiries: CollabInquiryEntry[] = inqSnap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        brandName: String(data.brandName || ''),
        contactEmail: String(data.contactEmail || ''),
        collabType: (data.collabType as CollabInquiryEntry['collabType']) || 'short-reel',
        budgetRange: String(data.budgetRange || ''),
        message: String(data.message || ''),
        submittedAt: toIsoTimestamp(data.submittedAt),
        status: data.status === 'reviewed' ? 'reviewed' : 'new',
      };
    });

    const cloudPrivateAnalytics: CloudPrivateAnalyticsData | undefined =
      privateSnap.exists()
        ? (privateSnap.data() as CloudPrivateAnalyticsData)
        : undefined;

    return {
      seeded: false,
      cloudHub: publicData.hub,
      cloudPhotos: allCloudPhotos,
      cloudSubscribers,
      cloudInquiries,
      cloudPrivateAnalytics,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, PUBLIC_HUB_DOC_PATH);
  }
}

export async function syncOwnerPublicHubToCloud(state: PortfolioState): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user) || !user) return;
  const ownerUid = sanitizeDocId(user.uid, 'owner');
  try {
    await setDoc(doc(db, PUBLIC_HUB_DOC_PATH), {
      ...buildBlueprintPublicHubPayload(state, ownerUid),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, PUBLIC_HUB_DOC_PATH);
  }
}

export async function syncOwnerAnalyticsToCloud(state: PortfolioState): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user) || !user) return;
  const ownerUid = sanitizeDocId(user.uid, 'owner');

  const linkClicks: Record<string, number> = {};
  for (const link of state.links) {
    linkClicks[sanitizeDocId(link.id, 'link')] = Math.max(0, Math.round(link.clicks || 0));
  }
  const socialClicks: Record<string, number> = {};
  for (const social of state.socials) {
    socialClicks[sanitizeDocId(social.id, 'social')] = Math.max(
      0,
      Math.round(social.clicks || 0),
    );
  }

  try {
    await setDoc(doc(db, OWNER_PRIVATE_DOC_PATH), {
      totalViews: Math.max(0, Math.round(state.analytics.totalViews || 0)),
      qrScans: Math.max(0, Math.round(state.analytics.qrScans || 0)),
      deviceBreakdown: stripUndefinedDeep(state.analytics.deviceBreakdown),
      linkClicks,
      socialClicks,
      dailyHistory: stripUndefinedDeep((state.analytics.dailyHistory ?? []).slice(-90)),
      connectedSocialIds: (state.insightsConfig?.connectedSocialIds ?? []).slice(0, 20),
      completedChecklistIds: (state.insightsConfig?.completedChecklistIds ?? []).slice(0, 40),
      ownerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, OWNER_PRIVATE_DOC_PATH);
  }
}

export async function syncGalleryPhotosDiffToCloud(
  prevPhotos: GalleryPhoto[],
  nextPhotos: GalleryPhoto[],
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user) || !user) return;
  const ownerUid = sanitizeDocId(user.uid, 'owner');

  const nextIds = new Set(nextPhotos.map((p) => sanitizeDocId(p.id, 'photo')));
  const batch = writeBatch(db);
  let hasWrites = false;

  for (const prev of prevPhotos) {
    const safeId = sanitizeDocId(prev.id, 'photo');
    if (!nextIds.has(safeId)) {
      batch.delete(doc(db, GALLERY_COLLECTION, safeId));
      hasWrites = true;
    }
  }

  const prevById = new Map(prevPhotos.map((p, prevIdx) => [p.id, { p, prevIdx }]));
  nextPhotos.forEach((photo, idx) => {
    const prevEntry = prevById.get(photo.id);
    const prev = prevEntry?.p;
    if (!prev) {
      const clean = buildBlueprintGalleryPhoto(photo, idx, ownerUid);
      batch.set(doc(db, GALLERY_COLLECTION, clean.id), {
        ...clean,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    } else if (
      prevEntry?.prevIdx !== idx ||
      prev.title !== photo.title ||
      prev.caption !== photo.caption ||
      prev.visible !== photo.visible ||
      prev.birdTag !== photo.birdTag ||
      prev.dateLabel !== photo.dateLabel ||
      prev.likes !== photo.likes
    ) {
      const safeId = sanitizeDocId(photo.id, 'photo');
      batch.update(doc(db, GALLERY_COLLECTION, safeId), {
        title: String(photo.title || '').trim().slice(0, 80),
        caption: String(photo.caption || '').trim().slice(0, 260),
        imageUrl: String(photo.imageUrl || '').trim().slice(0, 1000),
        birdTag:
          photo.birdTag === 'coco' ||
          photo.birdTag === 'mico' ||
          photo.birdTag === 'duo'
            ? photo.birdTag
            : 'coco',
        dateLabel: String(photo.dateLabel || '').trim().slice(0, 32),
        objectPosition: String(photo.objectPosition || 'object-center')
          .trim()
          .slice(0, 40),
        likes: Math.max(0, Math.min(10_000_000, Math.round(Number(photo.likes) || 0))),
        visible: photo.visible !== false,
        sortOrder: idx,
        ownerUid,
        updatedAt: serverTimestamp(),
      });
      hasWrites = true;
    }
  });

  if (!hasWrites) return;

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, GALLERY_COLLECTION);
  }
}

export async function updateCloudCollabStatus(
  inquiryId: string,
  status: 'new' | 'reviewed',
): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user)) return;
  const safeId = sanitizeDocId(inquiryId, 'inq');
  try {
    await updateDoc(doc(db, COLLAB_COLLECTION, safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COLLAB_COLLECTION}/${safeId}`);
  }
}

export async function deleteCloudCollabInquiry(inquiryId: string): Promise<void> {
  const user = auth.currentUser;
  if (!isVerifiedOwnerGoogleUser(user)) return;
  const safeId = sanitizeDocId(inquiryId, 'inq');
  try {
    await deleteDoc(doc(db, COLLAB_COLLECTION, safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${COLLAB_COLLECTION}/${safeId}`);
  }
}
