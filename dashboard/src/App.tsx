import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  Clock,
  ExternalLink,
  FileText,
  Globe,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';

interface JobRecord {
  id: string;
  organization: string;
  jobTitle: string;
  circularTitle: string;
  publicationDate: string | null;
  applicationStartDate: string | null;
  applicationEndDate: string | null;
  applicationStatus: 'upcoming' | 'open' | 'closing_soon' | 'closing_today' | 'expired' | 'unknown';
  totalVacancies: string | null;
  educationRequirements: string | null;
  ageRequirements: string | null;
  salaryGrade: string | null;
  applicationFee: string | null;
  officialCircularUrl: string;
  applicationUrl: string | null;
  pdfUrl: string | null;
  sourceWebsite: string;
  verificationStatus: string;
  discoveredAt: string;
}

interface SourceHealth {
  sourceId: string;
  sourceName: string;
  url: string;
  category: string;
  strategy: string;
  active: boolean;
  lastSuccessfulCheck: string | null;
  lastError: string | null;
  totalJobsDiscovered: number;
  reliabilityStatus: string;
}

interface RunRecord {
  id: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  newCirculars: number;
  updatedCirculars: number;
  notificationsSent: number;
  status: string;
}

interface NotificationItem {
  jobId: string;
  type: string;
  status: string;
  sentAt: string | null;
  createdAt: string;
}

interface RadarSnapshot {
  generatedAt: string;
  timezone: string;
  stats: {
    totalCirculars: number;
    newToday: number;
    activeApplications: number;
    upcomingApplications: number;
    closingSoon: number;
    expiredApplications: number;
    monitoredSources: number;
    activeSources: number;
    lastSuccessfulRun: string | null;
    totalNotificationsSent: number;
  };
  jobs: JobRecord[];
  sources: SourceHealth[];
  runs: RunRecord[];
  notifications: NotificationItem[];
}

const PAGE_SIZE = 10;

function calcDaysLeft(endDate: string | null): string {
  if (!endDate) return 'Deadline unspecified';
  const now = new Date();
  const dhakaToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(now);
  const diff = Math.round(
    (new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${dhakaToday}T00:00:00Z`).getTime()) / 86_400_000,
  );
  if (diff < 0) return `Expired ${Math.abs(diff)}d ago`;
  if (diff === 0) return 'Closes today';
  if (diff === 1) return '1 day left';
  return `${diff} days left`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d) + ' BST'
  );
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [data, setData] = useState<RadarSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'jobs' | 'sources' | 'runs' | 'notifications'>('jobs');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [orgFilter, setOrgFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'discovered' | 'deadline'>('discovered');
  const [page, setPage] = useState(1);
  const [selectedJob, setSelectedJob] = useState<JobRecord | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetch('./data/radar-data.json', { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RadarSnapshot>;
      })
      .then((json) => {
        setData(json);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load dashboard snapshot.');
      })
      .finally(() => setLoading(false));
  }, []);

  const organizations = useMemo(() => {
    if (!data) return [];
    return [...new Set(data.jobs.map((j) => j.organization))].sort();
  }, [data]);

  const filteredJobs = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const list = data.jobs.filter((job) => {
      if (statusFilter !== 'all' && job.applicationStatus !== statusFilter) return false;
      if (orgFilter !== 'all' && job.organization !== orgFilter) return false;
      if (q) {
        const hay = `${job.organization} ${job.jobTitle} ${job.circularTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'deadline') {
        const da = a.applicationEndDate ?? '9999-12-31';
        const db = b.applicationEndDate ?? '9999-12-31';
        return da.localeCompare(db);
      }
      return b.discoveredAt.localeCompare(a.discoveredAt);
    });
  }, [data, search, statusFilter, orgFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const pagedJobs = filteredJobs.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, orgFilter, sortBy]);

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <div className="brand-badge" aria-hidden="true" />
          <div>
            <h1>BD Government Job Radar</h1>
            <p>
              Official Bangladesh government job monitoring &amp; deadline alerts (Asia/Dhaka)
              {data?.stats.lastSuccessfulRun ? ` · Last run: ${formatDateTime(data.stats.lastSuccessfulRun)}` : ''}
            </p>
          </div>
        </div>
        <button className="icon-btn" onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}>
          {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
        </button>
      </header>

      {loading && (
        <div className="panel empty-state">
          <RefreshCw size={24} />
          <p>Loading actual database snapshot...</p>
        </div>
      )}

      {!loading && error && (
        <div className="panel empty-state">
          <p>
            No exported dashboard snapshot found yet ({error}). Run{' '}
            <code>npm run monitor:dry</code> or <code>npm run export:dashboard</code> to generate{' '}
            <code>dashboard/public/data/radar-data.json</code>.
          </p>
        </div>
      )}

      {!loading && data && (
        <>
          <section className="stats-grid" aria-label="Monitoring Statistics">
            <div className="stat-card">
              <div className="stat-label"><span>Total Circulars</span><FileText size={16} /></div>
              <div className="stat-value">{data.stats.totalCirculars}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><span>New Today</span><Bell size={16} /></div>
              <div className="stat-value">{data.stats.newToday}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><span>Active Applications</span><Calendar size={16} /></div>
              <div className="stat-value">{data.stats.activeApplications}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><span>Closing Soon (≤7d)</span><Clock size={16} /></div>
              <div className="stat-value">{data.stats.closingSoon}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><span>Expired</span><Building2 size={16} /></div>
              <div className="stat-value">{data.stats.expiredApplications}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label"><span>Monitored Sources</span><Globe size={16} /></div>
              <div className="stat-value">{data.stats.activeSources}/{data.stats.monitoredSources}</div>
            </div>
          </section>

          <nav className="tabs" aria-label="Dashboard sections">
            <button className={`tab-btn ${activeTab === 'jobs' ? 'active' : ''}`} onClick={() => setActiveTab('jobs')}>
              Job Circulars ({data.jobs.length})
            </button>
            <button className={`tab-btn ${activeTab === 'sources' ? 'active' : ''}`} onClick={() => setActiveTab('sources')}>
              Source Health ({data.sources.length})
            </button>
            <button className={`tab-btn ${activeTab === 'runs' ? 'active' : ''}`} onClick={() => setActiveTab('runs')}>
              Monitoring History ({data.runs.length})
            </button>
            <button className={`tab-btn ${activeTab === 'notifications' ? 'active' : ''}`} onClick={() => setActiveTab('notifications')}>
              Notifications ({data.notifications.length})
            </button>
          </nav>

          {activeTab === 'jobs' && (
            <>
              <div className="controls">
                <input
                  className="input"
                  type="search"
                  placeholder="Search organization or position..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search circulars"
                />
                <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
                  <option value="all">All Statuses</option>
                  <option value="open">Open</option>
                  <option value="upcoming">Upcoming</option>
                  <option value="closing_soon">Closing Soon</option>
                  <option value="closing_today">Closing Today</option>
                  <option value="expired">Expired</option>
                  <option value="unknown">Date Unspecified</option>
                </select>
                <select className="select" value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} aria-label="Filter by organization">
                  <option value="all">All Organizations</option>
                  {organizations.map((org) => (
                    <option key={org} value={org}>{org}</option>
                  ))}
                </select>
                <select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'discovered' | 'deadline')} aria-label="Sort circulars">
                  <option value="discovered">Newest Discovered</option>
                  <option value="deadline">Soonest Deadline</option>
                </select>
              </div>

              <div className="job-list">
                {pagedJobs.length === 0 ? (
                  <div className="panel empty-state">No circulars match your current filters.</div>
                ) : (
                  pagedJobs.map((job) => (
                    <article className="job-card" key={job.id}>
                      <div className="job-top">
                        <div>
                          <h2 className="job-title">{job.jobTitle}</h2>
                          <p className="job-org">{job.organization}</p>
                        </div>
                        <span className={`badge badge-${job.applicationStatus}`}>
                          {job.applicationStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="meta-row">
                        <span>Deadline: <strong>{job.applicationEndDate ?? 'Not specified'}</strong></span>
                        <span>{calcDaysLeft(job.applicationEndDate)}</span>
                        {job.totalVacancies && <span>Vacancies: <strong>{job.totalVacancies}</strong></span>}
                        {job.salaryGrade && <span>Salary: <strong>{job.salaryGrade}</strong></span>}
                      </div>
                      <div className="job-actions">
                        <button className="btn" onClick={() => setSelectedJob(job)}>View Details</button>
                        <a className="btn" href={job.officialCircularUrl} target="_blank" rel="noopener noreferrer">
                          Official Circular <ExternalLink size={13} />
                        </a>
                        {job.applicationUrl && (
                          <a className="btn btn-primary" href={job.applicationUrl} target="_blank" rel="noopener noreferrer">
                            Apply Online <ExternalLink size={13} />
                          </a>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>

              {filteredJobs.length > PAGE_SIZE && (
                <div className="pagination">
                  <span>Page {page} of {totalPages} ({filteredJobs.length} circulars)</span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button>
                    <button className="btn" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'sources' && (
            <div className="panel">
              {data.sources.length === 0 ? (
                <div className="empty-state">No source health records yet.</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Source</th>
                      <th>Category</th>
                      <th>Strategy</th>
                      <th>Status</th>
                      <th>Last Success</th>
                      <th>Discovered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.sources.map((s) => (
                      <tr key={s.sourceId}>
                        <td><a href={s.url} target="_blank" rel="noopener noreferrer">{s.sourceName}</a></td>
                        <td>{s.category}</td>
                        <td>{s.strategy}</td>
                        <td>{s.reliabilityStatus}{s.lastError ? ` — ${s.lastError.slice(0, 60)}` : ''}</td>
                        <td>{formatDateTime(s.lastSuccessfulCheck)}</td>
                        <td>{s.totalJobsDiscovered}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'runs' && (
            <div className="panel">
              {data.runs.length === 0 ? (
                <div className="empty-state">No monitoring runs recorded yet.</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Finished</th>
                      <th>Status</th>
                      <th>Sources</th>
                      <th>New</th>
                      <th>Updated</th>
                      <th>Sent</th>
                      <th>Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.runs.map((r) => (
                      <tr key={r.id}>
                        <td>{formatDateTime(r.finishedAt)}</td>
                        <td>{r.status}</td>
                        <td>{r.sourcesSucceeded}/{r.sourcesChecked}</td>
                        <td>{r.newCirculars}</td>
                        <td>{r.updatedCirculars}</td>
                        <td>{r.notificationsSent}</td>
                        <td>{(r.durationMs / 1000).toFixed(1)}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="panel">
              {data.notifications.length === 0 ? (
                <div className="empty-state">No notifications sent yet.</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>Job ID</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th>Timestamp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.notifications.map((n, i) => (
                      <tr key={`${n.jobId}-${n.createdAt}-${i}`}>
                        <td><code>{n.jobId}</code></td>
                        <td>{n.type}</td>
                        <td>{n.status}</td>
                        <td>{formatDateTime(n.sentAt || n.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>
      )}

      {selectedJob && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={() => setSelectedJob(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="job-top">
              <div>
                <h2 className="job-title">{selectedJob.jobTitle}</h2>
                <p className="job-org">{selectedJob.organization}</p>
              </div>
              <button className="icon-btn" onClick={() => setSelectedJob(null)} aria-label="Close details">
                <X size={16} />
              </button>
            </div>
            <div className="detail-grid">
              <div className="detail-item"><strong>Publication Date</strong>{selectedJob.publicationDate ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Application Starts</strong>{selectedJob.applicationStartDate ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Application Deadline</strong>{selectedJob.applicationEndDate ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Countdown</strong>{calcDaysLeft(selectedJob.applicationEndDate)}</div>
              <div className="detail-item"><strong>Vacancies</strong>{selectedJob.totalVacancies ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Salary / Grade</strong>{selectedJob.salaryGrade ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Age Requirement</strong>{selectedJob.ageRequirements ?? 'Not specified'}</div>
              <div className="detail-item"><strong>Application Fee</strong>{selectedJob.applicationFee ?? 'Not specified'}</div>
              <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                <strong>Educational Qualification</strong>
                {selectedJob.educationRequirements ?? 'Not specified'}
              </div>
            </div>
            <div className="job-actions">
              <a className="btn" href={selectedJob.officialCircularUrl} target="_blank" rel="noopener noreferrer">Official Circular</a>
              {selectedJob.pdfUrl && (
                <a className="btn" href={selectedJob.pdfUrl} target="_blank" rel="noopener noreferrer">PDF Circular</a>
              )}
              {selectedJob.applicationUrl && (
                <a className="btn btn-primary" href={selectedJob.applicationUrl} target="_blank" rel="noopener noreferrer">Apply Online</a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
