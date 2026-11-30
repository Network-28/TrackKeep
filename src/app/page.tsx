"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Clock3,
  Download,
  HardDrive,
  History,
  CircleHelp,
  Link2,
  ListMusic,
  Loader2,
  LogIn,
  LogOut,
  Music2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  isProviderBulkMatchScoreEligible,
  providerBulkMinimumMatchScore,
  SOURCE_PROVIDER_CATALOG
} from "@/lib/providers/types";
import { PlaylistSortPanel } from "./playlist-sort-panel";

type UserProfile = {
  displayName: string;
  email?: string;
  id: string;
  imageUrl?: string;
};

type SessionResponse = {
  authenticated: boolean;
  spotifyClientConfigured: boolean;
  user?: UserProfile;
};

type AppInfo = {
  branch: string;
  version: string;
};

type AppAuthStatus = {
  authenticated: boolean;
  authMode: "external" | "internal";
  defaultCredentials?: boolean;
};

type SpotifyAuthConfigResponse = {
  appBaseUrl: string;
  redirectUri: string;
  redirectUriWarning?: string | null;
  spotifyClientConfigured: boolean;
};

type MusicLibraryStatus = {
  configured: boolean;
  exists: boolean;
  libraryPath?: string;
  message: string;
  musicLibraryUrl?: string;
  readable: boolean;
  server: MusicServerStatus;
  state:
    | "not_configured"
    | "missing"
    | "not_directory"
    | "not_readable"
    | "not_writable"
    | "ready"
    | "error";
  writable: boolean;
};

type MusicServerStatus = {
  configured: boolean;
  message: string;
  musicLibraryUrl: string;
  requested?: boolean;
  scanCount?: number;
  scanElapsedSeconds?: number;
  scanFolderCount?: number;
  scanLastScan?: string;
  scanType?: string;
  scanning?: boolean;
  state:
    | "not_configured"
    | "ready"
    | "scan_requested"
    | "auth_failed"
    | "error";
};

type MusicServerScanStatus = {
  configured: boolean;
  count: number;
  elapsedSeconds: number | null;
  error: string | null;
  folderCount: number;
  lastScan: string | null;
  message: string;
  musicLibraryUrl: string;
  running: boolean;
  scanType: string | null;
};

type MusicServerScanMode = "quick" | "full";

type MusicLibraryIndexSkip = {
  kind: "directory" | "file";
  reason: string;
  relativePath: string;
};

type SourceKind = "album" | "playlist" | "track" | "track-list";

type ResolvedSource = {
  externalUrl?: string;
  id?: string;
  imageUrl?: string;
  name: string;
  subtitle: string;
  tracksTotal: number;
  type: SourceKind;
};

type FolderPlan = {
  absolutePath?: string;
  album: string;
  albumArtist: string;
  albumId?: string;
  folderName: string;
  key: string;
  logged: boolean;
  relativePath: string;
  trackCount: number;
  trackIds: string[];
};

type FolderPlanDisplayStatus =
  | "download"
  | "folder-ready"
  | "organize"
  | "partial"
  | "ready"
  | "scan";

type FolderPlanSummary = FolderPlan & {
  backedUpCount: number;
  countLabel: string;
  missingCount: number;
  organizeCount: number;
  organizeTrackPositions: number[];
  status: FolderPlanDisplayStatus;
  statusLabel: string;
};

type IndexedTrack = {
  album?: string;
  albumArtist?: string;
  artist?: string;
  artists: string[];
  durationMs?: number;
  fileName: string;
  isrc?: string;
  relativeDirectory: string;
  relativePath: string;
  spotifyAlbumId?: string;
  spotifyIsrc?: string;
  spotifyTrackId?: string;
  spotifyTrackUri?: string;
  spotifybuIdentityVersion?: string;
  title: string;
};

type LibraryMatch = {
  exists: boolean;
  expectedFolder: string;
  matchedBy?: "duration" | "isrc" | "metadata" | "path" | "spotify_identity";
  matchedTrack?: IndexedTrack;
  needsMove: boolean;
  organizeIgnored?: boolean;
  recommendedRelativePath?: string;
  trackId?: string;
  trackPosition: number;
};

type MusicLibraryIndexSummary = {
  generatedAt?: string;
  libraryPath?: string;
  namingSchemeChanged?: boolean;
  musicLibraryScan?: MusicServerStatus;
  skippedCount?: number;
  skippedExamples?: MusicLibraryIndexSkip[];
  stale: boolean;
  trackCount: number;
};

type MusicLibraryIndexScanStatus = {
  completedAt?: string;
  error?: string;
  id?: string;
  index?: MusicLibraryIndexSummary;
  startedAt?: string;
  state: "failed" | "idle" | "running" | "succeeded";
};

type PlaylistSummary = {
  collaborative: boolean;
  description: string;
  externalUrl?: string;
  id: string;
  imageUrl?: string;
  name: string;
  owner: string;
  ownerId?: string;
  public: boolean | null;
  snapshotId?: string;
  tracksTotal: number;
};

type PlaylistBackupStatus = {
  backedUp: boolean;
  missingTrackCount: number;
  snapshotId?: string;
  trackCount: number;
  unavailableTrackCount?: number;
};

type PlaylistMetadataBackup = {
  exportedAt: string;
  id: string;
  playlistId: string;
  playlistName: string;
  source: string;
  trackCount: number;
  updatedAt: string;
};

type BackupTrack = {
  addedAt?: string;
  album: string;
  albumArtist: string;
  albumArtistIds?: string[];
  albumId?: string;
  albumImageUrl?: string;
  albumReleaseDate?: string;
  albumTracksTotal?: number;
  albumType?: string;
  artists: string[];
  artistIds?: string[];
  discNumber?: number;
  durationMs: number;
  explicit: boolean;
  id?: string;
  isrc?: string;
  metadataStatus?:
    | "spotify"
    | "spotify-local-resolved"
    | "spotify-local-unresolved"
    | "spotify-unavailable";
  metadataWarning?: string;
  name: string;
  position: number;
  spotifyUri?: string;
  spotifyUrl?: string;
  trackNumber?: number;
};

type PlaylistResponse = {
  backupStatuses?: Record<string, PlaylistBackupStatus>;
  metadataBackups?: Record<string, PlaylistMetadataBackup>;
  playlists: PlaylistSummary[];
};

type TracksResponse = {
  folderPlans: FolderPlan[];
  libraryMatches: LibraryMatch[];
  metadataBackup?: PlaylistMetadataBackup | null;
  playlist: PlaylistSummary;
  tracks: BackupTrack[];
  unavailableLibraryMatches: LibraryMatch[];
  unavailableTracks: BackupTrack[];
};

type ResolveResponse = {
  folderPlans: FolderPlan[];
  libraryMatches: LibraryMatch[];
  source: ResolvedSource;
  tracks: BackupTrack[];
  type: "album" | "track" | "track-list";
};

type LibraryIndexResponse = {
  index: MusicLibraryIndexSummary;
  scan?: MusicLibraryIndexScanStatus;
};

type LibraryMatchesResponse = {
  libraryMatches: LibraryMatch[];
};

type MusicLibraryMoveFailure = {
  code?: string;
  message: string;
  stage?: "move" | "tag";
  sourcePath: string;
  sourceRelativePath: string;
  targetPath: string;
  targetRelativePath: string;
  trackName: string;
  trackPosition: number;
};

type LibraryOrganizeResponse = LibraryIndexResponse & LibraryMatchesResponse & {
  alreadyTaggedCount: number;
  attemptedCount: number;
  moveFailures: MusicLibraryMoveFailure[];
  movedCount: number;
  remainingMoveCount: number;
  skippedCount: number;
  taggedCount: number;
};

type LibraryOrganizeIgnoreResponse =
  LibraryIndexResponse &
    LibraryMatchesResponse & {
      ignored: boolean;
      relativePath?: string;
    };

type LibraryTrackDeleteResponse = LibraryIndexResponse & {
  deleted: boolean;
  libraryMatches?: LibraryMatch[];
  providerLogCleanup: {
    attemptsRemoved: number;
    downloadsRemoved: number;
  };
  relativePath: string;
  removedFromIndex: boolean;
};

type LibraryTrackBulkDeleteResponse = LibraryIndexResponse &
  LibraryMatchesResponse & {
    deletedCount: number;
    deletedTracks: Array<{
      deleted: boolean;
      providerLogCleanup: {
        attemptsRemoved: number;
        downloadsRemoved: number;
      };
      relativePath: string;
      removedFromIndex: boolean;
    }>;
    removedFromIndexCount: number;
  };

type MusicLibraryPlaylistSyncResponse = {
  musicLibraryPlaylist: {
    addedCount?: number;
    appendedCount?: number;
    artworkError?: string;
    artworkUpdated?: boolean;
    matchedCount: number;
    mode: MusicLibraryPlaylistSyncMode;
    name: string;
    playlistId?: string;
    removedCount?: number;
    skipped: Array<{
      reason: string;
      trackName: string;
      trackPosition: number;
    }>;
    skippedCount: number;
    songCount: number;
    target: MusicLibraryPlaylistSyncTarget;
    targetName: string;
    updated: boolean;
  };
};

type MusicLibraryPlaylistSyncMode = "append" | "fullsync" | "replace";

type MusicLibraryPlaylistSyncTarget = "navidrome" | "plex";

type PlexMusicLibrary = {
  key: string;
  title: string;
};

type PlexStatus = {
  configured: boolean;
  libraries: PlexMusicLibrary[];
  message: string;
  musicLibraryKey?: string;
  musicLibraryTitle?: string;
  serverUrl: string;
  state: "auth_failed" | "disabled" | "error" | "not_configured" | "ready";
};

type PublicPlexSettings = {
  enabled: boolean;
  libraries: PlexMusicLibrary[];
  musicLibraryKey: string;
  musicLibraryTitle?: string;
  serverUrl: string;
  status: PlexStatus;
  tokenConfigured: boolean;
};

type PlexSettingsResponse = {
  plex: PublicPlexSettings;
};

type ProviderDownloadOpusQuality = "160" | "192" | "256";
type ProviderDownloadFallbackFormat = "mp3" | "none";
type ProviderDownloadMp3FallbackQuality = "192" | "256" | "320";

type ProviderDownloadSettings = {
  fallbackFormat: ProviderDownloadFallbackFormat;
  mp3FallbackQuality: ProviderDownloadMp3FallbackQuality;
  opusQuality: ProviderDownloadOpusQuality;
};

type ProviderDownloadSettingsResponse = {
  providerDownload: ProviderDownloadSettings;
};

type TrackOrganizeDialogState = {
  match: LibraryMatch;
  track: BackupTrack;
};

type ProviderDownloadPayload = {
  bytesWritten?: number;
  diagnosticId?: string;
  destinationPath: string;
  format: string;
  libraryIndex?: MusicLibraryIndexSummary;
  providerId: string;
  quality: string;
  provenancePath?: string;
  relativePath?: string;
  sourceUrl: string;
};

type ProviderDownloadFallbackSource = {
  candidateScore?: number;
  candidateTitle?: string;
  providerId: string;
  selectedReason?: string;
  sourceUrl: string;
};

type ProviderDownloadJobStatus =
  | "completed"
  | "failed"
  | "queued"
  | "running";

type ProviderBulkDownloadJobStatus =
  | "cancelled"
  | "cancelling"
  | "completed"
  | "failed"
  | "queued"
  | "running";

type ProviderBulkDownloadItemStatus =
  | "cancelled"
  | "completed"
  | "downloading"
  | "failed"
  | "pending";

type ProviderDownloadJob = {
  createdAt: string;
  diagnosticId: string;
  download?: ProviderDownloadPayload;
  error?: string;
  id: string;
  request: {
    providerId: string;
    sourceHost: string;
    sourceUrl: string;
    trackName: string;
    trackPosition?: number;
  };
  status: ProviderDownloadJobStatus;
  updatedAt: string;
};

type ProviderDownloadResponse = {
  diagnosticId?: string;
  download?: ProviderDownloadPayload;
  job?: ProviderDownloadJob;
};

type ProviderSearchCandidate = {
  album?: string;
  artists: string[];
  durationMs?: number;
  id: string;
  providerId: string;
  score: {
    albumScore?: number;
    artistScore: number;
    durationDeltaMs?: number;
    isrcMatch?: boolean;
    overall: number;
    titleScore: number;
    uploadDatePenalty?: number;
  };
  title: string;
  url?: string;
  uploadedAt?: string;
  verified: boolean;
};

type ProviderSearchResponse = {
  diagnosticId?: string;
  search: {
    candidates: ProviderSearchCandidate[];
    errors: Array<{
      error: string;
      providerId: string;
    }>;
    providerOrder: string[];
  };
};

type ProviderBulkCandidatePreviewItem = {
  bulkEligible: boolean;
  candidate?: ProviderSearchCandidate;
  candidates: ProviderSearchCandidate[];
  errors: Array<{
    error: string;
    providerId: string;
  }>;
  track: BackupTrack;
};

type ProviderBulkCandidatePreview = {
  downloadableCount: number;
  failedCount: number;
  generatedAt: string;
  items: ProviderBulkCandidatePreviewItem[];
  reviewCount: number;
  totalCount: number;
};

type ProviderBulkDownloadJobItem = {
  candidateScore?: number;
  candidateTitle?: string;
  completedAt?: string;
  download?: ProviderDownloadPayload;
  error?: string;
  fallbackSources?: ProviderDownloadFallbackSource[];
  providerId: string;
  selectedReason?: string;
  sourceUrl: string;
  startedAt?: string;
  status: ProviderBulkDownloadItemStatus;
  track: BackupTrack;
};

type ProviderBulkDownloadJob = {
  cancelRequestedAt?: string;
  completedAt?: string;
  completedCount: number;
  createdAt: string;
  diagnosticId: string;
  failedCount: number;
  id: string;
  items: ProviderBulkDownloadJobItem[];
  pendingCount: number;
  playlist?: {
    id: string;
    name: string;
  };
  request: {
    chunkPauseMs: number;
    chunkSize: number;
    delayMs: number;
    fallbackFormat: ProviderDownloadFallbackFormat;
    fallbackQuality?: string;
    format: string;
    quality: string;
  };
  runningCount: number;
  status: ProviderBulkDownloadJobStatus;
  totalCount: number;
  updatedAt: string;
};

type ProviderBulkPreviewProgressEvent = {
  completedCount: number;
  failedCount: number;
  totalCount: number;
  trackLabel?: string;
  type: "progress";
};

type ProviderBulkPreviewStreamEvent =
  | ProviderBulkPreviewProgressEvent
  | {
      preview: ProviderBulkCandidatePreview;
      type: "complete";
    }
  | {
      error: string;
      type: "error";
    };

type ProviderBulkDownloadResponse = {
  diagnosticId?: string;
  job?: ProviderBulkDownloadJob;
};

type ProviderBulkJobSummary = Omit<ProviderBulkDownloadJob, "items">;

type ProviderBulkJobHistoryResponse = {
  jobs: ProviderBulkJobSummary[];
  playlists: Array<{
    id: string;
    name: string;
  }>;
  totalCount: number;
};

type BulkDownloadProgress = {
  completedCount: number;
  failedCount: number;
  phase: string;
  totalCount: number;
  trackLabel?: string;
};

const numberFormatter = new Intl.NumberFormat("en-US");
const libraryOrganizeBatchSize = 10;
const folderPlanPreviewLimit = 5;
const providerSearchOrder = ["youtube", "jiosaavn"] as const;
const singleTrackProviderSearchLimit = 8;
const providerDownloadPollIntervalMs = 2500;
const playlistStatusRefreshIntervalMs = 60_000;
const maxProviderDownloadPollAttempts = 720;
const bulkProviderJobStorageKey = "spotifybu.bulkProviderJobId";
const bulkProviderJobPlaylistStorageKey =
  "trackkeep.bulkProviderJobPlaylistId";
const bulkJobHistoryPageSize = 20;
const bulkJobHistoryUnknownPlaylistId = "unknown";
const playlistAutoSyncStoragePrefix = "trackkeep.playlistAutoSync.v1";
const playlistAutoSyncRetryDelayMs = 2500;
const playlistAutoSyncMaxAttempts = 12;
const defaultPlaylistAutoSyncTargets: Record<
  MusicLibraryPlaylistSyncTarget,
  boolean
> = {
  navidrome: false,
  plex: false
};
const defaultProviderDownloadSettings = {
  fallbackFormat: "mp3",
  mp3FallbackQuality: "320",
  opusQuality: "192"
} satisfies ProviderDownloadSettings;
const providerDownloadFormatOptions = [
  {
    label: "Opus",
    value: "opus"
  },
  {
    label: "MP3 legacy",
    value: "mp3"
  }
] as const;
const providerDownloadQualityOptions = {
  opus: [
    {
      label: "192 kbps",
      value: "192"
    },
    {
      label: "160 kbps",
      value: "160"
    },
    {
      label: "256 kbps",
      value: "256"
    }
  ],
  mp3: [
    {
      label: "320 kbps",
      value: "320"
    },
    {
      label: "128 kbps",
      value: "128"
    }
  ]
} as const;
function defaultProviderDownloadQuality(
  format: string,
  settings: ProviderDownloadSettings = defaultProviderDownloadSettings
) {
  return format === "mp3" ? "320" : settings.opusQuality;
}

function providerDownloadQualityChoices(format: string) {
  return format === "mp3"
    ? providerDownloadQualityOptions.mp3
    : providerDownloadQualityOptions.opus;
}

function providerDownloadProfileLabel(format: string, quality: string) {
  return format === "mp3"
    ? `MP3 legacy up to ${quality} kbps`
    : `Opus up to ${quality} kbps`;
}

export default function Home() {
  const missingBackupActionsRef = useRef<HTMLDivElement | null>(null);
  const bulkDownloadJobRef = useRef<ProviderBulkDownloadJob | null>(null);
  const playlistRefreshInFlightRef = useRef(false);
  const refreshedBulkJobIdRef = useRef<string | null>(null);
  const bulkJobHistoryRequestRef = useRef(0);
  const selectedPlaylistIdRef = useRef<string | null>(null);
  const playlistAutoSyncTargetsRef = useRef(defaultPlaylistAutoSyncTargets);
  const playlistAutoSyncQueueRef = useRef(
    new Map<
      string,
      {
        playlistId: string;
        target: MusicLibraryPlaylistSyncTarget;
        trackPositions: Set<number>;
      }
    >()
  );
  const playlistAutoSyncRunningRef = useRef(false);
  const autoSyncObservedBulkItemsRef = useRef(new Set<string>());
  const bulkProviderJobPlaylistIdsRef = useRef(new Map<string, string>());
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [appAuthMode, setAppAuthMode] =
    useState<AppAuthStatus["authMode"]>("internal");
  const [usingDefaultCredentials, setUsingDefaultCredentials] = useState(false);
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [spotifyAuthConfig, setSpotifyAuthConfig] =
    useState<SpotifyAuthConfigResponse | null>(null);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [playlistBackupStatuses, setPlaylistBackupStatuses] = useState<
    Record<string, PlaylistBackupStatus>
  >({});
  const [playlistMetadataBackups, setPlaylistMetadataBackups] = useState<
    Record<string, PlaylistMetadataBackup>
  >({});
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [selectedPlaylist, setSelectedPlaylist] = useState<PlaylistSummary | null>(
    null
  );
  const [selectedMetadataBackup, setSelectedMetadataBackup] =
    useState<PlaylistMetadataBackup | null>(null);
  const [sourceKind, setSourceKind] = useState<SourceKind>("playlist");
  const [lookupInput, setLookupInput] = useState("");
  const [resolvedSource, setResolvedSource] = useState<ResolvedSource | null>(null);
  const [tracks, setTracks] = useState<BackupTrack[]>([]);
  const [unavailableTracks, setUnavailableTracks] = useState<BackupTrack[]>([]);
  const [unavailableLibraryMatches, setUnavailableLibraryMatches] = useState<
    LibraryMatch[]
  >([]);
  const [folderPlans, setFolderPlans] = useState<FolderPlan[]>([]);
  const [isFolderPlanSectionExpanded, setIsFolderPlanSectionExpanded] =
    useState(false);
  const [isOpsPanelExpanded, setIsOpsPanelExpanded] = useState(false);
  const [isBackupWorkflowExpanded, setIsBackupWorkflowExpanded] =
    useState(false);
  const [showAllFolderPlans, setShowAllFolderPlans] = useState(false);
  const [libraryIndex, setLibraryIndex] =
    useState<MusicLibraryIndexSummary | null>(null);
  const [libraryIndexScan, setLibraryIndexScan] =
    useState<MusicLibraryIndexScanStatus | null>(null);
  const [musicServerScan, setMusicServerScan] =
    useState<MusicServerScanStatus | null>(null);
  const [musicServerScanBusy, setMusicServerScanBusy] =
    useState<MusicServerScanMode | null>(null);
  const [libraryMatches, setLibraryMatches] = useState<LibraryMatch[]>([]);
  const [query, setQuery] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [isLoadingPlaylists, setIsLoadingPlaylists] = useState(false);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [isResolvingSource, setIsResolvingSource] = useState(false);
  const [isScanningLibrary, setIsScanningLibrary] = useState(false);
  const [isOrganizingLibrary, setIsOrganizingLibrary] = useState(false);
  const [organizingTrackPositions, setOrganizingTrackPositions] = useState<
    number[]
  >([]);
  const [organizeIgnoreTrackPositions, setOrganizeIgnoreTrackPositions] =
    useState<number[]>([]);
  const [trackOrganizeDialog, setTrackOrganizeDialog] =
    useState<TrackOrganizeDialogState | null>(null);
  const [deletingLibraryTrackPath, setDeletingLibraryTrackPath] = useState<
    string | null
  >(null);
  const [isDeletingSpotifyBuTaggedTracks, setIsDeletingSpotifyBuTaggedTracks] =
    useState(false);
  const [libraryOrganizeProgress, setLibraryOrganizeProgress] =
    useState<string | null>(null);
  const [isCreatingMusicLibraryPlaylist, setIsCreatingMusicLibraryPlaylist] =
    useState(false);
  const [musicLibraryPlaylistSyncMode, setMusicLibraryPlaylistSyncMode] =
    useState<MusicLibraryPlaylistSyncMode>("replace");
  const [musicLibraryPlaylistSyncTarget, setMusicLibraryPlaylistSyncTarget] =
    useState<MusicLibraryPlaylistSyncTarget>("navidrome");
  const [playlistAutoSyncTargets, setPlaylistAutoSyncTargets] = useState(
    defaultPlaylistAutoSyncTargets
  );
  const [isAutoSyncingMusicLibraryPlaylist, setIsAutoSyncingMusicLibraryPlaylist] =
    useState(false);
  const [isSearchingProvider, setIsSearchingProvider] = useState(false);
  const [isDownloadingProvider, setIsDownloadingProvider] = useState(false);
  const [isDownloadingBulkProvider, setIsDownloadingBulkProvider] =
    useState(false);
  const [isPreviewingBulkProvider, setIsPreviewingBulkProvider] =
    useState(false);
  const [musicLibraryStatus, setMusicLibraryStatus] =
    useState<MusicLibraryStatus | null>(null);
  const [plexSettings, setPlexSettings] = useState<PublicPlexSettings | null>(
    null
  );
  const [requestError, setRequestError] = useState<string | null>(null);
  const [downloadTrackPosition, setDownloadTrackPosition] = useState("");
  const [providerDownloadSettings, setProviderDownloadSettings] =
    useState<ProviderDownloadSettings>(defaultProviderDownloadSettings);
  const [downloadFormat, setDownloadFormat] = useState("opus");
  const [downloadQuality, setDownloadQuality] = useState<string>(
    defaultProviderDownloadSettings.opusQuality
  );
  const [providerCandidates, setProviderCandidates] = useState<
    ProviderSearchCandidate[]
  >([]);
  const [selectedProviderCandidateId, setSelectedProviderCandidateId] =
    useState("");
  const [manualProviderSourceUrl, setManualProviderSourceUrl] = useState("");
  const [isManualProviderSourceOpen, setIsManualProviderSourceOpen] =
    useState(false);
  const [downloadRightsConfirmed, setDownloadRightsConfirmed] = useState(false);
  const [downloadBulkRiskAccepted, setDownloadBulkRiskAccepted] = useState(false);
  const [providerDownloadMessage, setProviderDownloadMessage] =
    useState<string | null>(null);
  const [providerDownloadError, setProviderDownloadError] =
    useState<string | null>(null);
  const [providerDownloadStatusLabel, setProviderDownloadStatusLabel] =
    useState<string | null>(null);
  const [bulkDownloadMessage, setBulkDownloadMessage] = useState<string | null>(
    null
  );
  const [bulkDownloadProgress, setBulkDownloadProgress] =
    useState<BulkDownloadProgress | null>(null);
  const [bulkCandidatePreview, setBulkCandidatePreview] =
    useState<ProviderBulkCandidatePreview | null>(null);
  const [bulkDownloadJob, setBulkDownloadJob] =
    useState<ProviderBulkDownloadJob | null>(null);
  const [isBulkJobHistoryOpen, setIsBulkJobHistoryOpen] = useState(false);
  const [isLoadingBulkJobHistory, setIsLoadingBulkJobHistory] = useState(false);
  const [bulkJobHistory, setBulkJobHistory] =
    useState<ProviderBulkJobHistoryResponse | null>(null);
  const [bulkJobHistoryStatus, setBulkJobHistoryStatus] = useState("");
  const [bulkJobHistoryPlaylistId, setBulkJobHistoryPlaylistId] = useState("");
  const [bulkJobHistoryClearAge, setBulkJobHistoryClearAge] = useState("");
  const [bulkJobHistoryPage, setBulkJobHistoryPage] = useState(0);
  const [bulkJobHistoryDetail, setBulkJobHistoryDetail] =
    useState<ProviderBulkDownloadJob | null>(null);
  const [bulkJobHistoryMessage, setBulkJobHistoryMessage] = useState<
    string | null
  >(null);
  const [bulkJobHistoryError, setBulkJobHistoryError] = useState<string | null>(
    null
  );
  const [libraryOrganizeMessage, setLibraryOrganizeMessage] =
    useState<string | null>(null);
  const [libraryOrganizeFailures, setLibraryOrganizeFailures] = useState<
    MusicLibraryMoveFailure[]
  >([]);
  const [musicLibraryPlaylistMessage, setMusicLibraryPlaylistMessage] =
    useState<string | null>(null);
  const [musicLibraryPlaylistSkipped, setMusicLibraryPlaylistSkipped] = useState<
    MusicLibraryPlaylistSyncResponse["musicLibraryPlaylist"]["skipped"]
  >([]);

  const applyLibraryMatches = useCallback(
    (nextTracks: BackupTrack[], nextMatches: LibraryMatch[]) => {
      setLibraryMatches(nextMatches);

      if (sourceKind === "playlist" && selectedPlaylistId) {
        setPlaylistBackupStatuses((current) => ({
          ...current,
          [selectedPlaylistId]: getPlaylistBackupStatus(
            nextTracks,
            nextMatches,
            unavailableTracks.length,
            selectedPlaylist?.snapshotId
          )
        }));
      }
    },
    [
      selectedPlaylist?.snapshotId,
      selectedPlaylistId,
      sourceKind,
      unavailableTracks.length
    ]
  );

  useEffect(() => {
    // Close the header account menu and sync options popover on an outside
    // click or Escape, like a regular menu.
    const menuSelector = "details.account-menu[open], details.sync-options[open]";

    function closeMenus(except?: Element | null) {
      document.querySelectorAll<HTMLDetailsElement>(menuSelector).forEach((menu) => {
        if (menu !== except) {
          menu.open = false;
        }
      });
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target instanceof Element ? event.target : null;

      closeMenus(target?.closest("details.account-menu, details.sync-options"));
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeMenus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    bulkDownloadJobRef.current = bulkDownloadJob;
  }, [bulkDownloadJob]);

  useEffect(() => {
    selectedPlaylistIdRef.current = selectedPlaylistId;
    const nextTargets = selectedPlaylistId
      ? readPlaylistAutoSyncTargets(selectedPlaylistId)
      : defaultPlaylistAutoSyncTargets;

    playlistAutoSyncTargetsRef.current = nextTargets;
    setPlaylistAutoSyncTargets(nextTargets);
  }, [selectedPlaylistId]);

  const clearBackupWorkflowState = useCallback(() => {
    setBulkDownloadMessage(null);
    setBulkDownloadProgress(null);
    setBulkCandidatePreview(null);
    setBulkDownloadJob(null);
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
    setProviderDownloadStatusLabel(null);
    setProviderCandidates([]);
    setSelectedProviderCandidateId("");
    setManualProviderSourceUrl("");
    setIsManualProviderSourceOpen(false);
    setDownloadRightsConfirmed(false);
    setDownloadBulkRiskAccepted(false);
  }, []);

  const loadSession = useCallback(async () => {
    setIsLoadingSession(true);
    setRequestError(null);

    try {
      setSession(await fetchJson<SessionResponse>("/api/session"));
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      setIsLoadingSession(false);
    }
  }, []);

  const loadSpotifyAuthConfig = useCallback(async () => {
    try {
      setSpotifyAuthConfig(
        await fetchJson<SpotifyAuthConfigResponse>("/api/spotify/auth-config")
      );
    } catch {
      setSpotifyAuthConfig(null);
    }
  }, []);

  const loadPlaylists = useCallback(async ({ silent = false } = {}) => {
    if (playlistRefreshInFlightRef.current) {
      return;
    }

    playlistRefreshInFlightRef.current = true;

    if (!silent) {
      setIsLoadingPlaylists(true);
      setRequestError(null);
    }

    try {
      const response = await fetchJson<PlaylistResponse>("/api/spotify/playlists");
      const firstReadablePlaylist = response.playlists.find((playlist) =>
        canReadPlaylistTracks(playlist, session?.user?.id)
      );

      setPlaylists(response.playlists);
      setPlaylistMetadataBackups(response.metadataBackups ?? {});
      setPlaylistBackupStatuses(response.backupStatuses ?? {});
      setSelectedPlaylistId((current) => {
        if (
          current &&
          response.playlists.some(
            (playlist) =>
              playlist.id === current &&
              canReadPlaylistTracks(playlist, session?.user?.id)
          )
        ) {
          return current;
        }

        return firstReadablePlaylist?.id ?? null;
      });

      if (response.playlists.length && session?.user?.id && !firstReadablePlaylist) {
        setRequestError(
          "Spotify only exposes playlist tracks for playlists owned by or collaborated on by the connected Spotify user."
        );
      }
    } catch (error) {
      if (!silent) {
        setRequestError(errorMessage(error));
      }
    } finally {
      playlistRefreshInFlightRef.current = false;

      if (!silent) {
        setIsLoadingPlaylists(false);
      }
    }
  }, [session?.user?.id]);

  const loadMusicLibraryStatus = useCallback(async () => {
    try {
      setMusicLibraryStatus(
        await fetchJson<MusicLibraryStatus>("/api/music-library")
      );
    } catch {
      setMusicLibraryStatus({
        configured: false,
        exists: false,
        message: "TrackKeep could not check the Navidrome music folder.",
        readable: false,
        server: {
          configured: false,
          message: "TrackKeep could not check the Navidrome API.",
          musicLibraryUrl: "",
          state: "error"
        },
        state: "error",
        writable: false
      });
    }
  }, []);

  const loadMusicServerScanStatus = useCallback(async () => {
    try {
      setMusicServerScan(
        await fetchJson<MusicServerScanStatus>(
          "/api/music-library/navidrome-scan"
        )
      );
    } catch (error) {
      setMusicServerScan({
        configured: false,
        count: 0,
        elapsedSeconds: null,
        error: errorMessage(error),
        folderCount: 0,
        lastScan: null,
        message: "TrackKeep could not check Navidrome scan status.",
        musicLibraryUrl: "",
        running: false,
        scanType: null
      });
    }
  }, []);

  const loadPlexSettingsStatus = useCallback(async () => {
    try {
      const response = await fetchJson<PlexSettingsResponse>("/api/plex/settings");

      setPlexSettings(response.plex);
    } catch {
      setPlexSettings({
        enabled: false,
        libraries: [],
        musicLibraryKey: "",
        serverUrl: "",
        status: {
          configured: false,
          libraries: [],
          message: "TrackKeep could not check Plex settings.",
          serverUrl: "",
          state: "error"
        },
        tokenConfigured: false
      });
    }
  }, []);

  const loadProviderDownloadSettings = useCallback(async () => {
    try {
      const response = await fetchJson<ProviderDownloadSettingsResponse>(
        "/api/providers/download/settings"
      );

      setProviderDownloadSettings(response.providerDownload);
      setDownloadQuality((current) =>
        current === defaultProviderDownloadSettings.opusQuality
          ? response.providerDownload.opusQuality
          : current
      );
    } catch {
      setProviderDownloadSettings(defaultProviderDownloadSettings);
    }
  }, []);

  const applyLibraryIndexResponse = useCallback(
    (response: LibraryIndexResponse) => {
      setLibraryIndex((current) =>
        response.scan?.state === "running" ? current ?? response.index : response.index
      );
      setLibraryIndexScan(response.scan ?? null);
      setIsScanningLibrary(response.scan?.state === "running");
    },
    []
  );

  const loadLibraryIndex = useCallback(async () => {
    try {
      const response = await fetchJson<LibraryIndexResponse>(
        "/api/music-library/index"
      );
      applyLibraryIndexResponse(response);
    } catch {
      setLibraryIndex({
        stale: true,
        trackCount: 0
      });
      setLibraryIndexScan(null);
      setIsScanningLibrary(false);
    }
  }, [applyLibraryIndexResponse]);

  const loadAppInfo = useCallback(async () => {
    try {
      setAppInfo(await fetchJson<AppInfo>("/api/app-info"));
    } catch {
      setAppInfo({
        branch: "unknown",
        version: "unknown"
      });
    }
  }, []);

  const refreshLibraryMatches = useCallback(async (nextTracks = tracks) => {
    const allTracks = [...nextTracks, ...unavailableTracks];

    if (!allTracks.length) {
      applyLibraryMatches([], []);
      setUnavailableLibraryMatches([]);
      return [];
    }

    const response = await postJson<LibraryMatchesResponse>(
      "/api/music-library/matches",
      {
        tracks: allTracks
      }
    );
    const unavailableTrackPositions = new Set(
      unavailableTracks.map((track) => track.position)
    );
    const nextLibraryMatches = response.libraryMatches.filter(
      (match) => !unavailableTrackPositions.has(match.trackPosition)
    );

    applyLibraryMatches(nextTracks, nextLibraryMatches);
    setUnavailableLibraryMatches(
      response.libraryMatches.filter((match) =>
        unavailableTrackPositions.has(match.trackPosition)
      )
    );

    return nextLibraryMatches;
  }, [applyLibraryMatches, tracks, unavailableTracks]);

  const deleteLibraryTrack = useCallback(
    async (relativePath: string) => {
      const normalizedRelativePath = normalizeRelativePath(relativePath);

      if (!normalizedRelativePath || deletingLibraryTrackPath) {
        return;
      }

      if (
        !window.confirm(
          `Delete this backed-up file from the Navidrome music folder?\n\n${normalizedRelativePath}`
        )
      ) {
        return;
      }

      setDeletingLibraryTrackPath(normalizedRelativePath);
      setLibraryOrganizeMessage(null);
      setRequestError(null);

      try {
        const response = await deleteJson<LibraryTrackDeleteResponse>(
          "/api/music-library/tracks",
          {
            relativePath: normalizedRelativePath,
            tracks
          }
        );

        applyLibraryIndexResponse({
          index: response.index
        });

        if (response.libraryMatches) {
          applyLibraryMatches(tracks, response.libraryMatches);
        } else {
          await refreshLibraryMatches(tracks);
        }

        setLibraryOrganizeMessage(
          response.deleted
            ? `Deleted ${response.relativePath} from the library.`
            : `Removed stale index entry for ${response.relativePath}.`
        );
      } catch (error) {
        setRequestError(errorMessage(error));
      } finally {
        setDeletingLibraryTrackPath(null);
      }
    },
    [
      applyLibraryIndexResponse,
      applyLibraryMatches,
      deletingLibraryTrackPath,
      refreshLibraryMatches,
      tracks
    ]
  );

  const deleteSpotifyBuTaggedLibraryTracks = useCallback(async () => {
    const deleteCount = spotifyBuTaggedLibraryMatchCount(libraryMatches);

    if (!deleteCount || isDeletingSpotifyBuTaggedTracks) {
      return;
    }

    if (
      !window.confirm(
        `Delete ${numberFormatter.format(
          deleteCount
        )} TrackKeep-tagged file${
          deleteCount === 1 ? "" : "s"
        } from the Navidrome music folder?\n\nThese tracks will become missing so you can redownload them as Opus.`
      )
    ) {
      return;
    }

    setIsDeletingSpotifyBuTaggedTracks(true);
    setLibraryOrganizeMessage(null);
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
    setRequestError(null);

    try {
      const response = await deleteJson<LibraryTrackBulkDeleteResponse>(
        "/api/music-library/tracks",
        {
          deleteSpotifyBuTagged: true,
          tracks
        }
      );

      applyLibraryIndexResponse({
        index: response.index
      });
      applyLibraryMatches(tracks, response.libraryMatches);
      setLibraryOrganizeMessage(
        response.deletedCount
          ? `Deleted ${numberFormatter.format(
              response.deletedCount
            )} TrackKeep-tagged file${
              response.deletedCount === 1 ? "" : "s"
            }. Redownload the missing tracks to get Opus files.`
          : "No TrackKeep-tagged files needed deletion."
      );
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      setIsDeletingSpotifyBuTaggedTracks(false);
    }
  }, [
    applyLibraryIndexResponse,
    applyLibraryMatches,
    isDeletingSpotifyBuTaggedTracks,
    libraryMatches,
    tracks
  ]);

  const closeTrackOrganizeDialog = useCallback(() => {
    setTrackOrganizeDialog(null);
  }, []);

  const openTrackOrganizeDialog = useCallback(
    (track: BackupTrack, match: LibraryMatch) => {
      setTrackOrganizeDialog({
        match,
        track
      });
    },
    []
  );

  const updateTrackOrganizeIgnore = useCallback(
    async (track: BackupTrack, action: "clear" | "ignore") => {
      setOrganizeIgnoreTrackPositions((current) =>
        current.includes(track.position) ? current : [...current, track.position]
      );
      setRequestError(null);
      setLibraryOrganizeMessage(null);

      try {
        const response =
          action === "ignore"
            ? await postJson<LibraryOrganizeIgnoreResponse>(
                "/api/music-library/organize-ignore",
                {
                  track,
                  tracks
                }
              )
            : await deleteJson<LibraryOrganizeIgnoreResponse>(
                "/api/music-library/organize-ignore",
                {
                  track,
                  tracks
                }
              );

        setLibraryIndex(response.index);
        applyLibraryMatches(tracks, response.libraryMatches);
        setLibraryOrganizeMessage(
          action === "ignore"
            ? `Manually organized ${track.name} at ${
                response.relativePath ?? "the current location"
              }.`
            : `Removed manual organization for ${track.name}.`
        );
        closeTrackOrganizeDialog();
      } catch (error) {
        setRequestError(errorMessage(error));
      } finally {
        setOrganizeIgnoreTrackPositions((current) =>
          current.filter((position) => position !== track.position)
        );
      }
    },
    [applyLibraryMatches, closeTrackOrganizeDialog, tracks]
  );

  const markDownloadedTrackInLibrary = useCallback(
    (track: BackupTrack, relativePath: string) => {
      const normalizedRelativePath = normalizeRelativePath(relativePath);
      const relativeDirectory = relativeDirectoryFromPath(normalizedRelativePath);
      const fileName = fileNameFromPath(normalizedRelativePath);

      setLibraryMatches((currentMatches) => {
        const existingMatch = currentMatches.find(
          (match) => match.trackPosition === track.position
        );
        const expectedFolder =
          existingMatch?.expectedFolder || relativeDirectory;
        const needsMove = Boolean(
          expectedFolder && relativeDirectory !== expectedFolder
        );
        const nextMatch = {
          exists: true,
          expectedFolder,
          matchedBy: "metadata",
          matchedTrack: {
            album: track.album,
            albumArtist: track.albumArtist,
            artist: track.artists[0],
            artists: track.artists,
            durationMs: track.durationMs,
            fileName,
            isrc: track.isrc,
            relativeDirectory,
            relativePath: normalizedRelativePath,
            title: track.name
          },
          needsMove,
          recommendedRelativePath:
            needsMove && expectedFolder
              ? `${expectedFolder}/${fileName}`
              : undefined,
          trackId: track.id,
          trackPosition: track.position
        } satisfies LibraryMatch;
        const nextMatches = currentMatches.some(
          (match) => match.trackPosition === track.position
        )
          ? currentMatches.map((match) =>
              match.trackPosition === track.position ? nextMatch : match
            )
          : [...currentMatches, nextMatch];

        return nextMatches.sort(
          (left, right) => left.trackPosition - right.trackPosition
        );
      });
    },
    []
  );

  const scanMusicLibrary = useCallback(async () => {
    setIsScanningLibrary(true);
    setRequestError(null);
    let scanStarted = false;

    try {
      const response = await postJson<LibraryIndexResponse>(
        "/api/music-library/index",
        {}
      );
      applyLibraryIndexResponse(response);
      scanStarted = response.scan?.state === "running";

      if (!scanStarted) {
        await refreshLibraryMatches();
      }
    } catch (error) {
      if (isGatewayTimeoutError(error)) {
        const index = libraryIndex ?? {
          stale: true,
          trackCount: 0
        };

        scanStarted = true;
        applyLibraryIndexResponse({
          index,
          scan: {
            index,
            startedAt: new Date().toISOString(),
            state: "running"
          }
        });
        return;
      }

      setRequestError(errorMessage(error));
    } finally {
      if (!scanStarted) {
        setIsScanningLibrary(false);
      }
    }
  }, [
    applyLibraryIndexResponse,
    libraryIndex,
    refreshLibraryMatches
  ]);

  const startMusicServerScanAction = useCallback(
    async (mode: MusicServerScanMode) => {
      setMusicServerScanBusy(mode);
      setRequestError(null);

      try {
        const status = await postJson<MusicServerScanStatus>(
          "/api/music-library/navidrome-scan",
          {
            fullScan: mode === "full"
          }
        );

        setMusicServerScan(status);
        void loadMusicLibraryStatus();
      } catch (error) {
        setRequestError(errorMessage(error));
      } finally {
        setMusicServerScanBusy(null);
      }
    },
    [loadMusicLibraryStatus]
  );

  const organizeLibraryMatches = useCallback(async (
    requestedTrackPositions?: number[]
  ) => {
    if (!tracks.length) {
      return;
    }

    const requestedPositions = requestedTrackPositions?.length
      ? new Set(requestedTrackPositions)
      : null;

    if (requestedPositions) {
      setOrganizingTrackPositions([...requestedPositions]);
    } else {
      setIsOrganizingLibrary(true);
    }
    setLibraryOrganizeMessage(null);
    setLibraryOrganizeFailures([]);
    setLibraryOrganizeProgress(null);
    setRequestError(null);

    try {
      const attemptedTrackPositions = new Set<number>();
      let latestLibraryMatches = libraryMatches;
      const moveFailures: MusicLibraryMoveFailure[] = [];
      let totalAlreadyTaggedCount = 0;
      let totalMovedCount = 0;
      let totalSkippedCount = 0;
      let totalTaggedCount = 0;
      const initialMoveCount = latestLibraryMatches.filter(
        (match) =>
          match.needsMove &&
          (!requestedPositions || requestedPositions.has(match.trackPosition))
      ).length;

      if (!initialMoveCount) {
        latestLibraryMatches = await refreshLibraryMatches(tracks);
        setLibraryOrganizeMessage("No files need organization.");
        return;
      }

      while (true) {
        const batchTrackPositions = latestLibraryMatches
          .filter(
            (match) =>
              match.needsMove &&
              !attemptedTrackPositions.has(match.trackPosition) &&
              (!requestedPositions ||
                requestedPositions.has(match.trackPosition))
          )
          .slice(0, libraryOrganizeBatchSize)
          .map((match) => match.trackPosition);

        if (!batchTrackPositions.length) {
          break;
        }

        for (const trackPosition of batchTrackPositions) {
          attemptedTrackPositions.add(trackPosition);
        }

        setLibraryOrganizeProgress(
          `${numberFormatter.format(
            Math.min(attemptedTrackPositions.size, initialMoveCount)
          )}/${numberFormatter.format(initialMoveCount)}`
        );

        const response = await postJson<LibraryOrganizeResponse>(
          "/api/music-library/organize",
          {
            maxMoves: libraryOrganizeBatchSize,
            trackPositions: batchTrackPositions,
            tracks
          }
        );

        totalAlreadyTaggedCount += response.alreadyTaggedCount ?? 0;
        totalMovedCount += response.movedCount;
        totalSkippedCount += response.skippedCount;
        totalTaggedCount += response.taggedCount ?? 0;
        moveFailures.push(...(response.moveFailures ?? []));
        latestLibraryMatches = response.libraryMatches;
        setLibraryIndex(response.index);
        applyLibraryMatches(tracks, response.libraryMatches);
      }

      latestLibraryMatches = await refreshLibraryMatches(tracks);

      if (totalMovedCount || totalSkippedCount) {
        const remainingMoveCount = latestLibraryMatches.filter(
          (match) =>
            match.needsMove &&
            (!requestedPositions || requestedPositions.has(match.trackPosition))
        ).length;
        setLibraryOrganizeMessage(
          `Organized ${numberFormatter.format(totalMovedCount)} files${
            totalTaggedCount || totalAlreadyTaggedCount
              ? `; wrote TrackKeep tags to ${numberFormatter.format(
                  totalTaggedCount
                )}, ${numberFormatter.format(
                  totalAlreadyTaggedCount
                )} already tagged`
              : ""
          }${
            totalSkippedCount
              ? `; ${numberFormatter.format(
                  totalSkippedCount
                )} could not be tagged or moved`
              : ""
          }${
            remainingMoveCount
              ? `; ${numberFormatter.format(
                  remainingMoveCount
                )} still need organization`
              : ""
          }.`
        );
        setLibraryOrganizeFailures(moveFailures.slice(0, 5));
      }
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      if (requestedPositions) {
        setOrganizingTrackPositions([]);
      } else {
        setIsOrganizingLibrary(false);
      }
      setLibraryOrganizeProgress(null);
    }
  }, [applyLibraryMatches, libraryMatches, refreshLibraryMatches, tracks]);

  const autoOrganizeDialogTrack = useCallback(async () => {
    const dialog = trackOrganizeDialog;

    if (!dialog) {
      return;
    }

    closeTrackOrganizeDialog();
    await organizeLibraryMatches([dialog.track.position]);
  }, [closeTrackOrganizeDialog, organizeLibraryMatches, trackOrganizeDialog]);

  const createMusicLibraryPlaylist = useCallback(async () => {
    if (!selectedPlaylistId) {
      return;
    }

    setIsCreatingMusicLibraryPlaylist(true);
    setMusicLibraryPlaylistMessage(null);
    setMusicLibraryPlaylistSkipped([]);
    setRequestError(null);

    try {
      const response = await postJson<MusicLibraryPlaylistSyncResponse>(
        `/api/spotify/playlists/${selectedPlaylistId}/music-library`,
        {
          mode: musicLibraryPlaylistSyncMode,
          target: musicLibraryPlaylistSyncTarget
        }
      );
      const result = response.musicLibraryPlaylist;
      const targetName =
        result.targetName ??
        playlistSyncTargetLabel(musicLibraryPlaylistSyncTarget);
      const action =
        result.mode === "append" && result.updated
          ? `Appended ${numberFormatter.format(result.appendedCount ?? 0)} tracks to`
          : result.mode === "fullsync" && result.updated
            ? "Full synced"
          : result.updated
            ? "Replaced"
            : "Created";
      const fullSyncDetails =
        result.mode === "fullsync" && result.updated
          ? [
              result.removedCount
                ? `removed ${numberFormatter.format(result.removedCount)} stale tracks`
                : "",
              result.addedCount
                ? `added ${numberFormatter.format(result.addedCount)} missing tracks`
                : ""
            ]
              .filter(Boolean)
              .join("; ")
          : "";
      const skipped = result.skippedCount
        ? ` ${numberFormatter.format(result.skippedCount)} unmatched tracks were skipped.`
        : "";
      const artworkDetails =
        result.artworkUpdated === true
          ? " Artwork synced."
          : result.artworkError
            ? ` Artwork could not be synced: ${result.artworkError}`
            : "";

      setMusicLibraryPlaylistMessage(
        `${action} ${targetName} playlist "${result.name}" with ${numberFormatter.format(
          result.songCount
        )} tracks.${fullSyncDetails ? ` ${fullSyncDetails}.` : ""}${skipped}${artworkDetails}`
      );
      setMusicLibraryPlaylistSkipped(result.skipped);
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      setIsCreatingMusicLibraryPlaylist(false);
    }
  }, [
    musicLibraryPlaylistSyncMode,
    musicLibraryPlaylistSyncTarget,
    selectedPlaylistId
  ]);

  const syncMusicLibraryPlaylistAutomatically = useCallback(
    async ({
      playlistId,
      target,
      trackPositions
    }: {
      playlistId: string;
      target: MusicLibraryPlaylistSyncTarget;
      trackPositions: Set<number>;
    }) => {
      if (target === "navidrome") {
        await postJson<MusicServerScanStatus>(
          "/api/music-library/navidrome-scan",
          { fullScan: false }
        ).catch(() => null);
      }

      let lastError: unknown = new Error(
        `${playlistSyncTargetLabel(target)} has not indexed the new track yet.`
      );

      for (let attempt = 0; attempt < playlistAutoSyncMaxAttempts; attempt += 1) {
        try {
          const response = await postJson<MusicLibraryPlaylistSyncResponse>(
            `/api/spotify/playlists/${playlistId}/music-library`,
            {
              mode: "append",
              target,
              ...(attempt > 0
                ? { trackPositions: [...trackPositions] }
                : {})
            }
          );
          const skippedPositions = new Set(
            response.musicLibraryPlaylist.skipped.map(
              (skippedTrack) => skippedTrack.trackPosition
            )
          );
          const unresolvedNewTrack = [...trackPositions].some((trackPosition) =>
            skippedPositions.has(trackPosition)
          );

          if (!unresolvedNewTrack) {
            return response;
          }

          lastError = new Error(
            `${playlistSyncTargetLabel(target)} is still indexing the new backup.`
          );
        } catch (error) {
          lastError = error;
        }

        if (attempt < playlistAutoSyncMaxAttempts - 1) {
          await wait(playlistAutoSyncRetryDelayMs);
        }
      }

      throw lastError;
    },
    []
  );

  const drainPlaylistAutoSyncQueue = useCallback(async () => {
    if (playlistAutoSyncRunningRef.current) {
      return;
    }

    playlistAutoSyncRunningRef.current = true;
    setIsAutoSyncingMusicLibraryPlaylist(true);
    setMusicLibraryPlaylistMessage(null);
    setMusicLibraryPlaylistSkipped([]);

    try {
      while (playlistAutoSyncQueueRef.current.size) {
        const queuedJobs = [...playlistAutoSyncQueueRef.current.values()];
        playlistAutoSyncQueueRef.current.clear();

        await Promise.all(
          queuedJobs.map(async (job) => {
            try {
              const response = await syncMusicLibraryPlaylistAutomatically(job);
              const result = response.musicLibraryPlaylist;
              const appendedCount = result.appendedCount ?? 0;
              const resultMessage = appendedCount
                ? `Auto Sync added ${numberFormatter.format(
                    appendedCount
                  )} track${appendedCount === 1 ? "" : "s"} to the ${
                    result.targetName
                  } playlist "${result.name}".`
                : `Auto Sync confirmed the ${result.targetName} playlist "${result.name}" is up to date.`;

              if (selectedPlaylistIdRef.current === job.playlistId) {
                setMusicLibraryPlaylistMessage((current) =>
                  current ? `${current} ${resultMessage}` : resultMessage
                );
              }
            } catch (error) {
              if (selectedPlaylistIdRef.current === job.playlistId) {
                setRequestError(
                  `${playlistSyncTargetLabel(job.target)} Auto Sync could not add the new backup: ${errorMessage(
                    error
                  )}`
                );
              }
            }
          })
        );
      }
    } finally {
      playlistAutoSyncRunningRef.current = false;
      setIsAutoSyncingMusicLibraryPlaylist(false);
    }
  }, [syncMusicLibraryPlaylistAutomatically]);

  const queuePlaylistAutoSync = useCallback(
    (trackPositions: number[], requestedPlaylistId?: string | null) => {
      const playlistId = requestedPlaylistId ?? selectedPlaylistIdRef.current;
      const uniqueTrackPositions = trackPositions.filter(Number.isFinite);

      if (!playlistId || !uniqueTrackPositions.length) {
        return;
      }

      const autoSyncTargets =
        playlistId === selectedPlaylistIdRef.current
          ? playlistAutoSyncTargetsRef.current
          : readPlaylistAutoSyncTargets(playlistId);
      let queuedAutoSync = false;

      for (const target of ["navidrome", "plex"] as const) {
        if (!autoSyncTargets[target]) {
          continue;
        }

        const queueKey = `${playlistId}:${target}`;
        const queuedJob = playlistAutoSyncQueueRef.current.get(queueKey) ?? {
          playlistId,
          target,
          trackPositions: new Set<number>()
        };

        for (const trackPosition of uniqueTrackPositions) {
          queuedJob.trackPositions.add(trackPosition);
        }

        playlistAutoSyncQueueRef.current.set(queueKey, queuedJob);
        queuedAutoSync = true;
      }

      if (queuedAutoSync) {
        void drainPlaylistAutoSyncQueue();
      }
    },
    [drainPlaylistAutoSyncQueue]
  );

  const updatePlaylistAutoSync = useCallback(
    (enabled: boolean) => {
      if (!selectedPlaylistId) {
        return;
      }

      const nextTargets = {
        ...playlistAutoSyncTargetsRef.current,
        [musicLibraryPlaylistSyncTarget]: enabled
      };

      playlistAutoSyncTargetsRef.current = nextTargets;
      setPlaylistAutoSyncTargets(nextTargets);
      writePlaylistAutoSyncTarget(
        selectedPlaylistId,
        musicLibraryPlaylistSyncTarget,
        enabled
      );
    },
    [musicLibraryPlaylistSyncTarget, selectedPlaylistId]
  );

  const searchProviderTrack = useCallback(async (track: BackupTrack) => {
    setDownloadTrackPosition(String(track.position));
    setProviderCandidates([]);
    setSelectedProviderCandidateId("");
    setProviderDownloadMessage(null);
    setProviderDownloadStatusLabel(null);
    setRequestError(null);
    setManualProviderSourceUrl("");
    setIsManualProviderSourceOpen(false);

    if (isUnresolvedSpotifyLocalTrack(track)) {
      setIsSearchingProvider(false);
      setProviderDownloadError(spotifyLocalRepairMessage(track));
      return;
    }

    setIsSearchingProvider(true);
    setProviderDownloadError(null);

    try {
      const response = await postJson<ProviderSearchResponse>(
        "/api/providers/search",
        {
          limit: singleTrackProviderSearchLimit,
          providerIds: providerSearchOrder,
          track
        }
      );

      setProviderCandidates(response.search.candidates);
      setSelectedProviderCandidateId(response.search.candidates[0]?.id ?? "");
      setProviderDownloadMessage(
        response.search.candidates.length
          ? `Found ${response.search.candidates.length} candidate sources.`
          : response.search.errors.length
            ? response.search.errors
                .map((error) => `${providerDisplayName(error.providerId)}: ${error.error}`)
                .join(" ")
            : "No provider candidates found."
      );
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      setIsSearchingProvider(false);
    }
  }, []);

  const scrollToMissingBackupActions = useCallback(() => {
    setIsBackupWorkflowExpanded(true);

    window.requestAnimationFrame(() => {
      const actionsElement = missingBackupActionsRef.current;

      if (!actionsElement) {
        return;
      }

      actionsElement.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
      actionsElement.focus({
        preventScroll: true
      });
    });
  }, []);

  const openMissingBackupActions = useCallback(
    async (track: BackupTrack) => {
      scrollToMissingBackupActions();
      await searchProviderTrack(track);
    },
    [scrollToMissingBackupActions, searchProviderTrack]
  );

  const searchSelectedProviderTrack = useCallback(async () => {
    const selectedTrack = tracks.find(
      (track) => String(track.position) === downloadTrackPosition
    );

    if (!selectedTrack) {
      setRequestError("Choose a track before searching providers.");
      return;
    }

    if (isUnresolvedSpotifyLocalTrack(selectedTrack)) {
      setProviderDownloadError(spotifyLocalRepairMessage(selectedTrack));
      return;
    }

    await searchProviderTrack(selectedTrack);
  }, [
    downloadTrackPosition,
    searchProviderTrack,
    tracks
  ]);

  const toggleManualProviderSource = useCallback(() => {
    const nextIsOpen = !isManualProviderSourceOpen;

    setIsManualProviderSourceOpen(nextIsOpen);

    if (!nextIsOpen) {
      setManualProviderSourceUrl("");
    }

    setDownloadRightsConfirmed(false);
    setDownloadBulkRiskAccepted(false);
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
  }, [isManualProviderSourceOpen]);

  const downloadSelectedProviderCandidate = useCallback(async () => {
    const selectedTrack = tracks.find(
      (track) => String(track.position) === downloadTrackPosition
    );
    const selectedCandidate = providerCandidates.find(
      (candidate) => candidate.id === selectedProviderCandidateId
    );
    const manualSourceUrl = manualProviderSourceUrl.trim();
    const manualSource = manualSourceUrl
      ? providerSourceFromUrl(manualSourceUrl)
      : null;
    const downloadSource = isManualProviderSourceOpen
      ? manualSource
      : selectedCandidate?.url
        ? {
            providerId: selectedCandidate.providerId,
            sourceUrl: selectedCandidate.url
          }
        : null;

    if (!selectedTrack) {
      setRequestError("Choose a track before downloading.");
      return;
    }

    if (isUnresolvedSpotifyLocalTrack(selectedTrack)) {
      setRequestError(spotifyLocalRepairMessage(selectedTrack));
      return;
    }

    if (isManualProviderSourceOpen && !manualSourceUrl) {
      setRequestError("Enter a manual source URL before downloading.");
      return;
    }

    if (manualSourceUrl && !manualSource) {
      setRequestError("Enter a YouTube or JioSaavn HTTPS source URL.");
      return;
    }

    if (!downloadSource?.sourceUrl) {
      setRequestError(
        "Choose a provider search result or enter a manual source URL before downloading."
      );
      return;
    }

    setIsDownloadingProvider(true);
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
    setProviderDownloadStatusLabel("Starting download job");
    setRequestError(null);

    try {
      const response = await postJson<ProviderDownloadResponse>(
        "/api/providers/download",
        {
          bulkRiskAccepted: downloadBulkRiskAccepted,
          fallbackSources: isManualProviderSourceOpen
            ? []
            : buildProviderFallbackSources(
                providerCandidates,
                downloadSource.sourceUrl
              ),
          fallbackFormat: providerDownloadSettings.fallbackFormat,
          fallbackQuality: providerDownloadSettings.mp3FallbackQuality,
          format: downloadFormat,
          providerId: downloadSource.providerId,
          quality: downloadQuality,
          rightsConfirmed: downloadRightsConfirmed,
          selectedReason: isManualProviderSourceOpen
            ? `User entered a manual ${providerDisplayName(
                downloadSource.providerId
              )} source URL`
            : `User reviewed TrackKeep provider search result (${
                selectedCandidate?.title ?? downloadSource.sourceUrl
              })`,
          sourceUrl: downloadSource.sourceUrl,
          track: selectedTrack
        }
      );
      const download = await waitForProviderDownload(response, (job) => {
        setProviderDownloadStatusLabel(providerDownloadJobLabel(job));
      });
      const location =
        download.relativePath ?? download.destinationPath;
      const downloadMessage = `Downloaded ${selectedTrack.name} to ${location}`;

      if (download.libraryIndex) {
        setLibraryIndex(download.libraryIndex);
      }

      if (download.relativePath) {
        markDownloadedTrackInLibrary(selectedTrack, download.relativePath);
      }

      setProviderDownloadMessage(downloadMessage);
      setProviderDownloadError(null);
      setProviderDownloadStatusLabel(null);
      setProviderCandidates([]);
      setSelectedProviderCandidateId("");
      setManualProviderSourceUrl("");
      setIsManualProviderSourceOpen(false);

      try {
        await refreshLibraryMatches();
      } catch (error) {
        setProviderDownloadMessage(
          `${downloadMessage}. TrackKeep could not refresh the match table automatically (${errorMessage(
            error
          )}). The file is already in the library folder; run Library Index after the server settles.`
        );
      }

      queuePlaylistAutoSync([selectedTrack.position], selectedPlaylistId);
    } catch (error) {
      setProviderDownloadMessage(null);
      setProviderDownloadError(errorMessage(error));
    } finally {
      setIsDownloadingProvider(false);
      setProviderDownloadStatusLabel(null);
    }
  }, [
    downloadBulkRiskAccepted,
    downloadFormat,
    downloadQuality,
    downloadRightsConfirmed,
    downloadTrackPosition,
    isManualProviderSourceOpen,
    manualProviderSourceUrl,
    markDownloadedTrackInLibrary,
    providerCandidates,
    providerDownloadSettings,
    queuePlaylistAutoSync,
    refreshLibraryMatches,
    selectedProviderCandidateId,
    selectedPlaylistId,
    tracks
  ]);

  const resolveCatalogSource = useCallback(async () => {
    const trimmedInput = lookupInput.trim();

    if (sourceKind === "playlist" || !trimmedInput) {
      return;
    }

    setIsResolvingSource(true);
    setRequestError(null);

    try {
      const response = await fetchJson<ResolveResponse>(
        `/api/spotify/resolve?type=${sourceKind}&input=${encodeURIComponent(
          trimmedInput
        )}`
      );
      setResolvedSource(response.source);
      setTracks(response.tracks);
      setUnavailableTracks([]);
      setUnavailableLibraryMatches([]);
      setFolderPlans(response.folderPlans);
      setIsFolderPlanSectionExpanded(false);
      setShowAllFolderPlans(false);
      setLibraryMatches(response.libraryMatches);
    } catch (error) {
      setRequestError(errorMessage(error));
    } finally {
      setIsResolvingSource(false);
    }
  }, [lookupInput, sourceKind]);

  const changeSourceKind = useCallback((nextSourceKind: SourceKind) => {
    setSourceKind(nextSourceKind);
    setLibraryOrganizeMessage(null);
    clearBackupWorkflowState();
    setRequestError(null);
    setMusicLibraryPlaylistMessage(null);
    setMusicLibraryPlaylistSkipped([]);
    setResolvedSource(null);
    setTracks([]);
    setUnavailableTracks([]);
    setUnavailableLibraryMatches([]);
    setFolderPlans([]);
    setIsFolderPlanSectionExpanded(false);
    setShowAllFolderPlans(false);
    setLibraryMatches([]);
    setSelectedPlaylist(null);
    setSelectedMetadataBackup(null);
  }, [clearBackupWorkflowState]);

  const selectPlaylist = useCallback(
    (playlistId: string) => {
      if (playlistId !== selectedPlaylistId) {
        setLibraryOrganizeMessage(null);
        setMusicLibraryPlaylistMessage(null);
        setMusicLibraryPlaylistSkipped([]);
        clearBackupWorkflowState();
        setRequestError(null);
        setSelectedPlaylist(null);
        setTracks([]);
        setUnavailableTracks([]);
        setUnavailableLibraryMatches([]);
        setFolderPlans([]);
        setIsFolderPlanSectionExpanded(false);
        setShowAllFolderPlans(false);
        setLibraryMatches([]);
        setSelectedMetadataBackup(null);
      }

      setSelectedPlaylistId(playlistId);
    },
    [clearBackupWorkflowState, selectedPlaylistId]
  );

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");

    if (error) {
      setAuthError(spotifyAuthErrorMessage(error));
      window.history.replaceState({}, "", "/");
    }

    void loadAppInfo();

    async function loadAuthenticatedStartupData() {
      try {
        const appSession = await fetchJson<AppAuthStatus>("/api/app-auth/session");

        if (cancelled) {
          return;
        }

        if (!appSession.authenticated) {
          redirectToLogin();
          return;
        }

        setAppAuthMode(
          appSession.authMode === "external" ? "external" : "internal"
        );
        setUsingDefaultCredentials(
          appSession.authMode !== "external" && Boolean(appSession.defaultCredentials)
        );
      } catch {
        if (!cancelled) {
          redirectToLogin();
        }
        return;
      }

      if (cancelled) {
        return;
      }

      void loadSpotifyAuthConfig();
      void loadLibraryIndex();
      void loadSession();
      void loadMusicLibraryStatus();
      void loadMusicServerScanStatus();
      void loadPlexSettingsStatus();
      void loadProviderDownloadSettings();
    }

    void loadAuthenticatedStartupData();

    return () => {
      cancelled = true;
    };
  }, [
    loadAppInfo,
    loadLibraryIndex,
    loadMusicLibraryStatus,
    loadMusicServerScanStatus,
    loadPlexSettingsStatus,
    loadProviderDownloadSettings,
    loadSession,
    loadSpotifyAuthConfig
  ]);

  useEffect(() => {
    if (libraryIndexScan?.state !== "running") {
      return;
    }

    let cancelled = false;

    async function pollLibraryIndexScan() {
      try {
        const response = await fetchJson<LibraryIndexResponse>(
          "/api/music-library/index"
        );

        if (cancelled) {
          return;
        }

        applyLibraryIndexResponse(response);

        if (response.scan?.state === "succeeded") {
          await refreshLibraryMatches();
          return;
        }

        if (response.scan?.state === "failed") {
          setRequestError(
            response.scan.error ?? "TrackKeep could not scan the Navidrome folder."
          );
        }
      } catch (error) {
        if (!cancelled) {
          if (isGatewayTimeoutError(error)) {
            setIsScanningLibrary(true);
            return;
          }

          setRequestError(errorMessage(error));
          setLibraryIndexScan(null);
          setIsScanningLibrary(false);
        }
      }
    }

    const intervalId = window.setInterval(() => {
      void pollLibraryIndexScan();
    }, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    applyLibraryIndexResponse,
    libraryIndexScan?.state,
    refreshLibraryMatches
  ]);

  useEffect(() => {
    if (!musicServerScan?.running) {
      return;
    }

    let cancelled = false;

    async function pollMusicServerScan() {
      try {
        const status = await fetchJson<MusicServerScanStatus>(
          "/api/music-library/navidrome-scan"
        );

        if (cancelled) {
          return;
        }

        setMusicServerScan(status);

        if (!status.running) {
          void loadMusicLibraryStatus();
        }
      } catch (error) {
        if (!cancelled) {
          setRequestError(errorMessage(error));
          setMusicServerScan((current) =>
            current
              ? {
                  ...current,
                  error: errorMessage(error),
                  message: "TrackKeep could not refresh Navidrome scan status.",
                  running: false
                }
              : current
          );
        }
      }
    }

    const intervalId = window.setInterval(() => {
      void pollMusicServerScan();
    }, 3000);

    void pollMusicServerScan();

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [loadMusicLibraryStatus, musicServerScan?.running]);

  useEffect(() => {
    if (session?.authenticated && sourceKind === "playlist") {
      void loadPlaylists();

      const refreshPlaylistStatuses = () => {
        void loadPlaylists({ silent: true });
      };
      const intervalId = window.setInterval(
        refreshPlaylistStatuses,
        playlistStatusRefreshIntervalMs
      );

      window.addEventListener("focus", refreshPlaylistStatuses);

      return () => {
        window.clearInterval(intervalId);
        window.removeEventListener("focus", refreshPlaylistStatuses);
      };
    }
  }, [loadPlaylists, session?.authenticated, sourceKind]);

  const selectedPlaylistCatalogSnapshotId = playlists.find(
    (playlist) => playlist.id === selectedPlaylistId
  )?.snapshotId;

  const canSortSelectedPlaylist = Boolean(
    !isLoadingTracks &&
      selectedPlaylist &&
      selectedPlaylist.id === selectedPlaylistId &&
      (selectedPlaylist.collaborative ||
        (session?.user?.id && selectedPlaylist.ownerId === session.user.id))
  );
  // Unavailable tracks still hold a position on Spotify, so the preview sorts
  // the same full list the server will.
  const sortableSelectedPlaylistTracks = useMemo(
    () =>
      [...tracks, ...unavailableTracks].sort(
        (left, right) => left.position - right.position
      ),
    [tracks, unavailableTracks]
  );
  // A new snapshot id makes the catalog entry differ, which reloads the
  // playlist's tracks in their new order.
  const handlePlaylistSorted = useCallback(
    (snapshotId?: string) => {
      if (!selectedPlaylistId) {
        return;
      }

      setPlaylists((current) =>
        current.map((playlist) =>
          playlist.id === selectedPlaylistId
            ? {
                ...playlist,
                snapshotId: snapshotId ?? `${playlist.snapshotId ?? ""}:sorted:${Date.now()}`
              }
            : playlist
        )
      );
    },
    [selectedPlaylistId]
  );

  useEffect(() => {
    if (sourceKind !== "playlist") {
      return;
    }

    if (!selectedPlaylistId) {
      setSelectedPlaylist(null);
      setSelectedMetadataBackup(null);
      setTracks([]);
      setUnavailableTracks([]);
      setUnavailableLibraryMatches([]);
      setFolderPlans([]);
      setIsFolderPlanSectionExpanded(false);
      setShowAllFolderPlans(false);
      setLibraryMatches([]);
      setMusicLibraryPlaylistMessage(null);
      setMusicLibraryPlaylistSkipped([]);
      clearBackupWorkflowState();
      return;
    }

    let cancelled = false;
    const playlistId = selectedPlaylistId;

    async function loadTracks() {
      setIsLoadingTracks(true);
      setLibraryOrganizeMessage(null);
      setMusicLibraryPlaylistMessage(null);
      setMusicLibraryPlaylistSkipped([]);
      clearBackupWorkflowState();
      setRequestError(null);
      setSelectedPlaylist(null);
      setSelectedMetadataBackup(null);
      setTracks([]);
      setUnavailableTracks([]);
      setUnavailableLibraryMatches([]);
      setFolderPlans([]);
      setIsFolderPlanSectionExpanded(false);
      setShowAllFolderPlans(false);
      setLibraryMatches([]);

      try {
        const response = await fetchJson<TracksResponse>(
          `/api/spotify/playlists/${playlistId}/tracks`
        );

        if (!cancelled) {
          setSelectedPlaylist(response.playlist);
          setTracks(response.tracks);
          setUnavailableTracks(response.unavailableTracks ?? []);
          setUnavailableLibraryMatches(
            response.unavailableLibraryMatches ?? []
          );
          setFolderPlans(response.folderPlans);
          setLibraryMatches(response.libraryMatches);
          setSelectedMetadataBackup(response.metadataBackup ?? null);
          if (response.metadataBackup) {
            setPlaylistMetadataBackups((current) => ({
              ...current,
              [playlistId]: response.metadataBackup as PlaylistMetadataBackup
            }));
          }
          setPlaylistBackupStatuses((current) => ({
            ...current,
            [playlistId]: getPlaylistBackupStatus(
              response.tracks,
              response.libraryMatches,
              response.unavailableTracks?.length ?? 0,
              response.playlist.snapshotId
            )
          }));
        }
      } catch (error) {
        if (!cancelled) {
          setRequestError(errorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsLoadingTracks(false);
        }
      }
    }

    void loadTracks();

    return () => {
      cancelled = true;
    };
  }, [
    clearBackupWorkflowState,
    selectedPlaylistCatalogSnapshotId,
    selectedPlaylistId,
    sourceKind
  ]);

  useEffect(() => {
    if (
      sourceKind !== "playlist" ||
      !selectedPlaylistId ||
      (!tracks.length && !unavailableTracks.length)
    ) {
      return;
    }

    const nextStatus = getPlaylistBackupStatus(
      tracks,
      libraryMatches,
      unavailableTracks.length,
      selectedPlaylist?.snapshotId
    );

    setPlaylistBackupStatuses((current) => {
      const currentStatus = current[selectedPlaylistId];

      if (
        currentStatus?.backedUp === nextStatus.backedUp &&
        currentStatus.missingTrackCount === nextStatus.missingTrackCount &&
        currentStatus.snapshotId === nextStatus.snapshotId &&
        currentStatus.trackCount === nextStatus.trackCount &&
        currentStatus.unavailableTrackCount === nextStatus.unavailableTrackCount
      ) {
        return current;
      }

      return {
        ...current,
        [selectedPlaylistId]: nextStatus
      };
    });
  }, [
    libraryMatches,
    selectedPlaylist?.snapshotId,
    selectedPlaylistId,
    sourceKind,
    tracks,
    unavailableTracks.length
  ]);

  const filteredPlaylists = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return playlists;
    }

    return playlists.filter((playlist) =>
      [playlist.name, playlist.owner]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [playlists, query]);

  const totalTracks = useMemo(
    () => playlists.reduce((total, playlist) => total + playlist.tracksTotal, 0),
    [playlists]
  );

  const isConnected = Boolean(session?.authenticated);
  const externalAuthEnabled = appAuthMode === "external";
  const userInitial = session?.user?.displayName?.charAt(0).toUpperCase() ?? "S";
  const spotifyLoginHref = useMemo(
    () => spotifyAuthUrl(spotifyAuthConfig?.appBaseUrl, "/api/auth/login"),
    [spotifyAuthConfig?.appBaseUrl]
  );
  const spotifyConnectDisabled =
    session?.spotifyClientConfigured === false || !spotifyAuthConfig;
  const musicLibraryReady = musicLibraryStatus?.state === "ready";
  const musicServerApiReady =
    musicLibraryStatus?.server.state === "ready" ||
    musicLibraryStatus?.server.state === "scan_requested";
  const plexPlaylistSyncReady = plexSettings?.status.state === "ready";
  const selectedPlaylistSyncTargetReady =
    musicLibraryPlaylistSyncTarget === "plex"
      ? plexPlaylistSyncReady
      : musicServerApiReady;
  const selectedPlaylistSyncTargetStatus =
    musicLibraryPlaylistSyncTarget === "plex"
      ? plexSettings?.status.message ?? "Check Plex settings"
      : musicLibraryStatus?.server.message ??
        "Connect Navidrome API credentials to create playlists";
  const musicLibraryStatusLabel = musicLibraryStatus
    ? musicLibraryStatusMessage(musicLibraryStatus)
    : "Checking library target";
  const musicServerStatusLabel = musicLibraryStatus?.server.message;
  const musicServerScanRunning = Boolean(musicServerScan?.running);
  const musicServerScanControlsDisabled =
    musicServerScanBusy !== null ||
    musicServerScanRunning ||
    !musicServerApiReady;
  const musicServerScanLabel =
    musicServerScan?.message ??
    musicLibraryStatus?.server.message ??
    "Checking Navidrome scan status";
  const isBackupWorkflowPinnedOpen =
    isSearchingProvider ||
    isDownloadingProvider ||
    isPreviewingBulkProvider ||
    isDownloadingBulkProvider;
  const isBackupWorkflowOpen =
    isBackupWorkflowExpanded || isBackupWorkflowPinnedOpen;
  const musicServerScanDetailRows = musicServerScan
    ? musicServerScanDetails(musicServerScan)
    : [];
  const musicServerScanProgressLabel = musicServerScan
    ? navidromeScanTypeLabel(musicServerScan.scanType)
    : "Scan";
  const libraryMatchesByPosition = useMemo(
    () =>
      new Map(
        libraryMatches.map((match) => [match.trackPosition, match] as const)
      ),
    [libraryMatches]
  );
  const unavailableLibraryMatchesByPosition = useMemo(
    () =>
      new Map(
        unavailableLibraryMatches.map((match) => [
          match.trackPosition,
          match
        ] as const)
      ),
    [unavailableLibraryMatches]
  );
  const spotifyBuTaggedDeleteCount = useMemo(
    () => spotifyBuTaggedLibraryMatchCount(libraryMatches),
    [libraryMatches]
  );
  const hasUsableLibraryIndex = Boolean(libraryIndex && !libraryIndex.stale);
  const indexedTrackCount = tracks.filter((track) => {
    const match = libraryMatchesByPosition.get(track.position);

    return Boolean(match?.exists) && !isUnresolvedSpotifyLocalTrack(track);
  }).length;
  const moveNeededCount = libraryMatches.filter((match) => match.needsMove).length;
  const missingBackupTracks = useMemo(
    () =>
      hasUsableLibraryIndex
        ? tracks.filter((track) => {
            const match = libraryMatchesByPosition.get(track.position);

            return !match?.exists || isUnresolvedSpotifyLocalTrack(track);
          })
        : tracks,
    [hasUsableLibraryIndex, libraryMatchesByPosition, tracks]
  );
  const unresolvedSpotifyLocalTracks = useMemo(
    () => tracks.filter(isUnresolvedSpotifyLocalTrack),
    [tracks]
  );
  const downloadTrackOptions = useMemo(
    () => missingBackupTracks.filter((track) => !isUnresolvedSpotifyLocalTrack(track)),
    [missingBackupTracks]
  );
  const missingBackupCount = hasUsableLibraryIndex
    ? missingBackupTracks.length
    : 0;
  const folderPlanSummaries = useMemo(
    () =>
      summarizeFolderPlans(
        folderPlans,
        tracks,
        libraryMatchesByPosition,
        hasUsableLibraryIndex
      ),
    [folderPlans, hasUsableLibraryIndex, libraryMatchesByPosition, tracks]
  );
  const allFolderPlansOrganized =
    folderPlanSummaries.length > 0 &&
    folderPlanSummaries.every((plan) => plan.status === "ready");
  const folderPlansNeedingAttention = folderPlanSummaries.filter(
    (plan) => plan.status !== "ready"
  ).length;
  const visibleFolderPlans = showAllFolderPlans
    ? folderPlanSummaries
    : folderPlanSummaries.slice(0, folderPlanPreviewLimit);
  const hiddenFolderPlanCount = Math.max(
    0,
    folderPlanSummaries.length - visibleFolderPlans.length
  );
  const backupCoverageLabel = tracks.length
    ? hasUsableLibraryIndex
      ? `${Math.round((indexedTrackCount / tracks.length) * 100)}%`
      : "Scan"
    : "0%";
  useEffect(() => {
    const nextDownloadTrackPosition = downloadTrackOptions[0]
      ? String(downloadTrackOptions[0].position)
      : "";

    if (
      downloadTrackPosition &&
      downloadTrackOptions.some(
        (track) => String(track.position) === downloadTrackPosition
      )
    ) {
      return;
    }

    if (downloadTrackPosition === nextDownloadTrackPosition) {
      return;
    }

    setDownloadTrackPosition(nextDownloadTrackPosition);
    setProviderCandidates([]);
    setSelectedProviderCandidateId("");
    setManualProviderSourceUrl("");
    setIsManualProviderSourceOpen(false);
    setDownloadRightsConfirmed(false);
    setDownloadBulkRiskAccepted(false);
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
    const currentBulkDownloadJob = bulkDownloadJobRef.current;

    if (
      !currentBulkDownloadJob ||
      !isProviderBulkJobActive(currentBulkDownloadJob)
    ) {
      setBulkCandidatePreview(null);
    }
    if (!currentBulkDownloadJob) {
      setBulkDownloadMessage(null);
      setBulkDownloadProgress(null);
    }
  }, [downloadTrackOptions, downloadTrackPosition]);
  const canOrganizeLibrary =
    musicLibraryReady && tracks.length > 0 && hasUsableLibraryIndex;
  const organizingTrackPositionSet = new Set(organizingTrackPositions);
  const organizeIgnoreTrackPositionSet = new Set(organizeIgnoreTrackPositions);
  const isAnyOrganizationRunning =
    isOrganizingLibrary ||
    organizingTrackPositions.length > 0 ||
    organizeIgnoreTrackPositions.length > 0;
  const canDeleteSpotifyBuTaggedTracks =
    hasUsableLibraryIndex &&
    spotifyBuTaggedDeleteCount > 0 &&
    !deletingLibraryTrackPath &&
    !isDeletingSpotifyBuTaggedTracks &&
    !isAnyOrganizationRunning &&
    !isSearchingProvider &&
    !isDownloadingProvider &&
    !isDownloadingBulkProvider;
  const canCreateMusicLibraryPlaylist =
    sourceKind === "playlist" &&
    Boolean(selectedPlaylistId) &&
    tracks.length > 0 &&
    selectedPlaylistSyncTargetReady &&
    !isLoadingTracks &&
    !isCreatingMusicLibraryPlaylist &&
    !isAutoSyncingMusicLibraryPlaylist;
  const selectedDownloadTrack =
    downloadTrackOptions.find(
      (track) => String(track.position) === downloadTrackPosition
    ) ??
    downloadTrackOptions[0] ??
    null;
  const selectedProviderCandidate = providerCandidates.find(
    (candidate) => candidate.id === selectedProviderCandidateId
  );
  const manualProviderSourceUrlTrimmed = manualProviderSourceUrl.trim();
  const manualProviderSource = manualProviderSourceUrlTrimmed
    ? providerSourceFromUrl(manualProviderSourceUrlTrimmed)
    : null;
  const selectedProviderDownloadSource = isManualProviderSourceOpen
    ? manualProviderSource
    : selectedProviderCandidate?.url
      ? {
          providerId: selectedProviderCandidate.providerId,
          sourceUrl: selectedProviderCandidate.url
        }
      : null;
  const canDownloadProvider =
    Boolean(
      musicLibraryReady &&
        selectedDownloadTrack &&
        selectedProviderDownloadSource?.sourceUrl &&
        downloadRightsConfirmed &&
        downloadBulkRiskAccepted
    ) &&
    !isSearchingProvider &&
    !isDownloadingProvider &&
    !isDownloadingBulkProvider &&
    !isPreviewingBulkProvider;
  const canDownloadBulkProvider =
    Boolean(
      musicLibraryReady &&
        bulkCandidatePreview?.downloadableCount &&
        downloadRightsConfirmed &&
        downloadBulkRiskAccepted &&
        !isDownloadingProvider &&
        !isSearchingProvider &&
        !isDownloadingBulkProvider &&
        !isPreviewingBulkProvider
    );
  const canPreviewBulkProvider =
    Boolean(
      musicLibraryReady &&
        downloadTrackOptions.length &&
        !isDownloadingProvider &&
        !isSearchingProvider &&
        !isDownloadingBulkProvider &&
        !isPreviewingBulkProvider
    );
  const previewBulkProviderCandidates = useCallback(async () => {
    if (!downloadTrackOptions.length) {
      setRequestError("Resolve Spotify tracks with missing backups first.");
      return;
    }

    setIsPreviewingBulkProvider(true);
    setBulkCandidatePreview(null);
    setBulkDownloadMessage(null);
    setBulkDownloadProgress({
      completedCount: 0,
      failedCount: 0,
      phase: "Dry run",
      totalCount: downloadTrackOptions.length
    });
    setProviderDownloadMessage(null);
    setProviderDownloadError(null);
    setRequestError(null);

    try {
      const preview = await postProviderBulkPreviewStream(
        {
          limit: 4,
          providerIds: providerSearchOrder,
          tracks: downloadTrackOptions
        },
        (progress) => {
          setBulkDownloadProgress({
            completedCount: progress.completedCount,
            failedCount: progress.failedCount,
            phase: "Dry run",
            totalCount: progress.totalCount,
            trackLabel: progress.trackLabel ?? "Checking provider matches"
          });
        }
      );

      setBulkCandidatePreview(preview);
      setBulkDownloadProgress(null);
      setBulkDownloadMessage(
        `Dry run found ${numberFormatter.format(
          preview.downloadableCount
        )} bulk-ready candidate${
          preview.downloadableCount === 1 ? "" : "s"
        } of ${numberFormatter.format(preview.totalCount)} missing tracks.${
          preview.reviewCount
            ? ` ${numberFormatter.format(preview.reviewCount)} below ${providerBulkMinimumMatchScore}% need manual review.`
            : ""
        }`
      );
    } catch (error) {
      setBulkDownloadProgress(null);
      setRequestError(errorMessage(error));
    } finally {
      setIsPreviewingBulkProvider(false);
    }
  }, [downloadTrackOptions]);

  const applyBulkProviderJob = useCallback(
    (job: ProviderBulkDownloadJob) => {
      const newlyCompletedTrackPositions: number[] = [];
      // A job retried from history can belong to a playlist other than the
      // one on screen, where its track positions would mark the wrong rows.
      const jobMatchesSelectedPlaylist =
        !job.playlist ||
        !selectedPlaylistIdRef.current ||
        job.playlist.id === selectedPlaylistIdRef.current;

      setBulkDownloadJob(job);
      setBulkDownloadProgress(providerBulkJobProgress(job));
      setIsDownloadingBulkProvider(isProviderBulkJobActive(job));

      for (const item of job.items) {
        if (item.status !== "completed" || !item.download) {
          continue;
        }

        if (item.download.libraryIndex) {
          setLibraryIndex(item.download.libraryIndex);
        }

        if (item.download.relativePath && jobMatchesSelectedPlaylist) {
          markDownloadedTrackInLibrary(item.track, item.download.relativePath);
        }

        const completedItemKey = `${job.id}:${item.track.position}`;

        if (!autoSyncObservedBulkItemsRef.current.has(completedItemKey)) {
          autoSyncObservedBulkItemsRef.current.add(completedItemKey);
          newlyCompletedTrackPositions.push(item.track.position);
        }
      }

      queuePlaylistAutoSync(
        newlyCompletedTrackPositions,
        bulkProviderJobPlaylistIdsRef.current.get(job.id)
      );

      if (isProviderBulkJobTerminal(job)) {
        const bulkMessage = providerBulkJobResultMessage(job);

        setBulkDownloadMessage(bulkMessage);

        try {
          window.localStorage.removeItem(bulkProviderJobStorageKey);
          window.localStorage.removeItem(bulkProviderJobPlaylistStorageKey);
        } catch {
          // Local storage may be unavailable in hardened browser contexts.
        }
      }
    },
    [markDownloadedTrackInLibrary, queuePlaylistAutoSync]
  );

  const loadBulkProviderJob = useCallback(
    async (jobId: string) => {
      const response = await fetchJson<ProviderBulkDownloadResponse>(
        `/api/providers/download/bulk/${encodeURIComponent(jobId)}`
      );

      if (!response.job) {
        throw new Error("Provider bulk job status response was incomplete.");
      }

      applyBulkProviderJob(response.job);

      return response.job;
    },
    [applyBulkProviderJob]
  );

  const startBulkProviderJob = useCallback(async () => {
    const items = buildBulkDownloadItems(bulkCandidatePreview);

    if (!items.length) {
      setRequestError("Run a dry-run preview and choose tracks with candidates first.");
      return;
    }

    setIsDownloadingBulkProvider(true);
    setBulkDownloadMessage(null);
    setBulkDownloadJob(null);
    setBulkDownloadProgress({
      completedCount: 0,
      failedCount: 0,
      phase: "Queued",
      totalCount: items.length
    });
    setRequestError(null);

    try {
      const response = await postJson<ProviderBulkDownloadResponse>(
        "/api/providers/download/bulk",
        {
          bulkRiskAccepted: downloadBulkRiskAccepted,
          fallbackFormat: providerDownloadSettings.fallbackFormat,
          fallbackQuality: providerDownloadSettings.mp3FallbackQuality,
          format: downloadFormat,
          items,
          playlistId:
            sourceKind === "playlist" ? selectedPlaylist?.id : undefined,
          playlistName:
            sourceKind === "playlist" ? selectedPlaylist?.name : undefined,
          quality: downloadQuality,
          rightsConfirmed: downloadRightsConfirmed
        }
      );

      if (!response.job) {
        throw new Error("Provider bulk job did not return a job.");
      }

      if (selectedPlaylistId) {
        bulkProviderJobPlaylistIdsRef.current.set(
          response.job.id,
          selectedPlaylistId
        );
      }

      try {
        window.localStorage.setItem(bulkProviderJobStorageKey, response.job.id);
        if (selectedPlaylistId) {
          window.localStorage.setItem(
            bulkProviderJobPlaylistStorageKey,
            selectedPlaylistId
          );
        }
      } catch {
        // Local storage may be unavailable in hardened browser contexts.
      }

      applyBulkProviderJob(response.job);
    } catch (error) {
      setIsDownloadingBulkProvider(false);
      setRequestError(errorMessage(error));
    }
  }, [
    applyBulkProviderJob,
    bulkCandidatePreview,
    downloadBulkRiskAccepted,
    downloadFormat,
    downloadQuality,
    downloadRightsConfirmed,
    providerDownloadSettings,
    selectedPlaylist,
    selectedPlaylistId,
    sourceKind
  ]);

  const cancelBulkProviderJob = useCallback(async () => {
    if (!bulkDownloadJob) {
      return;
    }

    try {
      const response = await postJson<ProviderBulkDownloadResponse>(
        `/api/providers/download/bulk/${encodeURIComponent(bulkDownloadJob.id)}`,
        {
          action: "cancel"
        }
      );

      if (response.job) {
        applyBulkProviderJob(response.job);
      }
    } catch (error) {
      setRequestError(errorMessage(error));
    }
  }, [applyBulkProviderJob, bulkDownloadJob]);

  const retryBulkProviderJob = useCallback(async () => {
    if (!bulkDownloadJob) {
      return;
    }

    setBulkDownloadMessage(null);
    setProviderDownloadError(null);
    setRequestError(null);

    try {
      const response = await postJson<ProviderBulkDownloadResponse>(
        `/api/providers/download/bulk/${encodeURIComponent(bulkDownloadJob.id)}`,
        {
          action: "retry"
        }
      );

      if (response.job) {
        if (!bulkProviderJobPlaylistIdsRef.current.has(response.job.id)) {
          const retryPlaylistId = selectedPlaylistIdRef.current;

          if (retryPlaylistId) {
            bulkProviderJobPlaylistIdsRef.current.set(
              response.job.id,
              retryPlaylistId
            );
          }
        }

        try {
          window.localStorage.setItem(bulkProviderJobStorageKey, response.job.id);
          const retryPlaylistId = bulkProviderJobPlaylistIdsRef.current.get(
            response.job.id
          );

          if (retryPlaylistId) {
            window.localStorage.setItem(
              bulkProviderJobPlaylistStorageKey,
              retryPlaylistId
            );
          }
        } catch {
          // Local storage may be unavailable in hardened browser contexts.
        }

        applyBulkProviderJob(response.job);
      }
    } catch (error) {
      setRequestError(errorMessage(error));
    }
  }, [applyBulkProviderJob, bulkDownloadJob]);

  const loadBulkJobHistory = useCallback(async () => {
    const requestId = bulkJobHistoryRequestRef.current + 1;
    const params = bulkJobHistoryParams(
      bulkJobHistoryStatus,
      bulkJobHistoryPlaylistId
    );

    bulkJobHistoryRequestRef.current = requestId;
    params.set("limit", String(bulkJobHistoryPageSize));
    params.set("offset", String(bulkJobHistoryPage * bulkJobHistoryPageSize));
    setIsLoadingBulkJobHistory(true);

    try {
      const history = await fetchJson<ProviderBulkJobHistoryResponse>(
        `/api/providers/download/bulk?${params.toString()}`
      );

      if (bulkJobHistoryRequestRef.current !== requestId) {
        return;
      }

      const lastPage = Math.max(
        0,
        Math.ceil(history.totalCount / bulkJobHistoryPageSize) - 1
      );

      if (bulkJobHistoryPage > lastPage) {
        setBulkJobHistoryPage(lastPage);
        return;
      }

      setBulkJobHistory(history);
      setBulkJobHistoryError(null);
    } catch (error) {
      if (bulkJobHistoryRequestRef.current === requestId) {
        setBulkJobHistoryError(errorMessage(error));
      }
    } finally {
      if (bulkJobHistoryRequestRef.current === requestId) {
        setIsLoadingBulkJobHistory(false);
      }
    }
  }, [bulkJobHistoryPage, bulkJobHistoryPlaylistId, bulkJobHistoryStatus]);

  const toggleBulkJobHistoryDetail = useCallback(
    async (jobId: string) => {
      if (bulkJobHistoryDetail?.id === jobId) {
        setBulkJobHistoryDetail(null);
        return;
      }

      try {
        const response = await fetchJson<ProviderBulkDownloadResponse>(
          `/api/providers/download/bulk/${encodeURIComponent(jobId)}`
        );

        setBulkJobHistoryDetail(response.job ?? null);
        setBulkJobHistoryError(null);
      } catch (error) {
        setBulkJobHistoryError(errorMessage(error));
      }
    },
    [bulkJobHistoryDetail?.id]
  );

  const retryBulkJobHistoryJob = useCallback(
    async (jobId: string) => {
      setBulkJobHistoryMessage(null);
      setBulkJobHistoryError(null);
      setBulkDownloadMessage(null);

      try {
        const response = await postJson<ProviderBulkDownloadResponse>(
          `/api/providers/download/bulk/${encodeURIComponent(jobId)}`,
          {
            action: "retry"
          }
        );
        const job = response.job;

        if (!job) {
          throw new Error("Provider bulk job did not return a job.");
        }

        // Tracks this job already finished were synced when they first
        // completed, so only the retried ones should queue a playlist sync.
        for (const item of job.items) {
          if (item.status === "completed") {
            autoSyncObservedBulkItemsRef.current.add(
              `${job.id}:${item.track.position}`
            );
          }
        }

        if (job.playlist) {
          bulkProviderJobPlaylistIdsRef.current.set(job.id, job.playlist.id);
        }

        try {
          window.localStorage.setItem(bulkProviderJobStorageKey, job.id);

          if (job.playlist) {
            window.localStorage.setItem(
              bulkProviderJobPlaylistStorageKey,
              job.playlist.id
            );
          } else {
            window.localStorage.removeItem(bulkProviderJobPlaylistStorageKey);
          }
        } catch {
          // Local storage may be unavailable in hardened browser contexts.
        }

        setBulkJobHistoryDetail(null);
        applyBulkProviderJob(job);
        void loadBulkJobHistory();
      } catch (error) {
        setBulkJobHistoryError(errorMessage(error));
      }
    },
    [applyBulkProviderJob, loadBulkJobHistory]
  );

  const forgetBulkProviderJob = useCallback((jobId: string) => {
    setBulkJobHistoryDetail((current) =>
      current?.id === jobId ? null : current
    );

    if (bulkDownloadJobRef.current?.id !== jobId) {
      return;
    }

    setBulkDownloadJob(null);
    setBulkDownloadMessage(null);
    setBulkDownloadProgress(null);
  }, []);

  const deleteBulkJobHistoryJob = useCallback(
    async (job: ProviderBulkJobSummary) => {
      if (
        !window.confirm(
          `Delete this bulk job from the history?\n\n${bulkJobHistoryJobLabel(
            job
          )}\n\nDownloaded files and their provenance log are not touched.`
        )
      ) {
        return;
      }

      setBulkJobHistoryMessage(null);
      setBulkJobHistoryError(null);

      try {
        await deleteJson<{ deleted: boolean }>(
          `/api/providers/download/bulk/${encodeURIComponent(job.id)}`,
          {}
        );
        forgetBulkProviderJob(job.id);
        setBulkJobHistoryMessage("Deleted 1 bulk job from the history.");
        await loadBulkJobHistory();
      } catch (error) {
        setBulkJobHistoryError(errorMessage(error));
      }
    },
    [forgetBulkProviderJob, loadBulkJobHistory]
  );

  const clearBulkJobHistory = useCallback(async () => {
    const params = bulkJobHistoryParams(
      bulkJobHistoryStatus,
      bulkJobHistoryPlaylistId
    );
    const scopeLabels = [
      bulkJobHistoryStatus ? "with the selected status" : "",
      bulkJobHistoryPlaylistId ? "for the selected playlist" : "",
      bulkJobHistoryClearAge
        ? `last updated more than ${bulkJobHistoryClearAge} days ago`
        : ""
    ].filter(Boolean);

    if (bulkJobHistoryClearAge) {
      params.set("olderThanDays", bulkJobHistoryClearAge);
    }

    if (
      !window.confirm(
        `Delete every finished bulk job${
          scopeLabels.length ? ` ${scopeLabels.join(", ")}` : ""
        } from the history?\n\nRunning and queued jobs are kept. Downloaded files and their provenance log are not touched.`
      )
    ) {
      return;
    }

    setBulkJobHistoryMessage(null);
    setBulkJobHistoryError(null);

    try {
      const response = await deleteJson<{ deletedCount: number }>(
        `/api/providers/download/bulk?${params.toString()}`,
        {}
      );
      const currentJob = bulkDownloadJobRef.current;

      // The job shown in the bulk panel may have been one of those cleared.
      if (currentJob && isProviderBulkJobTerminal(currentJob)) {
        await fetchJson<ProviderBulkDownloadResponse>(
          `/api/providers/download/bulk/${encodeURIComponent(currentJob.id)}`
        ).catch(() => forgetBulkProviderJob(currentJob.id));
      }

      setBulkJobHistoryDetail(null);
      setBulkJobHistoryMessage(
        response.deletedCount
          ? `Cleared ${numberFormatter.format(
              response.deletedCount
            )} finished bulk job${response.deletedCount === 1 ? "" : "s"}.`
          : "No finished bulk jobs matched."
      );
      await loadBulkJobHistory();
    } catch (error) {
      setBulkJobHistoryError(errorMessage(error));
    }
  }, [
    bulkJobHistoryClearAge,
    bulkJobHistoryPlaylistId,
    bulkJobHistoryStatus,
    forgetBulkProviderJob,
    loadBulkJobHistory
  ]);

  useEffect(() => {
    if (!isBulkJobHistoryOpen) {
      return;
    }

    void loadBulkJobHistory();
  }, [
    bulkDownloadJob?.id,
    bulkDownloadJob?.status,
    isBulkJobHistoryOpen,
    loadBulkJobHistory
  ]);

  useEffect(() => {
    let cancelled = false;
    let storedJobId = "";
    let storedPlaylistId = "";

    try {
      storedJobId = window.localStorage.getItem(bulkProviderJobStorageKey) ?? "";
      storedPlaylistId =
        window.localStorage.getItem(bulkProviderJobPlaylistStorageKey) ?? "";
    } catch {
      storedJobId = "";
      storedPlaylistId = "";
    }

    if (!storedJobId || bulkDownloadJob?.id === storedJobId) {
      return;
    }

    async function restoreBulkJob() {
      try {
        if (storedPlaylistId) {
          bulkProviderJobPlaylistIdsRef.current.set(
            storedJobId,
            storedPlaylistId
          );
        }

        const job = await loadBulkProviderJob(storedJobId);

        if (!cancelled && isProviderBulkJobTerminal(job)) {
          try {
            window.localStorage.removeItem(bulkProviderJobStorageKey);
            window.localStorage.removeItem(bulkProviderJobPlaylistStorageKey);
          } catch {
            // Local storage may be unavailable in hardened browser contexts.
          }
        }
      } catch {
        try {
          window.localStorage.removeItem(bulkProviderJobStorageKey);
          window.localStorage.removeItem(bulkProviderJobPlaylistStorageKey);
        } catch {
          // Local storage may be unavailable in hardened browser contexts.
        }
      }
    }

    void restoreBulkJob();

    return () => {
      cancelled = true;
    };
  }, [bulkDownloadJob?.id, loadBulkProviderJob]);

  useEffect(() => {
    if (!bulkDownloadJob || isProviderBulkJobTerminal(bulkDownloadJob)) {
      return;
    }

    let cancelled = false;
    const jobId = bulkDownloadJob.id;

    async function pollBulkJob() {
      try {
        const job = await loadBulkProviderJob(jobId);

        if (!cancelled && isProviderBulkJobTerminal(job)) {
          setIsDownloadingBulkProvider(false);
        }
      } catch (error) {
        if (!cancelled) {
          setRequestError(errorMessage(error));
        }
      }
    }

    const intervalId = window.setInterval(() => {
      void pollBulkJob();
    }, providerDownloadPollIntervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [bulkDownloadJob, loadBulkProviderJob]);

  useEffect(() => {
    if (!bulkDownloadJob || !isProviderBulkJobTerminal(bulkDownloadJob)) {
      return;
    }

    if (refreshedBulkJobIdRef.current === bulkDownloadJob.id) {
      return;
    }

    refreshedBulkJobIdRef.current = bulkDownloadJob.id;

    void refreshLibraryMatches().catch((error) => {
      setBulkDownloadMessage(
        `${providerBulkJobResultMessage(
          bulkDownloadJob
        )} TrackKeep could not refresh the match table automatically (${errorMessage(
          error
        )}). Run Library Index after the server settles.`
      );
    });
  }, [bulkDownloadJob, refreshLibraryMatches]);
  const libraryIndexLabel = libraryIndex
    ? libraryIndex.generatedAt
      ? `${numberFormatter.format(libraryIndex.trackCount)} indexed - scanned ${formatShortDate(
          libraryIndex.generatedAt
        )}${
          libraryIndex.namingSchemeChanged
            ? " - organize scheme changed; index needed"
            : libraryIndex.stale
              ? " - index needed"
              : ""
        }${
          libraryIndex.skippedCount
            ? ` - ${numberFormatter.format(libraryIndex.skippedCount)} skipped`
            : ""
        }`
      : "No library index yet"
    : "Checking index";
  const libraryIndexScanLabel =
    libraryIndexScan?.state === "running"
      ? "Library Index running in the background."
      : libraryIndexScan?.state === "failed"
        ? `Library Index failed: ${
            libraryIndexScan.error ?? "TrackKeep could not scan the library."
          }`
        : libraryIndexScan?.state === "succeeded"
          ? "Library Index completed."
          : null;
  const playlistSource = selectedPlaylist
    ? ({
        externalUrl: selectedPlaylist.externalUrl,
        id: selectedPlaylist.id,
        imageUrl: selectedPlaylist.imageUrl,
        name: selectedPlaylist.name,
        subtitle: selectedPlaylist.owner,
        tracksTotal: selectedPlaylist.tracksTotal,
        type: "playlist"
      } satisfies ResolvedSource)
    : null;
  const activeSource = sourceKind === "playlist" ? playlistSource : resolvedSource;
  const selectedTracksLabel =
    sourceKind === "playlist" ? "Available Tracks" : "Resolved Tracks";
  const bulkProgressFinished = bulkDownloadProgress
    ? bulkDownloadProgress.completedCount + bulkDownloadProgress.failedCount
    : 0;
  const bulkProgressPercent =
    bulkDownloadProgress && bulkDownloadProgress.totalCount
      ? Math.round((bulkProgressFinished / bulkDownloadProgress.totalCount) * 100)
      : 0;
  const visibleBulkPreviewItems = bulkCandidatePreview?.items ?? [];
  const failedBulkDownloadItems =
    bulkDownloadJob?.items.filter((item) => item.status === "failed") ?? [];
  const visibleFailedBulkDownloadItems = failedBulkDownloadItems.slice(0, 6);
  const bulkDownloadMessageClass =
    bulkDownloadJob?.status === "failed"
      ? "provider-error"
      : bulkDownloadJob?.status === "cancelled"
        ? "provider-queue-note"
        : "provider-success";
  const canCancelBulkProviderJob = Boolean(
    bulkDownloadJob && isProviderBulkJobActive(bulkDownloadJob)
  );
  const canRetryBulkProviderJob = Boolean(
    bulkDownloadJob &&
      isProviderBulkJobTerminal(bulkDownloadJob) &&
      bulkDownloadJob.items.some((item) => item.status !== "completed")
  );
  const bulkJobHistoryPageCount = Math.max(
    1,
    Math.ceil((bulkJobHistory?.totalCount ?? 0) / bulkJobHistoryPageSize)
  );
  const bulkJobHistoryDetailFailedItems =
    bulkJobHistoryDetail?.items.filter((item) => item.status === "failed") ?? [];

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <img alt="" src="/icon.svg" />
          </div>
          <div>
            <p className="eyebrow">TrackKeep</p>
            <h1>Spotify Backup</h1>
          </div>
        </div>

        <div className="topbar-actions">
          {isConnected ? null : (
            <a
              className={`command green ${
                spotifyConnectDisabled ? "disabled" : ""
              }`}
              aria-disabled={spotifyConnectDisabled}
              href={spotifyConnectDisabled ? undefined : spotifyLoginHref}
              tabIndex={spotifyConnectDisabled ? -1 : undefined}
              title={
                spotifyAuthConfig
                  ? "Connect Spotify"
                  : "Loading Spotify auth configuration"
              }
            >
              <LogIn size={18} />
              Connect Spotify
            </a>
          )}

          <a
            aria-label="Backups"
            className="icon-command topbar-icon"
            href="/backups"
            title="Playlist backup history"
          >
            <History size={18} />
          </a>

          <a
            aria-label="Settings"
            className="icon-command topbar-icon"
            href="/settings"
            title="Settings"
          >
            <Settings size={18} />
          </a>

          <a
            aria-label="Help"
            className="icon-command topbar-icon"
            href="/help"
            title="How TrackKeep works"
          >
            <CircleHelp size={18} />
          </a>

          <details className="account-menu">
            <summary className="user-chip" title="Account">
              {isConnected && session?.user?.imageUrl ? (
                <img
                  alt=""
                  className="user-avatar"
                  src={session.user.imageUrl}
                />
              ) : isConnected && session?.user ? (
                <span className="user-avatar">{userInitial}</span>
              ) : (
                <UserRound size={18} />
              )}
              <span>
                {isConnected && session?.user
                  ? session.user.displayName
                  : "Account"}
              </span>
              <ChevronDown className="account-menu-caret" size={16} />
            </summary>
            <div className="account-menu-list">
              {isConnected ? (
                <a href="/api/auth/logout" title="Disconnect Spotify">
                  <LogOut size={16} />
                  Disconnect Spotify
                </a>
              ) : null}
              {externalAuthEnabled ? (
                <span title="App sign-out is managed by the external auth provider">
                  <ShieldCheck size={16} />
                  External auth
                </span>
              ) : (
                <a href="/api/app-auth/logout" title="Sign out">
                  <LogOut size={16} />
                  Sign out
                </a>
              )}
            </div>
          </details>
        </div>
      </header>

      {authError ? (
        <div className="alert danger">
          <ShieldCheck size={18} />
          <span>
            {authError}
            {spotifyAuthConfig?.redirectUri
              ? `. Spotify must allow exactly: ${spotifyAuthConfig.redirectUri}`
              : ""}
            {spotifyAuthConfig?.redirectUriWarning
              ? ` ${spotifyAuthConfig.redirectUriWarning}`
              : ""}
          </span>
        </div>
      ) : null}

      {requestError ? (
        <div className="alert danger">
          <ShieldCheck size={18} />
          <span>{requestError}</span>
        </div>
      ) : null}

      {libraryOrganizeMessage ? (
        <div
          className={`alert ${
            libraryOrganizeFailures.length ? "skipped-review" : "success"
          }`}
        >
          {libraryOrganizeFailures.length ? (
            <CircleAlert size={18} />
          ) : (
            <CheckCircle2 size={18} />
          )}
          <span>
            <span>{libraryOrganizeMessage}</span>
            {libraryOrganizeFailures.map((failure) => (
              <span
                className="skipped-review-row"
                key={`${failure.trackPosition}:${failure.sourcePath}:${failure.targetPath}`}
              >
                {formatMoveFailure(failure)}
              </span>
            ))}
          </span>
        </div>
      ) : null}

      {musicLibraryPlaylistMessage ? (
        <div className="alert success">
          <CheckCircle2 size={18} />
          <span>{musicLibraryPlaylistMessage}</span>
        </div>
      ) : null}

      {musicLibraryPlaylistSkipped.length ? (
        <div className="alert skipped-review">
          <ShieldCheck size={18} />
          <span>
            <strong>Skipped tracks</strong>
            {musicLibraryPlaylistSkipped.slice(0, 8).map((track) => (
              <span
                className="skipped-review-row"
                key={`${track.trackPosition}-${track.trackName}`}
              >
                {track.trackPosition}. {track.trackName} - {track.reason}
              </span>
            ))}
            {musicLibraryPlaylistSkipped.length > 8 ? (
              <span className="skipped-review-row">
                {numberFormatter.format(musicLibraryPlaylistSkipped.length - 8)}{" "}
                more skipped tracks
              </span>
            ) : null}
          </span>
        </div>
      ) : null}

      {usingDefaultCredentials ? (
        <div className="alert">
          <ShieldCheck size={18} />
          <span>
            You are still using the default admin/admin login.{" "}
            <a href="/settings">Change it in Settings</a>.
          </span>
        </div>
      ) : null}

      {session?.spotifyClientConfigured === false ? (
        <div className="alert">
          <ShieldCheck size={18} />
          <span>Set SPOTIFY_CLIENT_ID in .env.local before connecting.</span>
        </div>
      ) : null}

      {musicLibraryStatus && !musicLibraryReady ? (
        <div className="alert">
          <HardDrive size={18} />
          <span>{musicLibraryStatus.message}</span>
        </div>
      ) : null}

      {isLoadingSession ? (
        <section className="panel loading-state">
          <Loader2 className="spin" size={28} />
          <span>Loading session</span>
        </section>
      ) : isConnected ? (
        <section className="workspace-grid">
          <aside className="panel library-panel">
            <div className="panel-header">
              <div className="panel-title">
                <ListMusic size={20} />
                <div>
                  <h2>Backup Scope</h2>
                  <p className="muted">
                    {sourceKindLabel(sourceKind)}
                  </p>
                </div>
              </div>
              <button
                className="icon-command"
                disabled={sourceKind !== "playlist" || isLoadingPlaylists}
                onClick={() => void loadPlaylists()}
                title="Refresh playlists"
                type="button"
              >
                <RefreshCw
                  className={isLoadingPlaylists ? "spin" : undefined}
                  size={18}
                />
              </button>
            </div>

            <div className="library-tools">
              <label className="scope-control">
                <span className="stat-label">Type</span>
                <select
                  aria-label="Backup source type"
                  onChange={(event) =>
                    changeSourceKind(event.target.value as SourceKind)
                  }
                  value={sourceKind}
                >
                  <option value="playlist">User playlist</option>
                  <option value="album">Album</option>
                  <option value="track">Song</option>
                  <option value="track-list">Track list</option>
                </select>
              </label>

              {sourceKind === "playlist" ? (
                <label className="search-box">
                  <Search size={18} />
                  <input
                    aria-label="Search playlists"
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search"
                    value={query}
                  />
                </label>
              ) : (
                <form
                  className="lookup-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void resolveCatalogSource();
                  }}
                >
                  {sourceKind === "track-list" ? (
                    <label className="search-box multiline">
                      <Search size={18} />
                      <textarea
                        aria-label="Spotify track list"
                        onChange={(event) => setLookupInput(event.target.value)}
                        placeholder="Spotify song URLs, URIs, or IDs"
                        value={lookupInput}
                      />
                    </label>
                  ) : (
                    <label className="search-box">
                      <Search size={18} />
                      <input
                        aria-label={`Spotify ${sourceKindLabel(sourceKind)} URL`}
                        onChange={(event) => setLookupInput(event.target.value)}
                        placeholder={
                          sourceKind === "album"
                            ? "Spotify album URL or ID"
                            : "Spotify song URL or ID"
                        }
                        value={lookupInput}
                      />
                    </label>
                  )}
                  <button
                    className="command"
                    disabled={!lookupInput.trim() || isResolvingSource}
                    type="submit"
                  >
                    {isResolvingSource ? (
                      <Loader2 className="spin" size={18} />
                    ) : (
                      <Search size={18} />
                    )}
                    Resolve
                  </button>
                </form>
              )}
            </div>

            {sourceKind === "playlist" ? (
              <div className="playlist-list">
                {filteredPlaylists.map((playlist) => {
                  const playlistReadable = canReadPlaylistTracks(
                    playlist,
                    session?.user?.id
                  );
                  const backupStatus = playlistBackupStatuses[playlist.id];
                  const metadataBackup = playlistMetadataBackups[playlist.id];
                  const backupStatusStale = isPlaylistBackupStatusStale(
                    playlist,
                    backupStatus
                  );
                  const missingBackupTrackCount =
                    getPlaylistMissingBackupTrackCount(
                      playlist,
                      backupStatus,
                      metadataBackup
                    );

                  return (
                    <button
                      className={`playlist-button ${
                        playlist.id === selectedPlaylistId ? "active" : ""
                      }`}
                      key={playlist.id}
                      onClick={() => selectPlaylist(playlist.id)}
                      title={
                        playlistReadable
                          ? playlistButtonTitle(
                              playlist.name,
                              backupStatus?.unavailableTrackCount ?? 0,
                              metadataBackup?.exportedAt
                            )
                          : "Spotify only exposes tracks for owned or collaborative playlists"
                      }
                      type="button"
                    >
                      <span className="playlist-art">
                        {playlist.imageUrl ? (
                          <img alt="" src={playlist.imageUrl} />
                        ) : (
                          <Music2 size={22} />
                        )}
                      </span>
                      <span className="playlist-meta">
                        <span className="playlist-name">{playlist.name}</span>
                        <span className="playlist-count">
                          {numberFormatter.format(playlist.tracksTotal)} tracks
                        </span>
                      </span>
                      <span className="playlist-status-row">
                        {!playlistReadable ? (
                          <span
                            className="playlist-unavailable-badge playlist-primary-status-badge"
                            title="Spotify only exposes tracks for owned or collaborative playlists"
                          >
                            Limited
                          </span>
                        ) : backupStatusStale ? (
                          <span
                            className="playlist-missing-backup-badge playlist-primary-status-badge"
                            title="Spotify changed this playlist; TrackKeep is refreshing its backup status"
                          >
                            Playlist changed
                          </span>
                        ) : missingBackupTrackCount > 0 ? (
                          <span
                            className="playlist-missing-backup-badge playlist-primary-status-badge"
                            title={playlistMissingBackupTitle(
                              missingBackupTrackCount
                            )}
                          >
                            {numberFormatter.format(missingBackupTrackCount)} not backed
                            up
                          </span>
                        ) : backupStatus?.backedUp ? (
                          <span
                            className="playlist-backed-up-badge playlist-primary-status-badge"
                            title="All available tracks in this playlist are backed up"
                          >
                            <CheckCircle2 size={14} />
                            Backed up
                          </span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="source-preview">
                {resolvedSource ? (
                  <>
                    <span className="playlist-art">
                      {resolvedSource.imageUrl ? (
                        <img alt="" src={resolvedSource.imageUrl} />
                      ) : (
                        <Music2 size={22} />
                      )}
                    </span>
                    <span>
                      <span className="playlist-name">{resolvedSource.name}</span>
                      <span className="playlist-count">
                        {resolvedSource.subtitle}
                      </span>
                    </span>
                  </>
                ) : (
                  <span className="muted">
                    {sourceKind === "track-list"
                      ? "Paste Spotify song URLs, URIs, or IDs to preview Navidrome targets."
                      : `Paste a Spotify ${sourceKindLabel(
                          sourceKind
                        ).toLowerCase()} URL or ID to preview its Navidrome target.`}
                  </span>
                )}
              </div>
            )}
          </aside>

          <section className="panel detail-panel">
            <div className="panel-header">
              <div className="panel-title">
                <Download size={20} />
                <div>
                  <h2>{activeSource?.name ?? `Select a ${sourceKindLabel(sourceKind)}`}</h2>
                  <p className="muted">
                    {activeSource?.subtitle ?? "Ready"}
                    {selectedMetadataBackup
                      ? ` · metadata saved ${formatShortDate(
                          selectedMetadataBackup.exportedAt
                        )}`
                      : ""}
                  </p>
                </div>
              </div>
              <div className="detail-actions">
                {sourceKind === "playlist" ? (
                  <>
                    <details className="sync-options">
                      <summary
                        className="icon-command"
                        title="Sync target, mode and Auto sync"
                      >
                        <span className="sync-options-summary">
                          {playlistSyncTargetLabel(
                            musicLibraryPlaylistSyncTarget
                          )}
                          {" · "}
                          {musicLibraryPlaylistSyncModeLabel(
                            musicLibraryPlaylistSyncMode
                          )}
                          {playlistAutoSyncTargets[
                            musicLibraryPlaylistSyncTarget
                          ]
                            ? " · Auto"
                            : ""}
                        </span>
                        <ChevronDown size={16} />
                      </summary>
                      <div className="sync-options-menu">
                    <label className="sync-mode-control">
                      <span className="stat-label">Target</span>
                      <select
                        disabled={isCreatingMusicLibraryPlaylist}
                        onChange={(event) =>
                          setMusicLibraryPlaylistSyncTarget(
                            parseMusicLibraryPlaylistSyncTarget(event.target.value)
                          )
                        }
                        value={musicLibraryPlaylistSyncTarget}
                      >
                        <option value="navidrome">Navidrome</option>
                        <option
                          disabled={!plexSettings?.enabled}
                          value="plex"
                        >
                          {plexSettings?.enabled ? "Plex" : "Plex off"}
                        </option>
                      </select>
                    </label>
                    <label className="sync-mode-control">
                      <span className="stat-label">Mode</span>
                      <select
                        disabled={isCreatingMusicLibraryPlaylist}
                        onChange={(event) =>
                          setMusicLibraryPlaylistSyncMode(
                            parseMusicLibraryPlaylistSyncMode(event.target.value)
                          )
                        }
                        value={musicLibraryPlaylistSyncMode}
                      >
                        <option value="replace">Replace</option>
                        <option value="append">Append</option>
                        <option value="fullsync">Full sync</option>
                      </select>
                    </label>
                    <label
                      className="sync-mode-control auto-sync-control"
                      title={
                        playlistAutoSyncTargets[musicLibraryPlaylistSyncTarget]
                          ? `Automatically append new backups to this ${playlistSyncTargetLabel(
                              musicLibraryPlaylistSyncTarget
                            )} playlist`
                          : selectedPlaylistSyncTargetReady
                            ? `Enable Auto Sync for this playlist in ${playlistSyncTargetLabel(
                                musicLibraryPlaylistSyncTarget
                              )}`
                            : selectedPlaylistSyncTargetStatus
                      }
                    >
                      <input
                        checked={
                          playlistAutoSyncTargets[
                            musicLibraryPlaylistSyncTarget
                          ]
                        }
                        disabled={
                          !selectedPlaylistId ||
                          isCreatingMusicLibraryPlaylist ||
                          (!selectedPlaylistSyncTargetReady &&
                            !playlistAutoSyncTargets[
                              musicLibraryPlaylistSyncTarget
                            ])
                        }
                        onChange={(event) =>
                          updatePlaylistAutoSync(event.target.checked)
                        }
                        type="checkbox"
                      />
                      <span className="stat-label">
                        {isAutoSyncingMusicLibraryPlaylist &&
                        playlistAutoSyncTargets[
                          musicLibraryPlaylistSyncTarget
                        ]
                          ? "Auto syncing"
                          : "Auto sync"}
                      </span>
                    </label>
                      </div>
                    </details>
                    <button
                      className={`command secondary ${
                        canCreateMusicLibraryPlaylist ? "" : "disabled"
                      }`}
                      disabled={!canCreateMusicLibraryPlaylist}
                      onClick={() => void createMusicLibraryPlaylist()}
                      title={
                        selectedPlaylistSyncTargetReady
                          ? `Sync this playlist in ${playlistSyncTargetLabel(
                              musicLibraryPlaylistSyncTarget
                            )}`
                          : selectedPlaylistSyncTargetStatus
                      }
                      type="button"
                    >
                      {isCreatingMusicLibraryPlaylist ? (
                        <Loader2 className="spin" size={18} />
                      ) : (
                        <ListMusic size={18} />
                      )}
                      Sync library
                    </button>
                  </>
                ) : null}
                <button
                  className={`command secondary ${
                    canOrganizeLibrary ? "" : "disabled"
                  }`}
                  disabled={!canOrganizeLibrary || isAnyOrganizationRunning}
                  onClick={() => void organizeLibraryMatches()}
                  title="Move matched files into organized album folders"
                  type="button"
                >
                  {isOrganizingLibrary ? (
                    <Loader2 className="spin" size={18} />
                  ) : (
                    <HardDrive size={18} />
                  )}
                  {isOrganizingLibrary
                    ? `Organizing ${
                        libraryOrganizeProgress ?? ""
                      }`.trim()
                    : "Organize"}
                </button>
              </div>
            </div>

            <div className="detail-body">
              <div className="summary-strip">
                <span>
                  <span className="stat-label">{selectedTracksLabel}</span>
                  <span className="stat-value">
                    {numberFormatter.format(tracks.length)}
                  </span>
                </span>
                <span>
                  <span className="stat-label">Backup Coverage</span>
                  <span className="stat-value">{backupCoverageLabel}</span>
                </span>
                <span>
                  <span className="stat-label">Backed Up</span>
                  <span className="stat-value">
                    {numberFormatter.format(indexedTrackCount)}
                  </span>
                </span>
                <span>
                  <span className="stat-label">Missing Backup</span>
                  <span className="stat-value">
                    {hasUsableLibraryIndex
                      ? numberFormatter.format(missingBackupCount)
                      : "Index"}
                  </span>
                </span>
              </div>

              {folderPlanSummaries.length && !allFolderPlansOrganized ? (
                <div className="folder-plan-section">
                  <button
                    aria-controls="album-organization-targets"
                    aria-expanded={isFolderPlanSectionExpanded}
                    className="folder-plan-disclosure"
                    onClick={() =>
                      setIsFolderPlanSectionExpanded((current) => !current)
                    }
                    type="button"
                  >
                    <span className="folder-plan-heading-copy">
                      <span className="stat-label">
                        Album organization targets
                      </span>
                      <span className="folder-plan-description">
                        Existing backups, files to organize, and download
                        destinations by Navidrome album folder.
                      </span>
                    </span>
                    <span className="folder-plan-disclosure-state">
                      {folderPlansNeedingAttention === 1
                        ? "1 target needs attention"
                        : `${numberFormatter.format(
                            folderPlansNeedingAttention
                          )} targets need attention`}
                      {isFolderPlanSectionExpanded ? (
                        <ChevronUp size={18} />
                      ) : (
                        <ChevronDown size={18} />
                      )}
                    </span>
                  </button>
                  <div
                    hidden={!isFolderPlanSectionExpanded}
                    id="album-organization-targets"
                  >
                    <div className="folder-plan-list">
                      {visibleFolderPlans.map((plan) => (
                        <div
                          className={`folder-plan ${plan.status}`}
                          key={plan.key}
                        >
                          <HardDrive size={18} />
                          <span>
                            <span className="folder-plan-name">
                              {plan.folderName}
                            </span>
                            <span className="folder-plan-path">
                              {plan.absolutePath ?? plan.relativePath}
                            </span>
                          </span>
                          <span className="folder-plan-state">
                            {plan.status === "organize" ? (
                              <button
                                className={`folder-plan-status ${plan.status}`}
                                disabled={isAnyOrganizationRunning}
                                onClick={() =>
                                  void organizeLibraryMatches(
                                    plan.organizeTrackPositions
                                  )
                                }
                                title={`Organize files into ${plan.relativePath}`}
                                type="button"
                              >
                                {plan.organizeTrackPositions.some((position) =>
                                  organizingTrackPositionSet.has(position)
                                ) ? (
                                  <Loader2 className="spin" size={14} />
                                ) : (
                                  renderFolderPlanStatusIcon(plan.status)
                                )}
                                {plan.organizeTrackPositions.some((position) =>
                                  organizingTrackPositionSet.has(position)
                                )
                                  ? "Organizing"
                                  : plan.statusLabel}
                              </button>
                            ) : (
                              <span
                                className={`folder-plan-status ${plan.status}`}
                              >
                                {renderFolderPlanStatusIcon(plan.status)}
                                {plan.statusLabel}
                              </span>
                            )}
                            <span className="folder-plan-count">
                              {plan.countLabel}
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                    {folderPlanSummaries.length > folderPlanPreviewLimit ? (
                      <button
                        className="folder-plan-toggle"
                        onClick={() =>
                          setShowAllFolderPlans((current) => !current)
                        }
                        type="button"
                      >
                        {showAllFolderPlans ? (
                          <ChevronUp size={16} />
                        ) : (
                          <ChevronDown size={16} />
                        )}
                        {showAllFolderPlans
                          ? "Show fewer destinations"
                          : `Show ${numberFormatter.format(
                              hiddenFolderPlanCount
                            )} more destinations`}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {!isLoadingTracks && activeSource ? (
                <div
                  aria-label="Missing backup actions"
                  className={`provider-download backup-workflow ${
                    isBackupWorkflowOpen ? "expanded" : "collapsed"
                  }`}
                  ref={missingBackupActionsRef}
                  tabIndex={-1}
                >
                  <button
                    aria-controls="missing-backup-actions-body"
                    aria-expanded={isBackupWorkflowOpen}
                    className="backup-workflow-header"
                    onClick={() =>
                      setIsBackupWorkflowExpanded((current) => !current)
                    }
                    type="button"
                  >
                    <span className="backup-workflow-heading">
                      <span className="stat-label">Missing backup actions</span>
                      <h3>
                        {!hasUsableLibraryIndex
                          ? "Back up tracks that are not in Navidrome"
                          : missingBackupCount === 0
                            ? "Every available track is in Navidrome"
                            : missingBackupCount === 1
                              ? "1 track isn\u2019t in Navidrome yet"
                              : `${numberFormatter.format(
                                  missingBackupCount
                                )} tracks aren\u2019t in Navidrome yet`}
                      </h3>
                      <p>
                        The track table below shows coverage. These controls only
                        target tracks that are still missing from the library index.
                      </p>
                    </span>
                    <span className="backup-workflow-count">
                      {hasUsableLibraryIndex
                        ? isBackupWorkflowOpen
                          ? `${numberFormatter.format(missingBackupCount)} missing`
                          : "Back up missing"
                        : "Run Index"}
                      {isBackupWorkflowOpen ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </span>
                  </button>
                  <div
                    className="backup-workflow-body"
                    hidden={!isBackupWorkflowOpen}
                    id="missing-backup-actions-body"
                  >
                  {unresolvedSpotifyLocalTracks.length ? (
                    <div
                      className="provider-warning backup-workflow-warning"
                      role="status"
                    >
                      <CircleAlert size={18} />
                      <div>
                        <h3>Spotify local rows need repair</h3>
                        <p>
                          Spotify returned{" "}
                          {numberFormatter.format(
                            unresolvedSpotifyLocalTracks.length
                          )}{" "}
                          playlist row
                          {unresolvedSpotifyLocalTracks.length === 1
                            ? ""
                            : "s"}{" "}
                          as local files, so TrackKeep will not search or
                          download provider sources for them.
                        </p>
                      </div>
                    </div>
                  ) : null}
                  <div className="provider-throttle-grid compact backup-workflow-settings">
                    <label className="provider-field">
                      <span>Format</span>
                      <select
                        disabled={
                          isDownloadingProvider || isDownloadingBulkProvider
                        }
                        onChange={(event) => {
                          const nextFormat = event.target.value;

                          setDownloadFormat(nextFormat);
                          setDownloadQuality(
                            defaultProviderDownloadQuality(
                              nextFormat,
                              providerDownloadSettings
                            )
                          );
                          setDownloadRightsConfirmed(false);
                          setDownloadBulkRiskAccepted(false);
                          setProviderDownloadMessage(null);
                          setProviderDownloadError(null);
                          setBulkDownloadMessage(null);
                          setBulkDownloadProgress(null);
                        }}
                        value={downloadFormat}
                      >
                        {providerDownloadFormatOptions.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="provider-field">
                      <span>Quality Cap</span>
                      <select
                        disabled={
                          isDownloadingProvider || isDownloadingBulkProvider
                        }
                        onChange={(event) => {
                          setDownloadQuality(event.target.value);
                          setDownloadRightsConfirmed(false);
                          setDownloadBulkRiskAccepted(false);
                          setProviderDownloadMessage(null);
                          setProviderDownloadError(null);
                          setBulkDownloadMessage(null);
                          setBulkDownloadProgress(null);
                        }}
                        value={downloadQuality}
                      >
                        {providerDownloadQualityChoices(downloadFormat).map(
                          (option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          )
                        )}
                      </select>
                    </label>
                  </div>
                  <div className="backup-workflow-grid">
                    <section className="backup-workflow-section">
                      <div>
                        <h3>Single track</h3>
                        <p>
                          Choose a missing Spotify track, search provider
                          candidates, review the match, then stage it into
                          the Navidrome music folder.
                        </p>
                      </div>
                      <label className="provider-field">
                        <span>Missing Spotify track</span>
                        <select
                          disabled={
                            !downloadTrackOptions.length ||
                            isDownloadingProvider ||
                            isDownloadingBulkProvider
                          }
                          onChange={(event) => {
                            setDownloadTrackPosition(event.target.value);
                            setProviderCandidates([]);
                            setSelectedProviderCandidateId("");
                            setManualProviderSourceUrl("");
                            setIsManualProviderSourceOpen(false);
                            setDownloadRightsConfirmed(false);
                            setDownloadBulkRiskAccepted(false);
                            setProviderDownloadMessage(null);
                            setProviderDownloadError(null);
                          }}
                          value={downloadTrackPosition}
                        >
                          {downloadTrackOptions.length ? (
                            downloadTrackOptions.map((track) => (
                              <option
                                key={`${track.position}-${track.id ?? track.name}`}
                                value={String(track.position)}
                              >
                                {track.position}. {track.name}
                              </option>
                            ))
                          ) : (
                            <option value="">
                              {unresolvedSpotifyLocalTracks.length
                                ? "Repair Spotify local rows first"
                                : tracks.length
                                  ? "No missing backup tracks"
                                  : "Resolve Spotify tracks first"}
                            </option>
                          )}
                        </select>
                      </label>
                      <button
                        className="command secondary"
                        disabled={
                          !selectedDownloadTrack ||
                          isSearchingProvider ||
                          isDownloadingProvider ||
                          isDownloadingBulkProvider
                        }
                        onClick={() => void searchSelectedProviderTrack()}
                        title="Search YouTube and JioSaavn for this track"
                        type="button"
                      >
                        {isSearchingProvider ? (
                          <Loader2 className="spin" size={18} />
                        ) : (
                          <Search size={18} />
                        )}
                        Find Source
                      </button>
                      {providerCandidates.length ? (
                        <label className="provider-field">
                          <span>Provider candidate</span>
                          <select
                            disabled={
                              isDownloadingProvider || isDownloadingBulkProvider
                            }
                            onChange={(event) => {
                              setSelectedProviderCandidateId(event.target.value);
                              setManualProviderSourceUrl("");
                              setIsManualProviderSourceOpen(false);
                              setDownloadRightsConfirmed(false);
                              setDownloadBulkRiskAccepted(false);
                              setProviderDownloadMessage(null);
                              setProviderDownloadError(null);
                            }}
                            value={selectedProviderCandidateId}
                          >
                            {providerCandidates.map((candidate) => (
                              <option key={candidate.id} value={candidate.id}>
                                {providerDisplayName(candidate.providerId)} -{" "}
                                {candidate.title} ({candidate.score.overall}%)
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                      {selectedProviderCandidate ? (
                        <div className="provider-candidate">
                          <span className="stat-label">
                            {providerDisplayName(
                              selectedProviderCandidate.providerId
                            )}
                          </span>
                          <strong>{selectedProviderCandidate.title}</strong>
                          <span>
                            {selectedProviderCandidate.artists.join(", ") ||
                              "Unknown artist"}
                          </span>
                          <span>
                            Match score {selectedProviderCandidate.score.overall}%
                          </span>
                          {selectedProviderCandidate.url ? (
                            <span className="provider-candidate-actions">
                              <a
                                href={selectedProviderCandidate.url}
                                rel="noreferrer"
                                target="_blank"
                              >
                                Review source
                              </a>
                              <button
                                className="provider-inline-button"
                                disabled={
                                  isDownloadingProvider ||
                                  isDownloadingBulkProvider
                                }
                                onClick={toggleManualProviderSource}
                                type="button"
                              >
                                <Link2 size={14} />
                                {isManualProviderSourceOpen
                                  ? "Clear manual URL"
                                  : "Enter URL manually"}
                              </button>
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <button
                          className="command secondary"
                          disabled={
                            !selectedDownloadTrack ||
                            isDownloadingProvider ||
                            isDownloadingBulkProvider
                          }
                          onClick={toggleManualProviderSource}
                          title="Enter a known provider source URL"
                          type="button"
                        >
                          <Link2 size={18} />
                          {isManualProviderSourceOpen
                            ? "Clear Manual URL"
                            : "Enter URL Manually"}
                        </button>
                      )}
                      {isManualProviderSourceOpen ? (
                        <div className="provider-manual-source">
                          <label className="provider-field">
                            <span>Manual source URL</span>
                            <input
                              disabled={
                                isDownloadingProvider ||
                                isDownloadingBulkProvider
                              }
                              onChange={(event) => {
                                setManualProviderSourceUrl(event.target.value);
                                setDownloadRightsConfirmed(false);
                                setDownloadBulkRiskAccepted(false);
                                setProviderDownloadMessage(null);
                                setProviderDownloadError(null);
                              }}
                              placeholder="https://www.youtube.com/watch?v=..."
                              type="url"
                              value={manualProviderSourceUrl}
                            />
                          </label>
                          {manualProviderSourceUrlTrimmed ? (
                            <p
                              className={
                                manualProviderSource
                                  ? "provider-queue-note"
                                  : "provider-error"
                              }
                            >
                              {manualProviderSource
                                ? `Manual source: ${providerDisplayName(
                                    manualProviderSource.providerId
                                  )}`
                                : "Use a YouTube or JioSaavn HTTPS URL."}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      <label className="provider-check">
                        <input
                          checked={downloadRightsConfirmed}
                          disabled={
                            isDownloadingProvider || isDownloadingBulkProvider
                          }
                          onChange={(event) =>
                            setDownloadRightsConfirmed(event.target.checked)
                          }
                          type="checkbox"
                        />
                        <span>
                          I am authorized to download this selected source.
                        </span>
                      </label>
                      <label className="provider-check">
                        <input
                          checked={downloadBulkRiskAccepted}
                          disabled={
                            isDownloadingProvider || isDownloadingBulkProvider
                          }
                          onChange={(event) =>
                            setDownloadBulkRiskAccepted(event.target.checked)
                          }
                          type="checkbox"
                        />
                        <span>
                          I understand provider throttling and blocking risk.
                        </span>
                      </label>
                      <button
                        className={`command secondary ${
                          canDownloadProvider ? "" : "disabled"
                        }`}
                        disabled={!canDownloadProvider}
                        onClick={() => void downloadSelectedProviderCandidate()}
                        title="Download selected provider candidate"
                        type="button"
                      >
                        {isDownloadingProvider ? (
                          <Loader2 className="spin" size={18} />
                        ) : (
                          <Download size={18} />
                        )}
                        Download
                      </button>
                      {isDownloadingProvider ? (
                        <div
                          aria-live="polite"
                          className="download-progress"
                          role="status"
                        >
                          <div className="download-progress-meta">
                            <span>Downloading</span>
                            <span>
                              {providerDownloadProfileLabel(
                                downloadFormat,
                                downloadQuality
                              )}
                            </span>
                          </div>
                          <div
                            aria-label="Provider download in progress"
                            className="download-progress-bar"
                            role="progressbar"
                          >
                            <span className="download-progress-fill indeterminate" />
                          </div>
                          <p className="download-progress-note">
                            {providerDownloadStatusLabel ??
                            (selectedDownloadTrack
                              ? `${selectedDownloadTrack.position}. ${selectedDownloadTrack.name}`
                              : "Preparing source")}
                          </p>
                        </div>
                      ) : null}
                      {providerDownloadMessage ? (
                        <p className="provider-success">
                          {providerDownloadMessage}
                        </p>
                      ) : null}
                      {providerDownloadError ? (
                        <p className="provider-error" role="alert">
                          {providerDownloadError}
                        </p>
                      ) : null}
                    </section>
                    <section className="backup-workflow-section">
                      <div>
                        <h3>Bulk playlist</h3>
                        <p>
                          Automatically stage missing tracks with the highest
                          scoring provider match.
                        </p>
                      </div>
                      {downloadTrackOptions.length ? (
                        <p className="provider-queue-note">
                          {numberFormatter.format(downloadTrackOptions.length)}{" "}
                          missing tracks ready
                        </p>
                      ) : unresolvedSpotifyLocalTracks.length ? (
                        <p className="provider-queue-note">
                          No downloadable missing tracks until Spotify local rows
                          are repaired.
                        </p>
                      ) : null}
                      <button
                        className={`command secondary ${
                          canPreviewBulkProvider ? "" : "disabled"
                        }`}
                        disabled={!canPreviewBulkProvider}
                        onClick={() => void previewBulkProviderCandidates()}
                        title="Preview provider selections without downloading"
                        type="button"
                      >
                        {isPreviewingBulkProvider ? (
                          <Loader2 className="spin" size={18} />
                        ) : (
                          <Search size={18} />
                        )}
                        Preview Candidates
                      </button>
                      {bulkCandidatePreview ? (
                        <div className="provider-preview">
                          <div className="download-progress-meta">
                            <span>Dry run</span>
                            <span>
                              {numberFormatter.format(
                                bulkCandidatePreview.downloadableCount
                              )}
                              {" ready"}
                              {bulkCandidatePreview.reviewCount
                                ? ` / ${numberFormatter.format(
                                    bulkCandidatePreview.reviewCount
                                  )} review`
                                : ""}
                              {bulkCandidatePreview.failedCount
                                ? ` / ${numberFormatter.format(
                                    bulkCandidatePreview.failedCount
                                  )} no match`
                                : ""}
                            </span>
                          </div>
                          <div className="provider-preview-list">
                            {visibleBulkPreviewItems.map((item) => (
                              <div
                                className={`provider-preview-item ${
                                  item.bulkEligible
                                    ? "ready"
                                    : item.candidate?.url
                                      ? "review"
                                      : "failed"
                                }`}
                                key={`${item.track.position}-${item.track.id ?? item.track.name}`}
                              >
                                <span>
                                  {item.track.position}. {item.track.name}
                                </span>
                                <strong>{bulkPreviewCandidateLabel(item)}</strong>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                      <label className="provider-check">
                        <input
                          checked={downloadRightsConfirmed}
                          disabled={
                            isDownloadingProvider || isDownloadingBulkProvider
                          }
                          onChange={(event) =>
                            setDownloadRightsConfirmed(event.target.checked)
                          }
                          type="checkbox"
                        />
                        <span>
                          I am authorized to download these previewed sources.
                        </span>
                      </label>
                      <label className="provider-check">
                        <input
                          checked={downloadBulkRiskAccepted}
                          disabled={
                            isDownloadingProvider || isDownloadingBulkProvider
                          }
                          onChange={(event) =>
                            setDownloadBulkRiskAccepted(event.target.checked)
                          }
                          type="checkbox"
                        />
                        <span>
                          I understand provider throttling and blocking risk.
                        </span>
                      </label>
                      <div className="provider-action-row">
                        <button
                          className={`command secondary ${
                            canDownloadBulkProvider ? "" : "disabled"
                          }`}
                          disabled={!canDownloadBulkProvider}
                          onClick={() => void startBulkProviderJob()}
                          title="Start a resumable background bulk backup job"
                          type="button"
                        >
                          {isDownloadingBulkProvider ? (
                            <Loader2 className="spin" size={18} />
                          ) : (
                            <Play size={18} />
                          )}
                          Start Job
                        </button>
                        <button
                          className="icon-command compact"
                          disabled={!canCancelBulkProviderJob}
                          onClick={() => void cancelBulkProviderJob()}
                          title="Cancel bulk job after the current track"
                          type="button"
                        >
                          <XCircle size={18} />
                        </button>
                        <button
                          className="icon-command compact"
                          disabled={!canRetryBulkProviderJob}
                          onClick={() => void retryBulkProviderJob()}
                          title="Retry unfinished bulk job items"
                          type="button"
                        >
                          <RotateCcw size={18} />
                        </button>
                      </div>
                      {bulkDownloadProgress ? (
                        <div
                          aria-live="polite"
                          className="download-progress"
                          role="status"
                        >
                          <div className="download-progress-meta">
                            <span>{bulkDownloadProgress.phase}</span>
                            <span>
                              {`${bulkProgressFinished}/${bulkDownloadProgress.totalCount} (${bulkProgressPercent}%)`}
                            </span>
                          </div>
                          <div
                            aria-label="Bulk download progress"
                            aria-valuemax={bulkDownloadProgress.totalCount}
                            aria-valuemin={0}
                            aria-valuenow={bulkProgressFinished}
                            className="download-progress-bar"
                            role="progressbar"
                          >
                            <span
                              className="download-progress-fill"
                              style={{ width: `${bulkProgressPercent}%` }}
                            />
                          </div>
                          <p className="download-progress-note">
                            {bulkDownloadProgress.trackLabel ??
                              (bulkDownloadProgress.failedCount
                                ? `${bulkDownloadProgress.failedCount} need review`
                                : "Queue complete")}
                          </p>
                        </div>
                      ) : null}
                      {bulkDownloadMessage ? (
                        <p className={bulkDownloadMessageClass}>
                          {bulkDownloadMessage}
                        </p>
                      ) : null}
                      {failedBulkDownloadItems.length ? (
                        <div className="provider-failed-list" role="status">
                          <div className="download-progress-meta">
                            <span>Needs Review</span>
                            <span>
                              {numberFormatter.format(
                                failedBulkDownloadItems.length
                              )}{" "}
                              failed
                            </span>
                          </div>
                          <div className="provider-preview-list">
                            {visibleFailedBulkDownloadItems.map((item) => (
                              <div
                                className="provider-preview-item failed"
                                key={`${item.track.position}-${item.track.id ?? item.track.name}`}
                              >
                                <span>
                                  {item.track.position}. {item.track.name}
                                </span>
                                <strong>
                                  {providerDisplayName(item.providerId)} -{" "}
                                  {item.candidateTitle ?? item.sourceUrl}
                                </strong>
                                <span>{item.error ?? "Provider download failed."}</span>
                                <a
                                  href={item.sourceUrl}
                                  rel="noreferrer"
                                  target="_blank"
                                >
                                  Review source
                                </a>
                              </div>
                            ))}
                            {failedBulkDownloadItems.length >
                            visibleFailedBulkDownloadItems.length ? (
                              <div className="provider-preview-item failed">
                                <span>
                                  {numberFormatter.format(
                                    failedBulkDownloadItems.length -
                                      visibleFailedBulkDownloadItems.length
                                  )}{" "}
                                  more failed tracks
                                </span>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </section>
                  </div>
                  <section className="backup-workflow-section bulk-job-history">
                    <div className="bulk-job-history-header">
                      <div>
                        <h3>Bulk job history</h3>
                        <p>
                          Past bulk jobs for every playlist. Retry unfinished
                          tracks or delete finished jobs you no longer need.
                        </p>
                      </div>
                      <button
                        aria-expanded={isBulkJobHistoryOpen}
                        className="icon-command compact"
                        onClick={() =>
                          setIsBulkJobHistoryOpen((isOpen) => !isOpen)
                        }
                        title={
                          isBulkJobHistoryOpen
                            ? "Hide bulk job history"
                            : "Show bulk job history"
                        }
                        type="button"
                      >
                        {isBulkJobHistoryOpen ? (
                          <ChevronUp size={18} />
                        ) : (
                          <ChevronDown size={18} />
                        )}
                      </button>
                    </div>
                    {isBulkJobHistoryOpen ? (
                      <>
                        <div className="bulk-job-history-controls">
                          <label className="provider-field">
                            <span>Status</span>
                            <select
                              onChange={(event) => {
                                setBulkJobHistoryStatus(event.target.value);
                                setBulkJobHistoryPage(0);
                              }}
                              value={bulkJobHistoryStatus}
                            >
                              <option value="">All statuses</option>
                              <option value="active">Running or queued</option>
                              <option value="completed">Complete</option>
                              <option value="failed">Needs review</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </label>
                          <label className="provider-field">
                            <span>Playlist</span>
                            <select
                              onChange={(event) => {
                                setBulkJobHistoryPlaylistId(event.target.value);
                                setBulkJobHistoryPage(0);
                              }}
                              value={bulkJobHistoryPlaylistId}
                            >
                              <option value="">All playlists</option>
                              {(bulkJobHistory?.playlists ?? []).map(
                                (playlist) => (
                                  <option key={playlist.id} value={playlist.id}>
                                    {playlist.name}
                                  </option>
                                )
                              )}
                              <option value={bulkJobHistoryUnknownPlaylistId}>
                                No playlist recorded
                              </option>
                            </select>
                          </label>
                          <label className="provider-field">
                            <span>Clear finished</span>
                            <select
                              onChange={(event) =>
                                setBulkJobHistoryClearAge(event.target.value)
                              }
                              value={bulkJobHistoryClearAge}
                            >
                              <option value="">Any age</option>
                              <option value="7">Older than 7 days</option>
                              <option value="30">Older than 30 days</option>
                              <option value="90">Older than 90 days</option>
                            </select>
                          </label>
                          <button
                            className="command secondary compact"
                            disabled={bulkJobHistoryStatus === "active"}
                            onClick={() => void clearBulkJobHistory()}
                            title="Delete finished bulk jobs that match the filters"
                            type="button"
                          >
                            <Trash2 size={16} />
                            Clear Finished
                          </button>
                        </div>
                        {bulkJobHistoryError ? (
                          <p className="provider-error" role="alert">
                            {bulkJobHistoryError}
                          </p>
                        ) : null}
                        {bulkJobHistoryMessage ? (
                          <p className="provider-queue-note">
                            {bulkJobHistoryMessage}
                          </p>
                        ) : null}
                        {bulkJobHistory?.jobs.length ? (
                          <div className="bulk-job-history-list">
                            {bulkJobHistory.jobs.map((job) => {
                              const isJobTerminal = isProviderBulkJobTerminal(job);
                              const isDetailOpen =
                                bulkJobHistoryDetail?.id === job.id;

                              return (
                                <div
                                  className={`bulk-job-history-item ${job.status}`}
                                  key={job.id}
                                >
                                  <div className="bulk-job-history-row">
                                    <div className="bulk-job-history-summary">
                                      <strong>
                                        {job.playlist?.name ??
                                          "No playlist recorded"}
                                      </strong>
                                      <span>
                                        {providerBulkJobStatusLabel(job.status)} -{" "}
                                        {numberFormatter.format(
                                          job.completedCount
                                        )}{" "}
                                        of {numberFormatter.format(job.totalCount)}{" "}
                                        backed up
                                        {job.failedCount
                                          ? `, ${numberFormatter.format(
                                              job.failedCount
                                            )} failed`
                                          : ""}
                                      </span>
                                      <span>
                                        Started {formatShortDate(job.createdAt)}
                                        {job.completedAt
                                          ? ` - finished ${formatShortDate(
                                              job.completedAt
                                            )}`
                                          : ""}
                                      </span>
                                    </div>
                                    <div className="bulk-job-history-actions">
                                      <button
                                        aria-expanded={isDetailOpen}
                                        className="icon-command compact"
                                        onClick={() =>
                                          void toggleBulkJobHistoryDetail(job.id)
                                        }
                                        title={
                                          isDetailOpen
                                            ? "Hide job details"
                                            : "Show job details"
                                        }
                                        type="button"
                                      >
                                        {isDetailOpen ? (
                                          <ChevronUp size={18} />
                                        ) : (
                                          <ChevronDown size={18} />
                                        )}
                                      </button>
                                      <button
                                        className="icon-command compact"
                                        disabled={
                                          !isJobTerminal ||
                                          job.completedCount >= job.totalCount ||
                                          isDownloadingBulkProvider
                                        }
                                        onClick={() =>
                                          void retryBulkJobHistoryJob(job.id)
                                        }
                                        title="Retry unfinished tracks in this job"
                                        type="button"
                                      >
                                        <RotateCcw size={18} />
                                      </button>
                                      <button
                                        className="icon-command compact"
                                        disabled={!isJobTerminal}
                                        onClick={() =>
                                          void deleteBulkJobHistoryJob(job)
                                        }
                                        title={
                                          isJobTerminal
                                            ? "Delete this job from the history"
                                            : "Cancel this job before deleting it"
                                        }
                                        type="button"
                                      >
                                        <Trash2 size={18} />
                                      </button>
                                    </div>
                                  </div>
                                  {isDetailOpen && bulkJobHistoryDetail ? (
                                    <div className="bulk-job-history-detail">
                                      <span>
                                        {bulkJobHistoryDetail.request.format.toUpperCase()}{" "}
                                        {bulkJobHistoryDetail.request.quality}{" "}
                                        kbps - diagnostic{" "}
                                        {bulkJobHistoryDetail.diagnosticId}
                                      </span>
                                      {bulkJobHistoryDetailFailedItems.length ? (
                                        <div className="provider-preview-list">
                                          {bulkJobHistoryDetailFailedItems.map(
                                            (item) => (
                                              <div
                                                className="provider-preview-item failed"
                                                key={`${item.track.position}-${item.track.id ?? item.track.name}`}
                                              >
                                                <span>
                                                  {item.track.position}.{" "}
                                                  {item.track.name}
                                                </span>
                                                <strong>
                                                  {providerDisplayName(
                                                    item.providerId
                                                  )}{" "}
                                                  -{" "}
                                                  {item.candidateTitle ??
                                                    item.sourceUrl}
                                                </strong>
                                                <span>
                                                  {item.error ??
                                                    "Provider download failed."}
                                                </span>
                                                <a
                                                  href={item.sourceUrl}
                                                  rel="noreferrer"
                                                  target="_blank"
                                                >
                                                  Review source
                                                </a>
                                              </div>
                                            )
                                          )}
                                        </div>
                                      ) : (
                                        <span>No failed tracks in this job.</span>
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="provider-queue-note">
                            {isLoadingBulkJobHistory
                              ? "Loading bulk job history"
                              : bulkJobHistory
                                ? "No bulk jobs match these filters."
                                : "Bulk job history is unavailable."}
                          </p>
                        )}
                        {bulkJobHistory &&
                        bulkJobHistory.totalCount > bulkJobHistoryPageSize ? (
                          <div className="bulk-job-history-pager">
                            <button
                              className="command secondary compact"
                              disabled={bulkJobHistoryPage <= 0}
                              onClick={() =>
                                setBulkJobHistoryPage((page) => page - 1)
                              }
                              type="button"
                            >
                              Newer
                            </button>
                            <span>
                              Page {bulkJobHistoryPage + 1} of{" "}
                              {bulkJobHistoryPageCount} -{" "}
                              {numberFormatter.format(bulkJobHistory.totalCount)}{" "}
                              jobs
                            </span>
                            <button
                              className="command secondary compact"
                              disabled={
                                bulkJobHistoryPage >= bulkJobHistoryPageCount - 1
                              }
                              onClick={() =>
                                setBulkJobHistoryPage((page) => page + 1)
                              }
                              type="button"
                            >
                              Older
                            </button>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </section>
                  </div>
                </div>
              ) : null}

              {sourceKind === "playlist" && selectedPlaylistId ? (
                <PlaylistSortPanel
                  canSort={canSortSelectedPlaylist}
                  disabledReason={
                    isLoadingTracks
                      ? "Wait for the playlist to finish loading"
                      : "Spotify only lets you reorder playlists you own or collaborate on"
                  }
                  key={selectedPlaylistId}
                  onSorted={handlePlaylistSorted}
                  playlistId={selectedPlaylistId}
                  tracks={sortableSelectedPlaylistTracks}
                />
              ) : null}

              {isLoadingTracks ? (
                <div className="loading-state">
                  <Loader2 className="spin" size={28} />
                  <span>Loading tracks</span>
                </div>
              ) : activeSource ? (
                <>
                  <div className="section-heading track-table-heading">
                    <div>
                      <span className="stat-label">Track backup status</span>
                      <p>
                        Available Spotify tracks in the selected source, with
                        their current Navidrome match status.
                      </p>
                    </div>
                    {spotifyBuTaggedDeleteCount ? (
                      <button
                        className="command secondary danger compact"
                        disabled={!canDeleteSpotifyBuTaggedTracks}
                        onClick={() =>
                          void deleteSpotifyBuTaggedLibraryTracks()
                        }
                        title="Delete TrackKeep-tagged files from this source so they can be redownloaded"
                        type="button"
                      >
                        {isDeletingSpotifyBuTaggedTracks ? (
                          <Loader2 className="spin" size={16} />
                        ) : (
                          <Trash2 size={16} />
                        )}
                        Delete TrackKeep Files
                      </button>
                    ) : null}
                  </div>
                  <div className="track-table">
                    <div className="track-row track-head">
                      <span>#</span>
                      <span>Track</span>
                      <span className="track-cell">Album</span>
                      <span className="track-cell">Backup</span>
                      <span className="track-cell">Time</span>
                    </div>
                    {tracks.map((track) => {
                      const libraryMatch = libraryMatchesByPosition.get(
                        track.position
                      );

                      return (
                        <div
                          className="track-row"
                          key={`${track.position}-${track.id}`}
                        >
                          <span className="track-cell">{track.position}</span>
                          <span className="track-meta">
                            <span className="track-title">{track.name}</span>
                            <span className="track-subtitle">
                              {track.artists.join(", ") || "Unknown artist"}
                            </span>
                          </span>
                          <span className="track-cell">
                            {trackAlbumLabel(track)}
                          </span>
                          <span className="track-cell library-cell">
                            {renderLibraryMatch(
                              track,
                              libraryMatch,
                              libraryIndex,
                              {
                                isOrganizing:
                                  organizingTrackPositionSet.has(track.position),
                                isUpdatingOrganizeIgnore:
                                  organizeIgnoreTrackPositionSet.has(
                                    track.position
                                  ),
                                onClearOrganizeIgnore: () =>
                                  void updateTrackOrganizeIgnore(track, "clear"),
                                onOrganize: () =>
                                  libraryMatch
                                    ? openTrackOrganizeDialog(track, libraryMatch)
                                    : void organizeLibraryMatches([
                                        track.position
                                      ]),
                                onDelete: libraryMatch?.matchedTrack
                                  ?.relativePath
                                  ? () =>
                                      void deleteLibraryTrack(
                                        libraryMatch.matchedTrack?.relativePath ??
                                          ""
                                      )
                                  : undefined,
                                onSearchMissing: () =>
                                  void openMissingBackupActions(track),
                                deleteDisabled:
                                  Boolean(deletingLibraryTrackPath) ||
                                  isAnyOrganizationRunning ||
                                  isSearchingProvider ||
                                  isDownloadingProvider ||
                                  isDownloadingBulkProvider,
                                isDeleting:
                                  deletingLibraryTrackPath ===
                                  libraryMatch?.matchedTrack?.relativePath,
                                organizeDisabled: isAnyOrganizationRunning,
                                searchDisabled:
                                  isSearchingProvider ||
                                  isDownloadingProvider ||
                                  isDownloadingBulkProvider ||
                                  isPreviewingBulkProvider
                              }
                            )}
                          </span>
                          <span className="track-cell">
                            {formatDuration(track.durationMs)}
                          </span>
                        </div>
                      );
                    })}
                    {!tracks.length ? (
                      <div className="track-table-empty">
                        No currently available tracks in this source.
                      </div>
                    ) : null}
                  </div>
                  {unavailableTracks.length ? (
                    <section className="unavailable-track-section">
                      <div className="section-heading">
                        <span className="stat-label">
                          Unavailable · {numberFormatter.format(unavailableTracks.length)}
                        </span>
                        <p>
                          Spotify currently reports these playlist items as
                          unavailable. A Local copy badge confirms that the
                          audio still exists in your library and remains
                          eligible for playlist sync.
                        </p>
                      </div>
                      <div className="track-table unavailable-track-table">
                        <div className="track-row track-head">
                          <span>#</span>
                          <span>Track</span>
                          <span className="track-cell">Album</span>
                          <span className="track-cell">Status</span>
                          <span className="track-cell">Time</span>
                        </div>
                        {unavailableTracks.map((track) => {
                          const localMatch =
                            unavailableLibraryMatchesByPosition.get(
                              track.position
                            );

                          return (
                            <div
                              className="track-row unavailable-track-row"
                              key={`unavailable-${track.position}-${
                                track.id ?? track.name
                              }`}
                            >
                              <span className="track-cell">{track.position}</span>
                              <span className="track-meta">
                                <span className="track-title">{track.name}</span>
                                <span className="track-subtitle">
                                  {track.artists.join(", ") ||
                                    "Spotify metadata unavailable"}
                                </span>
                                <span className="track-unavailable-reason">
                                  {track.metadataWarning ??
                                    "Spotify reports this track as unavailable."}
                                </span>
                              </span>
                              <span className="track-cell">
                                {track.album === "Unknown Album"
                                  ? "Metadata unavailable"
                                  : track.album}
                              </span>
                              <span className="track-cell library-cell">
                                <span className="track-status-actions">
                                  <span className="track-status unavailable">
                                    Unavailable
                                  </span>
                                  {localMatch?.exists ? (
                                    <span
                                      className="track-status exists"
                                      title={`Local copy: ${
                                        localMatch.matchedTrack?.relativePath ??
                                        "indexed file"
                                      }`}
                                    >
                                      <CheckCircle2 size={13} />
                                      Local copy
                                    </span>
                                  ) : null}
                                </span>
                              </span>
                              <span className="track-cell">
                                {track.durationMs
                                  ? formatDuration(track.durationMs)
                                  : "—"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ) : null}
                </>
              ) : (
                <div className="empty-state">
                  <ListMusic size={30} />
                  <span>No {sourceKindLabel(sourceKind).toLowerCase()} selected</span>
                </div>
              )}
            </div>
          </section>

          <aside
            className={`panel ops-panel ${
              isOpsPanelExpanded ? "expanded" : "collapsed"
            }`}
          >
            <div className="ops-summary">
              <ul aria-label="Backup sources status" className="ops-summary-list">
                <li title={musicServerStatusLabel ?? musicServerScanLabel}>
                  <span
                    className={`ops-dot ${
                      musicServerScanRunning
                        ? "busy"
                        : musicServerApiReady
                          ? "ok"
                          : "warn"
                    }`}
                  />
                  <strong>Navidrome</strong>
                  <span>
                    {musicServerScanRunning
                      ? "scanning"
                      : musicServerApiReady
                        ? "ready"
                        : "needs attention"}
                  </span>
                </li>
                <li title={libraryIndexLabel}>
                  <span
                    className={`ops-dot ${
                      isScanningLibrary
                        ? "busy"
                        : libraryIndex?.trackCount && !libraryIndex.stale
                          ? "ok"
                          : "warn"
                    }`}
                  />
                  <strong>Library index</strong>
                  <span>
                    {isScanningLibrary
                      ? "indexing"
                      : libraryIndex
                        ? `${numberFormatter.format(libraryIndex.trackCount)} tracks${
                            libraryIndex.generatedAt
                              ? ` · ${formatShortDate(libraryIndex.generatedAt)}`
                              : ""
                          }`
                        : "checking"}
                  </span>
                </li>
                <li title={musicLibraryStatusLabel}>
                  <span
                    className={`ops-dot ${musicLibraryReady ? "ok" : "warn"}`}
                  />
                  <strong>Folder</strong>
                  <span>{musicLibraryReady ? "ready" : "needs attention"}</span>
                </li>
                {plexSettings?.enabled ? (
                  <li title={plexSettings.status.message}>
                    <span
                      className={`ops-dot ${
                        plexSettings.status.state === "ready" ? "ok" : "warn"
                      }`}
                    />
                    <strong>Plex</strong>
                    <span>
                      {plexSettings.status.state === "ready"
                        ? "ready"
                        : "needs attention"}
                    </span>
                  </li>
                ) : null}
              </ul>
              <div className="ops-summary-actions">
                <button
                  className="icon-command"
                  disabled={musicServerScanControlsDisabled}
                  onClick={() => void startMusicServerScanAction("quick")}
                  title="Start quick Navidrome scan"
                  type="button"
                >
                  <RefreshCw
                    className={
                      musicServerScanBusy === "quick" || musicServerScanRunning
                        ? "spin"
                        : undefined
                    }
                    size={16}
                  />
                  Scan
                </button>
                <button
                  aria-controls="backup-sources-details"
                  aria-expanded={isOpsPanelExpanded}
                  className="icon-command"
                  onClick={() => setIsOpsPanelExpanded((current) => !current)}
                  type="button"
                >
                  Details
                  {isOpsPanelExpanded ? (
                    <ChevronUp size={16} />
                  ) : (
                    <ChevronDown size={16} />
                  )}
                </button>
              </div>
            </div>
            <div
              className="ops-body"
              hidden={!isOpsPanelExpanded}
              id="backup-sources-details"
            >
              <div className="ops-column ops-scan-column">
                <div className="provider-row with-action index-row navidrome-scan-row">
                <span
                  className={`provider-icon ${
                    musicServerScanRunning
                      ? "green"
                      : musicServerApiReady
                        ? "teal"
                        : "amber"
                  }`}
                >
                  {musicServerScanRunning ? (
                    <RefreshCw className="spin" size={18} />
                  ) : (
                    <Server size={18} />
                  )}
                </span>
                <span className="provider-content">
                  <h3>Navidrome scan</h3>
                  <p>{musicServerScanLabel}</p>
                  {musicServerScanDetailRows.length ? (
                    <div className="navidrome-scan-details">
                      {musicServerScanDetailRows.map((detail, index) => (
                        <p
                          className={
                            index === 0 ? "navidrome-scan-detail-type" : undefined
                          }
                          key={detail}
                        >
                          {detail}
                        </p>
                      ))}
                    </div>
                  ) : null}
                  {musicServerScan?.error &&
                  musicServerScan.error !== musicServerScan.message ? (
                    <p>{musicServerScan.error}</p>
                  ) : null}
                  <div className="navidrome-scan-actions">
                    <button
                      className="icon-command index-command"
                      disabled={musicServerScanControlsDisabled}
                      onClick={() => void startMusicServerScanAction("quick")}
                      title="Start quick Navidrome scan"
                      type="button"
                    >
                      {musicServerScanBusy === "quick" ? (
                        <Loader2 className="spin" size={18} />
                      ) : (
                        <RefreshCw size={18} />
                      )}
                      Quick
                    </button>
                    <button
                      className="icon-command index-command"
                      disabled={musicServerScanControlsDisabled}
                      onClick={() => void startMusicServerScanAction("full")}
                      title="Start full Navidrome scan"
                      type="button"
                    >
                      {musicServerScanBusy === "full" ? (
                        <Loader2 className="spin" size={18} />
                      ) : (
                        <Search size={18} />
                      )}
                      Full
                    </button>
                  </div>
                  {musicServerScanRunning ? (
                    <div
                      aria-live="polite"
                      className="download-progress navidrome-scan-progress"
                      role="status"
                    >
                      <div className="download-progress-meta">
                        <span>{musicServerScanProgressLabel}</span>
                        <span>
                          {numberFormatter.format(musicServerScan?.count ?? 0)}{" "}
                          files
                        </span>
                      </div>
                      <div
                        aria-label="Navidrome scan in progress"
                        className="download-progress-bar"
                        role="progressbar"
                      >
                        <span className="download-progress-fill indeterminate" />
                      </div>
                      <p className="download-progress-note">
                        {musicServerScan?.elapsedSeconds != null
                          ? `${formatDurationSeconds(
                              musicServerScan.elapsedSeconds
                            )} elapsed`
                          : "Waiting for Navidrome scan progress."}
                      </p>
                    </div>
                  ) : null}
                </span>
                </div>
              </div>

              <div
                className={`ops-status-grid ${
                  plexSettings?.enabled ? "" : "without-plex"
                }`}
              >
              <div className="ops-column ops-library-column">
              <div className="provider-row with-action index-row ops-index-card">
                <span
                  className={`provider-icon ${
                    libraryIndex?.trackCount ? "green" : "teal"
                  }`}
                >
                  <HardDrive size={18} />
                </span>
                <span className="provider-content">
                  <h3>Library index</h3>
                  <p>{libraryIndexLabel}</p>
                  {libraryIndexScanLabel ? <p>{libraryIndexScanLabel}</p> : null}
                  {libraryIndex?.musicLibraryScan ? (
                    <p>{libraryIndex.musicLibraryScan.message}</p>
                  ) : null}
                  {libraryIndex?.skippedExamples?.length ? (
                    <p>
                      Skipped first:{" "}
                      {libraryIndex.skippedExamples
                        .map((skip) => `${skip.relativePath} (${skip.reason})`)
                        .join("; ")}
                    </p>
                  ) : null}
                  <button
                    className="icon-command index-command"
                    disabled={!musicLibraryReady || isScanningLibrary}
                    onClick={() => void scanMusicLibrary()}
                    title="Run Library Index"
                    type="button"
                  >
                    <RefreshCw
                      className={isScanningLibrary ? "spin" : undefined}
                      size={18}
                    />
                    Run Index
                  </button>
                </span>
              </div>
              {plexSettings?.enabled ? (
                <div className="provider-row ops-plex-card">
                  <span
                    className={`provider-icon ${
                      plexSettings.status.state === "ready" ? "green" : "amber"
                    }`}
                  >
                    {plexSettings.status.state === "ready" ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <Server size={18} />
                    )}
                  </span>
                  <span>
                    <h3>Plex API</h3>
                    <p>{plexSettings.status.message}</p>
                  </span>
                </div>
              ) : null}
              </div>

              <div className="ops-column ops-nav-column">
              <div className="provider-row ops-folder-card">
                <span
                  className={`provider-icon ${
                    musicLibraryReady ? "green" : "amber"
                  }`}
                >
                  {musicLibraryReady ? (
                    <CheckCircle2 size={18} />
                  ) : (
                    <HardDrive size={18} />
                  )}
                </span>
                <span>
                  <h3>Navidrome folder</h3>
                  <p>{musicLibraryStatusLabel}</p>
                </span>
              </div>
              {musicServerStatusLabel ? (
                <div className="provider-row ops-api-card">
                  <span
                    className={`provider-icon ${
                      musicLibraryStatus?.server.state === "ready" ||
                      musicLibraryStatus?.server.state === "scan_requested"
                        ? "green"
                        : musicLibraryStatus?.server.state === "not_configured"
                          ? "teal"
                          : "amber"
                    }`}
                  >
                    {musicLibraryStatus?.server.state === "ready" ||
                    musicLibraryStatus?.server.state === "scan_requested" ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <HardDrive size={18} />
                    )}
                  </span>
                  <span>
                    <h3>Navidrome API</h3>
                    <p>{musicServerStatusLabel}</p>
                  </span>
                </div>
              ) : null}
              </div>
              </div>
            </div>
          </aside>
        </section>
      ) : (
        <section className="connect-grid">
          <div className="panel connect-panel">
            <p className="eyebrow">Connection</p>
            <h2>Connect Spotify</h2>
            <p className="muted">
              Start by loading the Spotify library you want to preserve locally.
            </p>
            {spotifyAuthConfig?.redirectUri ? (
              <div className="path-readout">
                <span className="stat-label">Spotify redirect URI</span>
                <span>{spotifyAuthConfig.redirectUri}</span>
              </div>
            ) : null}
            {spotifyAuthConfig?.redirectUriWarning ? (
              <div className="alert inline">
                <ShieldCheck size={18} />
                <span>{spotifyAuthConfig.redirectUriWarning}</span>
              </div>
            ) : null}
            <div className="connect-actions">
              <a
                className={`command green ${
                  spotifyConnectDisabled ? "disabled" : ""
                }`}
                aria-disabled={spotifyConnectDisabled}
                href={spotifyConnectDisabled ? undefined : spotifyLoginHref}
                tabIndex={spotifyConnectDisabled ? -1 : undefined}
                title={
                  spotifyAuthConfig
                    ? "Connect Spotify"
                    : "Loading Spotify auth configuration"
                }
              >
                <LogIn size={18} />
                Connect Spotify
              </a>
              <button
                className="icon-command"
                onClick={() => void loadSession()}
                title="Refresh session"
                type="button"
              >
                <RefreshCw size={18} />
                Refresh
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <ShieldCheck size={20} />
                <div>
                <h2>Backup Pipeline</h2>
                <p className="muted">Spotify source to Navidrome-ready files</p>
                </div>
              </div>
            </div>
            <div className="signal-grid">
              <div className="signal ready">
                <h3>Spotify source</h3>
                <p className="muted">Playlists, songs, albums, and metadata backups</p>
              </div>
              <div className="signal locked">
                <h3>Local backup target</h3>
                <p className="muted">{musicLibraryStatusLabel}</p>
              </div>
              <div className="signal waiting">
                <h3>Missing track sourcing</h3>
                <p className="muted">YouTube first, then JioSaavn</p>
              </div>
            </div>
          </div>
        </section>
      )}
      {trackOrganizeDialog ? (
        <div className="dialog-backdrop" onClick={closeTrackOrganizeDialog}>
          <section
            aria-labelledby="track-organize-title"
            aria-modal="true"
            className="track-organize-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <div className="dialog-header">
              <span className="provider-icon amber">
                <HardDrive size={18} />
              </span>
              <div>
                <p className="eyebrow">Track organize</p>
                <h2 id="track-organize-title">
                  {trackOrganizeDialog.track.name}
                </h2>
                <p>
                  {trackOrganizeDialog.match.matchedTrack?.relativePath ??
                    "Matched Navidrome file"}
                </p>
              </div>
              <button
                className="icon-command dialog-close"
                onClick={closeTrackOrganizeDialog}
                title="Close"
                type="button"
              >
                <XCircle size={18} />
              </button>
            </div>
            <div className="organize-choice-summary">
              <span>
                <span className="stat-label">Current</span>
                <span>
                  {trackOrganizeDialog.match.matchedTrack?.relativePath ??
                    "Indexed match"}
                </span>
              </span>
              <span>
                <span className="stat-label">Auto target</span>
                <span>
                  {trackOrganizeDialog.match.recommendedRelativePath ??
                    trackOrganizeDialog.match.expectedFolder}
                </span>
              </span>
            </div>
            <div className="organize-choice-actions">
              <button
                className="command"
                disabled={isAnyOrganizationRunning}
                onClick={() => void autoOrganizeDialogTrack()}
                title="Move this file into the TrackKeep organize scheme"
                type="button"
              >
                {isAnyOrganizationRunning ? (
                  <Loader2 className="spin" size={18} />
                ) : (
                  <RotateCcw size={18} />
                )}
                Auto Organize
              </button>
              <button
                className="command secondary"
                disabled={isAnyOrganizationRunning}
                onClick={() =>
                  void updateTrackOrganizeIgnore(
                    trackOrganizeDialog.track,
                    "ignore"
                  )
                }
                title="Keep this file where TrackKeep found it"
                type="button"
              >
                {isAnyOrganizationRunning ? (
                  <Loader2 className="spin" size={18} />
                ) : (
                  <CheckCircle2 size={18} />
                )}
                Ignore current location
              </button>
            </div>
          </section>
        </div>
      ) : null}
      <footer className="app-footer">
        <span>TrackKeep</span>
        <span>v{appInfo?.version ?? "..."}</span>
        <span>{appInfo?.branch ?? "..."} branch</span>
      </footer>
    </main>
  );
}

function spotifyAuthUrl(appBaseUrl: string | undefined, path: string) {
  if (!appBaseUrl) {
    return path;
  }

  try {
    return new URL(path, appBaseUrl).toString();
  } catch {
    return path;
  }
}

function spotifyAuthErrorMessage(error: string) {
  if (error === "missing_spotify_client_id") {
    return "Spotify Client ID is not configured.";
  }

  if (error === "missing_oauth_state") {
    return "Spotify returned without the saved login state. Open TrackKeep from the redirect URI host shown below, then connect again.";
  }

  if (error === "oauth_state_mismatch") {
    return "Spotify returned a different login state than the one TrackKeep started. Try Connect Spotify again from this tab.";
  }

  if (error === "token_exchange_failed") {
    return "Spotify approved the login, but TrackKeep could not exchange the callback code for a session.";
  }

  return error.replace(/_/g, " ");
}

function redirectToLogin() {
  const nextPath = `${window.location.pathname}${window.location.search}`;
  const params = new URLSearchParams();

  if (nextPath && nextPath !== "/" && !nextPath.startsWith("//")) {
    params.set("next", nextPath);
  }

  window.location.href = params.size ? `/login?${params}` : "/login";
}

async function fetchJson<T>(url: string) {
  const response = await fetch(url, {
    cache: "no-store"
  });

  return responseJson<T>(response);
}

async function postJson<T>(url: string, body: unknown) {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    cache: "no-store",
    headers: {
      "Content-Type": "application/json"
    },
    method: "POST"
  });

  return responseJson<T>(response);
}

async function deleteJson<T>(url: string, body: unknown) {
  const response = await fetch(url, {
    body: JSON.stringify(body),
    cache: "no-store",
    headers: {
      "Content-Type": "application/json"
    },
    method: "DELETE"
  });

  return responseJson<T>(response);
}

async function postProviderBulkPreviewStream(
  body: unknown,
  onProgress: (event: ProviderBulkPreviewProgressEvent) => void
): Promise<ProviderBulkCandidatePreview> {
  const response = await fetch("/api/providers/download/bulk/preview", {
    body: JSON.stringify({
      ...(isRecord(body) ? body : {}),
      stream: true
    }),
    cache: "no-store",
    headers: {
      Accept: "application/x-ndjson",
      "Content-Type": "application/json"
    },
    method: "POST"
  });

  if (!response.ok) {
    await responseJson<never>(response);
    throw new Error("Provider preview request failed.");
  }

  if (!response.body) {
    throw new Error("Provider preview did not return progress updates.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pendingText = "";
  const streamState: {
    preview: ProviderBulkCandidatePreview | null;
  } = {
    preview: null
  };

  const handleLine = (line: string) => {
    const event = parseProviderBulkPreviewStreamEvent(line);

    if (event.type === "progress") {
      onProgress(event);
      return;
    }

    if (event.type === "complete") {
      streamState.preview = event.preview;
      return;
    }

    throw new Error(event.error || "TrackKeep could not preview candidates.");
  };

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    pendingText += decoder.decode(value, {
      stream: true
    });
    pendingText = consumeProviderBulkPreviewLines(pendingText, handleLine);
  }

  pendingText += decoder.decode();
  consumeProviderBulkPreviewLines(pendingText, handleLine, true);

  if (!streamState.preview) {
    throw new Error("Provider preview finished without candidate results.");
  }

  return streamState.preview;
}

function consumeProviderBulkPreviewLines(
  pendingText: string,
  handleLine: (line: string) => void,
  consumeRemainder = false
) {
  let lineBreakIndex = pendingText.indexOf("\n");

  while (lineBreakIndex !== -1) {
    const line = pendingText.slice(0, lineBreakIndex).trim();

    if (line) {
      handleLine(line);
    }

    pendingText = pendingText.slice(lineBreakIndex + 1);
    lineBreakIndex = pendingText.indexOf("\n");
  }

  if (consumeRemainder) {
    const line = pendingText.trim();

    if (line) {
      handleLine(line);
    }

    return "";
  }

  return pendingText;
}

function parseProviderBulkPreviewStreamEvent(
  line: string
): ProviderBulkPreviewStreamEvent {
  const parsed = JSON.parse(line) as unknown;

  if (!isRecord(parsed)) {
    throw new Error("Provider preview returned an invalid progress update.");
  }

  if (parsed.type === "progress") {
    return {
      completedCount: numericStreamValue(parsed.completedCount),
      failedCount: numericStreamValue(parsed.failedCount),
      totalCount: numericStreamValue(parsed.totalCount),
      trackLabel:
        typeof parsed.trackLabel === "string" ? parsed.trackLabel : undefined,
      type: "progress"
    };
  }

  if (parsed.type === "complete" && isRecord(parsed.preview)) {
    return {
      preview: parsed.preview as unknown as ProviderBulkCandidatePreview,
      type: "complete"
    };
  }

  if (parsed.type === "error") {
    return {
      error:
        typeof parsed.error === "string"
          ? parsed.error
          : "TrackKeep could not preview candidates.",
      type: "error"
    };
  }

  throw new Error("Provider preview returned an unknown progress update.");
}

function numericStreamValue(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

async function waitForProviderDownload(
  response: ProviderDownloadResponse,
  onStatus?: (job: ProviderDownloadJob) => void
) {
  if (response.download) {
    return response.download;
  }

  const initialJob = response.job;

  if (!initialJob) {
    throw new Error("Provider download did not return a job.");
  }

  let job: ProviderDownloadJob = initialJob;

  onStatus?.(job);

  for (let attempt = 0; attempt < maxProviderDownloadPollAttempts; attempt += 1) {
    if (job.status === "completed") {
      if (job.download) {
        return job.download;
      }

      throw new Error("Provider download completed without file details.");
    }

    if (job.status === "failed") {
      throw new Error(providerDownloadFailureMessage(job));
    }

    await wait(providerDownloadPollIntervalMs);

    const statusResponse = await fetchJson<ProviderDownloadResponse>(
      `/api/providers/download/status/${encodeURIComponent(job.id)}`
    );

    if (statusResponse.download) {
      return statusResponse.download;
    }

    if (!statusResponse.job) {
      throw new Error("Provider download status response was incomplete.");
    }

    job = statusResponse.job;
    onStatus?.(job);
  }

  throw new Error(
    `Provider download is still running. Diagnostic ID: ${job.diagnosticId}.`
  );
}

function providerDownloadJobLabel(job: ProviderDownloadJob) {
  const trackLabel = job.request.trackPosition
    ? `${job.request.trackPosition}. ${job.request.trackName}`
    : job.request.trackName || providerDisplayName(job.request.providerId);

  return `${providerDownloadJobStatusLabel(job.status)} - ${trackLabel}. Diagnostic ID: ${job.diagnosticId}`;
}

function providerDownloadJobStatusLabel(status: ProviderDownloadJobStatus) {
  if (status === "completed") {
    return "Finalizing";
  }

  if (status === "failed") {
    return "Failed";
  }

  if (status === "queued") {
    return "Queued";
  }

  return "Downloading";
}

function providerDownloadFailureMessage(job: ProviderDownloadJob) {
  return [
    job.error || "Provider download failed.",
    job.diagnosticId ? `Diagnostic ID: ${job.diagnosticId}.` : ""
  ]
    .filter(Boolean)
    .join(" ");
}

type ResponseBody = Record<string, unknown>;

async function responseJson<T>(response: Response) {
  const rawText = await response.text().catch(() => "");
  const responseBody = parseResponseBody(rawText);

  if (!response.ok) {
    throw new Error(responseErrorMessage(response, responseBody, rawText));
  }

  return responseBody as T;
}

function parseResponseBody(rawText: string): ResponseBody {
  if (!rawText.trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(rawText) as unknown;

    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as ResponseBody)
      : {};
  } catch {
    return {};
  }
}

function responseErrorMessage(
  response: Response,
  responseBody: ResponseBody,
  rawText: string
) {
  const bodyError =
    typeof responseBody.error === "string" ? responseBody.error.trim() : "";
  const diagnosticId =
    typeof responseBody.diagnosticId === "string"
      ? responseBody.diagnosticId.trim()
      : "";
  const statusLabel = `HTTP ${response.status}${
    response.statusText ? ` ${response.statusText}` : ""
  }`;
  const fallbackBody = bodyError ? "" : truncateResponseText(rawText);

  return [
    bodyError || "Request failed.",
    `(${statusLabel})`,
    fallbackBody ? `Response: ${fallbackBody}` : "",
    diagnosticId && !bodyError.includes(diagnosticId)
      ? `Diagnostic ID: ${diagnosticId}.`
      : ""
  ]
    .filter(Boolean)
    .join(" ");
}

function isGatewayTimeoutError(error: unknown) {
  const message = errorMessage(error);

  return message.includes("(HTTP 504") || message.includes("Gateway Time-out");
}

function truncateResponseText(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();

  return normalized.length > 280
    ? `${normalized.slice(0, 277)}...`
    : normalized;
}

function normalizeRelativePath(value: string) {
  return value.replace(/\\/g, "/").replace(/^\/+/, "");
}

function relativeDirectoryFromPath(value: string) {
  const segments = value.split("/").filter(Boolean);

  return segments.length > 1 ? segments.slice(0, -1).join("/") : "";
}

function fileNameFromPath(value: string) {
  return value.split("/").filter(Boolean).at(-1) ?? "Downloaded track";
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

function formatMoveFailure(failure: MusicLibraryMoveFailure) {
  const code = failure.code ? `${failure.code}: ` : "";
  const action = failure.stage === "tag" ? "Tagging failed" : "Move failed";

  return `${failure.trackPosition}. ${failure.trackName} - ${action}: ${code}${failure.message} Source: ${failure.sourcePath} Target: ${failure.targetPath}`;
}

function parseMusicLibraryPlaylistSyncMode(
  value: string
): MusicLibraryPlaylistSyncMode {
  if (value === "append" || value === "fullsync") {
    return value;
  }

  return "replace";
}

function parseMusicLibraryPlaylistSyncTarget(
  value: string
): MusicLibraryPlaylistSyncTarget {
  return value === "plex" ? "plex" : "navidrome";
}

function playlistSyncTargetLabel(target: MusicLibraryPlaylistSyncTarget) {
  return target === "plex" ? "Plex" : "Navidrome";
}

function playlistButtonTitle(
  name: string,
  unavailableTrackCount: number,
  metadataExportedAt?: string
) {
  const details = [name];

  if (unavailableTrackCount > 0) {
    details.push(
      `${numberFormatter.format(unavailableTrackCount)} unavailable on Spotify`
    );
  }

  if (metadataExportedAt) {
    details.push(`Metadata saved ${formatShortDate(metadataExportedAt)}`);
  }

  return details.join(" · ");
}

function musicLibraryPlaylistSyncModeLabel(mode: MusicLibraryPlaylistSyncMode) {
  if (mode === "append") {
    return "Append";
  }

  return mode === "fullsync" ? "Full sync" : "Replace";
}

function playlistAutoSyncStorageKey(
  playlistId: string,
  target: MusicLibraryPlaylistSyncTarget
) {
  return `${playlistAutoSyncStoragePrefix}:${playlistId}:${target}`;
}

function readPlaylistAutoSyncTargets(playlistId: string) {
  try {
    return {
      navidrome:
        window.localStorage.getItem(
          playlistAutoSyncStorageKey(playlistId, "navidrome")
        ) === "true",
      plex:
        window.localStorage.getItem(
          playlistAutoSyncStorageKey(playlistId, "plex")
        ) === "true"
    } satisfies Record<MusicLibraryPlaylistSyncTarget, boolean>;
  } catch {
    return { ...defaultPlaylistAutoSyncTargets };
  }
}

function writePlaylistAutoSyncTarget(
  playlistId: string,
  target: MusicLibraryPlaylistSyncTarget,
  enabled: boolean
) {
  try {
    const storageKey = playlistAutoSyncStorageKey(playlistId, target);

    if (enabled) {
      window.localStorage.setItem(storageKey, "true");
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {
    // The checkbox still works for this session when local storage is blocked.
  }
}

function formatDuration(durationMs: number) {
  const totalSeconds = Math.round(durationMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function canReadPlaylistTracks(
  playlist: PlaylistSummary,
  currentUserId?: string
) {
  return (
    !currentUserId ||
    playlist.ownerId === currentUserId ||
    playlist.collaborative
  );
}

function getPlaylistBackupStatus(
  tracks: BackupTrack[],
  libraryMatches: LibraryMatch[],
  unavailableTrackCount = 0,
  snapshotId?: string
): PlaylistBackupStatus {
  const matchesByPosition = new Map(
    libraryMatches.map((match) => [match.trackPosition, match] as const)
  );
  const missingTrackCount = tracks.filter(
    (track) =>
      isUnresolvedSpotifyLocalTrack(track) ||
      !matchesByPosition.get(track.position)?.exists
  ).length;

  return {
    backedUp:
      tracks.length + unavailableTrackCount > 0 && missingTrackCount === 0,
    missingTrackCount,
    snapshotId,
    trackCount: tracks.length,
    unavailableTrackCount
  };
}

function isUnresolvedSpotifyLocalTrack(track: BackupTrack) {
  return track.metadataStatus === "spotify-local-unresolved";
}

function spotifyLocalRepairMessage(track: BackupTrack) {
  return (
    track.metadataWarning ??
    "Spotify returned this playlist row as a local file instead of a catalog track. Remove and re-add the Spotify catalog track before backing it up."
  );
}

function trackAlbumLabel(track: BackupTrack) {
  return isUnresolvedSpotifyLocalTrack(track)
    ? "Spotify local file"
    : track.album || "Unknown";
}

function getPlaylistMissingBackupTrackCount(
  playlist: PlaylistSummary,
  backupStatus: PlaylistBackupStatus | undefined,
  metadataBackup: PlaylistMetadataBackup | undefined
) {
  if (backupStatus) {
    return (
      backupStatus.missingTrackCount +
      Math.max(
        0,
        playlist.tracksTotal -
          backupStatus.trackCount -
          (backupStatus.unavailableTrackCount ?? 0)
      )
    );
  }

  if (!metadataBackup) {
    return 0;
  }

  return Math.max(0, playlist.tracksTotal - metadataBackup.trackCount);
}

function isPlaylistBackupStatusStale(
  playlist: PlaylistSummary,
  backupStatus: PlaylistBackupStatus | undefined
) {
  return Boolean(
    backupStatus &&
      playlist.snapshotId &&
      backupStatus.snapshotId !== playlist.snapshotId
  );
}

function playlistMissingBackupTitle(missingTrackCount: number) {
  const trackLabel = missingTrackCount === 1 ? "track is" : "tracks are";

  return `${numberFormatter.format(missingTrackCount)} ${trackLabel} not backed up`;
}

function spotifyBuTaggedLibraryMatchCount(matches: LibraryMatch[]) {
  const relativePaths = new Set<string>();

  for (const match of matches) {
    const relativePath = match.matchedTrack?.relativePath;

    if (!relativePath || !match.matchedTrack?.spotifybuIdentityVersion) {
      continue;
    }

    relativePaths.add(normalizeRelativePath(relativePath).toLowerCase());
  }

  return relativePaths.size;
}

function renderLibraryMatch(
  track: BackupTrack,
  match: LibraryMatch | undefined,
  libraryIndex: MusicLibraryIndexSummary | null,
  options: {
    deleteDisabled?: boolean;
    isUpdatingOrganizeIgnore?: boolean;
    isOrganizing?: boolean;
    isDeleting?: boolean;
    onClearOrganizeIgnore?: () => void;
    onDelete?: () => void;
    onOrganize?: () => void;
    onSearchMissing?: () => void;
    organizeDisabled?: boolean;
    searchDisabled?: boolean;
  } = {}
) {
  if (!libraryIndex) {
    return <span className="track-status unindexed">No index</span>;
  }

  if (libraryIndex.stale) {
    return (
      <span
        className="track-status stale"
        title="Run Library Index to refresh organization status"
      >
        Index needed
      </span>
    );
  }

  if (isUnresolvedSpotifyLocalTrack(track)) {
    return (
      <span className="track-status-stack">
        <span className="track-status-actions">
          <span
            className="track-status repair"
            title={spotifyLocalRepairMessage(track)}
          >
            Repair Spotify
          </span>
          {match?.exists ? renderDeleteLibraryTrackButton(match, options) : null}
        </span>
        <span className="track-note">{spotifyLocalRepairMessage(track)}</span>
      </span>
    );
  }

  if (!match || !match.exists) {
    if (options.onSearchMissing) {
      return (
        <button
          className="track-status missing actionable"
          disabled={options.searchDisabled}
          onClick={options.onSearchMissing}
          title="Search providers for this track"
          type="button"
        >
          Not backed up
        </button>
      );
    }

    return <span className="track-status missing">Not backed up</span>;
  }

  if (match.organizeIgnored) {
    return (
      <span className="track-status-stack">
        <span className="track-status-actions">
          <button
            className="track-status exists actionable"
            disabled={options.organizeDisabled || options.isUpdatingOrganizeIgnore}
            onClick={options.onClearOrganizeIgnore}
            title="Undo manual organization and let TrackKeep organize this file again"
            type="button"
          >
            {options.isUpdatingOrganizeIgnore ? (
              <Loader2 className="spin" size={13} />
            ) : (
              <CheckCircle2 size={13} />
            )}
            {options.isUpdatingOrganizeIgnore
              ? "Updating"
              : "Manually organized"}
          </button>
          {renderDeleteLibraryTrackButton(match, options)}
        </span>
        <span className="track-note">
          Kept at {match.matchedTrack?.relativePath ?? "indexed location"}
        </span>
      </span>
    );
  }

  if (match.needsMove) {
    return (
      <span className="track-status-stack">
        <span className="track-status-actions">
          <button
            className="track-status move actionable"
            disabled={options.organizeDisabled}
            onClick={options.onOrganize}
            title={`Organize into ${
              match.recommendedRelativePath ?? match.expectedFolder
            }`}
            type="button"
          >
            {options.isOrganizing ? (
              <Loader2 className="spin" size={13} />
            ) : (
              <RotateCcw size={13} />
            )}
            {options.isOrganizing ? "Organizing" : "Organize"}
          </button>
        </span>
        <span className="track-note">
          Move to {match.recommendedRelativePath ?? match.expectedFolder}
        </span>
      </span>
    );
  }

  return (
    <span className="track-status-stack">
      <span className="track-status-actions">
        <span className="track-status exists">Organized</span>
        {renderDeleteLibraryTrackButton(match, options)}
      </span>
      <span className="track-note">
        {match.matchedTrack?.relativePath ?? match.matchedBy ?? "Indexed"}
      </span>
    </span>
  );
}

function renderDeleteLibraryTrackButton(
  match: LibraryMatch,
  options: {
    deleteDisabled?: boolean;
    isDeleting?: boolean;
    onDelete?: () => void;
  }
) {
  if (!match.matchedTrack?.relativePath || !options.onDelete) {
    return null;
  }

  return (
    <button
      aria-label={`Delete ${match.matchedTrack.relativePath}`}
      className="track-status delete actionable"
      disabled={options.deleteDisabled}
      onClick={options.onDelete}
      title={`Delete ${match.matchedTrack.relativePath}`}
      type="button"
    >
      {options.isDeleting ? (
        <Loader2 className="spin" size={13} />
      ) : (
        <Trash2 size={13} />
      )}
    </button>
  );
}

function formatShortDate(value: string) {
  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short"
  }).format(parsedDate);
}

function musicServerScanDetails(status: MusicServerScanStatus) {
  const rows: string[] = [];

  if (status.scanType) {
    rows.push(`${navidromeScanTypeLabel(status.scanType)}:`);
  }

  if (status.running || status.count > 0 || status.folderCount > 0) {
    rows.push(
      `${numberFormatter.format(status.count)} files / ${numberFormatter.format(
        status.folderCount
      )} folders`
    );
  }

  if (status.elapsedSeconds != null) {
    rows.push(`Time elapsed: ${formatDurationSeconds(status.elapsedSeconds)}`);
  }

  if (status.lastScan && !status.running) {
    rows.push(`Last scan: ${formatShortDate(status.lastScan)}`);
  }

  return rows;
}

function navidromeScanTypeLabel(scanType: string | null) {
  if (!scanType) {
    return "Scan";
  }

  const normalized = scanType.toLowerCase();

  if (normalized === "quick") {
    return "Quick scan";
  }

  if (normalized === "full") {
    return "Full scan";
  }

  if (normalized === "quick-selective") {
    return "Quick selective scan";
  }

  if (normalized === "full-selective") {
    return "Full selective scan";
  }

  return scanType;
}

function formatDurationSeconds(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${numberFormatter.format(hours)}h ${numberFormatter.format(minutes)}m`;
  }

  if (minutes > 0) {
    return `${numberFormatter.format(minutes)}m ${numberFormatter.format(
      remainingSeconds
    )}s`;
  }

  return `${numberFormatter.format(remainingSeconds)}s`;
}

function musicLibraryStatusMessage(status: MusicLibraryStatus) {
  if (status.state === "ready") {
    return "Ready for Navidrome staging";
  }

  if (status.state === "not_configured") {
    return "Set Navidrome music path";
  }

  if (status.state === "not_writable") {
    return "Needs write access";
  }

  if (status.state === "not_readable") {
    return "Needs read access";
  }

  if (status.state === "missing") {
    return "Music folder not found";
  }

  return status.message;
}

function sourceKindLabel(sourceKind: SourceKind) {
  if (sourceKind === "album") {
    return "Album";
  }

  if (sourceKind === "track") {
    return "Song";
  }

  if (sourceKind === "track-list") {
    return "Track list";
  }

  return "User playlist";
}

function renderFolderPlanStatusIcon(status: FolderPlanDisplayStatus) {
  if (status === "ready") {
    return <CheckCircle2 size={14} />;
  }

  if (status === "organize") {
    return <RotateCcw size={14} />;
  }

  if (status === "scan") {
    return <Clock3 size={14} />;
  }

  return <Download size={14} />;
}

function summarizeFolderPlans(
  folderPlans: FolderPlan[],
  tracks: BackupTrack[],
  libraryMatchesByPosition: Map<number, LibraryMatch>,
  hasUsableLibraryIndex: boolean
) {
  const tracksByAlbumKey = new Map<string, BackupTrack[]>();

  for (const track of tracks) {
    const key = folderPlanAlbumKey(track);
    const albumTracks = tracksByAlbumKey.get(key) ?? [];

    albumTracks.push(track);
    tracksByAlbumKey.set(key, albumTracks);
  }

  return folderPlans.map((plan) => {
    const albumTracks = tracksByAlbumKey.get(plan.key) ?? [];
    const planTrackCount = albumTracks.length || plan.trackCount;
    const matchedTracks = albumTracks
      .map((track) => libraryMatchesByPosition.get(track.position))
      .filter((match): match is LibraryMatch => Boolean(match?.exists));
    const backedUpCount = hasUsableLibraryIndex ? matchedTracks.length : 0;
    const organizeCount = hasUsableLibraryIndex
      ? matchedTracks.filter((match) => match.needsMove).length
      : 0;
    const organizeTrackPositions = hasUsableLibraryIndex
      ? matchedTracks
          .filter((match) => match.needsMove)
          .map((match) => match.trackPosition)
      : [];
    const missingCount = hasUsableLibraryIndex
      ? Math.max(0, planTrackCount - backedUpCount)
      : 0;
    const { status, statusLabel } = folderPlanStatus(
      plan,
      backedUpCount,
      missingCount,
      organizeCount,
      hasUsableLibraryIndex
    );

    return {
      ...plan,
      backedUpCount,
      countLabel: folderPlanCountLabel(
        planTrackCount,
        backedUpCount,
        missingCount,
        organizeCount,
        hasUsableLibraryIndex
      ),
      missingCount,
      organizeCount,
      organizeTrackPositions,
      status,
      statusLabel
    } satisfies FolderPlanSummary;
  });
}

function folderPlanStatus(
  plan: FolderPlan,
  backedUpCount: number,
  missingCount: number,
  organizeCount: number,
  hasUsableLibraryIndex: boolean
): {
  status: FolderPlanDisplayStatus;
  statusLabel: string;
} {
  if (!hasUsableLibraryIndex) {
    return {
      status: "scan",
      statusLabel: "Index needed"
    };
  }

  if (organizeCount) {
    return {
      status: "organize",
      statusLabel: "Organize"
    };
  }

  if (backedUpCount && missingCount) {
    return {
      status: "partial",
      statusLabel: "Partly backed up"
    };
  }

  if (backedUpCount) {
    return {
      status: "ready",
      statusLabel: "Organized"
    };
  }

  if (plan.logged) {
    return {
      status: "folder-ready",
      statusLabel: "Folder ready"
    };
  }

  return {
    status: "download",
    statusLabel: "Download target"
  };
}

function folderPlanCountLabel(
  trackCount: number,
  backedUpCount: number,
  missingCount: number,
  organizeCount: number,
  hasUsableLibraryIndex: boolean
) {
  if (!hasUsableLibraryIndex) {
    return trackCountLabel(trackCount);
  }

  const parts: string[] = [];

  if (backedUpCount) {
    parts.push(`${numberFormatter.format(backedUpCount)} backed up`);
  }

  if (organizeCount) {
    parts.push(`${numberFormatter.format(organizeCount)} to organize`);
  }

  if (missingCount) {
    parts.push(`${numberFormatter.format(missingCount)} missing`);
  }

  return parts.length ? parts.join(", ") : trackCountLabel(trackCount);
}

function trackCountLabel(trackCount: number) {
  return `${numberFormatter.format(trackCount)} ${
    trackCount === 1 ? "track" : "tracks"
  }`;
}

function folderPlanAlbumKey(track: BackupTrack) {
  if (track.albumId) {
    return `spotify:album:${track.albumId}`;
  }

  return `spotify:album-name:${stableFolderSlug(
    `${track.albumArtist || "Unknown Artist"}-${track.album || "Unknown Album"}`
  )}`;
}

function stableFolderSlug(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function providerDisplayName(providerId: string) {
  return (
    SOURCE_PROVIDER_CATALOG.find((provider) => provider.id === providerId)?.name ??
    providerId
  );
}

function buildBulkDownloadItems(preview: ProviderBulkCandidatePreview | null) {
  return (preview?.items ?? [])
    .filter(
      (item) =>
        item.bulkEligible &&
        item.candidate?.url &&
        isProviderBulkMatchScoreEligible(item.candidate.score.overall)
    )
    .map((item) => ({
      candidateScore: item.candidate?.score.overall,
      candidateTitle: item.candidate?.title,
      fallbackSources: buildProviderFallbackSources(
        item.candidates,
        item.candidate?.url,
        { requireBulkEligibility: true }
      ),
      providerId: item.candidate?.providerId ?? "",
      selectedReason: `TrackKeep dry-run bulk preview selected ${
        item.candidate?.title ?? "provider candidate"
      } (${item.candidate?.score.overall ?? 0}% match)`,
      sourceUrl: item.candidate?.url ?? "",
      track: item.track
    }));
}

function buildProviderFallbackSources(
  candidates: ProviderSearchCandidate[],
  selectedSourceUrl?: string,
  options: { requireBulkEligibility?: boolean } = {}
) {
  const selectedSourceKey = selectedSourceUrl
    ? providerSourceKey(selectedSourceUrl)
    : "";
  const seenSources = new Set<string>(selectedSourceKey ? [selectedSourceKey] : []);
  const fallbackSources: ProviderDownloadFallbackSource[] = [];

  for (const candidate of candidates) {
    if (
      !candidate.url ||
      (options.requireBulkEligibility &&
        !isProviderBulkMatchScoreEligible(candidate.score.overall))
    ) {
      continue;
    }

    const sourceKey = providerSourceKey(candidate.url);

    if (seenSources.has(sourceKey)) {
      continue;
    }

    seenSources.add(sourceKey);
    fallbackSources.push({
      candidateScore: candidate.score.overall,
      candidateTitle: candidate.title,
      providerId: candidate.providerId,
      selectedReason: `TrackKeep automatically retried fallback provider candidate ${candidate.title} (${candidate.score.overall}% match)`,
      sourceUrl: candidate.url
    });
  }

  return fallbackSources.slice(0, 5);
}

function providerSourceKey(sourceUrl: string) {
  return sourceUrl.trim().toLowerCase();
}

function providerBulkJobProgress(
  job: ProviderBulkDownloadJob
): BulkDownloadProgress {
  const activeItem =
    job.items.find((item) => item.status === "downloading") ??
    job.items.find((item) => item.status === "pending");
  const statusLabel = providerBulkJobStatusLabel(job.status);

  return {
    completedCount: job.completedCount,
    failedCount: job.failedCount,
    phase: statusLabel,
    totalCount: job.totalCount,
    trackLabel: activeItem
      ? `${activeItem.track.position}. ${activeItem.track.name}`
      : job.failedCount
        ? `${job.failedCount} need review`
        : undefined
  };
}

function providerBulkJobStatusLabel(status: ProviderBulkDownloadJobStatus) {
  if (status === "cancelled") {
    return "Cancelled";
  }

  if (status === "cancelling") {
    return "Cancelling";
  }

  if (status === "completed") {
    return "Complete";
  }

  if (status === "failed") {
    return "Needs review";
  }

  if (status === "queued") {
    return "Queued";
  }

  return "Running";
}

function providerBulkJobResultMessage(job: ProviderBulkDownloadJob) {
  const cancelledCount = job.items.filter(
    (item) => item.status === "cancelled"
  ).length;
  const firstFailedItem = job.items.find((item) => item.status === "failed");

  if (job.status === "cancelled") {
    return `Bulk job cancelled after ${numberFormatter.format(
      job.completedCount
    )} of ${numberFormatter.format(job.totalCount)} tracks${
      cancelledCount
        ? `; ${numberFormatter.format(cancelledCount)} were left unfinished`
        : ""
    }.`;
  }

  return `Backed up ${numberFormatter.format(
    job.completedCount
  )} of ${numberFormatter.format(job.totalCount)} previewed tracks${
    job.failedCount
      ? `; ${numberFormatter.format(job.failedCount)} need review${
          firstFailedItem?.error ? ` (${firstFailedItem.error})` : ""
        }`
      : ""
  }.`;
}

function bulkJobHistoryParams(status: string, playlistId: string) {
  const params = new URLSearchParams();

  if (status) {
    params.set("status", status);
  }

  if (playlistId) {
    params.set("playlistId", playlistId);
  }

  return params;
}

function bulkJobHistoryJobLabel(job: ProviderBulkJobSummary) {
  return `${job.playlist?.name ?? "No playlist recorded"} - ${numberFormatter.format(
    job.completedCount
  )} of ${numberFormatter.format(job.totalCount)} backed up - started ${formatShortDate(
    job.createdAt
  )}`;
}

function isProviderBulkJobActive(job: ProviderBulkJobSummary) {
  return (
    job.status === "queued" ||
    job.status === "running" ||
    job.status === "cancelling"
  );
}

function isProviderBulkJobTerminal(job: ProviderBulkJobSummary) {
  return (
    job.status === "cancelled" ||
    job.status === "completed" ||
    job.status === "failed"
  );
}

function bulkPreviewCandidateLabel(item: ProviderBulkCandidatePreviewItem) {
  if (!item.candidate?.url) {
    return item.errors[0]
      ? `${providerDisplayName(item.errors[0].providerId)}: ${item.errors[0].error}`
      : "No candidate found";
  }

  if (!item.bulkEligible) {
    return `Needs review - ${providerDisplayName(item.candidate.providerId)} - ${
      item.candidate.title
    } (${item.candidate.score.overall}%; bulk minimum ${providerBulkMinimumMatchScore}%)`;
  }

  return `${providerDisplayName(item.candidate.providerId)} - ${
    item.candidate.title
  } (${item.candidate.score.overall}%)`;
}

function providerSourceFromUrl(sourceUrl: string) {
  let url: URL;

  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "https:") {
    return null;
  }

  const hostname = url.hostname.toLowerCase();

  if (
    hostname === "youtube.com" ||
    hostname === "www.youtube.com" ||
    hostname === "m.youtube.com" ||
    hostname === "youtu.be"
  ) {
    return {
      providerId: "youtube",
      sourceUrl
    };
  }

  if (
    hostname === "jiosaavn.com" ||
    hostname === "www.jiosaavn.com" ||
    hostname === "saavn.com" ||
    hostname === "www.saavn.com"
  ) {
    return {
      providerId: "jiosaavn",
      sourceUrl
    };
  }

  return null;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}
