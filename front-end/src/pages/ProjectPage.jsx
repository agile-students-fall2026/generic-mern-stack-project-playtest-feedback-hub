import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import Header from '../components/Header.jsx'
import './ProjectPage.css'

const statItems = [
  { key: 'Incomplete', label: 'Not started' },
  { key: 'WIP', label: 'In progress' },
  { key: 'Resolved', label: 'Resolved' }
]

function ProjectPage() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [project, setProject] = useState(undefined)
  const [error, setError] = useState('')
  const [askingDelete, setAskingDelete] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/projects/${encodeURIComponent(projectId)}`, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return null
        if (!response.ok) throw new Error('Could not load this project.')
        return response.json()
      })
      .then(setProject)
      .catch((err) => {
        if (err.name !== 'AbortError') setError(err.message)
      })
    return () => controller.abort()
  }, [projectId])

  async function confirmDelete() {
    setDeleteError('')
    const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      setDeleteError(data.error || 'Could not delete this project.')
      setAskingDelete(false)
      return
    }
    navigate('/projects', { replace: true })
  }

  const summary = project?.isOwner ? project.feedbackSummary : null

  return (
    <div className="detail-page">
      <Header />
      <main className="detail-main">
        {error && <p className="detail-message" role="alert">{error}</p>}
        {project === undefined && !error && <p className="detail-message">Loading…</p>}
        {project === null && (
          <div className="detail-card">
            <div className="detail-body">
              <h1>Project not found</h1>
              <Link className="detail-primary" to="/projects">Back to My Projects</Link>
            </div>
          </div>
        )}
        {project && (
          <article className="detail-card">
            <div className="detail-cover">
              {project.image ? <img src={project.image} alt="" /> : <span aria-hidden="true">👾</span>}
            </div>
            <div className="detail-body">
              <h1>{project.name}</h1>
              <p className="detail-meta">by {project.developer} · submitted {project.submitted}</p>
              <div className="detail-qr" aria-label={`QR code for ${project.name}`}>
                <QRCodeSVG
                  value={`${window.location.origin}${project.qrPath || `/feedback?game=${project.id}`}`}
                  size={148}
                />
              </div>
              <p className="detail-description">{project.description || 'No description yet.'}</p>
              {summary && (
                  <ul className="detail-stats">
                      {statItems.map((item) => (
                          <li key={item.key} className={item.key === 'Incomplete' ? 'detail-stat-open' : item.key === 'Resolved' ? 'detail-stat-done' : undefined}>
                              <strong>{summary[item.key] ?? 0}</strong>
                              <span>{item.label}</span>
                          </li>
                      ))}
                  </ul>
              )}
              <div className="detail-actions">
                {project.isOwner ? (
                  <Link className="detail-primary" to={`/projects/${project.id}/feedback`}>View Feedback</Link>
                ) : (
                  <Link className="detail-primary" to={`/feedback?game=${encodeURIComponent(project.id)}`}>Leave Feedback</Link>
                )}
                {project.gameUrl && (
                  <a
                    className="detail-secondary"
                    href={project.gameUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Play Game
                  </a>
                )}
              </div>
              {project.isOwner && (askingDelete ? (
                <div className="detail-confirm">
                  <p>Delete {project.name}? This can't be undone.</p>
                  <button type="button" className="detail-danger" onClick={confirmDelete}>Yes, delete it</button>
                  <button type="button" className="detail-cancel" onClick={() => setAskingDelete(false)}>Cancel</button>
                </div>
              ) : (
                <button type="button" className="detail-delete" onClick={() => setAskingDelete(true)}>Delete Project</button>
              ))}
              {deleteError && <p className="detail-message" role="alert">{deleteError}</p>}
            </div>
          </article>
        )}
      </main>
    </div>
  )
}

export default ProjectPage