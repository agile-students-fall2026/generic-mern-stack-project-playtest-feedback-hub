import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Header from '../components/Header.jsx'
import './ProjectPage.css'

const summaryLabels = [
  { status: 'Incomplete', label: 'Not started' },
  { status: 'WIP', label: 'Work In Progress' },
  { status: 'Resolved', label: 'Resolved' },
  { status: 'Assigned', label: 'Assigned' },
]

function statusLabel(status) {
  return summaryLabels.find((item) => item.status === status)?.label ?? status
}

function ProjectPage() {
  const { projectId } = useParams()
  const location = useLocation()
  const [project, setProject] = useState(undefined)
  const [error, setError] = useState('')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const navigate = useNavigate()
  const backTo = location.state?.from ?? '/explore'
  const summary = project?.isOwner ? project.feedbackSummary : null
  const [myFeedback, setMyFeedback] = useState(undefined)
  const showMine = project && !project.isOwner

  useEffect(() => {
    const controller = new AbortController()
    setProject(undefined)
    setError('')
    fetch(`/api/projects/${encodeURIComponent(projectId)}`, { signal: controller.signal })
      .then((response) => {
        if (response.status === 404) return null
        if (!response.ok) throw new Error('Could not load this project. Please try again.')
        return response.json()
      })
      .then(setProject)
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [projectId])

  // playtesters see the feedback they already sent here, null means they're signed out
  useEffect(() => {
    if (!showMine) return
    const controller = new AbortController()
    setMyFeedback(undefined)
    fetch(`/api/projects/${encodeURIComponent(project.id)}/feedback/mine`, { signal: controller.signal })
      .then((response) => {
        if (response.status === 401) return null
        if (!response.ok) throw new Error('Could not load your feedback.')
        return response.json()
      })
      .then(setMyFeedback)
      .catch(() => {
        if (!controller.signal.aborted) setMyFeedback([])
      })
    return () => controller.abort()
  }, [showMine, project?.id])

  async function deleteProject() {
    setDeleting(true)
    setDeleteError('')
    try {
      const response = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' })
      if (!response.ok) {
        const data = await response.json().catch(() => ({}))
        throw new Error(data.error || 'Could not delete this project.')
      }
      navigate('/projects', { replace: true })
    } catch (err) {
      setDeleteError(err.message)
      setDeleting(false)
      setConfirmingDelete(false)
    }
  }

  return (
    <div className="project-page">
      <Header />
      <main className="project-page-main">
        <Link className="project-page-back" to={backTo}>‹ Back</Link>

        {project === undefined && !error && <p className="project-page-message">Loading project…</p>}
        {error && <p className="project-page-message" role="alert">{error}</p>}
        {project === null && (
          <div className="project-page-missing">
            <h1>Project not found</h1>
            <p>It may have been deleted, or the link is wrong.</p>
            <Link to="/explore">Explore other projects</Link>
          </div>
        )}

        {project && (
          <article className="project-page-details">
            <div className="project-page-image">
              {project.image ? (
                <img src={project.image} alt={`${project.name} cover`} />
              ) : (
                <div className="project-page-image-placeholder" aria-hidden="true">👾</div>
              )}
            </div>

            <div className="project-page-title">
              <h1>{project.name}</h1>
              <span className="project-page-badge">
                {project.visibility === 'private' ? 'Link only' : 'Public'}
              </span>
            </div>
            <p className="project-page-developer">by {project.developer}</p>
            <p className="project-page-date">submitted {project.submitted}</p>

            <section className="project-page-about">
              <h2>About this game</h2>
              {project.description ? (
                <p>{project.description}</p>
              ) : (
                <p className="project-page-empty">No description yet.</p>
              )}
            </section>

            {summary && (
              <section className="project-page-summary" aria-label="Feedback summary">
                <h2>Feedback so far</h2>
                {summary.total === 0 ? (
                  <p className="project-page-empty">No feedback yet. Share your QR code to get some!</p>
                ) : (
                  <>
                    <p className="project-page-summary-total">
                      {summary.total} {summary.total === 1 ? 'response' : 'responses'}
                      {summary.lastSubmitted && `, last one on ${summary.lastSubmitted}`}
                    </p>
                    <ul className="project-page-summary-list">
                      {summaryLabels.map(({ status, label }) => (
                        <li key={status}>
                          <span className="project-page-summary-count">{summary[status] ?? 0}</span>
                          <span className="project-page-summary-label">{label}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}

            {showMine && (
              <section className="project-page-mine" aria-label="Your feedback">
                <h2>Your feedback</h2>
                {myFeedback === undefined && <p className="project-page-empty">Loading…</p>}
                {myFeedback === null && (
                  <p className="project-page-empty">
                    <Link to="/signin">Sign in</Link> to see the feedback you've sent for this game.
                  </p>
                )}
                {myFeedback?.length === 0 && (
                  <p className="project-page-empty">You haven't sent any feedback for this game yet.</p>
                )}
                {myFeedback?.length > 0 && (
                  <ul className="project-page-mine-list">
                    {myFeedback.map((item) => (
                      <li key={item.id}>
                        <div className="project-page-mine-top">
                          <span>{item.category}</span>
                          <span className="project-page-mine-status">{statusLabel(item.status)}</span>
                        </div>
                        <p>{item.text}</p>
                        <span className="project-page-mine-date">
                          sent {item.submitted}{item.author === 'Anonymous' && ' (anonymous)'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {project.isOwner ? (
              <section className="project-page-actions" aria-label="Owner actions">
                <p className="project-page-owner-note">You own this project. Only you can see these buttons.</p>
                <Link className="project-page-button" to={`/projects/${project.id}/feedback`}>View Feedback</Link>
                <Link className="project-page-button project-page-button-light" to={`/projects/${project.id}/qr`}>Show QR Code</Link>
                {confirmingDelete ? (
                  <div className="project-page-confirm" role="group" aria-label="Confirm delete">
                    <p>Delete {project.name}? This can't be undone.</p>
                    <button type="button" className="project-page-delete" onClick={deleteProject} disabled={deleting}>
                      {deleting ? 'Deleting…' : 'Yes, delete it'}
                    </button>
                    <button type="button" className="project-page-cancel" onClick={() => setConfirmingDelete(false)} disabled={deleting}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" className="project-page-delete" onClick={() => setConfirmingDelete(true)}>
                    Delete Project
                  </button>
                )}
                {deleteError && <p className="project-page-error" role="alert">{deleteError}</p>}
              </section>
            ) : (
              <section className="project-page-actions">
                <Link className="project-page-button" to={`/feedback?game=${encodeURIComponent(project.id)}`}>
                  Leave Feedback
                </Link>
              </section>
            )}
          </article>
        )}
      </main>
    </div>
  )
}

export default ProjectPage
