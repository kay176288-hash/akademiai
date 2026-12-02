import {
  ArrowLeft,
  Award,
  Camera,
  Copy,
  Crop,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  GraduationCap,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AvatarCropModal } from '../../components/AvatarCropModal';
import { MarkdownView } from '../../components/MarkdownView';
import {
  createOrUpdateUserProfile,
  getPublicPortfolioProjects,
  getUserByHandle,
  toMillis,
} from '../../services/firestoreService';
import { uploadSparkSafeImage } from '../../services/mediaService';
import { useCampusStore } from '../../store/useCampusStore';
import type { CampusUser, HonorItem, ProjectDoc } from '../../types';
import { translate } from '../../utils/i18n';

const BANNER_PRESETS: Array<{ id: string; label: string; css: string }> = [
  { id: 'none', label: 'Clean Surface', css: '' },
  {
    id: 'royal',
    label: 'Royal Indigo',
    css: 'linear-gradient(125deg, #1E3A8A 0%, #3B5BDB 48%, #6366F1 100%)',
  },
  {
    id: 'crimson',
    label: 'Crimson Velvet',
    css: 'linear-gradient(125deg, #541414 0%, #B8323A 55%, #F36363 100%)',
  },
  {
    id: 'emerald',
    label: 'Botanical Emerald',
    css: 'linear-gradient(125deg, #0F3D2E 0%, #1F7A5A 52%, #34D399 100%)',
  },
  {
    id: 'sunset',
    label: 'Warm Coral',
    css: 'linear-gradient(125deg, #7C2D12 0%, #EA580C 52%, #FB923C 100%)',
  },
  {
    id: 'midnight',
    label: 'Cyber Midnight',
    css: 'linear-gradient(125deg, #07081C 0%, #1D2180 55%, #22D3EE 100%)',
  },
  {
    id: 'ocean',
    label: 'Deep Ocean',
    css: 'linear-gradient(125deg, #043263 0%, #04529D 55%, #38BDF8 100%)',
  },
];

export function StudentProfilePortfolio() {
  const {
    authUid,
    userProfile,
    language,
    publicProfileHandle,
    myProjects,
    posts,
    navigate,
    pushToast,
  } = useCampusStore();

  const [tab, setTab] = useState<'portfolio' | 'blogs' | 'activity'>('portfolio');
  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);

  // Public Profile Lookup State (when viewing /u/:handle of another student)
  const isViewingOther = Boolean(
    publicProfileHandle &&
      userProfile?.handle &&
      publicProfileHandle.toLowerCase() !== userProfile.handle.toLowerCase()
  );
  const readOnlyView = isViewingOther || previewAsVisitor;

  const [externalProfile, setExternalProfile] = useState<CampusUser | null>(null);
  const [externalProjects, setExternalProjects] = useState<ProjectDoc[]>([]);
  const [loadingExternal, setLoadingExternal] = useState(false);
  const [notFound, setNotFound] = useState(false);

  // Edit Profile Modal
  const [editOpen, setEditOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [headlineDraft, setHeadlineDraft] = useState('');
  const [schoolDraft, setSchoolDraft] = useState('');
  const [gradYearDraft, setGradYearDraft] = useState(2027);
  const [bioDraft, setBioDraft] = useState('');
  const [gpaDraft, setGpaDraft] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [cropSource, setCropSource] = useState<{ src: string; isObjectUrl: boolean } | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  // Portfolio Hero Background Banner Customizer
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [bannerPosY, setBannerPosY] = useState<number>(50);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  // Standardized Test Score quick-add
  const [addingScore, setAddingScore] = useState(false);
  const [scoreLabel, setScoreLabel] = useState('');
  const [scoreValue, setScoreValue] = useState('');

  // Close Portfolio modals cleanly on Escape
  useEffect(() => {
    if (!editOpen && !bannerModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditOpen(false);
        setBannerModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editOpen, bannerModalOpen]);

  const handleAddTestScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile || !scoreLabel.trim() || !scoreValue.trim()) return;
    const next = [
      ...(userProfile.testScores || []),
      {
        id: `ts_${Date.now().toString(36)}`,
        label: scoreLabel.trim().toUpperCase(),
        current: scoreValue.trim(),
        target: '',
      },
    ];
    await createOrUpdateUserProfile(authUid, { testScores: next });
    setScoreLabel('');
    setScoreValue('');
    setAddingScore(false);
    pushToast({ title: 'Test score added to Portfolio', tone: 'success' });
  };

  const handleRemoveTestScore = async (id: string) => {
    if (!authUid || !userProfile) return;
    const next = (userProfile.testScores || []).filter((ts) => ts.id !== id);
    await createOrUpdateUserProfile(authUid, { testScores: next });
  };

  const handleBannerUpload = async (file: File) => {
    if (!authUid) return;
    if (!file.type.startsWith('image/')) {
      pushToast({ title: 'Please choose an image file', tone: 'warning' });
      return;
    }
    setUploadingBanner(true);
    try {
      const res = await uploadSparkSafeImage(file, `banners/${authUid}_${Date.now()}`);
      await createOrUpdateUserProfile(authUid, {
        bannerUrl: res.url,
        bannerPreset: null,
        bannerPositionY: bannerPosY,
      });
      pushToast({ title: 'Portfolio banner updated!', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Banner upload failed',
        detail: err instanceof Error ? err.message : 'Try another image.',
        tone: 'error',
      });
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSelectBannerPreset = async (presetId: string) => {
    if (!authUid) return;
    await createOrUpdateUserProfile(authUid, {
      bannerUrl: null,
      bannerPreset: presetId === 'none' ? null : presetId,
    });
    pushToast({
      title: presetId === 'none' ? 'Banner cleared' : 'Portfolio banner updated!',
      tone: 'success',
    });
  };

  useEffect(() => {
    return () => {
      if (cropSource?.isObjectUrl) {
        URL.revokeObjectURL(cropSource.src);
      }
    };
  }, [cropSource]);

  const openCropWithFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      pushToast({ title: 'Please choose an image file', tone: 'warning' });
      return;
    }
    const url = URL.createObjectURL(file);
    setCropSource((prev) => {
      if (prev?.isObjectUrl) URL.revokeObjectURL(prev.src);
      return { src: url, isObjectUrl: true };
    });
  };

  const openCropWithCurrentAvatar = () => {
    if (!userProfile?.avatarUrl) {
      avatarRef.current?.click();
      return;
    }
    setCropSource({ src: userProfile.avatarUrl, isObjectUrl: false });
  };

  const closeCropModal = () => {
    setCropSource((prev) => {
      if (prev?.isObjectUrl) URL.revokeObjectURL(prev.src);
      return null;
    });
  };

  const handleRemoveAvatar = async () => {
    if (!authUid) return;
    await createOrUpdateUserProfile(authUid, { avatarUrl: null });
    pushToast({ title: 'Profile photo removed', tone: 'info' });
  };

  // Honors CRUD
  const [addingHonor, setAddingHonor] = useState(false);
  const [honorTitle, setHonorTitle] = useState('');
  const [honorIssuer, setHonorIssuer] = useState('');
  const [honorDate, setHonorDate] = useState('');

  useEffect(() => {
    if (!isViewingOther || !publicProfileHandle) {
      setExternalProfile(null);
      setNotFound(false);
      return;
    }
    let cancelled = false;
    setLoadingExternal(true);
    setNotFound(false);
    void (async () => {
      try {
        const user = await getUserByHandle(publicProfileHandle);
        if (cancelled) return;
        if (!user) {
          setNotFound(true);
          setExternalProfile(null);
          return;
        }
        setExternalProfile(user);
        const projs = await getPublicPortfolioProjects(user.uid);
        if (!cancelled) {
          setExternalProjects(projs);
        }
      } finally {
        if (!cancelled) setLoadingExternal(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isViewingOther, publicProfileHandle]);

  const profile = isViewingOther ? externalProfile : userProfile;
  const displayedProjects = useMemo(
    () =>
      isViewingOther
        ? externalProjects
        : myProjects.filter((p) => p.showInPortfolio),
    [isViewingOther, externalProjects, myProjects]
  );

  const authorPosts = useMemo(
    () => (profile ? posts.filter((p) => p.authorUid === profile.uid) : []),
    [posts, profile]
  );
  const authorBlogs = useMemo(
    () => authorPosts.filter((p) => p.type === 'blog'),
    [authorPosts]
  );

  const openEditProfile = () => {
    if (!userProfile) return;
    setNameDraft(userProfile.name);
    setHeadlineDraft(userProfile.headline);
    setSchoolDraft(userProfile.school);
    setGradYearDraft(userProfile.graduationYear);
    setBioDraft(userProfile.bio);
    setGpaDraft(userProfile.gpa);
    setEditOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid) return;
    await createOrUpdateUserProfile(authUid, {
      name: nameDraft.trim() || 'Student',
      headline: headlineDraft.trim(),
      school: schoolDraft.trim(),
      graduationYear: Number(gradYearDraft) || 2027,
      bio: bioDraft.trim(),
      gpa: gpaDraft.trim(),
    });
    setEditOpen(false);
    pushToast({ title: 'Profile updated', tone: 'success' });
  };

  const handleAvatarUpload = async (file: File) => {
    if (!authUid) return;
    setUploadingAvatar(true);
    try {
      const res = await uploadSparkSafeImage(file, `avatars/${authUid}_${Date.now()}`);
      await createOrUpdateUserProfile(authUid, { avatarUrl: res.url });
      closeCropModal();
      pushToast({ title: 'Profile photo saved!', tone: 'success' });
    } catch (err) {
      pushToast({
        title: 'Photo upload failed',
        detail: err instanceof Error ? err.message : 'Try another image.',
        tone: 'error',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAddHonor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUid || !userProfile || !honorTitle.trim()) return;
    const item: HonorItem = {
      id: `hn_${Date.now().toString(36)}`,
      title: honorTitle.trim(),
      issuer: honorIssuer.trim(),
      date: honorDate.trim(),
    };
    await createOrUpdateUserProfile(authUid, {
      honors: [item, ...(userProfile.honors || [])],
    });
    setHonorTitle('');
    setHonorIssuer('');
    setHonorDate('');
    setAddingHonor(false);
    pushToast({ title: 'Honor / Certificate added', tone: 'success' });
  };

  const handleDeleteHonor = async (id: string) => {
    if (!authUid || !userProfile) return;
    await createOrUpdateUserProfile(authUid, {
      honors: userProfile.honors.filter((h) => h.id !== id),
    });
  };

  if (loadingExternal) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-secondary">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent-cobalt)]" />
        <p className="mt-3 font-mono text-[12px]">Loading @{publicProfileHandle}...</p>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h2 className="font-display text-xl font-bold text-primary">Student profile not found</h2>
        <p className="mt-1 text-[13px] text-secondary">
          No registered student matches @{publicProfileHandle}.
        </p>
        <button
          onClick={() => navigate('profile', { publicHandle: null })}
          className="mt-4 rounded-lg bg-[var(--accent-cobalt)] px-4 py-2 text-[13px] font-semibold text-white"
        >
          Go to My Profile
        </button>
      </div>
    );
  }

  const initials = profile.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-7 pb-16">
      {isViewingOther && (
        <button
          onClick={() => navigate('community')}
          className="no-print flex items-center gap-1.5 text-[12.5px] font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Community</span>
        </button>
      )}

      {/* Identity Hero Card with Customizable Background Banner */}
      <section className="axiom-panel overflow-hidden">
        {(() => {
          const presetObj = profile.bannerPreset
            ? BANNER_PRESETS.find((b) => b.id === profile.bannerPreset)
            : null;
          const hasBanner = Boolean(profile.bannerUrl || presetObj?.css);
          const posY = typeof profile.bannerPositionY === 'number' ? profile.bannerPositionY : 50;
          return hasBanner ? (
            <div className="relative h-36 w-full overflow-hidden border-b border-subtle sm:h-44">
              {profile.bannerUrl ? (
                <img
                  src={profile.bannerUrl}
                  alt="Portfolio cover banner"
                  style={{ objectPosition: `50% ${posY}%` }}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full" style={{ background: presetObj?.css }} />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
              {!readOnlyView && (
                <button
                  type="button"
                  onClick={() => {
                    setBannerPosY(posY);
                    setBannerModalOpen(true);
                  }}
                  className="no-print absolute right-3.5 top-3.5 flex items-center gap-1.5 rounded-xl bg-black/55 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{translate(language, 'portfolio.customizeBanner')}</span>
                </button>
              )}
            </div>
          ) : !readOnlyView ? (
            <div className="no-print flex justify-end border-b border-subtle bg-canvas/55 px-6 py-2">
              <button
                type="button"
                onClick={() => {
                  setBannerPosY(posY);
                  setBannerModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-secondary transition-colors hover:border-[var(--accent-cobalt)] hover:text-[var(--accent-cobalt)]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{translate(language, 'portfolio.customizeBanner')}</span>
              </button>
            </div>
          ) : null;
        })()}

        <div className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="relative">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  onClick={() => !readOnlyView && openCropWithCurrentAvatar()}
                  title={!readOnlyView ? 'Click to adjust photo position' : undefined}
                  className={`h-20 w-20 rounded-2xl border border-strong object-cover ${
                    !readOnlyView ? 'cursor-pointer transition-opacity hover:opacity-90' : ''
                  }`}
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--ink-primary)] font-display text-2xl font-extrabold text-[var(--bg-surface)]">
                  {initials}
                </div>
              )}

              {!readOnlyView && (
                <>
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={() => avatarRef.current?.click()}
                    className="no-print absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-strong bg-surface text-primary shadow-sm hover:bg-elevated"
                    title="Upload & Position Profile Photo"
                  >
                    {uploadingAvatar ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <input
                    ref={avatarRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) openCropWithFile(f);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-extrabold text-primary">
                  {profile.name}
                </h1>
                <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[11.5px] font-semibold text-secondary">
                  @{profile.handle}
                </span>
              </div>
              {profile.headline && (
                <p className="mt-1 text-[14px] font-medium text-primary">{profile.headline}</p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11.5px] text-muted">
                {profile.school && (
                  <span className="flex items-center gap-1">
                    <GraduationCap className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                    {profile.school} · Class of {profile.graduationYear}
                  </span>
                )}
              </div>
              {profile.bio && (
                <p className="mt-2.5 max-w-2xl text-[13px] leading-relaxed text-secondary">
                  {profile.bio}
                </p>
              )}
            </div>
          </div>

          {/* Right Action Buttons */}
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                const url = `${window.location.origin}/u/${profile.handle}`;
                void navigator.clipboard?.writeText(url);
                pushToast({
                  title: 'Public Portfolio Link Copied!',
                  detail: url,
                  tone: 'success',
                });
              }}
              className="flex items-center gap-1.5 rounded-[9px] border border-subtle bg-elevated px-3 py-2 text-[12px] font-semibold text-primary hover:border-strong"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy /u/{profile.handle}</span>
            </button>

            {!isViewingOther && (
              <button
                type="button"
                onClick={() => setPreviewAsVisitor((v) => !v)}
                className={`flex items-center gap-1.5 rounded-[9px] border px-3 py-2 text-[12px] font-semibold transition-colors ${
                  previewAsVisitor
                    ? 'border-[var(--accent-cobalt)] bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)]'
                    : 'border-subtle bg-surface text-secondary hover:border-strong hover:text-primary'
                }`}
              >
                {previewAsVisitor ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                <span>{previewAsVisitor ? 'Exit Visitor View' : 'Visitor Preview'}</span>
              </button>
            )}

            {!readOnlyView && (
              <button
                onClick={openEditProfile}
                className="flex items-center gap-1.5 rounded-[9px] border border-strong bg-surface px-3 py-2 text-[12px] font-semibold text-primary hover:bg-elevated"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit Profile</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs transition-opacity hover:opacity-95"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Export / Print Portfolio PDF</span>
            </button>
          </div>
        </div>

        {/* Academic Stats & Honors Row */}
        <div className="mt-5 grid gap-4 border-t border-subtle pt-5 md:grid-cols-2">
          {/* GPA & Test Scores */}
          <div className="rounded-[10px] border border-subtle bg-canvas p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                Academic Metrics & Standardized Tests
              </div>
              {!readOnlyView && (
                <button
                  type="button"
                  onClick={() => setAddingScore((v) => !v)}
                  className="no-print flex items-center gap-0.5 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Score</span>
                </button>
              )}
            </div>

            {addingScore && !readOnlyView && (
              <form
                onSubmit={handleAddTestScore}
                className="no-print mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-1.5"
              >
                <input
                  required
                  value={scoreLabel}
                  onChange={(e) => setScoreLabel(e.target.value)}
                  placeholder="SAT / IB / IELTS"
                  className="min-w-0 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[12px] text-primary"
                />
                <input
                  required
                  value={scoreValue}
                  onChange={(e) => setScoreValue(e.target.value)}
                  placeholder="1540 / 43/45"
                  className="min-w-0 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 font-mono text-[12px] text-primary"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1.5 text-[11.5px] font-semibold text-white"
                >
                  Add
                </button>
              </form>
            )}

            <div className="mt-2 flex flex-wrap gap-2">
              <div className="rounded-lg border border-subtle bg-surface px-3 py-1.5">
                <div className="font-mono text-[9.5px] uppercase text-muted">GPA</div>
                <div className="font-mono text-[14px] font-bold text-primary">
                  {profile.gpa || '—'}
                </div>
              </div>
              {(profile.testScores || []).map((ts) => (
                <div
                  key={ts.id}
                  className="group relative rounded-lg border border-subtle bg-surface px-3 py-1.5 pr-6"
                >
                  <div className="font-mono text-[9.5px] uppercase text-[var(--accent-cobalt)]">
                    {ts.label}
                  </div>
                  <div className="font-mono text-[14px] font-bold text-primary">{ts.current}</div>
                  {!readOnlyView && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveTestScore(ts.id)}
                      title="Remove score"
                      className="no-print absolute right-1 top-1 rounded p-0.5 text-muted opacity-0 transition-opacity hover:text-[var(--accent-rose)] group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Honors & Certificates */}
          <div className="rounded-[10px] border border-subtle bg-canvas p-3.5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted">
                <Award className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                <span>Honors & Certificates ({profile.honors?.length || 0})</span>
              </span>
              {!readOnlyView && (
                <button
                  onClick={() => setAddingHonor((v) => !v)}
                  className="no-print flex items-center gap-0.5 text-[11.5px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add</span>
                </button>
              )}
            </div>

            {addingHonor && !readOnlyView && (
              <form onSubmit={handleAddHonor} className="no-print mt-2 grid grid-cols-3 gap-1.5">
                <input
                  required
                  value={honorTitle}
                  onChange={(e) => setHonorTitle(e.target.value)}
                  placeholder="Award / Cert Title"
                  className="rounded border border-subtle bg-surface px-2 py-1 text-[11.5px] text-primary"
                />
                <input
                  value={honorIssuer}
                  onChange={(e) => setHonorIssuer(e.target.value)}
                  placeholder="Issuer"
                  className="rounded border border-subtle bg-surface px-2 py-1 text-[11.5px] text-primary"
                />
                <div className="flex gap-1">
                  <input
                    value={honorDate}
                    onChange={(e) => setHonorDate(e.target.value)}
                    placeholder="2026"
                    className="w-full rounded border border-subtle bg-surface px-2 py-1 font-mono text-[11.5px] text-primary"
                  />
                  <button
                    type="submit"
                    className="rounded bg-[var(--accent-cobalt)] px-2 text-[11px] font-semibold text-white"
                  >
                    +
                  </button>
                </div>
              </form>
            )}

            <div className="mt-2 space-y-1.5">
              {!profile.honors || profile.honors.length === 0 ? (
                <p className="text-[12px] text-muted">No honors or certificates added yet.</p>
              ) : (
                profile.honors.map((h) => (
                  <div
                    key={h.id}
                    className="group flex items-center justify-between rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-[12px]"
                  >
                    <div>
                      <span className="font-semibold text-primary">{h.title}</span>
                      {h.issuer && <span className="text-secondary"> · {h.issuer}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      {h.date && <span className="font-mono text-[10.5px] text-muted">{h.date}</span>}
                      {!readOnlyView && (
                        <button
                          onClick={() => void handleDeleteHonor(h.id)}
                          className="no-print text-muted opacity-0 hover:text-[var(--accent-rose)] group-hover:opacity-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* 3 Showcase Tabs */}
      <div className="no-print flex items-center gap-2 border-b border-subtle pb-2">
        {(
          [
            { id: 'portfolio', label: `Portfolio Showcase (${displayedProjects.length})` },
            { id: 'blogs', label: `Published Blogs (${authorBlogs.length})` },
            { id: 'activity', label: `Campus Activity (${authorPosts.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all duration-150 active:scale-[0.98] ${
              tab === t.id
                ? 'bg-[var(--accent-cobalt-soft)] text-[var(--accent-cobalt)] shadow-2xs ring-1 ring-[var(--accent-cobalt)]/25'
                : 'text-secondary hover:bg-[var(--accent-cobalt-soft)]/55 hover:text-[var(--accent-cobalt)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: PORTFOLIO SHOWCASE */}
      {tab === 'portfolio' && (
        <section className="space-y-4">
          {displayedProjects.length === 0 ? (
            <div className="axiom-card py-14 text-center">
              <FolderKanban className="mx-auto h-8 w-8 text-muted" />
              <h3 className="mt-2 font-display text-[16px] font-bold text-primary">
                No public portfolio projects yet
              </h3>
              <p className="mt-1 text-[13px] text-secondary">
                {isViewingOther
                  ? 'This student has not published any public portfolio projects yet.'
                  : 'Open Project Vault and toggle "Visible on Portfolio" on your best builds.'}
              </p>
              {!isViewingOther && (
                <button
                  onClick={() => navigate('projects')}
                  className="no-print mt-4 rounded-[9px] bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white"
                >
                  Open Project Vault
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {displayedProjects.map((proj) => (
                <div key={proj.id} className="axiom-card flex flex-col justify-between p-5">
                  <div>
                    {proj.thumbnailUrl && (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.title}
                        className="mb-3.5 h-44 w-full rounded-[10px] border border-subtle object-cover"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-secondary">
                        {proj.category}
                      </span>
                      <span className="font-mono text-[10px] font-bold uppercase text-[var(--accent-emerald)]">
                        {proj.status}
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-[17px] font-extrabold text-primary">
                      {proj.title}
                    </h3>
                    <p className="mt-1 text-[13px] font-medium text-secondary">{proj.tagline}</p>
                    {proj.descriptionMarkdown && (
                      <div className="mt-3 border-t border-subtle pt-3">
                        <MarkdownView content={proj.descriptionMarkdown} className="text-[12.5px]" />
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2.5 border-t border-subtle pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {proj.skills.map((sk) => (
                        <span
                          key={sk}
                          className="rounded border border-subtle bg-canvas px-2 py-0.5 font-mono text-[10px] text-secondary"
                        >
                          {sk}
                        </span>
                      ))}
                    </div>
                    {proj.links.length > 0 && (
                      <div className="flex flex-wrap gap-3">
                        {proj.links.map((lk, i) => (
                          <a
                            key={i}
                            href={lk.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-[12px] font-semibold text-[var(--accent-cobalt)] hover:underline"
                          >
                            <span>{lk.label || lk.url}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: PUBLISHED BLOGS */}
      {tab === 'blogs' && (
        <section className="space-y-4">
          {authorBlogs.length === 0 ? (
            <div className="axiom-card py-12 text-center text-[13px] text-secondary">
              No long-form student blogs published yet.
            </div>
          ) : (
            authorBlogs.map((b) => (
              <article key={b.id} className="axiom-card p-5">
                <div className="font-mono text-[10.5px] text-muted">
                  {b.circle} · {new Date(toMillis(b.createdAt)).toLocaleDateString()}
                </div>
                <h3 className="mt-1 font-display text-lg font-extrabold text-primary">
                  {b.title || 'Student Essay'}
                </h3>
                <div className="mt-2.5">
                  <MarkdownView content={b.contentMarkdown} />
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 3: CAMPUS ACTIVITY */}
      {tab === 'activity' && (
        <section className="space-y-3">
          {authorPosts.length === 0 ? (
            <div className="axiom-card py-12 text-center text-[13px] text-secondary">
              No Campus activity recorded yet.
            </div>
          ) : (
            authorPosts.map((p) => (
              <div key={p.id} className="axiom-card p-4">
                <div className="flex items-center justify-between font-mono text-[10.5px] text-muted">
                  <span>
                    {p.type.replace('_', ' ').toUpperCase()} · {p.circle}
                  </span>
                  <span>{new Date(toMillis(p.createdAt)).toLocaleDateString()}</span>
                </div>
                {p.title && <h4 className="mt-1 font-display text-[15px] font-bold text-primary">{p.title}</h4>}
                <p className="mt-1 text-[13px] text-secondary">{p.contentMarkdown.slice(0, 260)}</p>
              </div>
            ))
          )}
        </section>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={handleSaveProfile}
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-lg space-y-4 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-extrabold text-primary">
                Edit Student Profile
              </h2>
              <button type="button" onClick={() => setEditOpen(false)}>
                <X className="h-4 w-4 text-secondary" />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Profile Photo Control with Interactive Framing */}
              <div className="flex flex-wrap items-center gap-3.5 rounded-xl border border-subtle bg-canvas p-3">
                {userProfile?.avatarUrl ? (
                  <img
                    src={userProfile.avatarUrl}
                    alt={userProfile.name}
                    className="h-14 w-14 shrink-0 rounded-xl border border-strong object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--ink-primary)] font-display text-lg font-extrabold text-[var(--bg-surface)]">
                    {initials}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-semibold text-primary">Profile Photo</div>
                  <p className="text-[11.5px] text-secondary">
                    Upload a photo and drag or zoom to position it freely.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => avatarRef.current?.click()}
                      className="flex items-center gap-1 rounded-lg bg-[var(--accent-cobalt)] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:opacity-95"
                    >
                      <ImagePlus className="h-3 w-3" />
                      <span>{userProfile?.avatarUrl ? 'Choose New' : 'Upload Photo'}</span>
                    </button>
                    {userProfile?.avatarUrl && (
                      <>
                        <button
                          type="button"
                          onClick={openCropWithCurrentAvatar}
                          className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11.5px] font-semibold text-primary hover:border-strong"
                        >
                          <Crop className="h-3 w-3" />
                          <span>Adjust Position</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRemoveAvatar()}
                          className="rounded-lg px-2 py-1 text-[11.5px] font-medium text-muted hover:text-[var(--accent-rose)]"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Name</label>
                  <input
                    required
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">GPA</label>
                  <input
                    value={gpaDraft}
                    onChange={(e) => setGpaDraft(e.target.value)}
                    placeholder="3.95 / 4.0"
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-[13px] text-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-[1fr_110px] gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">School</label>
                  <input
                    value={schoolDraft}
                    onChange={(e) => setSchoolDraft(e.target.value)}
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-primary">Grad Year</label>
                  <input
                    type="number"
                    value={gradYearDraft}
                    onChange={(e) => setGradYearDraft(Number(e.target.value))}
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-[13px] text-primary"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Headline</label>
                <input
                  value={headlineDraft}
                  onChange={(e) => setHeadlineDraft(e.target.value)}
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-[13px] text-primary"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-primary">Bio</label>
                <textarea
                  rows={3}
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  className="w-full rounded-lg border border-subtle bg-canvas p-3 text-[13px] text-primary"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="rounded-lg border border-subtle px-3.5 py-2 text-[12.5px] text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Save Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Avatar Position & Zoom Editor */}
      {cropSource && (
        <AvatarCropModal
          imageSrc={cropSource.src}
          onCancel={closeCropModal}
          onConfirm={handleAvatarUpload}
          onPickNewFile={openCropWithFile}
        />
      )}

      {/* Portfolio Hero Background Banner Customizer Modal */}
      {bannerModalOpen && !isViewingOther && (
        <div
          className="no-print fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4"
          onClick={() => setBannerModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="axiom-panel w-full max-w-lg space-y-4 bg-surface p-6"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-[17px] font-bold text-primary">
                  {translate(language, 'portfolio.customizeBanner')}
                </h3>
                <p className="text-[12px] text-secondary">
                  Upload a custom background photo or pick a curated gradient for your profile header.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBannerModalOpen(false)}
                className="rounded-lg p-1 text-secondary hover:bg-elevated hover:text-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Live Preview */}
            <div className="relative h-28 w-full overflow-hidden rounded-xl border border-subtle bg-canvas">
              {profile.bannerUrl ? (
                <img
                  src={profile.bannerUrl}
                  alt="Banner preview"
                  style={{ objectPosition: `50% ${bannerPosY}%` }}
                  className="h-full w-full object-cover"
                />
              ) : profile.bannerPreset ? (
                <div
                  className="h-full w-full"
                  style={{
                    background:
                      BANNER_PRESETS.find((b) => b.id === profile.bannerPreset)?.css || '',
                  }}
                />
              ) : (
                <div className="flex h-full items-center justify-center text-[12px] text-muted">
                  Clean default surface (no banner)
                </div>
              )}
            </div>

            {/* Upload Custom Photo */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-canvas p-3">
              <div>
                <div className="text-[12.5px] font-semibold text-primary">Custom Photo Banner</div>
                <div className="text-[11px] text-muted">JPG, PNG, or WebP · Auto-compressed</div>
              </div>
              <button
                type="button"
                disabled={uploadingBanner}
                onClick={() => bannerInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-3 py-1.5 text-[12px] font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {uploadingBanner ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
                <span>{uploadingBanner ? 'Uploading...' : 'Upload Image'}</span>
              </button>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleBannerUpload(f);
                  e.target.value = '';
                }}
              />
            </div>

            {profile.bannerUrl && (
              <div>
                <div className="mb-1 flex justify-between text-[11.5px] font-semibold text-secondary">
                  <span>Vertical Focal Point</span>
                  <span className="font-mono">{bannerPosY}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={bannerPosY}
                  onChange={(e) => setBannerPosY(Number(e.target.value))}
                  onMouseUp={() =>
                    authUid &&
                    void createOrUpdateUserProfile(authUid, { bannerPositionY: bannerPosY })
                  }
                  onTouchEnd={() =>
                    authUid &&
                    void createOrUpdateUserProfile(authUid, { bannerPositionY: bannerPosY })
                  }
                  className="w-full accent-[var(--accent-cobalt)]"
                />
              </div>
            )}

            {/* Curated Gradients */}
            <div>
              <div className="mb-2 text-[12px] font-semibold text-primary">Curated Presets</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BANNER_PRESETS.map((preset) => {
                  const active =
                    !profile.bannerUrl &&
                    ((preset.id === 'none' && !profile.bannerPreset) ||
                      profile.bannerPreset === preset.id);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleSelectBannerPreset(preset.id)}
                      className={`group overflow-hidden rounded-xl border text-left transition-all ${
                        active
                          ? 'border-[var(--accent-cobalt)] ring-2 ring-[var(--accent-cobalt)]/35'
                          : 'border-subtle hover:border-strong'
                      }`}
                    >
                      <div
                        className="h-10 w-full bg-canvas"
                        style={preset.css ? { background: preset.css } : undefined}
                      />
                      <div className="truncate bg-surface px-2 py-1 text-[11px] font-semibold text-primary">
                        {preset.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setBannerModalOpen(false)}
                className="rounded-xl bg-[var(--accent-cobalt)] px-4 py-1.5 text-[12.5px] font-semibold text-white hover:opacity-95"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
