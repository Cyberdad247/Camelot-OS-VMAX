import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  CreditCard,
  Edit3,
  ExternalLink,
  FolderKanban,
  Globe,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Layers,
  Link2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Tag,
  Trash2,
  UserCircle2,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  EcosystemSnapshot,
  HeroVisualMode,
  PortfolioLeadStatus,
  PortfolioPaymentProvider,
  PortfolioPaymentStatus,
  PortfolioProject,
  PortfolioProjectStatus,
  PortfolioSkill,
  PortfolioSocialLink,
  SovereignClientSession,
} from '../shared/types.ts';
import {
  PORTFOLIO_IMAGE_PRESETS,
  resolvePortfolioImageUrl,
} from '../assets/brandAssets.ts';
import { WorkspaceHeaderBanner } from './BrandChrome.tsx';
import { renderExpressionEngineTemplate } from './ExpressionEngineTenantProfilePanel.tsx';

interface PortfolioAdminHubViewProps {
  snapshot: EcosystemSnapshot;
  sovereignSession: SovereignClientSession | null;
  onRefresh: () => Promise<void>;
  onOpenPublicPortfolio: () => void;
  onNavigateToExcalibur: () => void;
  onNavigateToEmpire?: () => void;
}

type AdminSection =
  | 'overview'
  | 'projects'
  | 'about'
  | 'skills'
  | 'resume'
  | 'contact'
  | 'messages'
  | 'payments'
  | 'advanced';

type SsiSlotName = 'project-cards' | 'skills-matrix' | 'kpi-overview';

interface SsiSlotResponse {
  slot: string;
  schemaVersion: string;
  generatedAt: string;
  itemCount?: number;
  jsonPayload: unknown;
  htmlFragment: string;
}

const STATUS_DONUT_COLORS: Record<PortfolioProjectStatus, string> = {
  Active: '#06b6d4',
  Draft: '#8b5cf6',
  Archived: '#d4af37',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Resizes user-uploaded photos on the client (max 960px wide JPEG) so non-tech users can
 * drop images straight from their computer or phone without worrying about file sizes.
 */
async function resizeImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format. Please use JPG, PNG, or WebP.'));
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function PortfolioAdminHubView({
  snapshot,
  sovereignSession,
  onRefresh,
  onOpenPublicPortfolio,
  onNavigateToExcalibur,
  onNavigateToEmpire,
}: PortfolioAdminHubViewProps) {
  const cms = snapshot.portfolioCms;
  const [section, setSection] = useState<AdminSection>('overview');
  const [notice, setNotice] = useState<{
    tone: 'ok' | 'warn';
    text: string;
    needsBioAuth?: boolean;
  } | null>(null);

  // Overview charts
  const [barMetric, setBarMetric] = useState<'visitors' | 'revenueUsd'>('visitors');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [hoveredStatus, setHoveredStatus] = useState<string | null>(null);
  const [applyingTemplate, setApplyingTemplate] = useState<string | null>(null);

  // Projects CRUD + Multi-Image Gallery + Categories
  const [editingProjId, setEditingProjId] = useState<string | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projSubtitle, setProjSubtitle] = useState('');
  const [projCategory, setProjCategory] = useState(cms.categories[0] || 'Agentic AI');
  const [projStatus, setProjStatus] = useState<PortfolioProjectStatus>('Active');
  const [projFeatured, setProjFeatured] = useState(true);
  const [projClient, setProjClient] = useState(cms.profile.brandName);
  const [projMetrics, setProjMetrics] = useState('Featured Showcase · Live');
  const [projGallery, setProjGallery] = useState<string[]>(['preset:sovereign-os']);
  const [projTags, setProjTags] = useState('UI/UX, Web Design, 3D');
  const [projLiveUrl, setProjLiveUrl] = useState('https://camelot-os.invisionedmarketing.com');
  const [projDescription, setProjDescription] = useState('');
  const [savingProject, setSavingProject] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  // About & Profile Editor state
  const [brandName, setBrandName] = useState(cms.profile.brandName);
  const [architectName, setArchitectName] = useState(cms.profile.architectName);
  const [roleTitle, setRoleTitle] = useState(cms.profile.roleTitle);
  const [tagline, setTagline] = useState(cms.profile.tagline);
  const [storyHeadline, setStoryHeadline] = useState(cms.profile.storyHeadline);
  const [bio, setBio] = useState(cms.profile.bio);
  const [portraitUrl, setPortraitUrl] = useState(cms.profile.portraitUrl);
  const [heroVisualMode, setHeroVisualMode] = useState<HeroVisualMode>(cms.profile.heroVisualMode);
  const [metricsDraft, setMetricsDraft] = useState(cms.profile.metrics);
  const [milestonesDraft, setMilestonesDraft] = useState(cms.profile.journeyMilestones);
  const [savingProfile, setSavingProfile] = useState(false);

  // Contact & Social Links Editor state
  const [contactEmail, setContactEmail] = useState(cms.profile.contactEmail);
  const [contactPhone, setContactPhone] = useState(cms.profile.contactPhone);
  const [locationText, setLocationText] = useState(cms.profile.location);
  const [availabilityLabel, setAvailabilityLabel] = useState(cms.profile.availabilityLabel);
  const [socialsDraft, setSocialsDraft] = useState<PortfolioSocialLink[]>(cms.socialLinks);
  const [savingContact, setSavingContact] = useState(false);

  // Skills Manager state
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] =
    useState<PortfolioSkill['category']>('Frontend & 3D');
  const [newSkillLevel, setNewSkillLevel] = useState(90);
  const [newSkillDetail, setNewSkillDetail] = useState('');

  // Resume Manager state
  const [resumeSubTab, setResumeSubTab] = useState<'experience' | 'education' | 'certifications'>(
    'experience',
  );
  const [expRole, setExpRole] = useState('');
  const [expOrg, setExpOrg] = useState('');
  const [expPeriod, setExpPeriod] = useState('2025 — Present');
  const [expLocation, setExpLocation] = useState('Remote');
  const [expSummary, setExpSummary] = useState('');
  const [expHighlights, setExpHighlights] = useState('');

  const [eduDegree, setEduDegree] = useState('');
  const [eduSchool, setEduSchool] = useState('');
  const [eduPeriod, setEduPeriod] = useState('2020 — 2024');
  const [eduDetail, setEduDetail] = useState('');

  const [certTitle, setCertTitle] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certYear, setCertYear] = useState('2026');
  const [certId, setCertId] = useState('');

  // Payments state
  const [providerFilter, setProviderFilter] = useState<'All' | PortfolioPaymentProvider>('All');
  const [invClientName, setInvClientName] = useState('');
  const [invClientEmail, setInvClientEmail] = useState('');
  const [invProjectTitle, setInvProjectTitle] = useState('');
  const [invProvider, setInvProvider] = useState<PortfolioPaymentProvider>('Stripe');
  const [invAmount, setInvAmount] = useState('4500');
  const [creatingInvoice, setCreatingInvoice] = useState(false);

  // Advanced SSI Slot Inspector
  const [activeSlot, setActiveSlot] = useState<SsiSlotName>('project-cards');
  const [slotData, setSlotData] = useState<SsiSlotResponse | null>(null);
  const [loadingSlot, setLoadingSlot] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'json' | 'html' | null>(null);

  // Keep profile & social drafts synced when templates or server updates arrive
  useEffect(() => {
    setBrandName(cms.profile.brandName);
    setArchitectName(cms.profile.architectName);
    setRoleTitle(cms.profile.roleTitle);
    setTagline(cms.profile.tagline);
    setStoryHeadline(cms.profile.storyHeadline);
    setBio(cms.profile.bio);
    setPortraitUrl(cms.profile.portraitUrl);
    setHeroVisualMode(cms.profile.heroVisualMode);
    setMetricsDraft(cms.profile.metrics);
    setMilestonesDraft(cms.profile.journeyMilestones);
    setContactEmail(cms.profile.contactEmail);
    setContactPhone(cms.profile.contactPhone);
    setLocationText(cms.profile.location);
    setAvailabilityLabel(cms.profile.availabilityLabel);
    setSocialsDraft(cms.socialLinks);
  }, [cms.profile, cms.socialLinks]);

  const buildLeaseHeaders = (): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (sovereignSession?.leaseId) {
      headers.Authorization = `Bearer ${sovereignSession.leaseId}`;
      headers['X-Camelot-Lease-ID'] = sovereignSession.leaseId;
    }
    return headers;
  };

  // KPI calculations matching the reference Overview
  const totalProjects = cms.projects.length;
  const publishedProjects = cms.projects.filter((p) => p.status === 'Active').length;
  const draftProjects = cms.projects.filter((p) => p.status === 'Draft').length;
  const archivedProjects = cms.projects.filter((p) => p.status === 'Archived').length;
  const latestVisitors = cms.analytics[cms.analytics.length - 1]?.visitors ?? 0;
  const unreadMessages = cms.leads.filter((l) => l.status === 'New').length;
  const settledRevenueUsd = cms.payments
    .filter((p) => p.status === 'Success')
    .reduce((sum, p) => sum + p.amountUsd, 0);
  const pendingRevenueUsd = cms.payments
    .filter((p) => p.status === 'Pending')
    .reduce((sum, p) => sum + p.amountUsd, 0);

  // Guided Setup Checklist for non-technical users
  const setupChecklist = useMemo(
    () => [
      {
        label: 'Personalize your Name, Bio & 3D Hero',
        done: Boolean(cms.profile.architectName && cms.profile.bio),
        target: 'about' as AdminSection,
      },
      {
        label: 'Publish at least 1 Featured Project with photos',
        done: publishedProjects > 0,
        target: 'projects' as AdminSection,
      },
      {
        label: 'Set your core Skills for the Orbital Ring',
        done: cms.skills.length >= 3,
        target: 'skills' as AdminSection,
      },
      {
        label: 'Add Work Experience & Education to Resume',
        done: cms.experience.length > 0 && cms.education.length > 0,
        target: 'resume' as AdminSection,
      },
      {
        label: 'Connect Contact Info & Social Links',
        done: Boolean(cms.profile.contactEmail && cms.socialLinks.some((s) => s.visible)),
        target: 'contact' as AdminSection,
      },
    ],
    [cms, publishedProjects],
  );
  const completedSteps = setupChecklist.filter((c) => c.done).length;

  // Project Status Donut Chart (Published / Draft / Archived — matching reference image!)
  const statusDonutSlices = useMemo(() => {
    const rawCounts: Array<{ status: PortfolioProjectStatus; label: string; count: number }> = [
      { status: 'Active', label: 'Published', count: publishedProjects },
      { status: 'Draft', label: 'Draft', count: draftProjects },
      { status: 'Archived', label: 'Archived', count: archivedProjects },
    ];
    const counts = rawCounts.filter((item) => item.count > 0);
    const total = Math.max(totalProjects, 1);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let cumulative = 0;

    return counts.map((item) => {
      const fraction = item.count / total;
      const dashLength = fraction * circumference;
      const dashOffset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...item,
        pct: Math.round(fraction * 100),
        color: STATUS_DONUT_COLORS[item.status],
        dashArray: `${dashLength} ${circumference - dashLength}`,
        dashOffset,
      };
    });
  }, [publishedProjects, draftProjects, archivedProjects, totalProjects]);

  const maxBarValue = useMemo(
    () => Math.max(...cms.analytics.map((pt) => pt[barMetric]), 1),
    [cms.analytics, barMetric],
  );

  const filteredPayments = useMemo(
    () =>
      providerFilter === 'All'
        ? cms.payments
        : cms.payments.filter((p) => p.provider === providerFilter),
    [cms.payments, providerFilter],
  );

  const loadSsiSlot = useCallback(async (slotName: SsiSlotName) => {
    setLoadingSlot(true);
    try {
      const res = await fetch(`/api/ssi/slots/${slotName}`);
      if (res.ok) {
        const data = (await res.json()) as SsiSlotResponse;
        setSlotData(data);
      }
    } finally {
      setLoadingSlot(false);
    }
  }, []);

  useEffect(() => {
    if (section === 'advanced') {
      void loadSsiSlot(activeSlot);
    }
  }, [section, activeSlot, loadSsiSlot, cms.projects.length, cms.skills.length]);

  // --- ACTIONS ---

  const handleApplyStarterTemplate = async (templateId: string, label: string) => {
    setApplyingTemplate(templateId);
    setNotice(null);
    try {
      const res = await fetch('/api/portfolio/templates/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId }),
      });
      if (res.ok) {
        setNotice({
          tone: 'ok',
          text: `Applied "${label}" template! Click "Preview Live Website" anytime to see your refreshed portfolio.`,
        });
        await onRefresh();
      }
    } finally {
      setApplyingTemplate(null);
    }
  };

  const resetProjectForm = () => {
    setEditingProjId(null);
    setProjTitle('');
    setProjSubtitle('');
    setProjCategory(cms.categories[0] || 'Agentic AI');
    setProjStatus('Active');
    setProjFeatured(true);
    setProjClient(cms.profile.brandName);
    setProjMetrics('Featured Showcase · Live');
    setProjGallery(['preset:sovereign-os']);
    setProjTags('UI/UX, Web Design, 3D');
    setProjLiveUrl('https://camelot-os.invisionedmarketing.com');
    setProjDescription('');
  };

  const handleEditProject = (p: PortfolioProject) => {
    setSection('projects');
    setEditingProjId(p.id);
    setProjTitle(p.title);
    setProjSubtitle(p.subtitle);
    setProjCategory(p.category);
    setProjStatus(p.status);
    setProjFeatured(p.featured);
    setProjClient(p.client);
    setProjMetrics(p.metrics);
    setProjGallery(p.galleryImages?.length ? [...p.galleryImages] : [p.imageUrl]);
    setProjTags(p.tags.join(', '));
    setProjLiveUrl(p.liveUrl);
    setProjDescription(p.description);
    setNotice(null);
  };

  const handleUploadProjectImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    try {
      const added: string[] = [];
      for (const file of Array.from(files).slice(0, 4)) {
        const dataUrl = await resizeImageFileToDataUrl(file);
        added.push(dataUrl);
      }
      setProjGallery((prev) => [...prev, ...added].slice(0, 6));
      setNotice({
        tone: 'ok',
        text: `Added ${added.length} image(s) to this project's gallery. Remember to click Save Project!`,
      });
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Could not load selected image.',
      });
    }
  };

  const handleUploadPortraitPhoto = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file);
      setPortraitUrl(dataUrl);
      setNotice({
        tone: 'ok',
        text: 'Portrait photo uploaded! Click "Save Profile & Story" to publish it live.',
      });
    } catch (err) {
      setNotice({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Could not load portrait photo.',
      });
    }
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProject(true);
    setNotice(null);
    try {
      const cover = projGallery[0] || 'preset:sovereign-os';
      const res = await fetch(
        editingProjId ? `/api/portfolio/projects/${editingProjId}` : '/api/portfolio/projects',
        {
          method: editingProjId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: projTitle,
            subtitle: projSubtitle,
            category: projCategory,
            status: projStatus,
            featured: projFeatured,
            client: projClient,
            metrics: projMetrics,
            imageUrl: cover,
            galleryImages: projGallery,
            tags: projTags,
            liveUrl: projLiveUrl,
            description: projDescription,
          }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'warn', text: data.error || 'Could not save project.' });
        return;
      }
      setNotice({
        tone: 'ok',
        text: editingProjId
          ? `Saved changes to "${data.project?.title}" — live on your Public Portfolio!`
          : `Published "${data.project?.title}" to your Public Portfolio!`,
      });
      resetProjectForm();
      await onRefresh();
    } finally {
      setSavingProject(false);
    }
  };

  const handleToggleProjectField = async (
    project: PortfolioProject,
    patch: Partial<PortfolioProject>,
    msg: string,
  ) => {
    const res = await fetch(`/api/portfolio/projects/${project.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      setNotice({ tone: 'ok', text: msg });
      await onRefresh();
    }
  };

  const handleDeleteProject = async (project: PortfolioProject) => {
    setNotice(null);
    const res = await fetch(`/api/portfolio/projects/${project.id}`, {
      method: 'DELETE',
      headers: buildLeaseHeaders(),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        tone: 'warn',
        text: data.error || 'Could not delete project.',
        needsBioAuth: res.status === 403,
      });
      return;
    }
    setNotice({ tone: 'ok', text: `Deleted "${project.title}" from your portfolio.` });
    if (editingProjId === project.id) resetProjectForm();
    await onRefresh();
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    const res = await fetch('/api/portfolio/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newCategoryName }),
    });
    if (res.ok) {
      setNewCategoryName('');
      setNotice({ tone: 'ok', text: `Added category "${newCategoryName.trim()}".` });
      await onRefresh();
    }
  };

  const handleDeleteCategory = async (cat: string) => {
    const res = await fetch(`/api/portfolio/categories/${encodeURIComponent(cat)}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ tone: 'warn', text: data.error || 'Could not remove category.' });
      return;
    }
    await onRefresh();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    try {
      const res = await fetch('/api/portfolio/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName,
          architectName,
          roleTitle,
          tagline,
          storyHeadline,
          bio,
          portraitUrl,
          heroVisualMode,
          metrics: metricsDraft,
          journeyMilestones: milestonesDraft,
        }),
      });
      if (res.ok) {
        setNotice({
          tone: 'ok',
          text: 'Your Profile, Story, 3D Hero style, and Timeline are now live on your Public Portfolio!',
        });
        await onRefresh();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveContactAndSocials = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingContact(true);
    setNotice(null);
    try {
      await fetch('/api/portfolio/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactEmail,
          contactPhone,
          location: locationText,
          availabilityLabel,
        }),
      });
      await fetch('/api/portfolio/socials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ socialLinks: socialsDraft }),
      });
      setNotice({
        tone: 'ok',
        text: 'Contact details and social links saved — visitors can now reach you immediately.',
      });
      await onRefresh();
    } finally {
      setSavingContact(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/portfolio/skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newSkillName,
        category: newSkillCategory,
        proficiency: newSkillLevel,
        detail: newSkillDetail,
      }),
    });
    if (res.ok) {
      setNewSkillName('');
      setNewSkillDetail('');
      setNotice({ tone: 'ok', text: 'Skill added to your interactive Orbital Ring!' });
      await onRefresh();
    }
  };

  const handleUpdateSkillLevel = async (skill: PortfolioSkill, proficiency: number) => {
    await fetch(`/api/portfolio/skills/${skill.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ proficiency }),
    });
    await onRefresh();
  };

  const handleDeleteSkill = async (id: string) => {
    await fetch(`/api/portfolio/skills/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const handleAddExperience = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/portfolio/resume/experience', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: expRole,
        organization: expOrg,
        period: expPeriod,
        location: expLocation,
        summary: expSummary,
        highlights: expHighlights,
      }),
    });
    if (res.ok) {
      setExpRole('');
      setExpOrg('');
      setExpSummary('');
      setExpHighlights('');
      setNotice({ tone: 'ok', text: 'Work experience added to your Resume!' });
      await onRefresh();
    }
  };

  const handleAddEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/portfolio/resume/education', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        degree: eduDegree,
        institution: eduSchool,
        period: eduPeriod,
        detail: eduDetail,
      }),
    });
    if (res.ok) {
      setEduDegree('');
      setEduSchool('');
      setEduDetail('');
      setNotice({ tone: 'ok', text: 'Education entry added to your Resume!' });
      await onRefresh();
    }
  };

  const handleAddCertification = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/portfolio/resume/certifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: certTitle,
        issuer: certIssuer,
        year: certYear,
        credentialId: certId,
      }),
    });
    if (res.ok) {
      setCertTitle('');
      setCertIssuer('');
      setCertId('');
      setNotice({ tone: 'ok', text: 'Certification added to your Resume!' });
      await onRefresh();
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingInvoice(true);
    try {
      const res = await fetch('/api/portfolio/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName: invClientName,
          clientEmail: invClientEmail,
          projectTitle: invProjectTitle,
          provider: invProvider,
          amountUsd: Number(invAmount),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setInvClientName('');
        setInvClientEmail('');
        setInvProjectTitle('');
        setNotice({
          tone: 'ok',
          text: `Issued ${data.payment?.provider} invoice ${data.payment?.invoiceCode}.`,
        });
        await onRefresh();
      }
    } finally {
      setCreatingInvoice(false);
    }
  };

  const handleUpdatePaymentStatus = async (
    paymentId: string,
    invoiceCode: string,
    status: PortfolioPaymentStatus,
  ) => {
    setNotice(null);
    const res = await fetch(`/api/portfolio/payments/${paymentId}`, {
      method: 'PATCH',
      headers: buildLeaseHeaders(),
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({
        tone: 'warn',
        text: data.error || 'Could not update payment.',
        needsBioAuth: res.status === 403,
      });
      return;
    }
    setNotice({ tone: 'ok', text: `${invoiceCode} marked ${status}.` });
    await onRefresh();
  };

  const handleUpdateLeadStatus = async (leadId: string, status: PortfolioLeadStatus) => {
    const res = await fetch(`/api/portfolio/leads/${leadId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setNotice({ tone: 'ok', text: `Message status updated to ${status}.` });
      await onRefresh();
    }
  };

  const handleCopySsi = async (mode: 'json' | 'html') => {
    if (!slotData) return;
    const text =
      mode === 'json' ? JSON.stringify(slotData.jsonPayload, null, 2) : slotData.htmlFragment;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(mode);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore
    }
  };

  const ADMIN_MENU: Array<{
    id: AdminSection;
    label: string;
    helper: string;
    icon: typeof BarChart3;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Dashboard Overview', helper: 'Stats & Guided Setup', icon: BarChart3 },
    {
      id: 'projects',
      label: 'Projects & Photos',
      helper: 'Add, Draft, Categories',
      icon: FolderKanban,
      badge: totalProjects,
    },
    { id: 'about', label: 'About & 3D Hero', helper: 'Bio, Photo, Timeline', icon: UserCircle2 },
    { id: 'skills', label: 'Skills & Sliders', helper: 'Orbital Ring & Bars', icon: Sliders },
    { id: 'resume', label: 'Resume & Education', helper: 'Jobs, Degrees, Certs', icon: Briefcase },
    { id: 'contact', label: 'Contact & Socials', helper: 'Email, Phone, Links', icon: Link2 },
    {
      id: 'messages',
      label: 'Client Messages',
      helper: 'Contact Form Inbox',
      icon: Mail,
      badge: unreadMessages > 0 ? unreadMessages : undefined,
    },
    { id: 'payments', label: 'Billing & Payments', helper: 'Stripe & PayPal', icon: CreditCard },
    { id: 'advanced', label: 'Developer Embeds', helper: 'Optional SSI / JSON', icon: Code2 },
  ];

  const activeHoverSlice = statusDonutSlices.find((s) => s.label === hoveredStatus);

  return (
    <div className="space-y-6">
      <WorkspaceHeaderBanner
        kicker="Personal Portfolio Ecosystem · No-Code Guided Admin"
        title="Portfolio Studio & Admin Dashboard"
        description="Edit your public website in plain English — update your story, upload multiple project photos, tune your 3D hero and skills ring, manage your resume, and reply to client messages."
        meta={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-neutral-300">
            <span className="text-cyan-300 tabular-nums">
              Setup Progress: {completedSteps}/{setupChecklist.length} Complete
            </span>
            <span className="text-neutral-600">·</span>
            <span className="tabular-nums">{publishedProjects} Published Projects</span>
            <span className="text-neutral-600">·</span>
            <span className={sovereignSession ? 'text-emerald-400' : 'text-amber-300'}>
              {sovereignSession ? 'Excalibur Bio-Auth Unlocked' : 'Vault Protected (Bio-Auth Ready)'}
            </span>
          </div>
        }
        actions={
          <>
            <button
              type="button"
              onClick={onOpenPublicPortfolio}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                boxShadow: '0 0 18px rgba(139, 92, 246, 0.35)',
              }}
            >
              <Globe className="w-3.5 h-3.5" />
              Preview Live Website
            </button>
          </>
        }
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 text-xs border flex flex-wrap items-center justify-between gap-3 ${
            notice.tone === 'ok'
              ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-200'
              : 'bg-amber-950/35 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.tone === 'ok' ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          {notice.needsBioAuth && (
            <button
              type="button"
              onClick={onNavigateToExcalibur}
              className="px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Unlock in Excalibur →
            </button>
          )}
        </div>
      )}

      {/* Dual-Column Admin Layout Matching the Reference Dashboard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Portfolio Admin Rail */}
        <aside className="xl:col-span-3 glass-panel p-3 border-white/10 space-y-1">
          <div className="px-3 py-2 border-b border-white/10 mb-1.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
              Portfolio Builder Menu
            </div>
            <div className="text-xs text-neutral-400 mt-0.5">
              Pick any section to edit — changes publish instantly.
            </div>
          </div>
          {ADMIN_MENU.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setNotice(null);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors cursor-pointer border-l-2 ${
                  active
                    ? 'bg-[#8b5cf6]/20 border-[#06b6d4] text-white'
                    : 'border-transparent text-neutral-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className="w-4 h-4 shrink-0"
                    style={{ color: active ? '#22d3ee' : '#a1a1aa' }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium truncate">{item.label}</div>
                    <div className="text-[10px] text-neutral-500 truncate">{item.helper}</div>
                  </div>
                </div>
                {item.badge !== undefined && (
                  <span className="font-mono text-[11px] text-[#d4af37] tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Active Admin Workspace */}
        <div key={section} className="xl:col-span-9 space-y-6 min-w-0 animate-tab-fade-enter">
          {/* SECTION 1: DASHBOARD OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 4 Overview KPI Cards Matching Showcase */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-panel p-5 border-white/10 space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                    Total Projects
                  </div>
                  <div className="font-display text-3xl font-semibold text-white tabular-nums">
                    {totalProjects}
                  </div>
                  <div className="text-xs text-[#a78bfa]">{cms.categories.length} Categories</div>
                </div>
                <div className="glass-panel p-5 border-white/10 space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                    Published Projects
                  </div>
                  <div className="font-display text-3xl font-semibold text-cyan-300 tabular-nums">
                    {publishedProjects}
                  </div>
                  <div className="text-xs text-neutral-400">{draftProjects} in Draft</div>
                </div>
                <div className="glass-panel p-5 border-white/10 space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                    Total Views (Dec)
                  </div>
                  <div className="font-display text-3xl font-semibold text-white tabular-nums">
                    {(latestVisitors / 1000).toFixed(1)}K
                  </div>
                  <div className="text-xs text-emerald-400">+21.5% this month</div>
                </div>
                <div className="glass-panel p-5 border-white/10 space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-neutral-400">
                    Messages
                  </div>
                  <div className="font-display text-3xl font-semibold text-[#d4af37] tabular-nums">
                    {cms.leads.length}
                  </div>
                  <div className="text-xs text-neutral-400">{unreadMessages} unread</div>
                </div>
              </div>

              {/* ExpressionEngine Synced Tenant Profile Card */}
              {cms.syncedTenantProfile ? (
                <div className="glass-panel p-5 border-[#d4af37]/35 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#d4af37]">
                        <Layers className="w-3.5 h-3.5" />
                        <span>
                          ExpressionEngine Synced Tenant Profile · {cms.syncedTenantProfile.eeProfile.entryId}
                        </span>
                      </div>
                      <h2 className="font-display text-lg font-semibold text-white">
                        {cms.syncedTenantProfile.eeProfile.siteName}
                      </h2>
                      <div className="text-xs font-mono text-neutral-400">
                        <span>{cms.syncedTenantProfile.eeProfile.channelTitle}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{cms.syncedTenantProfile.tailnetDomain}</span>
                        <span aria-hidden="true"> · </span>
                        <span>Status: {cms.syncedTenantProfile.eeProfile.publishStatus}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          Synced {new Date(cms.syncedTenantProfile.syncedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onNavigateToEmpire && (
                        <button
                          type="button"
                          onClick={onNavigateToEmpire}
                          className="px-3 py-1.5 text-xs font-medium border border-white/15 bg-white/[0.03] hover:border-[#d4af37]/60 text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Edit in Empire Deck
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onOpenPublicPortfolio}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#d4af37] hover:bg-[#e1be4d] text-[#080b10] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        View Public Showcase
                      </button>
                    </div>
                  </div>

                  <div className="border border-white/10 bg-[#070b12] px-4 py-3 text-xs text-neutral-200 leading-relaxed">
                    {renderExpressionEngineTemplate(
                      cms.syncedTenantProfile.eeProfile.templateMarkup,
                      cms.syncedTenantProfile.eeProfile.templateVariables,
                      cms.syncedTenantProfile.eeProfile.customFields,
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    {cms.syncedTenantProfile.eeProfile.customFields.slice(0, 4).map((field) => (
                      <div key={field.id} className="border border-white/10 bg-white/[0.02] px-3 py-2">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-neutral-400 truncate">
                          {field.label}
                        </div>
                        <div className="text-xs font-medium text-white truncate mt-0.5">
                          {field.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="glass-panel p-4 border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-neutral-300">
                    <Layers className="w-4 h-4 text-[#d4af37] shrink-0" />
                    <span>
                      ExpressionEngine Tenant Profile sync is ready — push any Hardware Empire profile from the Empire Deck or Channel Carousel to publish live here.
                    </span>
                  </div>
                  {onNavigateToEmpire && (
                    <button
                      type="button"
                      onClick={onNavigateToEmpire}
                      className="px-3 py-1.5 text-xs font-medium border border-[#d4af37]/45 text-[#d4af37] hover:bg-[#d4af37]/10 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Open Empire Profile CMS
                    </button>
                  )}
                </div>
              )}

              {/* Guided Setup Checklist + 1-Click Starter Templates (Built for Non-Tech Users!) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 glass-panel p-5 border-[#8b5cf6]/30 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-cyan-300" />
                      <h2 className="font-display text-base font-semibold text-white">
                        Guided Setup Checklist
                      </h2>
                    </div>
                    <span className="font-mono text-xs text-[#d4af37] tabular-nums">
                      {completedSteps} of {setupChecklist.length} Ready
                    </span>
                  </div>
                  <div className="space-y-2">
                    {setupChecklist.map((step) => (
                      <button
                        key={step.label}
                        type="button"
                        onClick={() => setSection(step.target)}
                        className="w-full flex items-center justify-between gap-3 p-2.5 text-left bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5 text-xs text-neutral-200">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              step.done ? 'text-emerald-400' : 'text-neutral-600'
                            }`}
                          />
                          {step.label}
                        </span>
                        <span className="font-mono text-[11px] text-cyan-300 shrink-0">Edit →</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 glass-panel p-5 border-white/10 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <Wand2 className="w-4 h-4 text-[#d4af37]" />
                    <h2 className="font-display text-base font-semibold text-white">
                      1-Click Starter Templates
                    </h2>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Not sure what to write? Pick a ready-made persona tone and customize your name
                    and details afterward.
                  </p>
                  <div className="space-y-2">
                    {[
                      {
                        id: 'invisioned-architect',
                        title: 'Invisioned Systems Architect',
                        desc: 'Crystal Cube 3D · AI & PWA focus',
                      },
                      {
                        id: 'creative-designer',
                        title: 'Creative & Brand Director',
                        desc: 'Crystal Cube 3D · Brand & Visual focus',
                      },
                      {
                        id: 'agency-founder',
                        title: 'Digital Studio Founder',
                        desc: '3D Sovereign Knight · Client Growth focus',
                      },
                    ].map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        disabled={applyingTemplate === tpl.id}
                        onClick={() => void handleApplyStarterTemplate(tpl.id, tpl.title)}
                        className="w-full text-left p-3 border border-white/10 hover:border-[#8b5cf6] bg-[#0a0d14] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <div className="text-xs font-semibold text-white">{tpl.title}</div>
                        <div className="text-[11px] text-neutral-400 mt-0.5">{tpl.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Recent Projects + Project Status Donut (Matching Reference Bottom Left Panel!) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 glass-panel p-5 border-white/10 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-white">
                      Recent Projects
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        resetProjectForm();
                        setSection('projects');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-cyan-300 border border-cyan-500/35 hover:border-cyan-400 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add New
                    </button>
                  </div>
                  <div className="divide-y divide-white/10">
                    {cms.projects.slice(0, 5).map((p) => (
                      <div
                        key={p.id}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={resolvePortfolioImageUrl(p.imageUrl)}
                            alt={p.title}
                            className="w-12 h-9 object-cover border border-white/15 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-white truncate">{p.title}</div>
                            <div className="text-[11px] text-neutral-400 truncate">
                              {p.category} · {p.galleryImages?.length || 1} photo(s)
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono text-[11px] ${
                              p.status === 'Active'
                                ? 'text-emerald-400'
                                : p.status === 'Draft'
                                  ? 'text-amber-300'
                                  : 'text-neutral-500'
                            }`}
                          >
                            {p.status === 'Active' ? 'Published' : p.status}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleEditProject(p)}
                            className="p-1.5 text-neutral-400 hover:text-white border border-white/10 hover:border-[#8b5cf6] cursor-pointer"
                            title="Edit Project"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Project Status Donut Chart */}
                <div className="lg:col-span-5 glass-panel p-5 border-white/10 flex flex-col justify-between gap-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">
                      Project Status
                    </div>
                    <h2 className="font-display text-base font-semibold text-white mt-0.5">
                      Publishing Breakdown
                    </h2>
                  </div>

                  <div className="flex items-center justify-center">
                    <div className="relative w-40 h-40">
                      <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                        <circle
                          cx="80"
                          cy="80"
                          r="56"
                          fill="none"
                          stroke="rgba(255,255,255,0.06)"
                          strokeWidth="18"
                        />
                        {statusDonutSlices.map((slice) => (
                          <circle
                            key={slice.label}
                            cx="80"
                            cy="80"
                            r="56"
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={hoveredStatus === slice.label ? 22 : 18}
                            strokeDasharray={slice.dashArray}
                            strokeDashoffset={slice.dashOffset}
                            className="transition-all duration-200 cursor-pointer"
                            onMouseEnter={() => setHoveredStatus(slice.label)}
                            onMouseLeave={() => setHoveredStatus(null)}
                          />
                        ))}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="font-display text-3xl font-semibold text-white tabular-nums">
                          {activeHoverSlice ? activeHoverSlice.count : totalProjects}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-400">
                          {activeHoverSlice ? activeHoverSlice.label : 'Total'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {statusDonutSlices.map((slice) => (
                      <div
                        key={slice.label}
                        onMouseEnter={() => setHoveredStatus(slice.label)}
                        onMouseLeave={() => setHoveredStatus(null)}
                        className="flex items-center justify-between px-2 py-1 hover:bg-white/[0.04] cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5"
                            style={{ backgroundColor: slice.color }}
                          />
                          <span className="text-neutral-200">{slice.label}</span>
                        </span>
                        <span className="font-mono text-neutral-400 tabular-nums">
                          {slice.count} ({slice.pct}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 6-Month Growth Bar Chart */}
              <div className="glass-panel p-5 border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#a78bfa]">
                      Portfolio Growth
                    </div>
                    <h2 className="font-display text-base font-semibold text-white">
                      {barMetric === 'visitors' ? 'Monthly Website Views' : 'Monthly Settled Revenue'}
                    </h2>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBarMetric('visitors')}
                      className={`px-3 py-1 text-xs font-mono border cursor-pointer ${
                        barMetric === 'visitors'
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/10 text-neutral-400'
                      }`}
                    >
                      Views
                    </button>
                    <button
                      type="button"
                      onClick={() => setBarMetric('revenueUsd')}
                      className={`px-3 py-1 text-xs font-mono border cursor-pointer ${
                        barMetric === 'revenueUsd'
                          ? 'border-[#d4af37] bg-[#d4af37]/15 text-[#d4af37]'
                          : 'border-white/10 text-neutral-400'
                      }`}
                    >
                      Revenue
                    </button>
                  </div>
                </div>

                <svg viewBox="0 0 560 190" className="w-full h-44">
                  <defs>
                    <linearGradient id="adminBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={barMetric === 'visitors' ? '#06b6d4' : '#d4af37'} />
                      <stop offset="100%" stopColor="#8b5cf6" />
                    </linearGradient>
                  </defs>
                  {cms.analytics.map((pt, idx) => {
                    const val = pt[barMetric];
                    const barH = Math.max((val / maxBarValue) * 124, 10);
                    const x = 34 + idx * 86;
                    const y = 158 - barH;
                    const active = hoveredMonth === pt.month;
                    return (
                      <g
                        key={pt.month}
                        onMouseEnter={() => setHoveredMonth(pt.month)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={x}
                          y={y}
                          width="48"
                          height={barH}
                          fill="url(#adminBarGrad)"
                          opacity={hoveredMonth && !active ? 0.5 : 0.95}
                        />
                        <text
                          x={x + 24}
                          y={y - 7}
                          textAnchor="middle"
                          fill={active ? '#ffffff' : '#a1a1aa'}
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {barMetric === 'revenueUsd'
                            ? `$${(val / 1000).toFixed(1)}k`
                            : `${(val / 1000).toFixed(1)}k`}
                        </text>
                        <text
                          x={x + 24}
                          y="178"
                          textAnchor="middle"
                          fill={active ? '#22d3ee' : '#a1a1aa'}
                          fontSize="11"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pt.month}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          )}

          {/* SECTION 2: PROJECTS, MULTI-IMAGE UPLOAD & CATEGORIES */}
          {section === 'projects' && (
            <div className="space-y-6">
              {/* Categories Management Strip */}
              <div className="glass-panel p-5 border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-[#d4af37]" />
                    <h2 className="font-display text-sm font-semibold text-white">
                      Project Categories
                    </h2>
                  </div>
                  <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="Add new category (e.g. Branding)"
                      className="px-3 py-1.5 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                    >
                      + Add
                    </button>
                  </form>
                </div>
                <div className="flex flex-wrap gap-2">
                  {cms.categories.map((cat) => (
                    <span
                      key={cat}
                      className="inline-flex items-center gap-2 px-3 py-1 text-xs font-mono border border-white/15 bg-white/[0.03] text-neutral-200"
                    >
                      {cat}
                      <button
                        type="button"
                        aria-label={`Remove category ${cat}`}
                        onClick={() => void handleDeleteCategory(cat)}
                        className="text-neutral-500 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Easy Project Editor with Multi-Image Upload */}
                <form
                  onSubmit={handleSaveProject}
                  className="lg:col-span-6 glass-panel p-5 border-white/10 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-cyan-300">
                        {editingProjId ? 'Editing Existing Project' : 'Step-by-Step Project Builder'}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-white">
                        {editingProjId ? 'Edit Project' : 'Add a New Project'}
                      </h3>
                    </div>
                    {editingProjId && (
                      <button
                        type="button"
                        onClick={resetProjectForm}
                        className="text-xs font-mono text-neutral-400 hover:text-white cursor-pointer"
                      >
                        Start Fresh
                      </button>
                    )}
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">Project Name *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="e.g., Horizon Brand Redesign"
                      className="w-full px-3 py-2 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">Short Headline *</span>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={projSubtitle}
                      onChange={(e) => setProjSubtitle(e.target.value)}
                      placeholder="One-line summary visitors see on the card"
                      className="w-full px-3 py-2 text-sm bg-[#080b10] border border-white/15 focus:border-[#8b5cf6] focus:outline-none text-white"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-neutral-300">Category</span>
                      <select
                        value={projCategory}
                        onChange={(e) => setProjCategory(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      >
                        {cms.categories.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-neutral-300">Visibility</span>
                      <select
                        value={projStatus}
                        onChange={(e) => setProjStatus(e.target.value as PortfolioProjectStatus)}
                        className="w-full px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      >
                        <option value="Active">Published (Live)</option>
                        <option value="Draft">Draft (Hidden)</option>
                        <option value="Archived">Archived</option>
                      </select>
                    </label>
                  </div>

                  {/* Multi-Image Upload & Gallery Manager */}
                  <div className="space-y-2 border border-white/10 p-3.5 bg-[#080b10]/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white">
                        Project Photos ({projGallery.length}/6)
                      </span>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-200 border border-cyan-500/40 bg-cyan-950/30 hover:bg-cyan-950/60 cursor-pointer">
                        <ImagePlus className="w-3.5 h-3.5" />
                        Upload Photos
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          className="hidden"
                          onChange={(e) => void handleUploadProjectImages(e.target.files)}
                        />
                      </label>
                    </div>
                    <p className="text-[11px] text-neutral-400">
                      Upload photos directly from your device, or click any ready-made artwork below.
                      The first image is used as the main card cover.
                    </p>

                    <div className="grid grid-cols-3 gap-2">
                      {projGallery.map((img, idx) => (
                        <div
                          key={`${img.slice(0, 30)}-${idx}`}
                          className="relative aspect-[4/3] overflow-hidden border border-white/15 bg-black"
                        >
                          <img
                            src={resolvePortfolioImageUrl(img)}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 text-[9px] font-mono bg-[#050505]/85 text-[#d4af37]">
                              Cover
                            </span>
                          )}
                          {projGallery.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setProjGallery((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="absolute top-1 right-1 p-0.5 bg-black/80 text-neutral-300 hover:text-rose-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>

                    <div className="pt-1 flex flex-wrap gap-1.5">
                      {PORTFOLIO_IMAGE_PRESETS.slice(0, 4).map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() =>
                            setProjGallery((prev) =>
                              prev.includes(preset.key)
                                ? prev
                                : [...prev, preset.key].slice(0, 6),
                            )
                          }
                          className="px-2 py-1 text-[10px] font-mono border border-white/15 text-neutral-300 hover:border-[#d4af37] cursor-pointer"
                        >
                          + {preset.label.split(' ')[0]} Art
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-neutral-300">Client Name</span>
                      <input
                        type="text"
                        value={projClient}
                        onChange={(e) => setProjClient(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-neutral-300">Key Result</span>
                      <input
                        type="text"
                        value={projMetrics}
                        onChange={(e) => setProjMetrics(e.target.value)}
                        placeholder="e.g., 2x faster checkout"
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">
                      Tags (separate with commas)
                    </span>
                    <input
                      type="text"
                      value={projTags}
                      onChange={(e) => setProjTags(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">Full Description</span>
                    <textarea
                      rows={3}
                      value={projDescription}
                      onChange={(e) => setProjDescription(e.target.value)}
                      placeholder="Explain what you created and why the client loved it..."
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white resize-y"
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={projFeatured}
                      onChange={(e) => setProjFeatured(e.target.checked)}
                    />
                    Feature this project prominently on the homepage
                  </label>

                  <button
                    type="submit"
                    disabled={savingProject}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundImage: 'linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%)',
                    }}
                  >
                    <Save className="w-4 h-4" />
                    {savingProject
                      ? 'Saving...'
                      : editingProjId
                        ? 'Save Project Updates'
                        : 'Save & Publish Project'}
                  </button>
                </form>

                {/* Live Projects List */}
                <div className="lg:col-span-6 space-y-3.5">
                  {cms.projects.map((p) => (
                    <div key={p.id} className="glass-panel p-4 border-white/10 space-y-3">
                      <div className="flex gap-3.5">
                        <img
                          src={resolvePortfolioImageUrl(p.imageUrl)}
                          alt={p.title}
                          className="w-28 h-20 object-cover border border-white/15 shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                            <span className="text-[#d4af37] truncate">{p.category}</span>
                            <span
                              className={
                                p.status === 'Active' ? 'text-emerald-400' : 'text-amber-300'
                              }
                            >
                              {p.status === 'Active' ? 'Published' : p.status}
                            </span>
                          </div>
                          <h4 className="font-display text-sm font-semibold text-white truncate">
                            {p.title}
                          </h4>
                          <p className="text-xs text-neutral-400 line-clamp-2">{p.subtitle}</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          onClick={() => handleEditProject(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-white border border-white/15 hover:border-[#8b5cf6] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleProjectField(
                              p,
                              { status: p.status === 'Active' ? 'Draft' : 'Active' },
                              `"${p.title}" is now ${p.status === 'Active' ? 'a Draft' : 'Published'}.`,
                            )
                          }
                          className="px-2.5 py-1 text-xs font-mono text-cyan-200 border border-cyan-500/35 hover:border-cyan-400 cursor-pointer"
                        >
                          {p.status === 'Active' ? 'Unpublish' : 'Publish Live'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleProjectField(
                              p,
                              { featured: !p.featured },
                              `"${p.title}" ${p.featured ? 'removed from' : 'added to'} Featured.`,
                            )
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-mono border cursor-pointer ${
                            p.featured
                              ? 'border-[#d4af37] text-[#d4af37]'
                              : 'border-white/15 text-neutral-400'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${p.featured ? 'fill-current' : ''}`} />
                          {p.featured ? 'Featured' : 'Feature'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(p)}
                          className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-xs text-rose-300 border border-rose-500/30 hover:bg-rose-950/40 cursor-pointer"
                        >
                          {!sovereignSession && <Lock className="w-3 h-3 text-amber-300" />}
                          <Trash2 className="w-3 h-3" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: ABOUT, PROFILE & 3D HERO EDITOR */}
          {section === 'about' && (
            <form onSubmit={handleSaveProfile} className="glass-panel p-6 border-white/10 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                    About Section &amp; Hero Editor
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    Personalize Your Story &amp; Visual Style
                  </h2>
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingProfile ? 'Saving...' : 'Save Profile & Story'}
                </button>
              </div>

              {/* 3D Centerpiece Style Picker */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setHeroVisualMode('crystal-cube')}
                  className={`p-4 text-left border transition-all cursor-pointer ${
                    heroVisualMode === 'crystal-cube'
                      ? 'border-cyan-400 bg-cyan-950/25'
                      : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    Holographic 3D Crystal Cube (Recommended)
                  </div>
                  <p className="text-xs text-neutral-400 mt-1">
                    Floating translucent violet-cyan glass cube over a neon pedestal — modern,
                    interactive, and eye-catching.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setHeroVisualMode('sovereign-knight')}
                  className={`p-4 text-left border transition-all cursor-pointer ${
                    heroVisualMode === 'sovereign-knight'
                      ? 'border-[#d4af37] bg-[#d4af37]/10'
                      : 'border-white/10 bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
                    Forged 3D Sovereign Knight
                  </div>
                  <p className="text-xs text-neutral-400 mt-1">
                    Showcases your custom forged Camelot-OS 3D Avatar Knight sculpture directly in
                    the hero banner.
                  </p>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Your Full Name</span>
                  <input
                    type="text"
                    value={architectName}
                    onChange={(e) => setArchitectName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Studio / Brand Name</span>
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="block space-y-1 md:col-span-2">
                  <span className="text-xs font-medium text-neutral-300">
                    Professional Title (appears right under your name)
                  </span>
                  <input
                    type="text"
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="block space-y-1 md:col-span-2">
                  <span className="text-xs font-medium text-neutral-300">Hero Intro Tagline</span>
                  <textarea
                    rows={2}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
              </div>

              {/* Portrait Photo Upload + Story Bio */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start border-t border-white/10 pt-5">
                <div className="md:col-span-4 space-y-3">
                  <span className="text-xs font-medium text-neutral-300 block">
                    About Section Portrait / Logo
                  </span>
                  <div className="aspect-square w-44 overflow-hidden border border-[#8b5cf6]/45 bg-[#080b10]">
                    <img
                      src={resolvePortfolioImageUrl(portraitUrl)}
                      alt="Profile preview"
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-cyan-200 border border-cyan-500/40 cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      Upload Photo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadPortraitPhoto(e.target.files)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setPortraitUrl('preset:brand-logo')}
                      className="px-2.5 py-1.5 text-xs font-mono border border-white/15 text-neutral-300 hover:text-white cursor-pointer"
                    >
                      Use Brand Logo
                    </button>
                  </div>
                </div>

                <div className="md:col-span-8 space-y-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">My Story Headline</span>
                    <input
                      type="text"
                      value={storyHeadline}
                      onChange={(e) => setStoryHeadline(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-neutral-300">Your Story &amp; Bio</span>
                    <textarea
                      rows={4}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                    />
                  </label>
                </div>
              </div>

              {/* Hero 4 Stats Editor */}
              <div className="border-t border-white/10 pt-5 space-y-3">
                <div className="text-xs font-medium text-neutral-300">
                  4 Headline Stats (shown across the bottom of your Hero)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {metricsDraft.map((m, idx) => (
                    <div key={idx} className="p-3 bg-[#080b10] border border-white/10 space-y-2">
                      <input
                        type="text"
                        value={m.value}
                        onChange={(e) =>
                          setMetricsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, value: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="e.g. 8+"
                        className="w-full px-2.5 py-1.5 text-sm font-mono font-semibold bg-[#111116] border border-white/15 text-[#d4af37]"
                      />
                      <input
                        type="text"
                        value={m.label}
                        onChange={(e) =>
                          setMetricsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Label"
                        className="w-full px-2.5 py-1 text-xs bg-[#111116] border border-white/15 text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Journey Timeline Editor */}
              <div className="border-t border-white/10 pt-5 space-y-3">
                <div className="text-xs font-medium text-neutral-300">
                  Journey Timeline Milestones
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {milestonesDraft.map((ms, idx) => (
                    <div key={ms.id} className="p-3 bg-[#080b10] border border-white/10 space-y-2">
                      <input
                        type="text"
                        value={ms.year}
                        onChange={(e) =>
                          setMilestonesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, year: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full px-2 py-1 text-xs font-mono bg-[#111116] border border-white/15 text-[#d4af37]"
                      />
                      <input
                        type="text"
                        value={ms.label}
                        onChange={(e) =>
                          setMilestonesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full px-2 py-1 text-xs bg-[#111116] border border-white/15 text-white"
                      />
                      <input
                        type="text"
                        value={ms.caption}
                        onChange={(e) =>
                          setMilestonesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, caption: e.target.value } : item,
                            ),
                          )
                        }
                        className="w-full px-2 py-1 text-[11px] bg-[#111116] border border-white/15 text-neutral-400"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </form>
          )}

          {/* SECTION 4: SKILLS MANAGER WITH VISUAL SLIDERS */}
          {section === 'skills' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddSkill}
                className="glass-panel p-5 border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
              >
                <label className="md:col-span-4 space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Add a Skill *</span>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    placeholder="e.g., Brand Strategy or Video Editing"
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="md:col-span-3 space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Group</span>
                  <select
                    value={newSkillCategory}
                    onChange={(e) =>
                      setNewSkillCategory(e.target.value as PortfolioSkill['category'])
                    }
                    className="w-full px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                  >
                    <option value="Frontend & 3D">Frontend &amp; 3D</option>
                    <option value="AI & Governance">AI &amp; Governance</option>
                    <option value="Design & Brand">Design &amp; Brand</option>
                    <option value="Architecture">Architecture</option>
                  </select>
                </label>
                <label className="md:col-span-3 space-y-1">
                  <span className="text-xs font-medium text-neutral-300 flex justify-between">
                    <span>Skill Strength</span>
                    <span className="font-mono text-cyan-300 tabular-nums">{newSkillLevel}%</span>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={newSkillLevel}
                    onChange={(e) => setNewSkillLevel(Number(e.target.value))}
                    className="w-full accent-[#8b5cf6]"
                  />
                </label>
                <button
                  type="submit"
                  className="md:col-span-2 px-4 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                >
                  + Add Skill
                </button>
                <label className="md:col-span-12 space-y-1">
                  <span className="text-xs font-medium text-neutral-300">
                    Short Description (optional)
                  </span>
                  <input
                    type="text"
                    value={newSkillDetail}
                    onChange={(e) => setNewSkillDetail(e.target.value)}
                    placeholder="Briefly describe how this skill helps clients..."
                    className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cms.skills.map((sk) => (
                  <div key={sk.id} className="glass-panel p-4 border-white/10 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10px] uppercase text-[#d4af37]">
                          {sk.category}
                        </div>
                        <div className="text-sm font-semibold text-white">{sk.name}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteSkill(sk.id)}
                        className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                        title="Remove skill"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={10}
                        max={100}
                        value={sk.proficiency}
                        onChange={(e) => void handleUpdateSkillLevel(sk, Number(e.target.value))}
                        className="flex-1 accent-[#06b6d4]"
                      />
                      <span className="font-mono text-xs text-cyan-300 tabular-nums w-10 text-right">
                        {sk.proficiency}%
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">{sk.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 5: RESUME, EDUCATION & CERTIFICATIONS MANAGER */}
          {section === 'resume' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'experience', label: `Work Experience (${cms.experience.length})`, icon: Briefcase },
                    { id: 'education', label: `Education (${cms.education.length})`, icon: GraduationCap },
                    { id: 'certifications', label: `Certifications (${cms.certifications.length})`, icon: Award },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setResumeSubTab(t.id)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono border cursor-pointer ${
                        resumeSubTab === t.id
                          ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-white'
                          : 'border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {resumeSubTab === 'experience' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleAddExperience}
                    className="lg:col-span-5 glass-panel p-5 border-white/10 space-y-3"
                  >
                    <h3 className="font-display text-base font-semibold text-white">
                      Add Work Experience
                    </h3>
                    <input
                      type="text"
                      required
                      value={expRole}
                      onChange={(e) => setExpRole(e.target.value)}
                      placeholder="Job Title (e.g., Creative Director) *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      required
                      value={expOrg}
                      onChange={(e) => setExpOrg(e.target.value)}
                      placeholder="Company or Organization *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={expPeriod}
                        onChange={(e) => setExpPeriod(e.target.value)}
                        placeholder="2023 — Present"
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                      <input
                        type="text"
                        value={expLocation}
                        onChange={(e) => setExpLocation(e.target.value)}
                        placeholder="City or Remote"
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={expSummary}
                      onChange={(e) => setExpSummary(e.target.value)}
                      placeholder="Brief overview of your role..."
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <textarea
                      rows={3}
                      value={expHighlights}
                      onChange={(e) => setExpHighlights(e.target.value)}
                      placeholder="Key wins (put each win on a new line)"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                    >
                      + Add Experience
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    {cms.experience.map((exp) => (
                      <div key={exp.id} className="glass-panel p-4 border-white/10 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-semibold text-white">{exp.role}</div>
                            <div className="text-xs font-mono text-cyan-300">
                              {exp.organization} · {exp.period}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/portfolio/resume/experience/${exp.id}`, {
                                method: 'DELETE',
                              });
                              await onRefresh();
                            }}
                            className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-neutral-400">{exp.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {resumeSubTab === 'education' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleAddEducation}
                    className="lg:col-span-5 glass-panel p-5 border-white/10 space-y-3"
                  >
                    <h3 className="font-display text-base font-semibold text-white">Add Education</h3>
                    <input
                      type="text"
                      required
                      value={eduDegree}
                      onChange={(e) => setEduDegree(e.target.value)}
                      placeholder="Degree or Program *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      required
                      value={eduSchool}
                      onChange={(e) => setEduSchool(e.target.value)}
                      placeholder="University or School *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      value={eduPeriod}
                      onChange={(e) => setEduPeriod(e.target.value)}
                      placeholder="Years (e.g., 2018 — 2022)"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <textarea
                      rows={2}
                      value={eduDetail}
                      onChange={(e) => setEduDetail(e.target.value)}
                      placeholder="Honors or focus area (optional)"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                    >
                      + Add Education
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    {cms.education.map((edu) => (
                      <div key={edu.id} className="glass-panel p-4 border-white/10 flex justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white">{edu.degree}</div>
                          <div className="text-xs font-mono text-cyan-300">
                            {edu.institution} · {edu.period}
                          </div>
                          {edu.detail && <p className="text-xs text-neutral-400 mt-1">{edu.detail}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/portfolio/resume/education/${edu.id}`, {
                              method: 'DELETE',
                            });
                            await onRefresh();
                          }}
                          className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer self-start"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {resumeSubTab === 'certifications' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  <form
                    onSubmit={handleAddCertification}
                    className="lg:col-span-5 glass-panel p-5 border-white/10 space-y-3"
                  >
                    <h3 className="font-display text-base font-semibold text-white">
                      Add Certification
                    </h3>
                    <input
                      type="text"
                      required
                      value={certTitle}
                      onChange={(e) => setCertTitle(e.target.value)}
                      placeholder="Certification Title *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      required
                      value={certIssuer}
                      onChange={(e) => setCertIssuer(e.target.value)}
                      placeholder="Issuing Organization *"
                      className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={certYear}
                        onChange={(e) => setCertYear(e.target.value)}
                        placeholder="Year"
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                      <input
                        type="text"
                        value={certId}
                        onChange={(e) => setCertId(e.target.value)}
                        placeholder="Credential ID"
                        className="w-full px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                    >
                      + Add Certification
                    </button>
                  </form>

                  <div className="lg:col-span-7 space-y-3">
                    {cms.certifications.map((cert) => (
                      <div key={cert.id} className="glass-panel p-4 border-white/10 flex justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-white">{cert.title}</div>
                          <div className="text-xs font-mono text-[#d4af37]">
                            {cert.issuer} · {cert.year} · {cert.credentialId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/portfolio/resume/certifications/${cert.id}`, {
                              method: 'DELETE',
                            });
                            await onRefresh();
                          }}
                          className="p-1 text-neutral-500 hover:text-rose-400 cursor-pointer self-start"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 6: CONTACT INFO & SOCIAL LINKS MANAGER */}
          {section === 'contact' && (
            <form
              onSubmit={handleSaveContactAndSocials}
              className="glass-panel p-6 border-white/10 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">
                    Contact Info &amp; Social Links
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    Make It Easy for Clients to Reach You
                  </h2>
                </div>
                <button
                  type="submit"
                  disabled={savingContact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingContact ? 'Saving...' : 'Save Contact & Links'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Public Contact Email</span>
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Phone Number (optional)</span>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Location</span>
                  <input
                    type="text"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-xs font-medium text-neutral-300">Availability Notice</span>
                  <input
                    type="text"
                    value={availabilityLabel}
                    onChange={(e) => setAvailabilityLabel(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#080b10] border border-white/15 text-white"
                  />
                </label>
              </div>

              <div className="space-y-3 border-t border-white/10 pt-5">
                <div className="text-xs font-medium text-neutral-300">
                  Social Profile Links (check the box to display on your Contact page)
                </div>
                <div className="space-y-2.5">
                  {socialsDraft.map((soc, idx) => (
                    <div
                      key={soc.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center p-3 bg-[#080b10] border border-white/10"
                    >
                      <label className="md:col-span-3 flex items-center gap-2 text-xs font-medium text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={soc.visible}
                          onChange={(e) =>
                            setSocialsDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, visible: e.target.checked } : item,
                              ),
                            )
                          }
                        />
                        {soc.platform}
                      </label>
                      <input
                        type="text"
                        value={soc.handle}
                        onChange={(e) =>
                          setSocialsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, handle: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Handle / label"
                        className="md:col-span-4 px-2.5 py-1.5 text-xs bg-[#111116] border border-white/15 text-neutral-200"
                      />
                      <input
                        type="url"
                        value={soc.url}
                        onChange={(e) =>
                          setSocialsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, url: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="https://..."
                        className="md:col-span-5 px-2.5 py-1.5 text-xs font-mono bg-[#111116] border border-white/15 text-cyan-200"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </form>
          )}

          {/* SECTION 7: CLIENT MESSAGES INBOX */}
          {section === 'messages' && (
            <div className="space-y-4">
              {cms.leads.map((lead) => (
                <div
                  key={lead.id}
                  className="glass-panel p-5 border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-10 h-10 shrink-0 flex items-center justify-center font-mono text-xs font-semibold text-white border border-[#8b5cf6]/50 bg-[#8b5cf6]/20">
                      {getInitials(lead.name)}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <h3 className="font-display text-base font-semibold text-white">
                          {lead.name}
                        </h3>
                        <span className="text-xs font-mono text-cyan-300">{lead.company}</span>
                        <span className="text-xs font-mono text-[#d4af37]">{lead.budget}</span>
                      </div>
                      <div className="text-xs font-mono text-neutral-400">
                        {lead.email} · {lead.serviceFocus}
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                        {lead.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {(['New', 'Qualified', 'Contacted', 'Converted'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => void handleUpdateLeadStatus(lead.id, status)}
                        className={`px-2.5 py-1.5 text-xs font-mono border cursor-pointer ${
                          lead.status === status
                            ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#d4af37]'
                            : 'border-white/10 text-neutral-400 hover:text-white'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SECTION 8: BILLING & PAYMENTS */}
          {section === 'payments' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="glass-panel p-5 border-white/10">
                  <div className="font-mono text-[11px] uppercase text-emerald-400">
                    Settled Revenue
                  </div>
                  <div className="font-display text-2xl font-semibold text-white tabular-nums mt-1">
                    {formatUsd(settledRevenueUsd)}
                  </div>
                </div>
                <div className="glass-panel p-5 border-white/10">
                  <div className="font-mono text-[11px] uppercase text-amber-300">
                    Pending Invoices
                  </div>
                  <div className="font-display text-2xl font-semibold text-white tabular-nums mt-1">
                    {formatUsd(pendingRevenueUsd)}
                  </div>
                </div>
              </div>

              <form
                onSubmit={handleCreateInvoice}
                className="glass-panel p-4 border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
              >
                <input
                  type="text"
                  required
                  value={invClientName}
                  onChange={(e) => setInvClientName(e.target.value)}
                  placeholder="Client Name *"
                  className="px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                />
                <input
                  type="email"
                  value={invClientEmail}
                  onChange={(e) => setInvClientEmail(e.target.value)}
                  placeholder="Email"
                  className="px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                />
                <input
                  type="text"
                  required
                  value={invProjectTitle}
                  onChange={(e) => setInvProjectTitle(e.target.value)}
                  placeholder="Project / Milestone *"
                  className="px-3 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                />
                <select
                  value={invProvider}
                  onChange={(e) => setInvProvider(e.target.value as PortfolioPaymentProvider)}
                  className="px-2.5 py-2 text-xs bg-[#080b10] border border-white/15 text-white"
                >
                  <option value="Stripe">Stripe</option>
                  <option value="PayPal">PayPal</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={invAmount}
                  onChange={(e) => setInvAmount(e.target.value)}
                  placeholder="USD"
                  className="px-3 py-2 text-xs font-mono bg-[#080b10] border border-white/15 text-white"
                />
                <button
                  type="submit"
                  disabled={creatingInvoice}
                  className="px-3 py-2 text-xs font-semibold text-[#080b10] bg-[#d4af37] hover:bg-[#e5c458] cursor-pointer"
                >
                  + Issue Invoice
                </button>
              </form>

              <div className="glass-panel border-white/10 overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                  <span className="text-xs text-neutral-300">
                    Invoice Ledger (Settlement updates require Excalibur Bio-Auth)
                  </span>
                  <div className="flex gap-1">
                    {(['All', 'Stripe', 'PayPal'] as const).map((prov) => (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => setProviderFilter(prov)}
                        className={`px-2.5 py-1 text-xs font-mono border cursor-pointer ${
                          providerFilter === prov
                            ? 'border-[#8b5cf6] bg-[#8b5cf6]/20 text-white'
                            : 'border-white/10 text-neutral-400'
                        }`}
                      >
                        {prov}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 font-mono text-[11px] uppercase text-neutral-400 bg-white/[0.02]">
                        <th className="py-3 px-4">Invoice</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Gateway</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4 font-mono text-[#d4af37]">{pay.invoiceCode}</td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-white">{pay.clientName}</div>
                            <div className="text-neutral-400">{pay.projectTitle}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-cyan-300">{pay.provider}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-white tabular-nums">
                            {formatUsd(pay.amountUsd)}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            <span
                              className={
                                pay.status === 'Success'
                                  ? 'text-emerald-400'
                                  : pay.status === 'Pending'
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                              }
                            >
                              {pay.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              {pay.status !== 'Success' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdatePaymentStatus(pay.id, pay.invoiceCode, 'Success')
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-emerald-300 border border-emerald-500/35 cursor-pointer"
                                >
                                  {!sovereignSession && <Lock className="w-3 h-3 text-amber-300" />}
                                  Settle
                                </button>
                              )}
                              {pay.status !== 'Failed' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdatePaymentStatus(pay.id, pay.invoiceCode, 'Failed')
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono text-rose-300 border border-rose-500/35 cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" />
                                  Fail
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 9: OPTIONAL DEVELOPER SSI / JSON EMBEDS */}
          {section === 'advanced' && (
            <div className="space-y-5">
              <div className="glass-panel p-5 border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(['project-cards', 'skills-matrix', 'kpi-overview'] as const).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setActiveSlot(slot)}
                      className={`px-3 py-1.5 text-xs font-mono border cursor-pointer ${
                        activeSlot === slot
                          ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      /api/ssi/slots/{slot}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void loadSsiSlot(activeSlot)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono border border-white/15 text-neutral-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSlot ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                  <a
                    href={`/api/ssi/slots/${activeSlot}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-[#d4af37] border border-[#d4af37]/40"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Raw
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="glass-panel p-4 border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#a78bfa]">Live SSI JSON Payload</span>
                    <button
                      type="button"
                      onClick={() => void handleCopySsi('json')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono border border-white/15 text-neutral-300 cursor-pointer"
                    >
                      {copiedKey === 'json' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === 'json' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3.5 bg-[#050505] border border-white/10 text-[11px] font-mono text-cyan-200 overflow-x-auto max-h-80">
                    <code>
                      {slotData ? JSON.stringify(slotData.jsonPayload, null, 2) : '// Loading...'}
                    </code>
                  </pre>
                </div>

                <div className="glass-panel p-4 border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[#d4af37]">Escaped HTML Fragment</span>
                    <button
                      type="button"
                      onClick={() => void handleCopySsi('html')}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono border border-white/15 text-neutral-300 cursor-pointer"
                    >
                      {copiedKey === 'html' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === 'html' ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <pre className="p-3.5 bg-[#050505] border border-white/10 text-[11px] font-mono text-emerald-200 overflow-x-auto max-h-80">
                    <code>{slotData ? slotData.htmlFragment : '<!-- Loading... -->'}</code>
                  </pre>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
