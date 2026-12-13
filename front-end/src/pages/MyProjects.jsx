import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import Header from '../components/Header.jsx'
import './MyProjects.css'

function MyProjects() {
  const [projects, setProjects] = useState(null)
  const [error, setError] = useState('')
  const [signedOut, setSignedOut] = useState(false)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('newest')
  const [counts, setCounts] = useState({})
  const [sortOpen, setSortOpen] = useState(false)


  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/projects', { signal: controller.signal })
      .then((response) => {
        if (response.status === 401) {
          setSignedOut(true)
          throw new Error('Sign in to view your projects.')
        }
        if (!response.ok) throw new Error('Could not load your projects.')
        return response.json()
      })
      .then(setProjects)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message)
      })
    fetch('/api/feedback', { signal: controller.signal })
      .then((response) => response.ok ? response.json() : [])
      .then((items) => {
        const next = {}
        for (const item of items) {
          const bucket = next[item.projectId] ?? {
            Incomplete: 0,
            WIP: 0,
            Resolved: 0,
            Assigned: 0,
          }
          if (Object.hasOwn(bucket, item.status)) bucket[item.status] += 1
          next[item.projectId] = bucket
        }
        setCounts(next)
      })
      .catch(() => {
        if (!controller.signal.aborted) setCounts({})
      })
    return () => controller.abort()
  }, [])

  async function handleDeleteProject(projectId) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this project?'
    )
    if (!confirmed) return

    try {
      const response = await fetch(`/api/projects/${projectId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Could not delete project.')
      }

      setProjects((currentProjects) =>
        currentProjects.filter((project) => project.id !== projectId)
      )
    } catch (error) {
      setError(error.message)
    }
  }
  const term = search.trim().toLowerCase()
  const shown = projects?.filter((project) => {
    if (!term) return true
    return project.name.toLowerCase().includes(term)
      || project.developer.toLowerCase().includes(term)
  })
  const sorted = shown?.slice().sort((a, b) => {
    if (sort === 'newest' || sort === 'oldest') {
      const aTime = new Date(a.createdAt).getTime()
      const bTime = new Date(b.createdAt).getTime()
      return sort === 'oldest' ? aTime - bTime : bTime - aTime
    }
    const aCount = counts[a.id]?.[sort] ?? 0
    const bCount = counts[b.id]?.[sort] ?? 0
    return bCount - aCount
  })
  const sortOptions = [
    { value: 'newest', label: 'Newest' },
    { value: 'oldest', label: 'Oldest' },
    { value: 'Incomplete', label: 'Most Not started' },
    { value: 'WIP', label: 'Most Work In Progress' },
    { value: 'Resolved', label: 'Most Resolved' },
    { value: 'Assigned', label: 'Most Assigned' },
  ]
  return (
    <div className="projects-page">
      <Header />
      <main className="projects-main">
        <h1>My Projects</h1>
        <div className="project-tools">
          <input
            type="search"
            className="project-search"
            placeholder="Search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className="project-sort-wrap">
            <button
              type="button"
              className="project-sort"
              aria-label="Sort projects"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen(!sortOpen)}
            >
              <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M5 10h22M9 16h14M13 22h6" />
              </svg>
            </button>
            {sortOpen && (
              <ul className="project-sort-menu">
                {sortOptions.map((option) => (
                  <li key={option.value}>
                    <button
                      type="button"
                      aria-pressed={sort === option.value}
                      onClick={() => {
                        setSort(option.value)
                        setSortOpen(false)
                      }}
                    >
                      {option.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {!projects && !error && <p>Loading projects…</p>}
        {error && <p role="alert">{error} {signedOut && <Link to="/signin">Sign in</Link>}</p>}
        {shown?.length === 0 && <p>No projects found.</p>}
        <ul className="project-list">
          {sorted?.map((project) => (
            <li className="project-card" key={project.id}>
              <span className="project-icon" aria-hidden="true">
                {project.image ? (
                  <img src={project.image} alt="" />
                ) : (
                  <div className="project-icon-placeholder"></div>
                )}
              </span>
              <Link className="project-feedback-link" to={`/projects/${project.id}`} state={{ from: '/projects' }}>
                <h2>{project.name}</h2>
                <p>by {project.developer}</p>
                <p>submitted {project.submitted}</p>
              </Link>
              <Link className="project-qr" to={`/projects/${project.id}/qr`}>
                <QRCodeSVG
                  value={`${window.location.origin}${project.qrPath || `/feedback?game=${project.id}`}`}
                  size={64}
                />
              </Link>
              <button
                className="delete-project-button"
                aria-label={`Delete ${project.name}`}
                title="Delete project"
                onClick={() => handleDeleteProject(project.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
        {projects && <Link className="add-project" to="/projects/new">Add Project</Link>}
      </main>
    </div>
  )
}
export default MyProjects
